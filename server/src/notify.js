// In-app notifications, follows (newsletter / per-game devlog subscriptions) and devlog announcements.
//
// Notification kinds and their `data`:
//   reply        { comment_id, parent_id, target, excerpt, by: { id, name } }
//   achievement  { id }
//   devlog       { slug, game, posts: { en?: { title, url }, vi?: { title, url } } }
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { hasRealEmail, WALLET_EMAIL_DOMAIN } from './auth.js';
import { pool } from './db.js';
import { isAdmin, logAdmin, readJson, requireUser, sessionOf, SLUG_RE, USER_ID_RE } from './util.js';
import { sendDevlogToSubscribers } from './subscribers.js';

const env = process.env;
const SECRET = env.BETTER_AUTH_SECRET || '';
const API_URL = (env.BETTER_AUTH_URL || 'https://api.goriant.com').replace(/\/$/, '');
const SITE_URL = 'https://goriant.com';
export const emailEnabled = () => !!(env.RESEND_API_KEY && env.EMAIL_FROM);

const TOPIC_RE = /^(all|game:[a-z0-9][a-z0-9-]{0,63})$/;
const LANGS = ['en', 'vi'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Creates one notification. `db` may be a transaction client. */
export const notify = (userId, kind, data, db = pool) =>
  db.query('insert into notifications (user_id, kind, data) values ($1, $2, $3)', [userId, kind, JSON.stringify(data)]);

// ---------------------------------------------------------------- notifications
export const notifications = new Hono();
notifications.use('*', requireUser);

// Latest notifications (max 50) + unread count.
notifications.get('/', async (c) => {
  const uid = c.get('user').id;
  const limit = Math.min(Math.max(parseInt(c.req.query('limit'), 10) || 20, 1), 50);
  const [{ rows }, { rows: [count] }] = await Promise.all([
    pool.query(
      `select id, kind, data, read_at is not null as read, created_at
       from notifications where user_id = $1 order by created_at desc limit $2`,
      [uid, limit],
    ),
    pool.query('select count(*)::int as n from notifications where user_id = $1 and read_at is null', [uid]),
  ]);
  return c.json({ notifications: rows, unread: count.n });
});

// Mark as read: { ids: [...] } or {} for all.
notifications.post('/read', async (c) => {
  const uid = c.get('user').id;
  const b = (await readJson(c)) || {};
  if (Array.isArray(b.ids)) {
    const ids = b.ids.filter((id) => typeof id === 'string' && UUID_RE.test(id)).slice(0, 100);
    if (ids.length) {
      await pool.query('update notifications set read_at = now() where user_id = $1 and id = any($2::uuid[]) and read_at is null', [uid, ids]);
    }
  } else {
    await pool.query('update notifications set read_at = now() where user_id = $1 and read_at is null', [uid]);
  }
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- follows
const sign = (userId, topic) => createHmac('sha256', SECRET).update(`unsub|${userId}|${topic}`).digest('base64url');
export const unsubscribeUrl = (userId, topic) =>
  `${API_URL}/api/follows/unsubscribe?u=${encodeURIComponent(userId)}&t=${encodeURIComponent(topic)}&s=${sign(userId, topic)}`;

export const follows = new Hono();

// One-click unsubscribe from an email link (no session needed). Keeps the in-app follow, stops emails.
const unsubscribe = async (c) => {
  const u = c.req.query('u') || '';
  const t = c.req.query('t') || '';
  const s = c.req.query('s') || '';
  const expected = Buffer.from(sign(u, t));
  const given = Buffer.from(s);
  const ok = USER_ID_RE.test(u) && TOPIC_RE.test(t) && given.length === expected.length && timingSafeEqual(given, expected);
  if (ok) await pool.query('update follows set email = false where user_id = $1 and topic = $2', [u, t]);
  return c.html(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Goriant</title>
<body style="font-family:system-ui;background:#0f172a;color:#fff;display:grid;place-items:center;min-height:90vh;text-align:center">
<div><h1>${ok ? 'Unsubscribed ✓ / Đã hủy đăng ký' : 'Invalid link / Link không hợp lệ'}</h1>
<p><a style="color:#ff80ab" href="${SITE_URL}">goriant.com</a></p></div>`,
    ok ? 200 : 400,
  );
};
follows.get('/unsubscribe', unsubscribe);
follows.post('/unsubscribe', unsubscribe); // RFC 8058 List-Unsubscribe-Post

follows.get('/', requireUser, async (c) => {
  const { rows } = await pool.query('select topic, email, lang from follows where user_id = $1 order by created_at', [c.get('user').id]);
  // Wallet accounts only have a placeholder address, so email is never available to them.
  return c.json({ follows: rows, email_available: emailEnabled() && hasRealEmail(c.get('user').email) });
});

// Follow a topic: "all" (every devlog) or "game:<slug>". Body: { email?: boolean, lang?: "en" | "vi" }
follows.put('/:topic', requireUser, async (c) => {
  const topic = c.req.param('topic');
  if (!TOPIC_RE.test(topic)) return c.json({ error: 'invalid topic' }, 400);
  const b = (await readJson(c)) || {};
  const email = b.email !== false && hasRealEmail(c.get('user').email);
  const lang = LANGS.includes(b.lang) ? b.lang : 'vi';
  const { rows: [n] } = await pool.query('select count(*)::int as n from follows where user_id = $1', [c.get('user').id]);
  if (n.n >= 100) return c.json({ error: 'too many follows' }, 429);
  await pool.query(
    `insert into follows (user_id, topic, email, lang) values ($1, $2, $3, $4)
     on conflict (user_id, topic) do update set email = excluded.email, lang = excluded.lang`,
    [c.get('user').id, topic, email, lang],
  );
  return c.json({ topic, email, lang });
});

follows.delete('/:topic', requireUser, async (c) => {
  const topic = c.req.param('topic');
  if (!TOPIC_RE.test(topic)) return c.json({ error: 'invalid topic' }, 400);
  await pool.query('delete from follows where user_id = $1 and topic = $2', [c.get('user').id, topic]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- email (Resend)
export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

/** Adds UTM tags so GA4 shows devlog-email traffic. */
const withUtm = (url) => `${url}${url.includes('?') ? '&' : '?'}utm_source=newsletter&utm_medium=email&utm_campaign=devlog`;

const devlogEmail = (post, lang, unsub) => {
  const vi = lang === 'vi';
  post = { ...post, url: withUtm(post.url) };
  const html = `<!doctype html><html><body style="margin:0;background:#0f172a;font-family:system-ui,sans-serif;color:#e2e8f0">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="color:#ff80ab;font-size:14px;margin:0">🎮 Goriant devlog</p>
  <h1 style="color:#fff;font-size:24px;line-height:1.3">${esc(post.title)}</h1>
  ${post.description ? `<p style="color:#cbd5e1">${esc(post.description)}</p>` : ''}
  <p style="margin:28px 0"><a href="${esc(post.url)}" style="background:#a600f4;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${vi ? 'Đọc devlog →' : 'Read the devlog →'}</a></p>
  <p style="color:#64748b;font-size:12px;margin-top:40px">${vi ? 'Bạn nhận email này vì đã theo dõi devlog trên goriant.com.' : 'You get this email because you follow devlogs on goriant.com.'}
  <a href="${esc(unsub)}" style="color:#94a3b8">${vi ? 'Hủy đăng ký' : 'Unsubscribe'}</a></p>
</div></body></html>`;
  const text = `${post.title}\n\n${post.description ? post.description + '\n\n' : ''}${post.url}\n\n${vi ? 'Hủy đăng ký' : 'Unsubscribe'}: ${unsub}`;
  return { subject: `${vi ? 'Devlog mới' : 'New devlog'}: ${post.title}`, html, text };
};

/**
 * Sends via Resend's batch API (100 per call). Each message may carry a `userId` (not sent);
 * `onSent(userIds)` runs after every accepted batch. Returns the number accepted.
 */
export async function sendEmails(messages, onSent = async () => {}) {
  if (!emailEnabled() || !messages.length) return 0;
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    const batch = chunk.map(({ userId, ...m }) => ({ from: env.EMAIL_FROM, ...m }));
    const res = await fetch('https://api.resend.com/emails/batch', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    if (res.ok) {
      sent += batch.length;
      await onSent(chunk.map((m) => m.userId).filter(Boolean));
    } else {
      console.error('resend batch failed', res.status, await res.text().catch(() => ''));
    }
  }
  return sent;
}

/**
 * Emails a devlog announcement to followers who got its in-app notification, still have email on
 * for a matching topic and were not emailed for it yet (devlog_emails). Safe to call again: that is
 * how an admin resends after a failed or partial send. Returns { emailed } (sent by this call),
 * or { busy: true } if another send for the same slug is running.
 */
export async function sendDevlogEmails(slug) {
  if (!emailEnabled()) return { emailed: 0 };
  const lock = await pool.connect();
  try {
    const { rows: [l] } = await lock.query("select pg_try_advisory_lock(hashtext('devlog-email:' || $1)) as ok", [slug]);
    if (!l.ok) return { busy: true };
    try {
      const { rows: [ann] } = await pool.query('select game, posts from devlog_announcements where slug = $1', [slug]);
      if (!ann) return { emailed: 0 };
      const { game, posts } = ann;
      const topics = game ? ['all', `game:${game}`] : ['all'];
      const { rows: recipients } = await pool.query(
        `select f.user_id, min(f.lang) as lang, u.email as address, bool_or(f.topic <> 'all') as via_game
         from follows f join "user" u on u.id = f.user_id
         where f.topic = any($1) and f.email and u.email is not null
           and lower(u.email) not like ('%@' || $3::text)   -- wallet accounts: placeholder address, no mailbox
           and exists (select 1 from notifications n
                       where n.user_id = f.user_id and n.kind = 'devlog' and n.data->>'slug' = $2)
           and not exists (select 1 from devlog_emails e where e.slug = $2 and e.user_id = f.user_id)
         group by f.user_id, u.email`,
        [topics, slug, WALLET_EMAIL_DOMAIN],
      );
      const messages = recipients.map((r) => {
        const lang = posts[r.lang] ? r.lang : Object.keys(posts)[0];
        // The unsubscribe link turns off emails for the follow that matched (game-specific first).
        const topic = r.via_game ? `game:${game}` : 'all';
        const unsub = unsubscribeUrl(r.user_id, topic);
        return {
          userId: r.user_id,
          to: [r.address],
          ...devlogEmail(posts[lang], lang, unsub),
          headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        };
      });
      const emailed = await sendEmails(messages, async (userIds) => {
        await pool.query(
          'insert into devlog_emails (slug, user_id) select $1, unnest($2::text[]) on conflict do nothing',
          [slug, userIds],
        );
      });
      if (emailed) {
        await pool.query(
          'update devlog_announcements set emailed = (select count(*) from devlog_emails where slug = $1) where slug = $1',
          [slug],
        );
      }
      // B4.3 Email-only subscribers (no account) get the same email; tracked in subscriber_devlog_emails.
      const subscribers = await sendDevlogToSubscribers(slug, (lang, unsub) => {
        const l = posts[lang] ? lang : Object.keys(posts)[0];
        return devlogEmail(posts[l], l, unsub);
      });
      return { emailed: emailed + subscribers, subscribers };
    } finally {
      await lock.query("select pg_advisory_unlock(hashtext('devlog-email:' || $1))", [slug]);
    }
  } finally {
    lock.release();
  }
}

// ---------------------------------------------------------------- devlog announcements
// POST /api/admin/devlogs/announce   (Authorization: Bearer $ANNOUNCE_TOKEN, or an admin session)
// Body: { slug, game?, posts: { en?: { title, url, description? }, vi?: {...} } }
// Idempotent per slug: notifies followers of "all" and "game:<game>" once.
export const announcements = new Hono();

const tokenOk = (c) => {
  const token = env.ANNOUNCE_TOKEN;
  const header = c.req.header('authorization') || '';
  if (!token || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
};

const cleanPost = (p) => {
  if (!p || typeof p !== 'object') return null;
  const title = typeof p.title === 'string' ? p.title.trim().slice(0, 200) : '';
  const url = typeof p.url === 'string' ? p.url : '';
  if (!title || !url.startsWith(`${SITE_URL}/`) || url.length > 500) return null;
  const description = typeof p.description === 'string' ? p.description.trim().slice(0, 500) : undefined;
  return { title, url, ...(description ? { description } : {}) };
};

announcements.post('/announce', async (c) => {
  // Token (CI script) or admin session (admin page); only the latter is written to the audit log.
  const viaToken = tokenOk(c);
  const user = viaToken ? null : (await sessionOf(c))?.user;
  if (!viaToken && !isAdmin(user)) return c.json({ error: 'unauthorized' }, 401);
  if (user) c.set('user', user);
  const b = await readJson(c);
  const slug = b?.slug;
  if (typeof slug !== 'string' || !/^[A-Za-z0-9_-]{1,200}$/.test(slug)) return c.json({ error: 'invalid slug' }, 400);
  const game = b.game == null ? null : b.game;
  if (game !== null && !SLUG_RE.test(game)) return c.json({ error: 'invalid game' }, 400);
  const posts = {};
  for (const l of LANGS) {
    const p = cleanPost(b.posts?.[l]);
    if (p) posts[l] = p;
  }
  if (!Object.keys(posts).length) return c.json({ error: 'posts.en or posts.vi with title + goriant.com url required' }, 400);

  const client = await pool.connect();
  let recipients;
  try {
    await client.query('begin');
    const { rows: inserted } = await client.query(
      `insert into devlog_announcements (slug, game, posts) values ($1, $2, $3) on conflict (slug) do nothing returning slug`,
      [slug, game, JSON.stringify(posts)],
    );
    if (!inserted.length) {
      await client.query('rollback');
      return c.json({ slug, skipped: true });
    }
    const topics = game ? ['all', `game:${game}`] : ['all'];
    // One row per follower; prefer email on if any of their matching follows has it.
    ({ rows: recipients } = await client.query(
      `select f.user_id, bool_or(f.email) as email, min(f.lang) as lang, u.email as address,
              bool_or(f.topic <> 'all' and f.email) as via_game
       from follows f join "user" u on u.id = f.user_id
       where f.topic = any($1) group by f.user_id, u.email`,
      [topics],
    ));
    const data = JSON.stringify({ slug, game, posts });
    await client.query(
      `insert into notifications (user_id, kind, data) select unnest($1::text[]), 'devlog', $2::jsonb`,
      [recipients.map((r) => r.user_id), data],
    );
    await client.query('update devlog_announcements set recipients = $2 where slug = $1', [slug, recipients.length]);
    await client.query('commit');
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }

  // Emails go out after commit; a failure here never re-notifies in-app (admin can resend).
  const { emailed = 0 } = await sendDevlogEmails(slug);
  if (user) await logAdmin(c, 'devlog.announce', slug, { game, recipients: recipients.length, emailed });
  return c.json({ slug, recipients: recipients.length, emailed });
});
