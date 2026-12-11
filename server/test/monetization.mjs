// Smoke test for supporters + the admin revenue log (/api/supporters, /api/admin/money).
// Needs a running API with COMMENT_ADMIN_EMAILS including ci-admin@example.com, and its DATABASE_URL:
//   DATABASE_URL=... API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com node test/monetization.mjs
import assert from 'node:assert/strict';
import { markEmailVerified } from './verify-email.mjs';

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const ADMIN_EMAIL = 'ci-admin@example.com';
const PASSWORD = 'admin-password-123';
// Better Auth rate-limits sign-ups per IP; CI runs several suites from one runner, so pause before each sign-up.
const SIGNUP_GAP_MS = 11_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Minimal cookie-keeping client. */
const client = () => {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text };
  };
};

const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${r.text}`);
  return r.json;
};

const guest = client();
const user = client();
const admin = client();

// Gates: admin routes need an admin, /me is false for guests.
for (const path of ['/api/admin/money/revenue', '/api/admin/money/supporters']) {
  assert.equal((await guest('GET', path)).status, 401, `guest ${path}`);
}
assert.equal(ok(await guest('GET', '/api/supporters/me'), 'guest me').supporter, false);

await sleep(SIGNUP_GAP_MS);
const email = `sup-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
ok(await user('POST', '/api/auth/sign-up/email', { email, password: PASSWORD, name: 'Kind Player' }), 'sign up user');
const { user: me } = ok(await user('GET', '/api/auth/get-session'), 'session');
assert.equal((await user('GET', '/api/admin/money/revenue')).status, 403, 'non-admin revenue');
assert.equal((await user('POST', `/api/admin/money/supporters/${me.id}`, {})).status, 403, 'non-admin grant');
assert.equal(ok(await user('GET', '/api/supporters/me'), 'user me').supporter, false);

await sleep(SIGNUP_GAP_MS);
const signUp = await admin('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: PASSWORD, name: 'CI Admin' });
if (signUp.status !== 200) {
  ok(await admin('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: PASSWORD }), 'sign in admin');
}
await markEmailVerified(ADMIN_EMAIL);

// Grant: badge on, achievement + notification, listed in credits and on comments/profile.
assert.equal((await admin('POST', `/api/admin/money/supporters/${me.id}`, { until: 'nope' })).status, 400, 'bad until');
ok(await admin('POST', `/api/admin/money/supporters/${me.id}`, { note: 'Ko-fi 5 USD' }), 'grant');
assert.equal(ok(await user('GET', '/api/supporters/me'), 'user me after grant').supporter, true);
const credits = ok(await guest('GET', '/api/supporters'), 'credits').supporters;
const listed = credits.find((s) => s.id === me.id);
assert.ok(listed, 'supporter in credits');
assert.equal(listed.email, undefined, 'credits never expose email');
const profile = ok(await guest('GET', `/api/users/${me.id}`), 'profile');
assert.equal(profile.user.supporter, true);
assert.ok(profile.achievements.some((a) => a.id === 'supporter'), 'supporter achievement');
const target = `blog/sup-ci-${Date.now()}`;
ok(await user('POST', '/api/comments', { target, body: 'thanks!' }), 'comment');
const { comments } = ok(await guest('GET', `/api/comments?target=${target}`), 'comments');
assert.equal(comments[0].author.supporter, true, 'comment author badge');
const detail = ok(await admin('GET', `/api/admin/users/${me.id}`), 'admin user detail');
assert.equal(detail.supporter.active, true);

// Expired support: badge off, achievement stays.
ok(await admin('POST', `/api/admin/money/supporters/${me.id}`, { until: '2020-01-01' }), 'expire');
assert.equal(ok(await user('GET', '/api/supporters/me'), 'user me expired').supporter, false);
ok(await admin('DELETE', `/api/admin/money/supporters/${me.id}`), 'revoke');
assert.equal((await admin('DELETE', `/api/admin/money/supporters/${me.id}`)).status, 404, 'revoke twice');
assert.ok(ok(await guest('GET', `/api/users/${me.id}`), 'profile after').achievements.some((a) => a.id === 'supporter'));

// Revenue log.
for (const bad of [
  { month: '2026-13', source: 'tips', amount: '1', currency: 'USD' },
  { month: '2026-12', source: 'lottery', amount: '1', currency: 'USD' },
  { month: '2026-12', source: 'tips', amount: '-1', currency: 'USD' },
  { month: '2026-12', source: 'tips', amount: '1.234', currency: 'USD' },
  { month: '2026-12', source: 'tips', amount: '1', currency: 'US' },
]) {
  assert.equal((await admin('POST', '/api/admin/money/revenue', bad)).status, 400, `bad revenue ${JSON.stringify(bad)}`);
}
const month = new Date().toISOString().slice(0, 7);
const { entry } = ok(await admin('POST', '/api/admin/money/revenue', { month, source: 'tips', amount: '12.50', currency: 'usd', note: 'ci' }), 'add revenue');
ok(await admin('POST', '/api/admin/money/revenue', { month, source: 'adsense', amount: '7.5', currency: 'USD' }), 'add revenue 2');
const rev = ok(await admin('GET', '/api/admin/money/revenue'), 'revenue');
assert.ok(rev.entries.some((e) => e.id === entry.id && e.currency === 'USD' && e.amount === '12.50'));
const total = rev.totals.find((t) => t.month === month && t.currency === 'USD');
assert.ok(total && Number(total.total) >= 20, 'monthly total');
ok(await admin('DELETE', `/api/admin/money/revenue/${entry.id}`), 'delete revenue');
assert.equal((await admin('DELETE', `/api/admin/money/revenue/${entry.id}`)).status, 404);

const actions = ok(await admin('GET', '/api/admin/actions?limit=200'), 'actions').actions.map((a) => a.action);
for (const a of ['supporter.grant', 'supporter.revoke', 'revenue.add', 'revenue.delete']) assert.ok(actions.includes(a), `logged ${a}`);

console.log('monetization test passed');
