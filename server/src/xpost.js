// Posts to the studio's own X account (X API v2, OAuth 2.0 user context).
//
// Apps created on or after 2026-12-01 cannot use OAuth 1.0a, so there is no fixed access token: X gives a 2-hour
// access token and a refresh token that changes on every refresh. This server keeps both (table x_account) and
// refreshes under a row lock, so two posts at once can't spend the same refresh token. CI never sees a token.
//
//   GET  /api/admin/x/connect     admin: start "Connect X" (PKCE, state in a short-lived cookie) → x.com
//   GET  /api/admin/x/callback    admin: X redirects here; stores the tokens; back to /admin/devlogs/
//   GET  /api/admin/x/status      admin: connected account, token expiry, last posts
//   POST /api/admin/x/disconnect  admin: forget the tokens
//   POST /api/admin/x/post        Bearer ANNOUNCE_TOKEN or admin: {key, text} → one post per key (idempotent)
//
// Env: X_CLIENT_ID, X_CLIENT_SECRET (developer console → app → Keys and tokens → OAuth 2.0, "Web app" type),
// X_REDIRECT_URI (default https://api.goriant.com/api/admin/x/callback; must match the app's callback URL).
// X_API_BASE / X_AUTH_BASE override the X hosts (tests).
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { pool } from './db.js';
import { isAdmin, logAdmin, readJson, requireAdmin, sessionOf } from './util.js';

const env = process.env;
const API = (env.X_API_BASE || 'https://api.x.com').replace(/\/$/, '');
const AUTHORIZE = `${(env.X_AUTH_BASE || 'https://x.com').replace(/\/$/, '')}/i/oauth2/authorize`;
const REDIRECT = env.X_REDIRECT_URI || 'https://api.goriant.com/api/admin/x/callback';
const SITE = (env.SITE_URL || 'https://goriant.com').replace(/\/$/, '');
const SCOPES = 'tweet.read tweet.write users.read offline.access';
const COOKIE = 'x_oauth';
const KEY_RE = /^[A-Za-z0-9:_-]{1,200}$/;

export const xConfigured = () => !!(env.X_CLIENT_ID && env.X_CLIENT_SECRET);

