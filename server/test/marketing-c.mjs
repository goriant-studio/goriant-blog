// Proactive marketing phase C: the support_ask nudge and the neon_shop_launch campaign.
// Needs a running API (MARKETING_WORKER=0) and its DATABASE_URL / BETTER_AUTH_SECRET:
//   DATABASE_URL=... BETTER_AUTH_SECRET=... API_URL=http://127.0.0.1:8795 node test/marketing-c.mjs
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

process.env.MARKETING_HOLDOUT = '0';
const { pool } = await import('../src/db.js');
const { runCampaigns } = await import('../src/marketing.js');

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const SIGNUP_GAP_MS = 11_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const client = (ua) => {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
        'User-Agent': ua,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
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

const s = client('mk-c-player');
await sleep(SIGNUP_GAP_MS);
const email = `mkc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
ok(await s('POST', '/api/auth/sign-up/email', { email, password: 'marketing-c-password-123', name: 'Shop Fan' }), 'sign up');
const { user: me } = ok(await s('GET', '/api/auth/get-session'), 'session');
const game = `ci-mkc-${Date.now()}`;
const ask = (q = '&support=1') => s('GET', `/api/nudges?page=play&game=${game}${q}`);
const isAsk = (n) => n.nudge?.id === 'support_ask' || (n.holdout && n.id === 'support_ask');

// ---- support_ask
let n = ok(await ask(), 'nudge new player');
assert.equal(n.nudge, null, 'a new player is never asked');
await pool.query(
  `insert into user_achievements (user_id, achievement) select $1, 'ci-mkc-' || i from generate_series(1, 5) i`,
  [me.id],
);
n = ok(await ask(), 'nudge regular');
assert.ok(isAsk(n), `5 achievements → support ask: ${JSON.stringify(n)}`);
if (n.nudge) assert.equal(n.nudge.achievements, 5);
n = ok(await ask(''), 'nudge without support=1');
assert.equal(n.nudge, null, 'no ask when the site has no way to give');
assert.ok(!n.holdout);
assert.equal(ok(await client('mk-c-guest')('GET', `/api/nudges?page=play&game=${game}&support=1`), 'guest').nudge?.id ?? null, null);

await pool.query(`insert into supporters (user_id, note, until) values ($1, 'ci', now() + interval '10 days')`, [me.id]);
n = ok(await ask(), 'nudge supporter');
assert.equal(n.nudge, null, 'supporters are never asked');
assert.ok(!n.holdout);
await pool.query('delete from supporters where user_id = $1', [me.id]);

assert.equal(
  (await s('POST', '/api/nudges/event', JSON.stringify({ id: 'support_ask', action: 'dismiss', game }), { 'Content-Type': 'text/plain' })).status,
  204,
);
n = ok(await ask(), 'nudge after dismiss');
assert.equal(n.nudge, null, '"Not now" holds on every device');
assert.ok(!n.holdout);

// ---- neon_shop_launch
const pushes = [];
const run = (extra) =>
  runCampaigns({ mailer: null, pusher: async (u, b) => (pushes.push({ u, p: b('vi') }), 1), only: ['neon_shop_launch'], ignoreQuietHours: true, ...extra });
const sentTo = async () =>
  (await pool.query(`select channels from outreach_log where user_id = $1 and campaign = 'neon_shop_launch' and status = 'sent'`, [me.id])).rows;

await pool.query(
  `insert into game_plays (game_id, visitor, day, user_id) select 'neon-survivor', 'u:' || $1, current_date - d, $1
   from generate_series(0, 2) d on conflict do nothing`,
  [me.id],
);
let r = await run({ neonShopLive: false });
assert.deepEqual(r.neon_shop_launch, { sent: 0, holdout: 0, deferred: 0, failed: 0 }, 'off until NEON_SHOP_LIVE=1');
r = await run({ neonShopLive: true });
assert.equal((await sentTo()).length, 0, 'no wallet → no message (the shop sells in RON)');

const address = `0x${randomBytes(20).toString('hex')}`;
await pool.query(
  `insert into "walletAddress" (id, "userId", address, "chainId", "isPrimary", "createdAt") values ($1, $2, $3, 2021, true, now())`,
  [randomBytes(12).toString('hex'), me.id, address],
);
r = await run({ neonShopLive: true });
assert.deepEqual((await sentTo())[0]?.channels, ['inapp'], JSON.stringify(r));
const notes = ok(await s('GET', '/api/notifications'), 'notes');
assert.ok(notes.notifications.some((x) => x.kind === 'shop_launch' && x.data.game === 'neon-survivor'));
await pool.query(`update outreach_log set created_at = created_at - interval '2 days' where user_id = $1`, [me.id]);
r = await run({ neonShopLive: true });
assert.equal((await sentTo()).length, 1, 'announced once');

await pool.end();
console.log('marketing phase C test passed');
