// Smoke test for the admin API: auth gates (401/403), admin session, stats, lists, moderation and score-removal logging.
// Needs a running API with COMMENT_ADMIN_EMAILS including ci-admin@example.com:
//   API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com node test/admin.mjs
import assert from 'node:assert/strict';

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

const ADMIN_ROUTES = ['/api/admin/me', '/api/admin/stats', '/api/admin/announcements', '/api/admin/actions'];

// 1. Guests are rejected with 401.
const guest = client();
for (const path of ADMIN_ROUTES) {
  assert.equal((await guest('GET', path)).status, 401, `guest ${path}`);
}

// 2. A signed-in non-admin is rejected with 403.
const user = client();
const userEmail = `user-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
await sleep(SIGNUP_GAP_MS);
ok(await user('POST', '/api/auth/sign-up/email', { email: userEmail, password: PASSWORD, name: 'Plain User' }), 'sign up user');
for (const path of ADMIN_ROUTES) {
  assert.equal((await user('GET', path)).status, 403, `non-admin ${path}`);
}

// 3. The admin account: sign up, or sign in if it already exists.
const admin = client();
await sleep(SIGNUP_GAP_MS);
const signUp = await admin('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: PASSWORD, name: 'CI Admin' });
if (signUp.status !== 200) {
  ok(await admin('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: PASSWORD }), 'sign in admin');
}
const me = ok(await admin('GET', '/api/admin/me'), 'admin me');
assert.equal(me.admin, true);
assert.equal(me.user.email, ADMIN_EMAIL);

const stats = ok(await admin('GET', '/api/admin/stats'), 'stats');
assert.ok(stats.users.total >= 2, `users.total ${stats.users.total}`);
assert.ok(Array.isArray(ok(await admin('GET', '/api/admin/announcements'), 'announcements').announcements));
assert.ok(Array.isArray(ok(await admin('GET', '/api/admin/actions'), 'actions').actions));

// 4. Moderation is logged: a user's comment hidden by the admin shows up in the audit log.
const target = `blog/admin-ci-${Date.now()}`;
const comment = ok(await user('POST', '/api/comments', { target, body: 'moderate me' }), 'create comment');
ok(await admin('PATCH', `/api/admin/comments/${comment.id}`, { status: 'hidden' }), 'hide comment');
const actions = ok(await admin('GET', '/api/admin/actions?limit=200'), 'actions after hide').actions;
assert.ok(
  actions.some((a) => a.action === 'comment.hide' && a.target === comment.id),
  `comment.hide for ${comment.id} in audit log`,
);

// 5. Leaderboard entry removal: plain users get 403, admin deletes, the player leaves the board.
const gameId = `ci-admin-${Date.now()}`;
const { user: plainUser } = ok(await user('GET', '/api/auth/get-session'), 'user session');
ok(await user('PUT', `/api/scores/${gameId}`, { score: 42 }), 'submit score');
const scoreUrl = `/api/admin/scores/${gameId}/${plainUser.id}`;
assert.equal((await user('DELETE', scoreUrl)).status, 403, 'non-admin delete score');
const removed = ok(await admin('DELETE', scoreUrl), 'admin delete score');
assert.deepEqual(removed, { ok: true, score: 42 });
assert.equal((await admin('DELETE', scoreUrl)).status, 404, 'second delete is 404');
const board = ok(await guest('GET', `/api/leaderboard/${gameId}`), 'leaderboard');
assert.ok(!board.top.some((e) => e.user_id === plainUser.id), 'player removed from leaderboard');
const afterDelete = ok(await admin('GET', '/api/admin/actions?limit=200'), 'actions after score delete').actions;
assert.ok(
  afterDelete.some((a) => a.action === 'score.delete' && a.target === plainUser.id),
  'score.delete in audit log',
);

console.log('admin test passed');
