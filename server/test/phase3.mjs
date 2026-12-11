// Smoke test for Phase 3: monthly leaderboard seasons, Ko-fi webhook + payments, monthly digest.
// Needs a running API with COMMENT_ADMIN_EMAILS including ci-admin@example.com, and its DATABASE_URL:
//   DATABASE_URL=... API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com KOFI_VERIFICATION_TOKEN=... node test/phase3.mjs (same token as the API)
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

const KOFI_TOKEN = process.env.KOFI_VERIFICATION_TOKEN || 'ci-only-kofi-token';
const guest = client();
const user = client();
const admin = client();
const season = new Date().toISOString().slice(0, 7);
const [y, m] = season.split('-').map(Number);
const lastMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);

await sleep(SIGNUP_GAP_MS);
const email = `p3-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
ok(await user('POST', '/api/auth/sign-up/email', { email, password: PASSWORD, name: 'Season Player' }), 'sign up');
const { user: me } = ok(await user('GET', '/api/auth/get-session'), 'session');

// ---- seasons: run scores count for this month, `sync` re-sends don't.
const gameId = `ci-season-${Date.now()}`;
const first = ok(await user('PUT', `/api/scores/${gameId}`, { score: 500, sync: true }), 'sync score');
assert.equal(first.season, season);
let board = ok(await guest('GET', `/api/leaderboard/${gameId}?season=current`), 'season board');
assert.equal(board.season, season);
assert.equal(board.top.length, 0, 'sync score is not a season score');
ok(await user('PUT', `/api/scores/${gameId}`, { score: 120 }), 'run score');
ok(await user('PUT', `/api/scores/${gameId}`, { score: 90 }), 'lower run score');
board = ok(await guest('GET', `/api/leaderboard/${gameId}?season=current`), 'season board 2');
assert.equal(board.top.length, 1);
assert.equal(board.top[0].score, 120, 'season keeps the best run of the month');
const allTime = ok(await guest('GET', `/api/leaderboard/${gameId}`), 'all-time board');
assert.equal(allTime.season, null);
assert.equal(allTime.top[0].score, 500, 'all-time keeps the overall best');
assert.equal(ok(await guest('GET', `/api/leaderboard/${gameId}?season=2020-01`), 'old season').top.length, 0);
assert.equal((await guest('GET', `/api/leaderboard/${gameId}?season=nope`)).status, 400);
const all = ok(await guest('GET', '/api/leaderboard?season=current&limit=3'), 'all games season');
assert.ok(all.games.some((g) => g.game_id === gameId));

// ---- Ko-fi webhook
const kofi = (data, token = KOFI_TOKEN) =>
  fetch(`${B}/api/webhooks/kofi`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ data: JSON.stringify({ verification_token: token, ...data }) }),
  }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
const tx = `ci-tx-${Date.now()}`;
const payment = {
  kofi_transaction_id: tx, type: 'Subscription', is_subscription_payment: true, from_name: 'Season Player',
  email: email.toUpperCase(), amount: '3.00', currency: 'usd', timestamp: new Date().toISOString(), tier_name: 'Pilot',
};
assert.equal((await kofi(payment, 'wrong-token')).status, 401, 'bad token');
assert.equal((await kofi({ ...payment, amount: 'abc' })).status, 400, 'bad amount');
assert.equal(ok(await user('GET', '/api/supporters/me'), 'me before').supporter, false);
// Only a verified address is matched: anyone could sign up with a payer's email.
const unverified = await kofi({ ...payment, kofi_transaction_id: `${tx}-u`, is_subscription_payment: false, type: 'Donation' });
assert.equal(unverified.json.matched, false, 'unverified email is not matched');
await markEmailVerified(email);
const paid = await kofi(payment);
assert.equal(paid.status, 200);
assert.equal(paid.json.matched, true, 'email matched case-insensitively');
assert.equal(ok(await user('GET', '/api/supporters/me'), 'me after').supporter, true);
const dup = await kofi(payment);
assert.equal(dup.json.duplicate, true, 'retries are ignored');
const stranger = await kofi({ ...payment, kofi_transaction_id: `${tx}-b`, email: 'nobody@example.com', is_subscription_payment: false, type: 'Donation' });
assert.equal(stranger.json.matched, false);

await sleep(SIGNUP_GAP_MS);
const signUp = await admin('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: PASSWORD, name: 'CI Admin' });
if (signUp.status !== 200) ok(await admin('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: PASSWORD }), 'sign in admin');
await markEmailVerified(ADMIN_EMAIL);

const { payments } = ok(await admin('GET', '/api/admin/money/payments'), 'payments');
const p1 = payments.find((p) => p.id === tx);
assert.equal(p1.user_id, me.id);
assert.equal(p1.currency, 'USD');
const rev = ok(await admin('GET', '/api/admin/money/revenue?months=1'), 'revenue');
assert.ok(rev.entries.some((e) => e.source === 'membership' && e.note.includes(tx)), 'membership revenue logged once');
assert.equal(rev.entries.filter((e) => e.note?.includes(`Ko-fi ${tx} `)).length, 1);
assert.ok(rev.entries.some((e) => e.source === 'tips' && e.note.includes(`${tx}-b`)));
ok(await admin('POST', `/api/admin/money/payments/${tx}-b/link`, { user_id: me.id }), 'link payment');
assert.equal((await admin('POST', `/api/admin/money/payments/${tx}-b/link`, { user_id: me.id })).status, 404, 'link twice');
const sup = ok(await admin('GET', `/api/admin/users/${me.id}`), 'user detail').supporter;
assert.ok(sup.active && new Date(sup.until) > new Date(Date.now() + 40 * 86400e3), 'second payment extends the badge');
assert.equal((await user('GET', '/api/admin/money/payments')).status, 403);

// ---- digest
assert.equal((await user('POST', '/api/admin/digest/preview', {})).status, 403);
assert.equal((await admin('POST', '/api/admin/digest/preview', { month: season })).status, 400, 'current month not finished');
ok(await user('PUT', '/api/follows/all', { email: true, lang: 'en' }), 'follow all');
const preview = ok(await admin('POST', '/api/admin/digest/preview', { month: lastMonth, intro: { en: 'Hello <b>fans</b>' } }), 'preview');
assert.equal(preview.month, lastMonth);
assert.ok(preview.recipients >= 1, 'follower counted');
assert.ok(preview.html.en.includes('Hello &lt;b&gt;fans&lt;/b&gt;'), 'intro escaped');
assert.ok(preview.html.vi.includes('Bản tin Goriant'));
const seasons = ok(await admin('GET', '/api/admin/digest/seasons'), 'seasons').seasons;
assert.ok(seasons.some((s) => s.season === lastMonth), 'previewing closes last month');
const send = await admin('POST', '/api/admin/digest/send', { month: lastMonth });
assert.ok(send.status === 503 || send.status === 200, `send: ${send.status}`);

console.log('phase3 test passed');
