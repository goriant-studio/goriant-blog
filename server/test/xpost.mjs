// X auto-post (server/src/xpost.js) against a fake X API: connect (PKCE + state), one post per key, token refresh
// with rotation under a lock, failed posts free their key, a dead refresh token asks to reconnect, disconnect.
// Needs a running API started with X_CLIENT_ID=ci-x-client X_CLIENT_SECRET=ci-x-secret
// X_API_BASE=X_AUTH_BASE=http://127.0.0.1:8798 (this test serves that port), plus its DATABASE_URL / ANNOUNCE_TOKEN,
// and the CI admin account from test/admin.mjs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';

const { pool } = await import('../src/db.js');

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const TOKEN = process.env.ANNOUNCE_TOKEN;
const FAKE_PORT = 8798;
const BASIC = `Basic ${Buffer.from('ci-x-client:ci-x-secret').toString('base64')}`;

// ---------------------------------------------------------------- fake X
const x = { challenge: null, access: null, refresh: null, n: 0, refreshes: 0, tweets: [] };
const issue = () => {
  x.n++;
  x.access = `at-${x.n}`;
  x.refresh = `rt-${x.n}`;
  return { token_type: 'bearer', access_token: x.access, refresh_token: x.refresh, expires_in: 7200, scope: 'tweet.read tweet.write users.read offline.access' };
};
const fake = createServer(async (req, res) => {
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const send = (status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  };
  const url = new URL(req.url, 'http://x');
  if (req.method === 'POST' && url.pathname === '/2/oauth2/token') {
    if (req.headers.authorization !== BASIC) return send(401, { error: 'unauthorized_client' });
    const p = new URLSearchParams(raw);
    if (p.get('grant_type') === 'authorization_code') {
      const verifierOk = createHash('sha256').update(p.get('code_verifier') || '').digest('base64url') === x.challenge;
      if (p.get('code') !== 'good-code' || !verifierOk) return send(400, { error: 'invalid_request' });
      return send(200, issue());
    }
    if (p.get('grant_type') === 'refresh_token') {
      x.refreshes++;
      if (p.get('refresh_token') !== x.refresh) return send(400, { error: 'invalid_request', error_description: 'Value passed for the token was invalid.' });
      await new Promise((r) => setTimeout(r, 300)); // slow refresh: concurrent posts must wait on the lock
      return send(200, issue());
    }
    return send(400, { error: 'unsupported_grant_type' });
  }
  const bearer = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (req.method === 'GET' && url.pathname === '/2/users/me') {
    if (bearer !== x.access) return send(401, { title: 'Unauthorized' });
    return send(200, { data: { id: '42', username: 'goriant_ci', name: 'Goriant CI' } });
  }
  if (req.method === 'POST' && url.pathname === '/2/tweets') {
    if (bearer !== x.access) return send(401, { title: 'Unauthorized' });
    const { text } = JSON.parse(raw);
    if (text === 'fail please') return send(403, { detail: 'You are not permitted to perform this action.' });
    x.tweets.push({ text, bearer });
    return send(201, { data: { id: String(1000 + x.tweets.length), text } });
  }
  send(404, {});
});
await new Promise((r) => fake.listen(FAKE_PORT, '127.0.0.1', r));

