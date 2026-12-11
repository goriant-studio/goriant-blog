// Proactive marketing phase B: Web Push subscriptions + the push channel, and the season_ending, devlog_played,
// supporter_expiring and winback_final campaigns. Runs the campaigns in this process with a fake push sender.
// Needs a running API (MARKETING_WORKER=0, VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY set) and its DATABASE_URL:
//   DATABASE_URL=... BETTER_AUTH_SECRET=... API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com node test/marketing-b.mjs
import assert from 'node:assert/strict';
import { createECDH, randomBytes } from 'node:crypto';
import { markEmailVerified } from './verify-email.mjs';

process.env.MARKETING_HOLDOUT = '0';
const { pool } = await import('../src/db.js');
const { refreshTraits, runCampaigns } = await import('../src/marketing.js');
const { cleanSubscription } = await import('../src/push.js');

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const PASSWORD = 'marketing-b-password-123';
const ADMIN_EMAIL = 'ci-admin@example.com';
const ADMIN_PASSWORD = 'admin-password-123';
const SIGNUP_GAP_MS = 11_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const client = (ua = 'marketing-b-test') => {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
        'User-Agent': ua,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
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

// A browser-like subscription on a real push host (never contacted: the campaigns use a fake sender).
const fakeSubscription = (host = 'fcm.googleapis.com') => {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    endpoint: `https://${host}/fcm/send/${randomBytes(24).toString('base64url')}`,
    keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: randomBytes(16).toString('base64url') },
  };
};

const pushes = [];
const pusher = async (userId, build) => {
  pushes.push({ userId, vi: build('vi'), en: build('en') });
  return 1;
};
const outbox = [];
const mailer = async (messages) => {
  outbox.push(...messages);
  return messages.length;
};
const run = (only, extra = {}) => runCampaigns({ mailer, pusher, only, ignoreQuietHours: true, ...extra });
// Lifts the one-message-a-day cap by ageing this player's log (rows stay, so dedupe and the report still see them).
const reset = (userId) => pool.query(`update outreach_log set created_at = created_at - interval '2 days' where user_id = $1`, [userId]);
const forget = (userId, campaign) => pool.query('delete from outreach_log where user_id = $1 and campaign = $2', [userId, campaign]);
const sentTo = async (userId, campaign) =>
  (await pool.query(`select channels from outreach_log where user_id = $1 and campaign = $2 and status = 'sent'`, [userId, campaign])).rows;

// ---- subscription validation (the server POSTs to endpoints, so only real push services)
const good = fakeSubscription();
assert.ok(cleanSubscription(good));
assert.ok(cleanSubscription(fakeSubscription('updates.push.services.mozilla.com')));
assert.ok(cleanSubscription(fakeSubscription('wns2-par02p.notify.windows.com')));
assert.ok(cleanSubscription(fakeSubscription('web.push.apple.com')));
assert.equal(cleanSubscription({ ...good, endpoint: good.endpoint.replace('https:', 'http:') }), null, 'http');
assert.equal(cleanSubscription({ ...good, endpoint: 'https://127.0.0.1/x' }), null, 'ip');
assert.equal(cleanSubscription({ ...good, endpoint: 'https://fcm.googleapis.com.evil.example/x' }), null, 'lookalike host');
assert.equal(cleanSubscription({ ...good, endpoint: 'https://fcm.googleapis.com:8443/x' }), null, 'port');
assert.equal(cleanSubscription({ ...good, keys: { p256dh: 'short', auth: good.keys.auth } }), null, 'bad key');
assert.equal(cleanSubscription(null), null);

// ---- push API
const cfg = ok(await client()('GET', '/api/config'), 'config');
assert.ok(cfg.push?.publicKey, 'config exposes the VAPID public key');
assert.equal((await client()('GET', '/api/push')).status, 401);

