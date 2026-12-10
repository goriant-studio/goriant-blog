// Monthly email digest (T3.3), sent by an admin to followers of "all" with email on.
// Content of month M: devlogs announced in M, season champions of M, supporters who joined in M,
// plus an optional intro written by the admin. Each player gets a month's digest at most once
// (digest_emails), so sending again only reaches followers who were missed.
import { Hono } from 'hono';
import { WALLET_EMAIL_DOMAIN } from './auth.js';
import { pool } from './db.js';
import { emailEnabled, esc, sendEmails, unsubscribeUrl } from './notify.js';
import { closeSeason, previousSeason, seasonOf, SEASON_RE } from './seasons.js';
import { ACTIVE_SUPPORTER } from './monetization.js';
import { logAdmin, readJson, requireAdmin } from './util.js';
import { digestSubscriberCount, sendDigestToSubscribers } from './subscribers.js';

const SITE_URL = 'https://goriant.com';
const UTM = 'utm_source=newsletter&utm_medium=email&utm_campaign=digest';
const withUtm = (url) => `${url}${url.includes('?') ? '&' : '?'}${UTM}`;
const GAME_NAMES = { Snake3D: 'Snake 3D', JuiceFruite: 'Juice Fruit', Maze: 'Maze Escape', NeonSurvivor: 'Neon Survivor' };

/** Collects the digest content of a finished month. Closes that month's season first. */
export async function digestContent(month) {
  const { champions } = await closeSeason(month);
  const [{ rows: posts }, { rows: supporters }] = await Promise.all([
    pool.query(
      `select slug, posts from devlog_announcements
       where to_char(created_at at time zone 'UTC', 'YYYY-MM') = $1 order by created_at`,
      [month],
    ),
    pool.query(
      `select u.name from supporters s join "user" u on u.id = s.user_id
       where to_char(s.since at time zone 'UTC', 'YYYY-MM') = $1 and ${ACTIVE_SUPPORTER} order by s.since`,
      [month],
    ),
  ]);
  return {
    month,
    posts: posts.map((p) => ({ slug: p.slug, ...p.posts })),
    champions,
    supporters: supporters.map((s) => s.name || 'Player'),
  };
}

const monthName = (month, lang) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Renders one language. `intro` is plain text from the admin (escaped, blank lines → paragraphs). */
export function digestEmail(content, lang, intro, unsub) {
  const vi = lang === 'vi';
  const T = vi
    ? { title: `Bản tin Goriant · ${monthName(content.month, 'vi')}`, posts: '📓 Devlog mới', champs: '👑 Nhà vô địch mùa', supp: '💛 Cảm ơn supporter mới', play: 'Chơi game trên goriant.com →', support: 'Ủng hộ Goriant', why: 'Bạn nhận email này vì đã theo dõi devlog trên goriant.com.', unsub: 'Hủy đăng ký', pts: 'điểm', of: 'người chơi' }
    : { title: `Goriant digest · ${monthName(content.month, 'en')}`, posts: '📓 New devlogs', champs: '👑 Season champions', supp: '💛 Thank you, new supporters', play: 'Play on goriant.com →', support: 'Support Goriant', why: 'You get this email because you follow devlogs on goriant.com.', unsub: 'Unsubscribe', pts: 'pts', of: 'players' };

  const h2 = (t) => `<h2 style="color:#fff;font-size:18px;margin:32px 0 12px">${t}</h2>`;
  const introHtml = intro
    ? intro.split(/\n{2,}/).map((p) => `<p style="color:#cbd5e1;line-height:1.6">${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
    : '';
  const postItems = content.posts
    .map((p) => p[lang] ?? p.vi ?? p.en)
    .filter(Boolean)
    .map((p) => `<li style="margin:8px 0"><a href="${esc(withUtm(p.url))}" style="color:#ff80ab">${esc(p.title)}</a></li>`)
    .join('');
  const champItems = content.champions
    .map((ch) => `<li style="margin:6px 0">${esc(GAME_NAMES[ch.game_id] ?? ch.slug ?? ch.game_id)}: <b style="color:#fbbf24">${esc(ch.name)}</b> · ${ch.score.toLocaleString(vi ? 'vi-VN' : 'en-US')} ${T.pts} (${ch.players} ${T.of})</li>`)
    .join('');
  const html = `<!doctype html><html><body style="margin:0;background:#0f172a;font-family:system-ui,sans-serif;color:#e2e8f0">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="color:#ff80ab;font-size:14px;margin:0">🎮 Goriant</p>
  <h1 style="color:#fff;font-size:24px;line-height:1.3">${esc(T.title)}</h1>
  ${introHtml}
  ${postItems ? h2(T.posts) + `<ul style="padding-left:20px">${postItems}</ul>` : ''}
  ${champItems ? h2(T.champs) + `<ul style="padding-left:20px;color:#cbd5e1">${champItems}</ul>` : ''}
  ${content.supporters.length ? h2(T.supp) + `<p style="color:#cbd5e1">${content.supporters.map(esc).join(', ')}</p>` : ''}
  <p style="margin:32px 0 8px"><a href="${esc(withUtm(`${SITE_URL}/${lang}/games/`))}" style="background:#a600f4;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${T.play}</a></p>
  <p style="margin:16px 0"><a href="${esc(withUtm(`${SITE_URL}/${lang}/support/`))}" style="color:#fbbf24">${T.support}</a></p>
  <p style="color:#64748b;font-size:12px;margin-top:40px">${T.why} <a href="${esc(unsub)}" style="color:#94a3b8">${T.unsub}</a></p>
</div></body></html>`;

  const lines = [T.title, '', intro ?? ''];
  if (postItems) lines.push(T.posts, ...content.posts.map((p) => p[lang] ?? p.vi ?? p.en).filter(Boolean).map((p) => `- ${p.title}: ${withUtm(p.url)}`), '');
  if (champItems) lines.push(T.champs, ...content.champions.map((ch) => `- ${GAME_NAMES[ch.game_id] ?? ch.game_id}: ${ch.name} (${ch.score})`), '');
  if (content.supporters.length) lines.push(T.supp, content.supporters.join(', '), '');
  lines.push(`${T.play} ${withUtm(`${SITE_URL}/${lang}/games/`)}`, '', `${T.unsub}: ${unsub}`);
  return { subject: T.title, html, text: lines.join('\n') };
}

const recipientsSql = `
  select f.user_id, f.lang, u.email as address
  from follows f join "user" u on u.id = f.user_id
  where f.topic = 'all' and f.email and u.email is not null
    and lower(u.email) not like ('%@' || $2::text)
    and not exists (select 1 from digest_emails d where d.month = $1 and d.user_id = f.user_id)`;

// ---------------------------------------------------------------- admin: /api/admin/digest
export const adminDigest = new Hono();
adminDigest.use('*', requireAdmin);

/** Body { month?: "YYYY-MM" (default: last month, must be finished), intro?: { en?, vi? } } */
const parseBody = async (c) => {
  const b = (await readJson(c)) ?? {};
  const month = b.month == null || b.month === '' ? previousSeason() : String(b.month);
  if (!SEASON_RE.test(month) || month >= seasonOf()) return { error: 'month must be a finished month (YYYY-MM)' };
  const intro = {};
  for (const l of ['en', 'vi']) {
    const t = typeof b.intro?.[l] === 'string' ? b.intro[l].trim() : '';
    if (t.length > 2000) return { error: 'intro must be at most 2000 characters' };
    if (t) intro[l] = t;
  }
  return { month, intro };
};

// Preview: content, rendered HTML per language and how many followers would get it.
adminDigest.post('/preview', async (c) => {
  const { month, intro, error } = await parseBody(c);
  if (error) return c.json({ error }, 400);
  const content = await digestContent(month);
  const [{ rows: [n] }, { rows: [sent] }, subscribers] = await Promise.all([
    pool.query(`select count(*)::int as n from (${recipientsSql}) r`, [month, WALLET_EMAIL_DOMAIN]),
    pool.query('select coalesce((select sent from digests where month = $1), 0) as sent', [month]),
    digestSubscriberCount(month),
  ]);
  const sample = `${SITE_URL}/#unsubscribe-preview`;
  return c.json({
    ...content,
    recipients: n.n + subscribers,
    subscribers,
    already_sent: sent.sent,
    email_enabled: emailEnabled(),
    html: { en: digestEmail(content, 'en', intro.en, sample).html, vi: digestEmail(content, 'vi', intro.vi, sample).html },
  });
});

