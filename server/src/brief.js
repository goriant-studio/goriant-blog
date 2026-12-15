// Daily marketing brief (Growth Engine M1.1): aggregate numbers only, no emails, user ids or player names.
// GET /api/admin/brief   (Authorization: Bearer $BRIEF_TOKEN, or an admin session)
// Read by scripts/marketing-brief.mjs (cron 07:00 Vietnam time), which adds the blog cadence and sends it.
// POST /api/admin/brief/email  { subject, markdown }   (same auth): emails the rendered brief to the owner,
// BRIEF_EMAIL_TO (comma list) or else COMMENT_ADMIN_EMAILS. The caller never chooses the recipient.
//
// Windows are whole days ending yesterday (the cron runs just after midnight UTC), each compared with the
// window right before it: 1 = yesterday vs the day before, 7 = last 7 days vs the 7 before, 28 likewise.
import { Hono } from 'hono';
import { timingSafeEqual } from 'node:crypto';
import { pool } from './db.js';
import { ADMIN_EMAILS, isAdmin, sessionOf } from './util.js';
import { emailEnabled, esc, sendEmails } from './notify.js';

const env = process.env;
const WINDOWS = [1, 7, 28];
const TOP = 10;
const BLOG_DAYS = 60; // M2.5: blog landings per post, this many days vs the same before

const tokenOk = (c) => {
  const token = env.BRIEF_TOKEN;
  const header = c.req.header('authorization') || '';
  if (!token || !header.startsWith('Bearer ')) return false;
  const a = Buffer.from(header.slice(7));
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
};

/** `col` (a date) in the window of $1 whole days ending yesterday, or in the window before it. */
const CUR = (col) => `${col} >= current_date - $1::int and ${col} < current_date`;
const PREV = (col) => `${col} >= current_date - 2 * $1::int and ${col} < current_date - $1::int`;

const windowTotals = (n) =>
  Promise.all([
    pool.query(
      `select count(*) filter (where ${CUR('day')})::int as visits,
              count(distinct visitor) filter (where ${CUR('day')})::int as visitors,
              count(*) filter (where ${PREV('day')})::int as prev_visits,
              count(distinct visitor) filter (where ${PREV('day')})::int as prev_visitors
       from site_visits where day >= current_date - 2 * $1::int and day < current_date`,
      [n],
    ),
    pool.query(
      `select count(*) filter (where ${CUR('day')})::int as plays,
              count(distinct visitor) filter (where ${CUR('day')})::int as players,
              count(*) filter (where ${PREV('day')})::int as prev_plays,
              count(distinct visitor) filter (where ${PREV('day')})::int as prev_players
       from game_plays where day >= current_date - 2 * $1::int and day < current_date`,
      [n],
    ),
    pool.query(
      `select count(*) filter (where ${CUR('"createdAt"::date')})::int as signups,
              count(*) filter (where ${PREV('"createdAt"::date')})::int as prev_signups
       from "user" where "createdAt" >= current_date - 2 * $1::int and "createdAt" < current_date`,
      [n],
    ),
    pool.query(
      `select count(*) filter (where ${CUR('confirmed_at::date')})::int as subscribers,
              count(*) filter (where ${PREV('confirmed_at::date')})::int as prev_subscribers
       from email_subscribers
       where status = 'active' and confirmed_at >= current_date - 2 * $1::int and confirmed_at < current_date`,
      [n],
    ),
  ]).then((rs) => ({ days: n, ...Object.assign({}, ...rs.map((r) => r.rows[0])) }));

/** Top `cols` by visits in the last 7 days, with the 7 days before. */
const top7 = (cols, extra = '') =>
  pool.query(
    `select ${cols},
            count(*) filter (where ${CUR('day')})::int as visits,
            count(*) filter (where ${PREV('day')})::int as prev_visits
     from site_visits where day >= current_date - 2 * $1::int and day < current_date ${extra}
     group by ${cols} order by visits desc, prev_visits desc limit ${TOP}`,
    [7],
  );

