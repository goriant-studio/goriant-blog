// Web Push (VAPID) for proactive marketing: browser notifications even when goriant.com is closed.
// Off until VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY are set (generate once: `npx web-push generate-vapid-keys`).
// The site gets the public key from GET /api/config ({ push: { publicKey } }) and registers /sw.js.
//
//   GET    /api/push              signed in → { enabled, public_key, subscriptions }
//   POST   /api/push/subscribe    signed in, { subscription: PushSubscription JSON, lang? } → { ok }
//   POST   /api/push/unsubscribe  signed in, { endpoint } → { ok }
//
// Endpoints must be on a known push service (the server POSTs to them, so no arbitrary hosts).
import { Hono } from 'hono';
import webpush from 'web-push';
import { pool } from './db.js';
import { readJson, requireUser } from './util.js';

const env = process.env;
export const pushEnabled = () => !!(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
export const pushPublicKey = () => (pushEnabled() ? env.VAPID_PUBLIC_KEY : null);
if (pushEnabled()) {
  webpush.setVapidDetails(env.VAPID_SUBJECT || 'https://goriant.com', env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}

const MAX_PER_USER = 10;
const MAX_FAILURES = 5;
const PUSH_HOSTS = [
  /^fcm\.googleapis\.com$/, // Chrome, Edge (Android), Opera, Samsung
  /^android\.googleapis\.com$/,
  /^updates\.push\.services\.mozilla\.com$/, // Firefox
  /^[a-z0-9-]+\.notify\.windows\.com$/, // Edge (Windows)
  /^web\.push\.apple\.com$/, // Safari
  /^[a-z0-9-]+\.push\.apple\.com$/,
];
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;

/** Validates a PushSubscription JSON. Returns { endpoint, p256dh, auth } or null. */
export const cleanSubscription = (s) => {
  if (!s || typeof s !== 'object' || typeof s.endpoint !== 'string' || s.endpoint.length > 1000) return null;
  let url;
  try {
    url = new URL(s.endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port || !PUSH_HOSTS.some((re) => re.test(url.hostname))) return null;
  const { p256dh, auth } = s.keys || {};
  if (typeof p256dh !== 'string' || !B64URL.test(p256dh) || p256dh.length < 80 || p256dh.length > 200) return null;
  if (typeof auth !== 'string' || !B64URL.test(auth) || auth.length < 16 || auth.length > 100) return null;
  return { endpoint: url.href, p256dh, auth };
};

/** Does this player have at least one browser to push to? */
export const hasPush = async (userId) =>
  (await pool.query('select 1 from push_subscriptions where user_id = $1 limit 1', [userId])).rowCount > 0;

/**
 * Pushes to every browser of a player. build(lang) → { title, body, url (site path), tag? }.
 * Gone subscriptions (404/410) are deleted; others after MAX_FAILURES errors in a row. Returns the count delivered.
 */
export async function sendPush(userId, build) {
  if (!pushEnabled()) return 0;
  const { rows } = await pool.query('select id, endpoint, p256dh, auth, lang from push_subscriptions where user_id = $1', [userId]);
  let delivered = 0;
  for (const s of rows) {
    try {
      await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify(build(s.lang)),
        { TTL: 6 * 3600, urgency: 'normal' },
      );
      delivered++;
      await pool.query('update push_subscriptions set failures = 0, last_ok_at = now() where id = $1', [s.id]);
    } catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {
        await pool.query('delete from push_subscriptions where id = $1', [s.id]);
      } else {
        console.error('push failed', e.statusCode ?? '', e.message);
        await pool.query(
          'delete from push_subscriptions where id = $1 and failures + 1 >= $2',
          [s.id, MAX_FAILURES],
        );
        await pool.query('update push_subscriptions set failures = failures + 1 where id = $1', [s.id]);
      }
    }
  }
  return delivered;
}

export const push = new Hono();
push.use('*', requireUser);

push.get('/', async (c) => {
  const { rows: [r] } = await pool.query('select count(*)::int as n from push_subscriptions where user_id = $1', [c.get('user').id]);
  return c.json({ enabled: pushEnabled(), public_key: pushPublicKey(), subscriptions: r.n });
});

push.post('/subscribe', async (c) => {
  if (!pushEnabled()) return c.json({ error: 'push is off' }, 503);
  const b = await readJson(c);
  const sub = cleanSubscription(b?.subscription);
  if (!sub) return c.json({ error: 'invalid subscription' }, 400);
  const lang = b.lang === 'en' ? 'en' : 'vi';
  const uid = c.get('user').id;
  // An endpoint is one browser: whoever subscribes last on it owns it.
  await pool.query(
    `insert into push_subscriptions (user_id, endpoint, p256dh, auth, lang) values ($1, $2, $3, $4, $5)
     on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
       lang = excluded.lang, failures = 0`,
    [uid, sub.endpoint, sub.p256dh, sub.auth, lang],
  );
  await pool.query(
    `delete from push_subscriptions where user_id = $1 and id not in (
       select id from push_subscriptions where user_id = $1 order by created_at desc limit ${MAX_PER_USER})`,
    [uid],
  );
  return c.json({ ok: true });
});

push.post('/unsubscribe', async (c) => {
  const b = await readJson(c);
  if (typeof b?.endpoint !== 'string' || b.endpoint.length > 1000) return c.json({ error: 'endpoint required' }, 400);
  let endpoint = b.endpoint;
  try {
    endpoint = new URL(b.endpoint).href; // stored normalised, see cleanSubscription
  } catch {}
  await pool.query('delete from push_subscriptions where user_id = $1 and endpoint = $2', [c.get('user').id, endpoint]);
  return c.json({ ok: true });
});