// ---------------------------------------------------------------- API client with a cookie jar
const jar = new Map();
const call = async (method, path, { body, headers = {}, cookies = true } = {}) => {
  const res = await fetch(B + path, {
    method,
    redirect: 'manual',
    headers: {
      Origin: ORIGIN,
      ...(cookies && jar.size ? { Cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; ') } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  for (const c of res.headers.getSetCookie?.() ?? []) {
    const [kv] = c.split(';');
    const i = kv.indexOf('=');
    const [k, v] = [kv.slice(0, i), kv.slice(i + 1)];
    if (!v || /max-age=0/i.test(c)) jar.delete(k);
    else jar.set(k, v);
  }
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text, location: res.headers.get('location') };
};
const bot = (body) => call('POST', '/api/admin/x/post', { body, headers: { Authorization: `Bearer ${TOKEN}` }, cookies: false });

try {
  await pool.query('delete from x_account');
  await pool.query("delete from x_posts where key like 'ci:%'");

  // ---- gates
  assert.equal((await call('POST', '/api/admin/x/post', { body: { key: 'ci:a', text: 'hi' } })).status, 401, 'post without token');
  assert.equal((await call('POST', '/api/admin/x/post', { body: { key: 'ci:a', text: 'hi' }, headers: { Authorization: 'Bearer wrong' } })).status, 401, 'wrong token');
  assert.equal((await call('GET', '/api/admin/x/status')).status, 401, 'status signed out');
  assert.equal((await call('GET', '/api/admin/x/connect')).status, 401, 'connect signed out');
  assert.equal((await bot({ key: 'bad key!', text: 'hi' })).status, 400, 'invalid key');
  assert.equal((await bot({ key: 'ci:a', text: '  ' })).status, 400, 'empty text');
  assert.equal((await bot({ key: 'ci:a', text: 'hi' })).status, 409, 'not connected yet');
  assert.equal((await pool.query("select 1 from x_posts where key = 'ci:a'")).rowCount, 0, 'not connected frees the key');

  // ---- admin connects
  const signIn = await call('POST', '/api/auth/sign-in/email', { body: { email: 'ci-admin@example.com', password: 'admin-password-123' } });
  assert.equal(signIn.status, 200, `admin sign in: ${signIn.text}`);
  const start = async () => {
    const r = await call('GET', '/api/admin/x/connect');
    assert.equal(r.status, 302, `connect: ${r.text}`);
    const u = new URL(r.location);
    assert.equal(u.origin + u.pathname, `http://127.0.0.1:${FAKE_PORT}/i/oauth2/authorize`);
    assert.equal(u.searchParams.get('code_challenge_method'), 'S256');
    assert.match(u.searchParams.get('scope'), /tweet\.write/);
    assert.match(u.searchParams.get('scope'), /offline\.access/);
    x.challenge = u.searchParams.get('code_challenge');
    return u.searchParams.get('state');
  };
  await start();
  let r = await call('GET', '/api/admin/x/callback?code=good-code&state=forged');
  assert.equal(r.status, 302);
  assert.match(r.location, /\/admin\/devlogs\/\?x=bad_state$/, 'forged state is refused');
  const state = await start();
  r = await call('GET', `/api/admin/x/callback?code=good-code&state=${state}`);
  assert.match(r.location, /\?x=connected$/, `callback: ${r.location}`);
  const status = (await call('GET', '/api/admin/x/status')).json;
  assert.equal(status.connected, true);
  assert.equal(status.account.username, 'goriant_ci');
  assert.equal(status.account.refreshable, true);
  assert.equal(JSON.stringify(status).includes('at-'), false, 'status never shows a token');

  // ---- one post per key
  r = await bot({ key: 'ci:a', text: 'New devlog https://goriant.com/en/blog/x/' });
  assert.equal(r.status, 200, r.text);
  assert.equal(r.json.id, '1001');
  r = await bot({ key: 'ci:a', text: 'again' });
  assert.deepEqual(r.json, { key: 'ci:a', skipped: true, id: '1001' });
  assert.equal(x.tweets.length, 1);

  // ---- expired token: refresh once, rotate, concurrent posts share it
  await pool.query("update x_account set expires_at = now() where id = 1");
  const [c1, c2] = await Promise.all([bot({ key: 'ci:b', text: 'one' }), bot({ key: 'ci:c', text: 'two' })]);
  assert.equal(c1.status, 200, c1.text);
  assert.equal(c2.status, 200, c2.text);
  assert.equal(x.refreshes, 1, 'one refresh for two concurrent posts');
  assert.deepEqual(x.tweets.slice(1).map((t) => t.bearer), [x.access, x.access]);
  assert.equal((await pool.query('select refresh_token from x_account')).rows[0].refresh_token, x.refresh, 'rotated refresh token saved');

  // ---- X refuses the post: error, key freed for the next run
  r = await bot({ key: 'ci:d', text: 'fail please' });
  assert.equal(r.status, 502);
  assert.equal((await pool.query("select 1 from x_posts where key = 'ci:d'")).rowCount, 0, 'failed post frees its key');

  // ---- dead refresh token: 409, reconnect needed
  await pool.query("update x_account set expires_at = now(), refresh_token = 'dead' where id = 1");
  r = await bot({ key: 'ci:e', text: 'three' });
  assert.equal(r.status, 409, r.text);
  assert.match(r.json.error, /connect X again/);

  // ---- disconnect
  assert.equal((await call('POST', '/api/admin/x/disconnect')).status, 200);
  assert.equal((await call('GET', '/api/admin/x/status')).json.connected, false);
  console.log('xpost: ok');
} finally {
  await pool.query("delete from x_posts where key like 'ci:%'").catch(() => {});
  await pool.query('delete from x_account').catch(() => {});
  fake.close();
  await pool.end();
}