const tokenOk = (c) => {
  const token = env.ANNOUNCE_TOKEN;
  const header = c.req.header('authorization') || '';
  if (!token || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
};

const b64url = (buf) => buf.toString('base64url');

class XError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** POST to X's token endpoint (confidential client: HTTP Basic with client id + secret). */
async function tokenRequest(params) {
  const basic = Buffer.from(`${env.X_CLIENT_ID}:${env.X_CLIENT_SECRET}`).toString('base64');
  const res = await fetch(`${API}/2/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.access_token) {
    throw new XError(res.status, `token ${res.status} ${json.error ?? ''} ${json.error_description ?? ''}`.trim());
  }
  return json;
}

const expiresAt = (json) => new Date(Date.now() + (Number(json.expires_in) || 7200) * 1000);

/** A valid access token, refreshed (and the new refresh token saved) when it expires within a minute. */
export async function accessToken() {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows: [acct] } = await client.query('select * from x_account where id = 1 for update');
    if (!acct) throw new XError(409, 'X is not connected: open /admin/devlogs/ and press "Kết nối X"');
    if (new Date(acct.expires_at) - Date.now() > 60_000) {
      await client.query('commit');
      return acct.access_token;
    }
    if (!acct.refresh_token) throw new XError(409, 'X token expired and there is no refresh token: connect X again');
    let json;
    try {
      json = await tokenRequest({ grant_type: 'refresh_token', refresh_token: acct.refresh_token, client_id: env.X_CLIENT_ID });
    } catch (err) {
      // 400/401 = the refresh token is dead (revoked, or already used): only a new "Connect X" fixes it.
      if (err.status === 400 || err.status === 401) throw new XError(409, `${err.message}: connect X again`);
      throw err;
    }
    await client.query(
      `update x_account set access_token = $1, refresh_token = coalesce($2, refresh_token), expires_at = $3,
              scope = coalesce($4, scope), updated_at = now() where id = 1`,
      [json.access_token, json.refresh_token ?? null, expiresAt(json), json.scope ?? null],
    );
    await client.query('commit');
    return json.access_token;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/** Posts `text` once per `key`. Returns { key, id } or { key, skipped: true, id }. */
export async function postOnce(key, text) {
  const { rows: [reserved] } = await pool.query(
    'insert into x_posts (key) values ($1) on conflict (key) do nothing returning key',
    [key],
  );
  if (!reserved) {
    const { rows: [row] } = await pool.query('select tweet_id from x_posts where key = $1', [key]);
    return { key, skipped: true, id: row?.tweet_id ?? null };
  }
  try {
    const token = await accessToken();
    const res = await fetch(`${API}/2/tweets`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(20_000),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.data?.id) throw new XError(502, `X ${res.status} ${JSON.stringify(json.errors ?? json.detail ?? json).slice(0, 300)}`);
    await pool.query('update x_posts set tweet_id = $2 where key = $1', [key, json.data.id]);
    return { key, id: json.data.id };
  } catch (err) {
    // Free the key so the next run can try again.
    await pool.query('delete from x_posts where key = $1 and tweet_id is null', [key]).catch(() => {});
    throw err;
  }
}

export const xpost = new Hono();

xpost.get('/connect', requireAdmin, (c) => {
  if (!xConfigured()) return c.json({ error: 'X_CLIENT_ID / X_CLIENT_SECRET not set on the server' }, 503);
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash('sha256').update(verifier).digest());
  setCookie(c, COOKIE, `${state}.${verifier}`, {
    path: '/api/admin/x',
    httpOnly: true,
    secure: env.NODE_ENV !== 'test',
    sameSite: 'Lax',
    maxAge: 600,
  });
  const url = new URL(AUTHORIZE);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: env.X_CLIENT_ID,
    redirect_uri: REDIRECT,
    scope: SCOPES,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  return c.redirect(url.toString(), 302);
});

xpost.get('/callback', requireAdmin, async (c) => {
  const back = (result) => c.redirect(`${SITE}/admin/devlogs/?x=${result}`, 302);
  const [state, verifier] = (getCookie(c, COOKIE) || '').split('.');
  deleteCookie(c, COOKIE, { path: '/api/admin/x' });
  const q = c.req.query();
  if (q.error) return back('denied');
  if (!state || !verifier || !q.state || q.state !== state || !q.code) return back('bad_state');
  try {
    const json = await tokenRequest({
      grant_type: 'authorization_code',
      code: q.code,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
      client_id: env.X_CLIENT_ID,
    });
    const me = await fetch(`${API}/2/users/me`, {
      headers: { Authorization: `Bearer ${json.access_token}` },
      signal: AbortSignal.timeout(20_000),
    }).then((r) => r.json()).catch(() => ({}));
    await pool.query(
      `insert into x_account (id, user_id, username, access_token, refresh_token, expires_at, scope)
       values (1, $1, $2, $3, $4, $5, $6)
       on conflict (id) do update set user_id = $1, username = $2, access_token = $3, refresh_token = $4,
         expires_at = $5, scope = $6, updated_at = now()`,
      [me.data?.id ?? null, me.data?.username ?? null, json.access_token, json.refresh_token ?? null, expiresAt(json), json.scope ?? null],
    );
    await logAdmin(c, 'x.connect', me.data?.username ?? null, { scope: json.scope ?? null });
    return back('connected');
  } catch (err) {
    console.error('x callback:', err.message);
    return back('error');
  }
});

xpost.get('/status', requireAdmin, async (c) => {
  const { rows: [acct] } = await pool.query('select username, expires_at, scope, updated_at, refresh_token is not null as refreshable from x_account where id = 1');
  const { rows: posts } = await pool.query('select key, tweet_id, created_at from x_posts order by created_at desc limit 10');
  return c.json({ configured: xConfigured(), connected: !!acct, account: acct ?? null, posts });
});

xpost.post('/disconnect', requireAdmin, async (c) => {
  await pool.query('delete from x_account where id = 1');
  await logAdmin(c, 'x.disconnect', null);
  return c.json({ ok: true });
});

xpost.post('/post', bodyLimit({ maxSize: 4096, onError: (c) => c.json({ error: 'too large' }, 413) }), async (c) => {
  const viaToken = tokenOk(c);
  const user = viaToken ? null : (await sessionOf(c))?.user;
  if (!viaToken && !isAdmin(user)) return c.json({ error: 'unauthorized' }, 401);
  if (user) c.set('user', user);
  const b = await readJson(c);
  const key = b?.key;
  const text = typeof b?.text === 'string' ? b.text.trim() : '';
  if (typeof key !== 'string' || !KEY_RE.test(key)) return c.json({ error: 'invalid key' }, 400);
  if (!text || [...text].length > 1000) return c.json({ error: 'text required (X checks the 280 limit)' }, 400);
  if (!xConfigured()) return c.json({ error: 'X_CLIENT_ID / X_CLIENT_SECRET not set on the server' }, 503);
  try {
    const r = await postOnce(key, text);
    if (user && !r.skipped) await logAdmin(c, 'x.post', key, { id: r.id });
    return c.json(r);
  } catch (err) {
    console.error('x post:', err.message);
    return c.json({ error: err.message }, err.status === 409 ? 409 : 502);
  }
});