const p = client('mk-b-player');
await sleep(SIGNUP_GAP_MS);
const email = `mkb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
ok(await p('POST', '/api/auth/sign-up/email', { email, password: PASSWORD, name: 'Push Player' }), 'sign up');
const { user: me } = ok(await p('GET', '/api/auth/get-session'), 'session');

let st = ok(await p('GET', '/api/push'), 'push status');
assert.equal(st.enabled, true);
assert.equal(st.subscriptions, 0);
assert.equal((await p('POST', '/api/push/subscribe', { subscription: { ...good, endpoint: 'https://example.com/x' } })).status, 400);
ok(await p('POST', '/api/push/subscribe', { subscription: good, lang: 'en' }), 'subscribe');
ok(await p('POST', '/api/push/subscribe', { subscription: good, lang: 'vi' }), 'subscribe again (same browser)');
assert.equal(ok(await p('GET', '/api/push'), 'status 2').subscriptions, 1, 'one row per browser');
ok(await p('POST', '/api/push/unsubscribe', { endpoint: good.endpoint }), 'unsubscribe');
assert.equal(ok(await p('GET', '/api/push'), 'status 3').subscriptions, 0);
ok(await p('POST', '/api/push/subscribe', { subscription: fakeSubscription(), lang: 'vi' }), 'subscribe for campaigns');

// ---- season_ending: last days of the month, top 5 of a game with 3+ players
const season = new Date().toISOString().slice(0, 7);
const [y, m] = season.split('-').map(Number);
const monthEnd = Date.UTC(y, m, 1);
const game = `ci-se-${Date.now()}`;
const { rows: others } = await pool.query('select id from "user" where id <> $1 order by "createdAt" limit 2', [me.id]);
assert.equal(others.length, 2, 'earlier suites left other players');
await pool.query(
  `insert into game_season_scores (season, user_id, game_id, score) values ($1, $2, $5, 900), ($1, $3, $5, 700), ($1, $4, $5, 100)`,
  [season, others[0].id, me.id, others[1].id, game],
);
let r = await run(['season_ending'], { now: new Date(monthEnd - 10 * 86_400_000) });
assert.deepEqual(r.season_ending, { sent: 0, holdout: 0, deferred: 0, failed: 0 }, 'not in the last days yet');
r = await run(['season_ending'], { now: new Date(monthEnd - 30 * 3600_000) });
assert.deepEqual((await sentTo(me.id, 'season_ending'))[0]?.channels, ['inapp', 'push'], JSON.stringify(r));
let notes = ok(await p('GET', '/api/notifications'), 'notes');
const se = notes.notifications.find((n) => n.kind === 'season_ending' && n.data.game_id === game);
assert.ok(se, 'season_ending notification');
assert.equal(se.data.rank, 2);
assert.equal(se.data.gap, 200);
assert.equal(se.data.days_left, 2);
const sePush = pushes.find((x) => x.userId === me.id);
assert.ok(sePush.vi.title.includes('Hạng 2'), sePush.vi.title);
assert.ok(sePush.en.url.startsWith('/en/games/') && sePush.en.url.includes('utm_medium=push&utm_campaign=season_ending'));
r = await run(['season_ending'], { now: new Date(monthEnd - 30 * 3600_000) });
assert.equal((await sentTo(me.id, 'season_ending')).length, 1, 'once per game per season');

// Quiet hours: no push at 01:00 in Vietnam, in-app still goes out.
await forget(me.id, 'season_ending');
const pushesBefore = pushes.filter((x) => x.userId === me.id).length;
const quiet = new Date(Date.UTC(y, m - 1, 20, 18, 0)); // 01:00 VN on the 21st
r = await run(['season_ending'], { ignoreQuietHours: false, now: quiet, seasonEndingDays: 31 });
assert.deepEqual((await sentTo(me.id, 'season_ending'))[0]?.channels, ['inapp'], `no push in quiet hours: ${JSON.stringify(r)}`);
assert.equal(pushes.filter((x) => x.userId === me.id).length, pushesBefore);

// ---- devlog_played: a devlog for a game you played but don't follow
await reset(me.id);
const slug = `ci-devlog-${Date.now()}`;
const dgame = `ci-dp-${Date.now()}`;
await pool.query(`insert into game_plays (game_id, visitor, user_id) values ($1, 'u:' || $2, $2)`, [dgame, me.id]);
const posts = {
  vi: { title: 'Devlog thử', url: `https://goriant.com/vi/blog/${slug}/`, description: 'Mô tả' },
  en: { title: 'Test devlog', url: `https://goriant.com/en/blog/${slug}/` },
};
await pool.query('insert into devlog_announcements (slug, game, posts) values ($1, $2, $3)', [slug, dgame, JSON.stringify(posts)]);
r = await run(['devlog_played']);
assert.deepEqual((await sentTo(me.id, 'devlog_played'))[0]?.channels, ['inapp', 'push'], JSON.stringify(r));
notes = ok(await p('GET', '/api/notifications'), 'notes 2');
assert.ok(notes.notifications.some((n) => n.kind === 'devlog' && n.data.slug === slug), 'shown like a followed devlog');
const dp = pushes.at(-1);
assert.equal(dp.vi.title, 'Devlog mới: Devlog thử');
assert.ok(dp.en.url.startsWith(`/en/blog/${slug}/?utm_source=reminder`));
// Followers are skipped (the announcement already reached them).
await reset(me.id);
const slug2 = `${slug}-2`;
ok(await p('PUT', `/api/follows/game:${dgame}`, { email: false }), 'follow');
await pool.query('insert into devlog_announcements (slug, game, posts) values ($1, $2, $3)', [slug2, dgame, JSON.stringify(posts)]);
r = await run(['devlog_played']);
const { rowCount: second } = await pool.query(
  `select 1 from outreach_log where user_id = $1 and campaign = 'devlog_played' and dedupe_key = $2`,
  [me.id, slug2],
);
assert.equal(second, 0, 'followers are skipped');