export async function buildBrief() {
  const [windows, sources, landings, campaigns, channels, games, outreach, nudges, lifecycle, push, totals, posts, blogTraffic] =
    await Promise.all([
      Promise.all(WINDOWS.map(windowTotals)),
      top7('source, medium'),
      top7('landing'),
      top7('source, campaign', 'and campaign is not null'),
      // M3.5: per source, 28 days: visitors and how many of them played a game that day or the next
      // (site_visits and game_plays share the same salted visitor hash).
      pool.query(
        `select v.source, count(distinct v.visitor)::int as visitors,
                count(distinct v.visitor) filter (where exists (
                  select 1 from game_plays p where p.visitor = v.visitor and p.day between v.day and v.day + 1
                ))::int as players
         from site_visits v where ${CUR('v.day')}
         group by v.source order by visitors desc limit ${TOP}`,
        [28],
      ),
      pool.query(
        `select game_id, count(*) filter (where ${CUR('day')})::int as plays,
                count(*) filter (where ${PREV('day')})::int as prev_plays
         from game_plays where day >= current_date - 2 * $1::int and day < current_date
         group by game_id order by plays desc, prev_plays desc limit ${TOP}`,
        [7],
      ),
      pool.query(
        `select campaign,
                count(*) filter (where status = 'sent')::int as sent,
                count(*) filter (where status = 'holdout')::int as holdout,
                count(*) filter (where status = 'failed')::int as failed
         from outreach_log where created_at >= current_date - 7 and created_at < current_date
         group by campaign order by sent desc, campaign`,
      ),
      pool.query(
        `select props->>'id' as id, split_part(name, '.', 2) as action, count(*)::int as n
         from events where name like 'nudge.%' and created_at >= current_date - 7 and created_at < current_date
         group by 1, 2 order by 1, 2`,
      ),
      pool.query('select lifecycle, count(*)::int as n from user_traits group by lifecycle order by n desc'),
      pool.query('select count(distinct user_id)::int as players, count(*)::int as browsers from push_subscriptions'),
      pool.query(
        `select (select count(*)::int from "user") as users,
                (select count(*)::int from email_subscribers where status = 'active') as subscribers`,
      ),
      // M1.5: blog post → players (distinct visitors who played after reading it) and new accounts, 28 days.
      pool.query(
        `select props->>'source_post' as post,
                count(distinct visitor) filter (where name = 'play.from_post')::int as players,
                count(*) filter (where name = 'play.from_post' and props->>'place' = 'post_embed')::int as embed_plays,
                count(*) filter (where name = 'play.from_post')::int as plays,
                count(distinct user_id) filter (where name = 'signup.from_post')::int as signups
         from events
         where name in ('play.from_post', 'signup.from_post') and ${CUR('created_at::date')}
         group by 1 order by players desc, signups desc, post limit ${TOP}`,
        [28],
      ),
      // M2.5: visits that started on a blog post (both languages together), BLOG_DAYS vs the BLOG_DAYS before.
      pool.query(
        `select split_part(landing, '/', 4) as slug,
                count(*) filter (where ${CUR('day')})::int as visits,
                count(*) filter (where ${PREV('day')})::int as prev_visits
         from site_visits
         where landing ~ '^/(en|vi)/blog/[a-z0-9-]+/?$' and day >= current_date - 2 * $1::int and day < current_date
         group by 1 order by visits desc, prev_visits desc limit 500`,
        [BLOG_DAYS],
      ),
    ]);
  const nudgesOut = {};
  for (const r of nudges.rows) (nudgesOut[r.id] ??= {})[r.action] = r.n;
  const day = await pool.query("select to_char(current_date - 1, 'YYYY-MM-DD') as d");
  return {
    generated_at: new Date().toISOString(),
    day: day.rows[0].d,
    windows,
    totals: totals.rows[0],
    sources: sources.rows,
    landings: landings.rows,
    campaigns: campaigns.rows,
    channels: channels.rows,
    games: games.rows,
    outreach: outreach.rows,
    nudges: nudgesOut,
    lifecycle: lifecycle.rows,
    push: push.rows[0],
    posts: posts.rows,
    blog_traffic: { days: BLOG_DAYS, posts: blogTraffic.rows },
  };
}

export const brief = new Hono();

// Bearer BRIEF_TOKEN or an admin session; returns a response to send back, or null when allowed.
const denied = async (c) => {
  if (tokenOk(c)) return null;
  const user = (await sessionOf(c))?.user;
  if (!user) return c.json({ error: 'unauthorized' }, 401);
  if (!isAdmin(user)) return c.json({ error: 'forbidden' }, 403);
  return null;
};

brief.get('/', async (c) => {
  const no = await denied(c);
  if (no) return no;
  c.header('Cache-Control', 'no-store');
  return c.json(await buildBrief());
});

// ---- email delivery
const MAX_MARKDOWN = 60_000;
const briefRecipients = () => {
  const list = (env.BRIEF_EMAIL_TO || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  return list.length ? list : [...ADMIN_EMAILS];
};

// The brief's small Markdown subset (# / ## headings, "- " and "  - " bullets, **bold**, `code`, \-escapes) → HTML.
export function briefHtml(markdown) {
  const inline = (s) =>
    esc(s.replace(/\\([\\`*_~|])/g, '$1'))
      .replace(/`([^`]+)`/g, '<code style="background:#f2f2f2;padding:0 3px;border-radius:3px">$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  const out = [];
  let list = 0; // open <ul> depth
  const close = (to) => {
    while (list > to) {
      out.push('</ul>');
      list--;
    }
  };
  for (const line of markdown.split('\n')) {
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^(\s*)- (.*)$/.exec(line);
    if (h) {
      close(0);
      const size = h[1].length === 1 ? 20 : 16;
      out.push(`<h${h[1].length} style="font-size:${size}px;margin:18px 0 6px">${inline(h[2])}</h${h[1].length}>`);
    } else if (li) {
      const depth = li[1].length >= 2 ? 2 : 1;
      close(depth);
      while (list < depth) {
        out.push('<ul style="margin:4px 0;padding-left:20px">');
        list++;
      }
      out.push(`<li>${inline(li[2])}</li>`);
    } else if (line.trim()) {
      close(0);
      out.push(`<p style="margin:6px 0">${inline(line)}</p>`);
    } else close(0);
  }
  close(0);
  return `<div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;font-size:14px;line-height:1.5;color:#1a1a1a;max-width:680px">${out.join('\n')}</div>`;
}

brief.post('/email', async (c) => {
  const no = await denied(c);
  if (no) return no;
  const body = await c.req.json().catch(() => null);
  const markdown = typeof body?.markdown === 'string' ? body.markdown : '';
  const subject = typeof body?.subject === 'string' ? body.subject.replace(/[\r\n]+/g, ' ').trim().slice(0, 150) : '';
  if (!markdown.trim() || !subject) return c.json({ error: 'subject and markdown are required' }, 400);
  if (markdown.length > MAX_MARKDOWN) return c.json({ error: `markdown is longer than ${MAX_MARKDOWN} characters` }, 413);
  const to = briefRecipients();
  if (!emailEnabled() || !to.length) return c.json({ error: 'email is not configured' }, 503);
  const sent = await sendEmails([{ to, subject, html: briefHtml(markdown), text: markdown }]);
  if (!sent) return c.json({ error: 'email provider rejected the message' }, 502);
  return c.json({ emailed: to.length });
});
