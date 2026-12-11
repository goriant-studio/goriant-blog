// Proactive marketing (phase A): score.beaten events, overtaken + winback campaigns with caps and dedupe,
// reminder-email opt-out, on-site nudges, admin report.
// Needs a running API (started with MARKETING_WORKER=0) and its DATABASE_URL / BETTER_AUTH_SECRET:
//   DATABASE_URL=... BETTER_AUTH_SECRET=... API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com node test/marketing.mjs
import assert from 'node:assert/strict';
import { markEmailVerified } from './verify-email.mjs';

process.env.MARKETING_HOLDOUT = '0'; // this process runs the campaigns: nobody is held out here
const { pool } = await import('../src/db.js');
const { inHoldout, isQuietHours, refreshTraits, runCampaigns } = await import('../src/marketing.js');

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const PASSWORD = 'marketing-password-123';
const ADMIN_EMAIL = 'ci-admin@example.com';
const ADMIN_PASSWORD = 'admin-password-123';
const SIGNUP_GAP_MS = 11_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const client = (ua = 'marketing-test') => {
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
const signUp = async (c, name) => {
  await sleep(SIGNUP_GAP_MS);
  const email = `mk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  ok(await c('POST', '/api/auth/sign-up/email', { email, password: PASSWORD, name }), `sign up ${name}`);
  const { user } = ok(await c('GET', '/api/auth/get-session'), 'session');
  return { email, id: user.id };
};

// A fake Resend: records messages, reports them all accepted.
const outbox = [];
const mailer = async (messages) => {
  outbox.push(...messages);
  return messages.length;
};
const run = (only, extra = {}) =>
  runCampaigns({ mailer, only, ignoreQuietHours: true, overtakenDelayMin: 0, ...extra });

// ---- pure helpers
assert.equal(inHoldout('x', 'user-1'), inHoldout('x', 'user-1'), 'holdout is deterministic');
assert.equal(isQuietHours(new Date('2026-12-11T16:00:00Z')), true, '23:00 in Vietnam is quiet');
assert.equal(isQuietHours(new Date('2026-12-11T03:00:00Z')), false, '10:00 in Vietnam is not');

const alice = client('mk-alice');
const bob = client('mk-bob');
const A = await signUp(alice, 'Alice MK');
const Bo = await signUp(bob, 'Bob MK');

// ---- overtaken: Bob passes Alice on this month's board
const game = `ci-mk-${Date.now()}`;
ok(await alice('PUT', `/api/scores/${game}`, { score: 100 }), 'alice score');
ok(await bob('PUT', `/api/scores/${game}`, { score: 250 }), 'bob score');
await sleep(500); // recordOvertakes runs after the response
const { rows: beaten } = await pool.query(
  `select props from events where name = 'score.beaten' and user_id = $1 and props->>'game_id' = $2`,
  [A.id, game],
);
assert.equal(beaten.length, 1, 'one score.beaten event for alice');
assert.equal(beaten[0].props.by_id, Bo.id);
const { rows: submits } = await pool.query(`select 1 from events where name = 'score.submit' and user_id = $1`, [Bo.id]);
assert.ok(submits.length >= 1, 'score.submit recorded');

// A sync re-send is not a run: no new events.
ok(await bob('PUT', `/api/scores/${game}`, { score: 900, sync: true }), 'bob sync');
await sleep(300);
assert.equal((await pool.query(`select 1 from events where name = 'score.beaten' and props->>'game_id' = $1`, [game])).rowCount, 1);

// Earlier suites leave real score.beaten events for other players, so totals include them: count Alice's own.
const sentTo = async (userId, campaign) =>
  (await pool.query(`select 1 from outreach_log where user_id = $1 and campaign = $2 and status = 'sent'`, [userId, campaign])).rowCount;
let r = await run(['overtaken']);
assert.equal(await sentTo(A.id, 'overtaken'), 1, `overtaken sent: ${JSON.stringify(r)}`);
let notes = ok(await alice('GET', '/api/notifications'), 'alice notifications');
const note = notes.notifications.find((n) => n.kind === 'overtaken');
assert.ok(note, 'alice has an overtaken notification');
assert.equal(note.data.by.name, 'Bob MK');
assert.equal(note.data.gap, 150);
assert.equal(note.data.rank, 2);
assert.equal(outbox.length, 0, 'no email: alice has no verified address');

r = await run(['overtaken']);
assert.equal(await sentTo(A.id, 'overtaken'), 1, 'same day + game: never twice');

// Second game, same day: the one-message-a-day cap defers it.
const game2 = `${game}-b`;
ok(await alice('PUT', `/api/scores/${game2}`, { score: 10 }), 'alice score 2');
ok(await bob('PUT', `/api/scores/${game2}`, { score: 20 }), 'bob score 2');
await sleep(500);
r = await run(['overtaken']);
assert.equal(await sentTo(A.id, 'overtaken'), 1, 'daily cap: still one message');
assert.ok(r.overtaken.deferred >= 1, 'daily cap defers the 2nd message');

// A rematch cancels a pending one.
await pool.query('delete from outreach_log where user_id = $1', [A.id]);
ok(await alice('PUT', `/api/scores/${game2}`, { score: 30 }), 'alice rematch');
r = await run(['overtaken']);
notes = ok(await alice('GET', '/api/notifications'), 'alice notifications 2');
assert.ok(!notes.notifications.some((n) => n.kind === 'overtaken' && n.data.game_id === game2), 'no nudge after a rematch');

// ---- winback: Bob played on 5 days, then went quiet 15 days ago
await pool.query(
  `insert into game_plays (game_id, visitor, day, user_id, created_at)
   select $1, 'u:' || $2, current_date - d, $2, now() - make_interval(days => d)
   from generate_series(16, 20) d on conflict do nothing`,
  [`ci-mk-play-${Date.now()}`, Bo.id],
);
await pool.query(`delete from events where user_id = $1`, [Bo.id]);
await pool.query(`update session set "updatedAt" = now() - interval '15 days' where "userId" = $1`, [Bo.id]);
await pool.query(`update "user" set "createdAt" = now() - interval '30 days' where id = $1`, [Bo.id]);
await pool.query(`delete from outreach_log where user_id = $1`, [Bo.id]);
await refreshTraits();
let { rows: [traits] } = await pool.query('select * from user_traits where user_id = $1', [Bo.id]);
assert.equal(traits.lifecycle, 'at_risk');
assert.equal(traits.play_days, 5);
assert.equal(traits.email_ok, false, 'unverified address: no reminder emails');
r = await run(['winback']);
assert.equal(outbox.length, 0, 'winback waits for an email it may send');

await markEmailVerified(Bo.email);
await refreshTraits();
r = await run(['winback'], { ignoreQuietHours: false, now: new Date('2026-12-11T16:00:00Z') });
assert.equal(outbox.length, 0, 'no email during quiet hours');
r = await run(['winback']);
assert.equal(await sentTo(Bo.id, 'winback'), 1, `winback sent: ${JSON.stringify(r)}`);
assert.equal(outbox.length, 1);
const mail = outbox[0];
assert.deepEqual(mail.to, [Bo.email]);
assert.ok(mail.html.includes('utm_campaign=winback'));
assert.ok(!('userId' in mail) || mail.userId === Bo.id);
const unsubUrl = mail.headers['List-Unsubscribe'].slice(1, -1);
r = await run(['winback']);
assert.equal(await sentTo(Bo.id, 'winback'), 1, 'one winback per absence');
assert.equal(outbox.length, 1);
const { rows: [logRow] } = await pool.query(`select channel, status from outreach_log where user_id = $1 and campaign = 'winback'`, [Bo.id]);
assert.deepEqual(logRow, { channel: 'email', status: 'sent' });

// ---- reminder opt-out
assert.equal(ok(await bob('GET', '/api/marketing/prefs'), 'prefs').reminder_emails, true);
const badUnsub = await fetch(unsubUrl.replace(/s=[^&]+/, 's=nope'));
assert.equal(badUnsub.status, 400, 'bad signature');
assert.equal((await fetch(unsubUrl)).status, 200, 'one-click unsubscribe');
assert.equal(ok(await bob('GET', '/api/marketing/prefs'), 'prefs off').reminder_emails, false);
({ rows: [traits] } = await pool.query('select email_ok from user_traits where user_id = $1', [Bo.id]));
assert.equal(traits.email_ok, false, 'opt-out applies right away');
assert.equal((await bob('PUT', '/api/marketing/prefs', { reminder_emails: 'yes' })).status, 400);
assert.equal(ok(await bob('PUT', '/api/marketing/prefs', { reminder_emails: true }), 'prefs on').reminder_emails, true);
assert.equal((await client()('GET', '/api/marketing/prefs')).status, 401);

// ---- nudges
const guest = client(`mk-guest-${Date.now()}`);
const gslug = `ci-mk-g-${Date.now()}`;
assert.equal((await guest('GET', '/api/nudges?page=play&game=Bad Slug')).status, 400);
assert.equal((await guest('GET', `/api/nudges?page=home&game=${gslug}`)).status, 400);
ok(await guest('POST', `/api/games/${gslug}/play`), 'guest play');
let n = ok(await guest('GET', `/api/nudges?page=play&game=${gslug}`), 'nudge day 1');
assert.equal(n.nudge, null, 'first day: no nudge');
assert.equal(n.holdout, false);
// Same visitor, yesterday too.
await pool.query(
  `insert into game_plays (game_id, visitor, day) select game_id, visitor, current_date - 1 from game_plays
   where game_id = $1 and day = current_date`,
  [gslug],
);
n = ok(await guest('GET', `/api/nudges?page=play&game=${gslug}`), 'nudge day 2');
assert.ok(n.nudge?.id === 'signup_save' || (n.holdout && n.id === 'signup_save'), `signup nudge: ${JSON.stringify(n)}`);
if (n.nudge) assert.equal(n.nudge.signed_in, false);
n = ok(await alice('GET', `/api/nudges?page=play&game=${gslug}`), 'nudge signed in');
assert.equal(n.nudge, null, 'signed-in players are not asked to sign in');

const p1 = `ci-mk-post-a-${Date.now()}`;
const p2 = `ci-mk-post-b-${Date.now()}`;
ok(await alice('POST', `/api/posts/${p1}/view`), 'view 1');
n = ok(await alice('GET', `/api/nudges?page=post&game=${gslug}&posts=${p1},${p2}`), 'follow nudge 1');
assert.equal(n.nudge, null, 'one devlog read: no nudge');
ok(await alice('POST', `/api/posts/${p2}/view`), 'view 2');
n = ok(await alice('GET', `/api/nudges?page=post&game=${gslug}&posts=${p1},${p2}`), 'follow nudge 2');
assert.ok(n.nudge?.id === 'follow_game' || (n.holdout && n.id === 'follow_game'), `follow nudge: ${JSON.stringify(n)}`);
if (n.nudge) assert.equal(n.nudge.signed_in, true);
ok(await alice('PUT', `/api/follows/game:${gslug}`, { email: false }), 'follow');
n = ok(await alice('GET', `/api/nudges?page=post&game=${gslug}&posts=${p1},${p2}`), 'follow nudge 3');
assert.equal(n.nudge, null, 'already following');
assert.equal(n.holdout, false);

assert.equal((await guest('POST', '/api/nudges/event', JSON.stringify({ id: 'signup_save', action: 'shown', game: gslug }), { 'Content-Type': 'text/plain' })).status, 204);
assert.equal((await guest('POST', '/api/nudges/event', JSON.stringify({ id: 'nope', action: 'shown' }), { 'Content-Type': 'text/plain' })).status, 400);
assert.equal((await guest('POST', '/api/nudges/event', 'not json', { 'Content-Type': 'text/plain' })).status, 400);
assert.ok((await pool.query(`select 1 from events where name = 'nudge.shown' and props->>'game' = $1`, [gslug])).rowCount === 1);

// ---- admin report
const admin = client('mk-admin');
const login = await admin('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
if (login.status !== 200) {
  await sleep(SIGNUP_GAP_MS);
  ok(await admin('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: 'CI Admin' }), 'admin sign up');
}
await markEmailVerified(ADMIN_EMAIL);
assert.equal((await alice('GET', '/api/admin/marketing')).status, 403);
assert.equal((await admin('GET', '/api/admin/marketing?days=500')).status, 400);
const report = ok(await admin('GET', '/api/admin/marketing?days=30'), 'report');
const winRow = report.campaigns.find((c) => c.campaign === 'winback');
assert.ok(winRow && winRow.sent >= 1 && winRow.emailed >= 1, `report winback: ${JSON.stringify(report.campaigns)}`);
assert.ok(report.nudges.signup_save?.shown >= 1);
assert.ok(report.lifecycle.some((l) => l.lifecycle === 'at_risk'));
const tick = ok(await admin('POST', '/api/admin/marketing/run', {}), 'run now');
assert.ok(tick.campaigns || tick.busy);

await pool.end();
console.log('marketing test passed');
