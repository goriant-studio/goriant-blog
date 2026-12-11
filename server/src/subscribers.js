// B4.3 Email-only devlog subscribers (no account needed), with double opt-in.
//   POST /api/subscribe { email, lang?, website? }  → confirmation email (website = honeypot, must be empty)
//   GET  /api/subscribe/confirm?i=&s=              → page with a "Confirm" button (POSTs to the same URL)
//   POST /api/subscribe/confirm?i=&s=              → status 'active'
//   GET/POST /api/subscribe/unsubscribe?i=&s=      → status 'unsubscribed' (link in every email, RFC 8058)
// Active subscribers get every devlog email (like an account following "all") and the monthly digest.
// An address that also belongs to an account following "all" with email on is skipped, so nobody gets two copies.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { pool } from './db.js';
import { emailEnabled, esc, sendEmails } from './notify.js';
import { clientIp, readJson } from './util.js';

const env = process.env;
const SECRET = env.BETTER_AUTH_SECRET || '';
const API_URL = (env.BETTER_AUTH_URL || 'https://api.goriant.com').replace(/\/$/, '');
const SITE_URL = 'https://goriant.com';
const EMAIL_RE = /^[^\s@<>()[\]\\,;:"]{1,64}@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESEND_CONFIRM_AFTER_MS = 10 * 60 * 1000;

// ---------------------------------------------------------------- signed links
const sign = (purpose, id) => createHmac('sha256', SECRET).update(`sub|${purpose}|${id}`).digest('base64url');
const verify = (purpose, id, s) => {
  if (!UUID_RE.test(id || '')) return false;
  const a = Buffer.from(sign(purpose, id));
  const b = Buffer.from(String(s || ''));
  return a.length === b.length && timingSafeEqual(a, b);
};
export const subscriberUnsubUrl = (id) => `${API_URL}/api/subscribe/unsubscribe?i=${id}&s=${sign('unsub', id)}`;
const confirmUrl = (id) => `${API_URL}/api/subscribe/confirm?i=${id}&s=${sign('confirm', id)}`;

// ---------------------------------------------------------------- rate limit (per IP hash, in memory)
const hits = new Map();
const LIMIT = 5;
const WINDOW_MS = 60 * 60 * 1000;
const ipKey = (c) => createHash('sha256').update(`${SECRET}|${clientIp(c)}`).digest('base64url').slice(0, 16);
const limited = (key) => {
  const now = Date.now();
  const list = (hits.get(key) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= LIMIT) return true;
  list.push(now);
  hits.set(key, list);
  if (hits.size > 10000) hits.clear();
  return false;
};

// ---------------------------------------------------------------- pages + emails
const page = (title, body, status = 200) =>
  new Response(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Goriant</title>
<body style="font-family:system-ui;background:#0f172a;color:#fff;display:grid;place-items:center;min-height:90vh;text-align:center;padding:1rem">
<div><h1>${title}</h1>${body}<p><a style="color:#ff80ab" href="${SITE_URL}">goriant.com</a></p></div>`,
    { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  );

const confirmEmail = (id, lang) => {
  const vi = lang === 'vi';
  const url = confirmUrl(id);
  const T = vi
    ? { subject: 'Xác nhận nhận devlog Goriant', h: 'Xác nhận email của bạn', p: 'Bấm nút bên dưới để bắt đầu nhận devlog mới và bản tin tháng của Goriant.', btn: 'Xác nhận đăng ký', ignore: 'Không phải bạn đăng ký? Cứ bỏ qua email này, bạn sẽ không nhận gì thêm.' }
    : { subject: 'Confirm your Goriant devlog subscription', h: 'Confirm your email', p: 'Click the button below to start getting new Goriant devlogs and the monthly digest.', btn: 'Confirm subscription', ignore: "Didn't sign up? Just ignore this email; you won't get anything else." };
  return {
    subject: T.subject,
    html: `<!doctype html><html><body style="margin:0;background:#0f172a;font-family:system-ui,sans-serif;color:#e2e8f0">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="color:#ff80ab;font-size:14px;margin:0">🎮 Goriant</p>
  <h1 style="color:#fff;font-size:24px">${T.h}</h1>
  <p style="color:#cbd5e1">${T.p}</p>
  <p style="margin:28px 0"><a href="${esc(url)}" style="background:#a600f4;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${T.btn}</a></p>
  <p style="color:#64748b;font-size:12px;margin-top:40px">${T.ignore}</p>
</div></body></html>`,
    text: `${T.h}\n\n${T.p}\n\n${url}\n\n${T.ignore}`,
  };
};

// ---------------------------------------------------------------- routes
export const subscribe = new Hono();

subscribe.post('/', async (c) => {
  if (!emailEnabled()) return c.json({ error: 'email is not configured' }, 503);
  const b = (await readJson(c)) || {};
  // Bots fill every field; people never see this one.
  if (typeof b.website === 'string' && b.website.trim()) return c.json({ ok: true });
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  if (email.length > 254 || !EMAIL_RE.test(email)) return c.json({ error: 'invalid email' }, 400);
  const lang = b.lang === 'en' ? 'en' : 'vi';
  if (limited(ipKey(c))) return c.json({ error: 'too many requests' }, 429);

  const { rows: [row] } = await pool.query(
    `insert into email_subscribers (email, lang) values ($1, $2)
     on conflict (email) do update set lang = excluded.lang,
       status = case when email_subscribers.status = 'active' then 'active' else 'pending' end
     returning id, status, confirm_sent_at`,
    [email, lang],
  );
  // Same answer whether or not the address was already subscribed (no address probing).
  const recent = row.confirm_sent_at && Date.now() - new Date(row.confirm_sent_at).getTime() < RESEND_CONFIRM_AFTER_MS;
  if (row.status === 'pending' && !recent) {
    const sent = await sendEmails([{ to: [email], ...confirmEmail(row.id, lang) }]);
    if (sent) await pool.query('update email_subscribers set confirm_sent_at = now() where id = $1', [row.id]);
  }
  return c.json({ ok: true });
});

// GET only shows a button: mail link scanners prefetch GET links and must not confirm on their own.
// The button POSTs to the same signed URL (links in already-sent emails keep working).
subscribe.get('/confirm', async (c) => {
  const id = c.req.query('i');
  const s = c.req.query('s');
  if (!verify('confirm', id, s)) return page('Invalid link / Link không hợp lệ', '', 400);
  const { rows: [r] } = await pool.query('select lang from email_subscribers where id = $1', [id]);
  if (!r) return page('Invalid link / Link không hợp lệ', '', 404);
  const vi = r.lang === 'vi';
  const action = esc(`${API_URL}/api/subscribe/confirm?i=${encodeURIComponent(id)}&s=${encodeURIComponent(s)}`);
  return page(
    vi ? 'Xác nhận đăng ký' : 'Confirm subscription',
    `<form method="post" action="${action}"><button type="submit" style="background:#a600f4;color:#fff;border:0;padding:12px 22px;border-radius:999px;font-weight:600;font-size:1rem;cursor:pointer">${vi ? 'Xác nhận đăng ký' : 'Confirm subscription'}</button></form>`,
  );
});

subscribe.post('/confirm', async (c) => {
  const id = c.req.query('i');
  if (!verify('confirm', id, c.req.query('s'))) return page('Invalid link / Link không hợp lệ', '', 400);
  const { rows: [r] } = await pool.query(
    `update email_subscribers set status = 'active', confirmed_at = coalesce(confirmed_at, now())
     where id = $1 returning lang`,
    [id],
  );
  if (!r) return page('Invalid link / Link không hợp lệ', '', 404);
  return r.lang === 'vi'
    ? page('Đã xác nhận ✓', `<p>Bạn sẽ nhận devlog mới của Goriant qua email. <a style="color:#ff80ab" href="${SITE_URL}/vi/blog/">Đọc devlog →</a></p>`)
    : page('Subscribed ✓', `<p>You'll get new Goriant devlogs by email. <a style="color:#ff80ab" href="${SITE_URL}/en/blog/">Read the devlog →</a></p>`);
});