// Send to every "all" follower with email on who has not got this month's digest yet. Logged as digest.send.
adminDigest.post('/send', async (c) => {
  const { month, intro, error } = await parseBody(c);
  if (error) return c.json({ error }, 400);
  if (!emailEnabled()) return c.json({ error: 'email is not configured on the server' }, 503);

  const lock = await pool.connect();
  try {
    const { rows: [l] } = await lock.query("select pg_try_advisory_lock(hashtext('digest:' || $1)) as ok", [month]);
    if (!l.ok) return c.json({ error: 'a send for this month is already running' }, 409);
    try {
      const content = await digestContent(month);
      await pool.query('insert into digests (month) values ($1) on conflict do nothing', [month]);
      const { rows } = await pool.query(recipientsSql, [month, WALLET_EMAIL_DOMAIN]);
      const messages = rows.map((r) => {
        const unsub = unsubscribeUrl(r.user_id, 'all');
        return {
          userId: r.user_id,
          to: [r.address],
          ...digestEmail(content, r.lang, intro[r.lang], unsub),
          headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        };
      });
      const emailed = await sendEmails(messages, async (userIds) => {
        await pool.query('insert into digest_emails (month, user_id) select $1, unnest($2::text[]) on conflict do nothing', [month, userIds]);
      });
      await pool.query('update digests set sent = (select count(*) from digest_emails where month = $1) where month = $1', [month]);
      // B4.3 Email-only subscribers (tracked in subscriber_digest_emails, not counted in digests.sent).
      const subscribers = await sendDigestToSubscribers(month, (lang, unsub) => digestEmail(content, lang, intro[lang], unsub));
      await logAdmin(c, 'digest.send', month, { emailed, recipients: rows.length, subscribers });
      return c.json({ month, emailed: emailed + subscribers, recipients: rows.length, subscribers });
    } finally {
      await lock.query("select pg_advisory_unlock(hashtext('digest:' || $1))", [month]);
    }
  } finally {
    lock.release();
  }
});

// Closed seasons with their champions, newest first.
adminDigest.get('/seasons', async (c) => {
  const { rows } = await pool.query('select season, champions, closed_at from seasons_closed order by season desc limit 24');
  return c.json({ seasons: rows });
});