// ---- supporter_expiring: badge ends within 5 days, no monthly Ko-fi renewal
await reset(me.id);
await pool.query(`insert into supporters (user_id, note, until) values ($1, 'ci', now() + interval '3 days')`, [me.id]);
r = await run(['supporter_expiring']);
assert.deepEqual((await sentTo(me.id, 'supporter_expiring'))[0]?.channels, ['inapp', 'push'], 'no verified email → push');
notes = ok(await p('GET', '/api/notifications'), 'notes 3');
assert.ok(notes.notifications.some((n) => n.kind === 'supporter_expiring'));
await reset(me.id);
await forget(me.id, 'supporter_expiring');
await pool.query(
  `insert into support_payments (id, provider, type, amount, currency, is_subscription, user_id)
   values ($1, 'kofi', 'Subscription', 3, 'USD', true, $2)`,
  [`ci-mkb-${Date.now()}`, me.id],
);
r = await run(['supporter_expiring']);
assert.equal((await sentTo(me.id, 'supporter_expiring')).length, 0, 'a monthly Ko-fi payment renews it: no reminder');
await pool.query('delete from supporters where user_id = $1', [me.id]);

// ---- winback_final: away 30–37 days after playing on 5+ days
await reset(me.id);
await pool.query('delete from game_plays where user_id = $1', [me.id]);
await pool.query(
  `insert into game_plays (game_id, visitor, day, user_id, created_at)
   select $1, 'u:' || $2, current_date - d, $2, now() - make_interval(days => d) from generate_series(36, 40) d`,
  [`ci-wf-${Date.now()}`, me.id],
);
await pool.query('delete from events where user_id = $1', [me.id]);
await pool.query(`update session set "updatedAt" = now() - interval '32 days' where "userId" = $1`, [me.id]);
await pool.query(`update "user" set "createdAt" = now() - interval '45 days' where id = $1`, [me.id]);
await markEmailVerified(email);
await refreshTraits();
r = await run(['winback', 'winback_final']);
assert.equal((await sentTo(me.id, 'winback')).length, 0, '32 days is past the first win-back');
assert.deepEqual((await sentTo(me.id, 'winback_final'))[0]?.channels, ['email'], JSON.stringify(r));
const mail = outbox.find((x) => x.to[0] === email);
assert.ok(mail.subject.includes('lần cuối'), mail.subject);
assert.ok(mail.html.includes('utm_campaign=winback_final'));
assert.ok(mail.text.includes('không gửi email nhắc nữa'));

// ---- admin report
const admin = client('mk-b-admin');
const login = await admin('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
if (login.status !== 200) {
  await sleep(SIGNUP_GAP_MS);
  ok(await admin('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: 'CI Admin' }), 'admin sign up');
}
await markEmailVerified(ADMIN_EMAIL);
const report = ok(await admin('GET', '/api/admin/marketing'), 'report');
assert.equal(report.push.enabled, true);
assert.ok(report.push.players >= 1 && report.push.browsers >= 1);
assert.ok(report.campaigns.some((c) => c.campaign === 'devlog_played' && c.pushed >= 1), JSON.stringify(report.campaigns));
assert.ok(report.recent.some((x) => Array.isArray(x.channels)));

await pool.end();
console.log('marketing phase B test passed');