const unsubscribe = async (c) => {
  const id = c.req.query('i');
  const ok = verify('unsub', id, c.req.query('s'));
  if (ok) await pool.query("update email_subscribers set status = 'unsubscribed', unsubscribed_at = now() where id = $1", [id]);
  return page(ok ? 'Unsubscribed ✓ / Đã hủy đăng ký' : 'Invalid link / Link không hợp lệ', '', ok ? 200 : 400);
};
subscribe.get('/unsubscribe', unsubscribe);
subscribe.post('/unsubscribe', unsubscribe);

// ---------------------------------------------------------------- sending (used by notify.js / digest.js)
/** Active subscribers not covered by an account that follows "all" with email on. `doneSql` excludes those already sent. */
const recipientsSql = (doneSql) => `
  select s.id, s.email, s.lang from email_subscribers s
  where s.status = 'active'
    and not exists (select 1 from follows f join "user" u on u.id = f.user_id
                    where f.topic = 'all' and f.email and lower(u.email) = s.email)
    and not exists (${doneSql})`;

const withHeaders = (msg, id) => {
  const unsub = subscriberUnsubUrl(id);
  return { ...msg, headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
};

/**
 * Emails one devlog to subscribers who did not get it yet. `render(lang, unsubUrl)` → { subject, html, text }.
 * Returns the number accepted by Resend.
 */
export async function sendDevlogToSubscribers(slug, render) {
  if (!emailEnabled()) return 0;
  const { rows } = await pool.query(
    recipientsSql('select 1 from subscriber_devlog_emails e where e.slug = $1 and e.subscriber_id = s.id'),
    [slug],
  );
  const messages = rows.map((r) => ({ userId: r.id, to: [r.email], ...withHeaders(render(r.lang, subscriberUnsubUrl(r.id)), r.id) }));
  return sendEmails(messages, async (ids) => {
    await pool.query(
      'insert into subscriber_devlog_emails (slug, subscriber_id) select $1, unnest($2::uuid[]) on conflict do nothing',
      [slug, ids],
    );
  });
}

/** Same for the monthly digest. */
export async function sendDigestToSubscribers(month, render) {
  if (!emailEnabled()) return 0;
  const { rows } = await pool.query(
    recipientsSql('select 1 from subscriber_digest_emails d where d.month = $1 and d.subscriber_id = s.id'),
    [month],
  );
  const messages = rows.map((r) => ({ userId: r.id, to: [r.email], ...withHeaders(render(r.lang, subscriberUnsubUrl(r.id)), r.id) }));
  return sendEmails(messages, async (ids) => {
    await pool.query(
      'insert into subscriber_digest_emails (month, subscriber_id) select $1, unnest($2::uuid[]) on conflict do nothing',
      [month, ids],
    );
  });
}

/** Number of subscribers the next digest of `month` would reach. */
export async function digestSubscriberCount(month) {
  const { rows: [r] } = await pool.query(
    `select count(*)::int as n from (${recipientsSql('select 1 from subscriber_digest_emails d where d.month = $1 and d.subscriber_id = s.id')}) x`,
    [month],
  );
  return r.n;
}
