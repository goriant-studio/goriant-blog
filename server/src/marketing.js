// Proactive marketing: reach the right player at the right moment instead of only broadcasting.
//
//   events ──► user_traits ──► campaigns (worker, every 5 min) ──► outreach_log ──► in-app / push / email
//                         └──► nudges (on-site, asked by the page)  ──► events nudge.*
//
// Guard rails (see `allowed`): one message per player per MARKETING_DAILY_HOURS across every campaign,
// at most MARKETING_EMAILS_PER_WEEK reminder emails, no email or push during quiet hours (22:00–08:00 Vietnam time),
// banned players never, a 10% holdout per campaign (logged, not sent) so the admin report shows real lift.
// Reminder emails go only to a real address the player verified or already gets devlog emails at, and stop
// with one click (marketing_prefs.reminder_emails).
//
// Event names: score.submit, score.beaten, nudge.shown, nudge.click, nudge.dismiss, nudge.holdout
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { WALLET_EMAIL_DOMAIN } from './auth.js';
import { visitorOf } from './community.js';
import { pool } from './db.js';
import { emailEnabled, esc, notify, sendEmails } from './notify.js';
import { pushEnabled, sendPush } from './push.js';
import { seasonOf } from './seasons.js';
import { counterLimited, logAdmin, readJson, requireAdmin, requireUser, SCORE_GAME_SLUGS, SLUG_RE, USER_ID_RE, viewerId } from './util.js';

const env = process.env;
const SECRET = env.BETTER_AUTH_SECRET || '';
const API_URL = (env.BETTER_AUTH_URL || 'https://api.goriant.com').replace(/\/$/, '');
const SITE_URL = 'https://goriant.com';
const num = (v, def) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : def);

const HOLDOUT = Math.min(Math.max(num(env.MARKETING_HOLDOUT, 0.1), 0), 0.5);
const DAILY_HOURS = num(env.MARKETING_DAILY_HOURS, 20);
const EMAILS_PER_WEEK = num(env.MARKETING_EMAILS_PER_WEEK, 2);
const TICK_MS = 5 * 60 * 1000;
const TRAITS_EVERY_MS = 60 * 60 * 1000;
const EVENTS_KEEP_DAYS = 180;
const DAY_MS = 24 * 60 * 60 * 1000;

const GAME_NAMES = { Snake3D: 'Snake 3D', JuiceFruite: 'Juice Fruit', Maze: 'Maze Escape', NeonSurvivor: 'Neon Survivor' };
const gameName = (gameId) => GAME_NAMES[gameId] ?? gameId;

// ---------------------------------------------------------------- events
const EVENT_RE = /^[a-z_]+(\.[a-z_]+)*$/;

/** Records one behaviour event. Never throws and never blocks the request (logging must not break it). */
export const emit = (name, { userId = null, visitor = null, props = {} } = {}) => {
  if (!EVENT_RE.test(name)) return Promise.resolve();
  return pool
    .query('insert into events (name, user_id, visitor, props) values ($1, $2, $3, $4)', [
      name,
      userId,
      visitor,
      JSON.stringify(props),
    ])
    .catch((e) => console.error('emit', name, e.message));
};

/**
 * After a season score improved from `oldScore` (null = first run this month) to `newScore`: every player it
 * pushed down who was in the top 10 before gets a `score.beaten` event. Never throws.
 */
export async function recordOvertakes(userId, gameId, oldScore, newScore, season = seasonOf()) {
  try {
    const { rows } = await pool.query(
      `select s.user_id, s.score,
              (select count(*) from game_season_scores o
                 where o.season = $1 and o.game_id = $2
                   and (o.score > s.score or (o.score = s.score and o.updated_at < s.updated_at)))::int + 1 as rank
       from game_season_scores s
       where s.season = $1 and s.game_id = $2 and s.user_id <> $3 and s.score >= $4 and s.score < $5
       order by s.score desc limit 20`,
      [season, gameId, userId, oldScore ?? 0, newScore],
    );
    // rank is after being passed, so rank <= 11 means top 10 before.
    for (const r of rows.filter((r) => r.rank <= 11)) {
      await emit('score.beaten', {
        userId: r.user_id,
        props: { game_id: gameId, season, by_id: userId, by_score: newScore, my_score: Number(r.score) },
      });
    }
  } catch (e) {
    console.error('recordOvertakes', e.message);
  }
}

// ---------------------------------------------------------------- traits
/** Recomputes user_traits for every player (small community: one statement). Returns the row count. */
export async function refreshTraits() {
  const { rowCount } = await pool.query(
    `insert into user_traits as t (user_id, last_seen, play_days, play_days_30d, favorite_game, lang, email_ok, lifecycle, updated_at)
     select u.id, x.last_seen, x.play_days, x.play_days_30d, x.favorite_game, x.lang, x.email_ok,
            case
              when x.supporter then 'supporter'
              when x.last_seen < now() - interval '30 days' then 'dormant'
              when x.last_seen < now() - interval '14 days' then 'at_risk'
              when x.play_days_30d >= 3 then 'engaged'
              when x.play_days >= 1 then 'player'
              else 'member'
            end,
            now()
     from "user" u
     cross join lateral (
       select greatest(p.last_play, e.last_event, s.last_session, u."createdAt") as last_seen,
              coalesce(p.days, 0) as play_days, coalesce(p.days_30d, 0) as play_days_30d,
              fav.game_id as favorite_game,
              coalesce(fl.lang, 'vi') as lang,
              (u.email is not null and lower(u.email) not like ('%@' || $1::text)
                 and coalesce(mp.reminder_emails, true)
                 and (u."emailVerified" = true or exists (select 1 from follows f where f.user_id = u.id and f.email))) as email_ok,
              exists (select 1 from supporters sp where sp.user_id = u.id and (sp.until is null or sp.until > now())) as supporter
       from (select max(created_at) as last_play, count(*)::int as days,
                    count(*) filter (where day > current_date - 30)::int as days_30d
             from game_plays where user_id = u.id) p,
            (select max(created_at) as last_event from events
             where user_id = u.id and name not in ('score.beaten')) e,
            (select max("updatedAt") as last_session from session where "userId" = u.id) s
       left join lateral (select game_id from game_plays where user_id = u.id
                          group by game_id order by count(*) desc, max(created_at) desc limit 1) fav on true
       left join lateral (select lang from follows where user_id = u.id order by created_at limit 1) fl on true
       left join marketing_prefs mp on mp.user_id = u.id
     ) x
     on conflict (user_id) do update set
       last_seen = excluded.last_seen, play_days = excluded.play_days, play_days_30d = excluded.play_days_30d,
       favorite_game = excluded.favorite_game, lang = excluded.lang, email_ok = excluded.email_ok,
       lifecycle = excluded.lifecycle, updated_at = now()`,
    [WALLET_EMAIL_DOMAIN],
  );
  return rowCount;
}

// ---------------------------------------------------------------- guard rails
/** Deterministic 0..1 per (salt, id): the same player is always in or out of a campaign's holdout. */
const bucket = (salt, id) => parseInt(createHash('sha256').update(`${SECRET}|${salt}|${id}`).digest('hex').slice(0, 8), 16) / 0xffffffff;
export const inHoldout = (campaign, id) => bucket(`holdout:${campaign}`, id) < HOLDOUT;

/** Hour of day in Vietnam (UTC+7, no DST). */
const vnHour = (d = new Date()) => (d.getUTCHours() + 7) % 24;
export const isQuietHours = (d = new Date()) => vnHour(d) >= 22 || vnHour(d) < 8;
/** Vietnam calendar day "YYYY-MM-DD", used in dedupe keys. */
const vnDay = (d = new Date()) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);

/** What this player may still receive now: { any, email }. */
async function allowed(userId, opts) {
  const { rows: [r] } = await pool.query(
    `select
       exists (select 1 from user_bans where user_id = $1) as banned,
       (select count(*) from outreach_log where user_id = $1 and status = 'sent'
          and created_at > now() - make_interval(hours => $2::int))::int as recent,
       (select count(*) from outreach_log where user_id = $1 and status = 'sent' and channel = 'email'
          and created_at > now() - interval '7 days')::int as emails_week,
       coalesce((select email_ok from user_traits where user_id = $1), false) as email_ok,
       exists (select 1 from push_subscriptions where user_id = $1) as has_push`,
    [userId, DAILY_HOURS],
  );
  const any = !r.banned && r.recent === 0;
  const quiet = opts.ignoreQuietHours ? false : isQuietHours(opts.now);
  return {
    any,
    email: any && r.email_ok && r.emails_week < EMAILS_PER_WEEK && !quiet && !!opts.mailer,
    push: any && r.has_push && !quiet && !!opts.pusher,
  };
}

// ---------------------------------------------------------------- emails
const signReminder = (userId) => createHmac('sha256', SECRET).update(`reminders|${userId}`).digest('base64url');
export const reminderUnsubscribeUrl = (userId) =>
  `${API_URL}/api/marketing/unsubscribe?u=${encodeURIComponent(userId)}&s=${signReminder(userId)}`;

const utm = (url, campaign, medium = 'email') =>
  `${url}${url.includes('?') ? '&' : '?'}utm_source=reminder&utm_medium=${medium}&utm_campaign=${campaign}`;

const layout = ({ lang, kicker, title, body, cta, url, unsub }) => {
  const vi = lang === 'vi';
  return `<!doctype html><html><body style="margin:0;background:#0f172a;font-family:system-ui,sans-serif;color:#e2e8f0">
<div style="max-width:560px;margin:0 auto;padding:32px 24px">
  <p style="color:#ff80ab;font-size:14px;margin:0">${esc(kicker)}</p>
  <h1 style="color:#fff;font-size:24px;line-height:1.3">${esc(title)}</h1>
  ${body}
  <p style="margin:28px 0"><a href="${esc(url)}" style="background:#a600f4;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:600">${esc(cta)}</a></p>
  <p style="color:#64748b;font-size:12px;margin-top:40px">${vi ? 'Email nhắc từ tài khoản của bạn trên goriant.com. Tối đa 2 email mỗi tuần.' : 'A reminder about your goriant.com account. At most 2 emails a week.'}
  <a href="${esc(unsub)}" style="color:#94a3b8">${vi ? 'Tắt email nhắc' : 'Turn off reminders'}</a></p>
</div></body></html>`;
};

const message = (to, userId, { subject, html, text }) => {
  const unsub = reminderUnsubscribeUrl(userId);
  return {
    userId,
    to: [to],
    subject,
    html: html(unsub),
    text: `${text}\n\n---\nUnsubscribe / Tắt email nhắc: ${unsub}`,
    headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
  };
};

// ---------------------------------------------------------------- campaigns
/**
 * A campaign: find(opts) → candidates [{ userId, key, data }] (key makes each send unique per player), then
 * send(candidate, ch) → the channels used (['inapp', 'push', 'email'] or a subset) or null to try again later.
 * ch = { inapp, push, email, pusher, mailer }: push/email say whether that channel is allowed right now.
 * emailOnly: true → skipped (not held out) while email is not allowed for that player.
 * Lower priority number runs first, so it wins the player's one message of the day.
 */

/** Push to every browser of the player when push is allowed; true when at least one got it. */
const pushTo = async (ch, userId, build) => (ch.push && ch.pusher ? (await ch.pusher(userId, build)) > 0 : false);
const playPath = (lang, slug) => (slug ? `/${lang}/games/${slug}/play/` : `/${lang}/games/`);

// #4 Overtaken: someone pushed you down from the season's top 10. In-app always, push when allowed; email when
// you've been away 2+ days and no push reached you. Waits OVERTAKEN_DELAY_MIN so a quick rematch cancels it.
const overtaken = {
  id: 'overtaken',
  priority: 1,
  async find(opts) {
    const delay = opts.overtakenDelayMin ?? num(env.OVERTAKEN_DELAY_MIN, 15);
    const { rows } = await pool.query(
      `select distinct on (e.user_id, e.props->>'game_id')
              e.user_id, e.props->>'game_id' as game_id, e.props->>'by_id' as by_id,
              me.score as my_score, them.score as their_score, u.name as by_name, t.last_seen, t.lang,
              (select count(*) from game_season_scores o
                 where o.season = $1 and o.game_id = me.game_id
                   and (o.score > me.score or (o.score = me.score and o.updated_at < me.updated_at)))::int + 1 as rank
       from events e
       join game_season_scores me on me.season = $1 and me.game_id = e.props->>'game_id' and me.user_id = e.user_id
       join game_season_scores them on them.season = $1 and them.game_id = me.game_id and them.user_id = e.props->>'by_id'
       join "user" u on u.id = them.user_id
       left join user_traits t on t.user_id = e.user_id
       where e.name = 'score.beaten' and e.props->>'season' = $1
         and e.created_at > now() - interval '6 hours'
         and e.created_at <= now() - make_interval(mins => $2::int)
         and them.score > me.score            -- still behind (no rematch yet)
       order by e.user_id, e.props->>'game_id', e.created_at desc`,
      [seasonOf(opts.now), delay],
    );
    return rows.map((r) => ({
      userId: r.user_id,
      key: `${r.game_id}:${vnDay(opts.now)}`,
      data: {
        game_id: r.game_id,
        slug: SCORE_GAME_SLUGS[r.game_id] ?? null,
        by: { id: r.by_id, name: r.by_name || 'Player' },
        gap: Number(r.their_score) - Number(r.my_score),
        rank: r.rank,
        season: seasonOf(opts.now),
        lang: r.lang || 'vi',
        away: !r.last_seen || Date.now() - new Date(r.last_seen).getTime() > 2 * DAY_MS,
      },
    }));
  },
  async send(c, ch) {
    const { lang, away, ...data } = c.data;
    const used = ['inapp'];
    await notify(c.userId, 'overtaken', data);
    const game = gameName(data.game_id);
    const title = (l) => (l === 'vi' ? `${data.by.name} vừa vượt bạn ở ${game}` : `${data.by.name} just passed you in ${game}`);
    const line = (l) =>
      l === 'vi'
        ? `Bạn đang hạng ${data.rank} BXH tháng này, kém ${data.by.name} ${data.gap} điểm.`
        : `You're #${data.rank} on this month's board, ${data.gap} points behind ${data.by.name}.`;
    const pushed = await pushTo(ch, c.userId, (l) => ({
      title: title(l),
      body: `${line(l)} ${l === 'vi' ? 'Đòi lại hạng?' : 'Take it back?'}`,
      url: utm(playPath(l, data.slug), 'overtaken', 'push'),
      tag: `overtaken:${data.game_id}`,
    }));
    if (pushed) used.push('push');
    if (ch.email && away && !pushed) {
      const { rows: [u] } = await pool.query('select email from "user" where id = $1', [c.userId]);
      const url = utm(SITE_URL + playPath(lang, data.slug), 'overtaken');
      const subject = title(lang);
      const sent = await ch.mailer([
        message(u.email, c.userId, {
          subject,
          html: (unsub) => layout({ lang, kicker: `🏆 ${game}`, title: subject, body: `<p style="color:#cbd5e1">${esc(line(lang))}</p>`, cta: lang === 'vi' ? 'Đòi lại hạng →' : 'Take it back →', url, unsub }),
          text: `${subject}\n\n${line(lang)}\n\n${url}`,
        }),
      ]);
      if (sent) used.push('email');
    }
    return used;
  },
};

// #5 Season ending: the last SEASON_ENDING_DAYS days of a month, players in the top 5 of a game with 3+
// players hear how close they are to the prize. Once per game per season.
const seasonEnding = {
  id: 'season_ending',
  priority: 2,
  async find(opts) {
    const season = seasonOf(opts.now);
    const [y, m] = season.split('-').map(Number);
    const left = Date.UTC(y, m, 1) - opts.now.getTime();
    const window = (opts.seasonEndingDays ?? num(env.SEASON_ENDING_DAYS, 3)) * DAY_MS;
    if (left > window || left < 2 * 3600_000) return [];
    const { rows } = await pool.query(
      `select x.*, t.lang from (
         select s.user_id, s.game_id, s.score,
                row_number() over w as rank, count(*) over (partition by s.game_id) as players,
                lag(s.score) over w as above
         from game_season_scores s where s.season = $1
         window w as (partition by s.game_id order by s.score desc, s.updated_at asc)
       ) x left join user_traits t on t.user_id = x.user_id
       where x.rank <= 5 and x.players >= 3
       order by x.rank`,
      [season],
    );
    return rows.map((r) => ({
      userId: r.user_id,
      key: `${r.game_id}:${season}`,
      data: {
        game_id: r.game_id,
        slug: SCORE_GAME_SLUGS[r.game_id] ?? null,
        rank: Number(r.rank),
        gap: r.above === null ? null : Number(r.above) - Number(r.score),
        days_left: Math.max(1, Math.ceil(left / DAY_MS)),
        season,
        lang: r.lang || 'vi',
      },
    }));
  },
  async send(c, ch) {
    const { lang, ...data } = c.data;
    const used = ['inapp'];
    await notify(c.userId, 'season_ending', data);
    const game = gameName(data.game_id);
    const title = (l) =>
      data.rank === 1
        ? l === 'vi' ? `Bạn đang dẫn đầu ${game}, còn ${data.days_left} ngày` : `You lead ${game}, ${data.days_left} days left`
        : l === 'vi' ? `Hạng ${data.rank} ở ${game}, còn ${data.days_left} ngày` : `#${data.rank} in ${game}, ${data.days_left} days left`;
    const line = (l) =>
      data.rank === 1
        ? l === 'vi' ? 'Giữ ngôi vương đến hết tháng để nhận huy hiệu nhà vô địch 🏆.' : 'Hold the top spot to the end of the month for the champion badge 🏆.'
        : l === 'vi' ? `Kém hạng trên ${data.gap} điểm. Nhà vô địch tháng nhận huy hiệu 🏆.` : `${data.gap} points from the next spot. The month's champion gets a badge 🏆.`;
    const pushed = await pushTo(ch, c.userId, (l) => ({
      title: title(l),
      body: line(l),
      url: utm(playPath(l, data.slug), 'season_ending', 'push'),
      tag: `season:${data.game_id}`,
    }));
    if (pushed) used.push('push');
    if (ch.email && !pushed) {
      const { rows: [u] } = await pool.query('select email from "user" where id = $1', [c.userId]);
      const url = utm(SITE_URL + playPath(lang, data.slug), 'season_ending');
      const subject = title(lang);
      const sent = await ch.mailer([
        message(u.email, c.userId, {
          subject,
          html: (unsub) => layout({ lang, kicker: `🏆 ${game}`, title: subject, body: `<p style="color:#cbd5e1">${esc(line(lang))}</p>`, cta: lang === 'vi' ? 'Chơi thêm ván →' : 'Play a round →', url, unsub }),
          text: `${subject}\n\n${line(lang)}\n\n${url}`,
        }),
      ]);
      if (sent) used.push('email');
    }
    return used;
  },
};

// #6 Devlog of a game you played: a devlog announced in the last 3 days, for a game the player has played but
// does not follow (followers already got it). In-app (same "devlog" kind as followers) + push.
const devlogPlayed = {
  id: 'devlog_played',
  priority: 3,
  async find() {
    const { rows } = await pool.query(
      `select distinct on (p.user_id) p.user_id, a.slug, a.game, a.posts, t.lang
       from devlog_announcements a
       join game_plays p on p.game_id = a.game and p.user_id is not null
       left join user_traits t on t.user_id = p.user_id
       where a.game is not null and a.created_at > now() - interval '3 days'
         and not exists (select 1 from follows f where f.user_id = p.user_id and f.topic in ('all', 'game:' || a.game))
         and not exists (select 1 from notifications n
                         where n.user_id = p.user_id and n.kind = 'devlog' and n.data->>'slug' = a.slug)
       order by p.user_id, a.created_at desc`,
    );
    return rows.map((r) => ({ userId: r.user_id, key: r.slug, data: { slug: r.slug, game: r.game, posts: r.posts, lang: r.lang || 'vi' } }));
  },
  async send(c, ch) {
    const { slug, game, posts } = c.data;
    const used = ['inapp'];
    await notify(c.userId, 'devlog', { slug, game, posts });
    const pushed = await pushTo(ch, c.userId, (l) => {
      const p = posts[l] ?? posts.en ?? posts.vi;
      return {
        title: `${l === 'vi' ? 'Devlog mới' : 'New devlog'}: ${p.title}`,
        body: p.description || (l === 'vi' ? 'Game bạn từng chơi vừa có cập nhật.' : 'A game you played has news.'),
        url: utm(new URL(p.url).pathname, 'devlog_played', 'push'),
        tag: `devlog:${slug}`,
      };
    });
    if (pushed) used.push('push');
    return used;
  },
};

// #10 Supporter ending: an admin- or Ko-fi-granted badge ends within 5 days and no monthly Ko-fi payment will
// renew it. In-app, then email (it's about their account), push if no email.
const supporterExpiring = {
  id: 'supporter_expiring',
  priority: 4,
  async find() {
    const { rows } = await pool.query(
      `select s.user_id, s.until, t.lang from supporters s left join user_traits t on t.user_id = s.user_id
       where s.until > now() and s.until < now() + interval '5 days'
         and not exists (select 1 from support_payments p
                         where p.user_id = s.user_id and p.is_subscription and p.created_at > now() - interval '35 days')`,
    );
    return rows.map((r) => ({
      userId: r.user_id,
      key: new Date(r.until).toISOString().slice(0, 10),
      data: { until: r.until, lang: r.lang || 'vi' },
    }));
  },
  async send(c, ch) {
    const { lang, until } = c.data;
    const used = ['inapp'];
    await notify(c.userId, 'supporter_expiring', { until });
    const day = (l) => new Date(until).toLocaleDateString(l === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' });
    const title = (l) => (l === 'vi' ? `Huy hiệu Supporter hết hạn ngày ${day(l)}` : `Your Supporter badge ends on ${day(l)}`);
    const line = (l) =>
      l === 'vi'
        ? 'Cảm ơn bạn đã ủng hộ Goriant ⭐. Nếu muốn giữ huy hiệu và chơi không quảng cáo, bạn có thể gia hạn ở trang Ủng hộ.'
        : 'Thank you for supporting Goriant ⭐. To keep the badge and the ad-free site, you can renew on the Support page.';
    if (ch.email) {
      const { rows: [u] } = await pool.query('select email from "user" where id = $1', [c.userId]);
      const url = utm(`${SITE_URL}/${lang}/support/`, 'supporter_expiring');
      const sent = await ch.mailer([
        message(u.email, c.userId, {
          subject: title(lang),
          html: (unsub) => layout({ lang, kicker: '⭐ Goriant Supporter', title: title(lang), body: `<p style="color:#cbd5e1">${esc(line(lang))}</p>`, cta: lang === 'vi' ? 'Gia hạn →' : 'Renew →', url, unsub }),
          text: `${title(lang)}\n\n${line(lang)}\n\n${url}`,
        }),
      ]);
      if (sent) used.push('email');
    }
    if (!used.includes('email')) {
      const pushed = await pushTo(ch, c.userId, (l) => ({
        title: title(l),
        body: line(l),
        url: utm(`/${l}/support/`, 'supporter_expiring', 'push'),
        tag: 'supporter',
      }));
      if (pushed) used.push('push');
    }
    return used;
  },
};

// #11 Neon shop launch: once, when NEON_SHOP_LIVE=1, to players who played Neon Survivor on 3+ days and have a
// Ronin wallet (the shop sells in RON). In-app + push; email when no push reached them.
const NEON_SLUG = 'neon-survivor';
const neonShopLaunch = {
  id: 'neon_shop_launch',
  priority: 2.5,
  async find(opts) {
    if (!(opts.neonShopLive ?? env.NEON_SHOP_LIVE === '1')) return [];
    const { rows } = await pool.query(
      `select p.user_id, t.lang
       from (select user_id from game_plays where game_id = $1 and user_id is not null
             group by user_id having count(*) >= 3) p
       left join user_traits t on t.user_id = p.user_id
       where exists (select 1 from "walletAddress" w where w."userId" = p.user_id)`,
      [NEON_SLUG],
    );
    return rows.map((r) => ({ userId: r.user_id, key: 'launch', data: { game: NEON_SLUG, lang: r.lang || 'vi' } }));
  },
  async send(c, ch) {
    const { lang } = c.data;
    const used = ['inapp'];
    await notify(c.userId, 'shop_launch', { game: NEON_SLUG });
    const path = (l) => `/${l}/games/${NEON_SLUG}/`;
    const title = (l) => (l === 'vi' ? 'Neon Survivor shop đã mở 🛒' : 'The Neon Survivor shop is open 🛒');
    const line = (l) =>
      l === 'vi'
        ? 'Skin drone, vệt đuôi, hiệu ứng diệt quái… chỉ để trang trí, không tăng chỉ số. Mua bằng RON qua ví Ronin của bạn.'
        : 'Drone skins, trails, kill effects… cosmetic only, never stats. Paid in RON with your Ronin wallet.';
    const pushed = await pushTo(ch, c.userId, (l) => ({
      title: title(l),
      body: line(l),
      url: utm(path(l), 'neon_shop_launch', 'push'),
      tag: 'neon-shop',
    }));
    if (pushed) used.push('push');
    if (ch.email && !pushed) {
      const { rows: [u] } = await pool.query('select email from "user" where id = $1', [c.userId]);
      const url = utm(SITE_URL + path(lang), 'neon_shop_launch');
      const sent = await ch.mailer([
        message(u.email, c.userId, {
          subject: title(lang),
          html: (unsub) => layout({ lang, kicker: '🎮 Neon Survivor', title: title(lang), body: `<p style="color:#cbd5e1">${esc(line(lang))}</p>`, cta: lang === 'vi' ? 'Xem shop →' : 'See the shop →', url, unsub }),
          text: `${title(lang)}\n\n${line(lang)}\n\n${url}`,
        }),
      ]);
      if (sent) used.push('email');
    }
    return used;
  },
};

// #7 / #8 Win-back: played on 5+ days, then away. One email per absence at 14–21 days ("what's new"), and a
// last one at 30–37 days that says we stop reminding until they come back.
const makeWinback = ({ id, from, to, priority, final }) => ({
  id,
  priority,
  emailOnly: true,
  async find(opts) {
    const { rows } = await pool.query(
      `select t.user_id, t.last_seen, t.favorite_game, t.lang
       from user_traits t
       where t.email_ok and t.play_days >= $1
         and t.last_seen < now() - make_interval(days => $2::int) and t.last_seen > now() - make_interval(days => $3::int)`,
      [opts.winbackMinDays ?? num(env.WINBACK_MIN_PLAY_DAYS, 5), from, to],
    );
    return rows.map((r) => ({
      userId: r.user_id,
      key: new Date(r.last_seen).toISOString().slice(0, 10),
      data: { last_seen: r.last_seen, favorite_game: r.favorite_game, lang: r.lang || 'vi' },
    }));
  },
  async send(c, ch) {
    if (!ch.email) return null; // email-only: wait for a moment when email is allowed
    const { lang, favorite_game: fav, last_seen } = c.data;
    const vi = lang === 'vi';
    const [{ rows: [u] }, { rows: devlogs }] = await Promise.all([
      pool.query('select email, name from "user" where id = $1', [c.userId]),
      pool.query(
        `select slug, game, posts from devlog_announcements where created_at > $1
         order by (game = $2) desc nulls last, created_at desc limit 3`,
        [last_seen, fav],
      ),
    ]);
    const items = devlogs
      .map((d) => d.posts[lang] ?? d.posts.en ?? d.posts.vi)
      .filter(Boolean)
      .map((p) => ({ title: p.title, url: utm(p.url, id) }));
    const url = utm(SITE_URL + playPath(lang, fav), id);
    const hi = u.name ? `${u.name}, ` : '';
    const subject = final
      ? vi ? `${hi}lần cuối tụi mình nhắc nhé` : `${hi}one last note from Goriant`
      : vi ? `${hi}có gì mới ở Goriant từ lần cuối bạn ghé` : `${hi}here's what's new at Goriant since your last visit`;
    const intro = items.length
      ? vi ? 'Trong lúc bạn vắng mặt:' : 'While you were away:'
      : vi ? 'BXH tháng này vẫn đang mở, chỗ của bạn vẫn còn đó.' : "This month's leaderboard is still open, and your spot is waiting.";
    const outro = final
      ? vi ? 'Sau email này tụi mình sẽ không gửi email nhắc nữa, cho tới khi bạn quay lại chơi.' : "After this one we won't send reminder emails again until you're back."
      : '';
    const list = items.length
      ? `<ul style="padding-left:18px;color:#cbd5e1">${items.map((i) => `<li style="margin:6px 0"><a style="color:#ff80ab" href="${esc(i.url)}">${esc(i.title)}</a></li>`).join('')}</ul>`
      : '';
    const cta = vi ? 'Chơi tiếp →' : 'Jump back in →';
    const sent = await ch.mailer([
      message(u.email, c.userId, {
        subject,
        html: (unsub) =>
          layout({
            lang, kicker: '🎮 Goriant', title: subject, cta, url, unsub,
            body: `<p style="color:#cbd5e1">${esc(intro)}</p>${list}${outro ? `<p style="color:#94a3b8">${esc(outro)}</p>` : ''}`,
          }),
        text: `${subject}\n\n${intro}\n${items.map((i) => `- ${i.title}: ${i.url}`).join('\n')}\n\n${url}${outro ? `\n\n${outro}` : ''}`,
      }),
    ]);
    return sent ? ['email'] : null;
  },
});
const winback = makeWinback({ id: 'winback', from: 14, to: 21, priority: 5 });
const winbackFinal = makeWinback({ id: 'winback_final', from: 30, to: 37, priority: 6, final: true });

export const CAMPAIGNS = [overtaken, seasonEnding, neonShopLaunch, devlogPlayed, supporterExpiring, winback, winbackFinal].sort(
  (a, b) => a.priority - b.priority,
);

/**
 * One pass over every campaign. opts: { mailer, pusher, now, ignoreQuietHours, overtakenDelayMin, winbackMinDays,
 * seasonEndingDays, neonShopLive, only } (the extras are for tests). Returns { [campaign]: { sent, holdout, deferred, failed } }.
 */
export async function runCampaigns(opts = {}) {
  opts = { mailer: emailEnabled() ? sendEmails : null, pusher: pushEnabled() ? sendPush : null, now: new Date(), ...opts };
  const result = {};
  const touched = new Set();
  for (const camp of CAMPAIGNS) {
    if (opts.only && !opts.only.includes(camp.id)) continue;
    const r = (result[camp.id] = { sent: 0, holdout: 0, deferred: 0, failed: 0 });
    for (const cand of await camp.find(opts)) {
      if (touched.has(cand.userId)) continue;
      const { rowCount: done } = await pool.query(
        'select 1 from outreach_log where user_id = $1 and campaign = $2 and dedupe_key = $3',
        [cand.userId, camp.id, cand.key],
      );
      if (done) continue;
      const ok = await allowed(cand.userId, opts);
      // Email-only campaigns wait (before the holdout split) until email is allowed, so both groups match.
      if (!ok.any || (camp.emailOnly && !ok.email)) {
        r.deferred++;
        continue;
      }
      // Holdout: recorded exactly as a send would be, so both groups are comparable in the report.
      if (inHoldout(camp.id, cand.userId)) {
        await pool.query(
          `insert into outreach_log (user_id, campaign, dedupe_key, channel, status, data)
           values ($1, $2, $3, 'none', 'holdout', $4) on conflict do nothing`,
          [cand.userId, camp.id, cand.key, JSON.stringify(cand.data)],
        );
        r.holdout++;
        continue;
      }
      // The insert is the lock: two workers can never send the same message.
      const { rows: [row] } = await pool.query(
        `insert into outreach_log (user_id, campaign, dedupe_key, channel, status, data)
         values ($1, $2, $3, 'inapp', 'sent', $4) on conflict do nothing returning id`,
        [cand.userId, camp.id, cand.key, JSON.stringify(cand.data)],
      );
      if (!row) continue;
      try {
        let used = await camp.send(cand, { inapp: true, push: ok.push, email: ok.email, pusher: opts.pusher, mailer: opts.mailer });
        if (typeof used === 'string') used = [used];
        if (!used?.length) {
          await pool.query('delete from outreach_log where id = $1', [row.id]);
          r.deferred++;
          continue;
        }
        const main = used.includes('email') ? 'email' : used.includes('push') ? 'push' : 'inapp';
        await pool.query('update outreach_log set channel = $2, channels = $3 where id = $1', [row.id, main, used]);
        touched.add(cand.userId);
        r.sent++;
      } catch (e) {
        console.error('campaign', camp.id, e.message);
        await pool.query(`update outreach_log set status = 'failed' where id = $1`, [row.id]);
        r.failed++;
      }
    }
  }
  return result;
}

// ---------------------------------------------------------------- worker
let lastTraits = 0;
let lastPrune = 0;

/** One worker tick under a cluster-wide advisory lock: traits (hourly), campaigns, event retention (daily). */
export async function marketingTick(opts = {}) {
  const lock = await pool.connect();
  try {
    const { rows: [l] } = await lock.query("select pg_try_advisory_lock(hashtext('marketing-worker')) as ok");
    if (!l.ok) return { busy: true };
    try {
      if (opts.forceTraits || Date.now() - lastTraits > TRAITS_EVERY_MS) {
        await refreshTraits();
        lastTraits = Date.now();
      }
      const campaigns = await runCampaigns(opts);
      if (Date.now() - lastPrune > DAY_MS) {
        await pool.query(`delete from events where created_at < now() - interval '${EVENTS_KEEP_DAYS} days'`);
        lastPrune = Date.now();
      }
      return { campaigns };
    } finally {
      await lock.query("select pg_advisory_unlock(hashtext('marketing-worker'))");
    }
  } finally {
    lock.release();
  }
}

/** Starts the worker (off with MARKETING_WORKER=0). First tick 30 s after start, then every 5 min. */
export function startMarketingWorker() {
  if (env.MARKETING_WORKER === '0') return;
  const run = () => marketingTick().catch((e) => console.error('marketing tick failed:', e));
  setTimeout(run, 30_000).unref();
  setInterval(run, TICK_MS).unref();
}

// ---------------------------------------------------------------- nudges (on-site)
// GET /api/nudges?page=play&game=<slug>                  → signup_save: a guest's 2nd day of playing
// GET /api/nudges?page=post&game=<slug>&posts=a,b,c      → follow_game: 2+ devlogs of this game read (60 days),
//                                                          not following it yet
// GET /api/nudges?page=play&game=<slug>&support=1        → support_ask: a signed-in regular (5+ achievements or
//                                                          10+ play days), not a supporter, not dismissed in 60 days.
//                                                          support=1 = the site has a way to give (supportConfigured).
// → { nudge: null | { id, game, signed_in, ...data }, holdout: boolean }. The page decides how to show it and remembers
// dismissals; it reports nudge.shown / click / dismiss / holdout to POST /api/nudges/event.
export const NUDGES = ['signup_save', 'follow_game', 'support_ask'];
const SUPPORT_MIN_ACHIEVEMENTS = 5;
const SUPPORT_MIN_PLAY_DAYS = 10;
const SUPPORT_DISMISS_DAYS = 60;
export const nudges = new Hono();

nudges.get('/', async (c) => {
  if (counterLimited(c, 'nudge')) return c.json({ nudge: null, holdout: false }, 429);
  const page = c.req.query('page');
  const game = c.req.query('game') || '';
  if (!SLUG_RE.test(game)) return c.json({ error: 'invalid game' }, 400);
  const uid = await viewerId(c);
  const visitor = visitorOf(c, uid);
  c.header('Cache-Control', 'private, no-store');

  let id = null;
  let extra = {};
  if (page === 'play' && uid && c.req.query('support') === '1') {
    // #9 Soft support ask: only for players who clearly enjoy the games, never pushy (dismiss = 60 days, any device).
    const { rows: [r] } = await pool.query(
      `select (select count(*) from user_achievements where user_id = $1)::int as achievements,
              (select count(*) from game_plays where user_id = $1)::int as play_days,
              exists (select 1 from supporters s where s.user_id = $1 and (s.until is null or s.until > now())) as supporter,
              exists (select 1 from events where user_id = $1 and name = 'nudge.dismiss' and props->>'id' = 'support_ask'
                        and created_at > now() - make_interval(days => $2::int)) as dismissed`,
      [uid, SUPPORT_DISMISS_DAYS],
    );
    if (!r.supporter && !r.dismissed && (r.achievements >= SUPPORT_MIN_ACHIEVEMENTS || r.play_days >= SUPPORT_MIN_PLAY_DAYS)) {
      id = 'support_ask';
      extra = { play_days: r.play_days, achievements: r.achievements };
    }
  } else if (page === 'play' && !uid) {
    const { rows: [r] } = await pool.query(
      'select count(distinct day)::int as days from game_plays where visitor = $1 and day > current_date - 60',
      [visitor],
    );
    if (r.days >= 2) id = 'signup_save';
  } else if (page === 'post') {
    const posts = [...new Set((c.req.query('posts') || '').split(',').filter((s) => /^[A-Za-z0-9_-]{1,200}$/.test(s)))].slice(0, 100);
    if (posts.length >= 2) {
      const { rows: [r] } = await pool.query(
        `select count(distinct slug)::int as read,
                exists (select 1 from follows where user_id = $3 and topic in ('all', 'game:' || $4)) as following
         from post_views where visitor = $1 and slug = any($2) and day > current_date - 60`,
        [visitor, posts, uid, game],
      );
      if (r.read >= 2 && !r.following) id = 'follow_game';
    }
  } else if (page !== 'play') {
    return c.json({ error: 'page must be play or post' }, 400);
  }
  if (!id) return c.json({ nudge: null, holdout: false });
  if (inHoldout(`nudge:${id}`, visitor)) return c.json({ nudge: null, holdout: true, id });
  return c.json({ nudge: { id, game, signed_in: !!uid, ...extra }, holdout: false });
});

// POST /api/nudges/event  { id, action: shown|click|dismiss|holdout, game }  (may be text/plain for sendBeacon)
nudges.post('/event', bodyLimit({ maxSize: 1024, onError: (c) => c.body(null, 413) }), async (c) => {
  if (counterLimited(c, 'nudge')) return c.body(null, 429);
  let b;
  try {
    b = JSON.parse(await c.req.text());
  } catch {
    return c.json({ error: 'invalid json' }, 400);
  }
  if (!NUDGES.includes(b?.id) || !['shown', 'click', 'dismiss', 'holdout'].includes(b.action)) {
    return c.json({ error: 'invalid nudge event' }, 400);
  }
  const game = SLUG_RE.test(b.game || '') ? b.game : null;
  const uid = await viewerId(c);
  await emit(`nudge.${b.action}`, { userId: uid, visitor: visitorOf(c, uid), props: { id: b.id, game } });
  return c.body(null, 204);
});

// ---------------------------------------------------------------- reminder emails: opt-out
export const marketing = new Hono();

const unsubscribe = async (c) => {
  const u = c.req.query('u') || '';
  const s = c.req.query('s') || '';
  const expected = Buffer.from(signReminder(u));
  const given = Buffer.from(s);
  const ok = USER_ID_RE.test(u) && given.length === expected.length && timingSafeEqual(given, expected);
  if (ok) await setReminderEmails(u, false);
  return c.html(
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Goriant</title>
<body style="font-family:system-ui;background:#0f172a;color:#fff;display:grid;place-items:center;min-height:90vh;text-align:center">
<div><h1>${ok ? 'Reminders off ✓ / Đã tắt email nhắc' : 'Invalid link / Link không hợp lệ'}</h1>
<p><a style="color:#ff80ab" href="${SITE_URL}">goriant.com</a></p></div>`,
    ok ? 200 : 400,
  );
};
marketing.get('/unsubscribe', unsubscribe);
marketing.post('/unsubscribe', unsubscribe); // RFC 8058 List-Unsubscribe-Post

const setReminderEmails = async (userId, on) => {
  await pool.query(
    `insert into marketing_prefs (user_id, reminder_emails) values ($1, $2)
     on conflict (user_id) do update set reminder_emails = excluded.reminder_emails, updated_at = now()`,
    [userId, on],
  );
  if (!on) await pool.query('update user_traits set email_ok = false where user_id = $1', [userId]);
};

marketing.get('/prefs', requireUser, async (c) => {
  const { rows: [r] } = await pool.query('select reminder_emails from marketing_prefs where user_id = $1', [c.get('user').id]);
  return c.json({ reminder_emails: r?.reminder_emails ?? true });
});

marketing.put('/prefs', requireUser, async (c) => {
  const b = await readJson(c);
  if (typeof b?.reminder_emails !== 'boolean') return c.json({ error: 'reminder_emails must be a boolean' }, 400);
  await setReminderEmails(c.get('user').id, b.reminder_emails);
  return c.json({ reminder_emails: b.reminder_emails });
});

// ---------------------------------------------------------------- admin report
// GET /api/admin/marketing?days=1..90 (default 30)
//   campaigns: per campaign sent / holdout / failed and the share of each group active again within 7 days
//              (a game play or a score submit after the message) → lift = sent rate − holdout rate
//   nudges:    shown / click / dismiss / holdout per nudge
//   lifecycle: players per stage; recent: the last 30 outreach rows
// POST /api/admin/marketing/run → one worker tick now (traits included)
export const adminMarketing = new Hono();
adminMarketing.use('*', requireAdmin);

adminMarketing.get('/', async (c) => {
  const raw = c.req.query('days');
  const days = raw === undefined || raw === '' ? 30 : /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  if (days < 1 || days > 90) return c.json({ error: 'days must be 1-90' }, 400);
  const [campaigns, nudgeRows, lifecycle, recent, pushSubs] = await Promise.all([
    pool.query(
      `select campaign,
              count(*) filter (where status = 'sent')::int as sent,
              count(*) filter (where status = 'sent' and channel = 'email')::int as emailed,
              count(*) filter (where status = 'sent' and 'push' = any(channels))::int as pushed,
              count(*) filter (where status = 'holdout')::int as holdout,
              count(*) filter (where status = 'failed')::int as failed,
              count(*) filter (where status = 'sent' and created_at < now() - interval '7 days')::int as sent_matured,
              count(*) filter (where status = 'holdout' and created_at < now() - interval '7 days')::int as holdout_matured,
              count(*) filter (where status = 'sent' and created_at < now() - interval '7 days' and returned)::int as sent_returned,
              count(*) filter (where status = 'holdout' and created_at < now() - interval '7 days' and returned)::int as holdout_returned
       from (
         select o.*, (
           exists (select 1 from game_plays p where p.user_id = o.user_id
                     and p.created_at > o.created_at and p.created_at <= o.created_at + interval '7 days')
           or exists (select 1 from events e where e.user_id = o.user_id and e.name = 'score.submit'
                     and e.created_at > o.created_at and e.created_at <= o.created_at + interval '7 days')
         ) as returned
         from outreach_log o where o.created_at > now() - make_interval(days => $1::int)
       ) x
       group by campaign order by campaign`,
      [days],
    ),
    pool.query(
      `select props->>'id' as id, split_part(name, '.', 2) as action, count(*)::int as n
       from events where name like 'nudge.%' and created_at > now() - make_interval(days => $1::int)
       group by 1, 2`,
      [days],
    ),
    pool.query('select lifecycle, count(*)::int as n from user_traits group by lifecycle order by n desc'),
    pool.query(
      `select o.created_at, o.campaign, o.channel, o.channels, o.status, o.data, u.name
       from outreach_log o join "user" u on u.id = o.user_id order by o.created_at desc limit 30`,
    ),
    pool.query('select count(distinct user_id)::int as players, count(*)::int as browsers from push_subscriptions'),
  ]);
  const rate = (n, d) => (d ? n / d : null);
  const nudgesOut = {};
  for (const r of nudgeRows.rows) (nudgesOut[r.id] ??= { shown: 0, click: 0, dismiss: 0, holdout: 0 })[r.action] = r.n;
  return c.json({
    days,
    holdout_share: HOLDOUT,
    push: { enabled: pushEnabled(), ...pushSubs.rows[0] },
    campaigns: campaigns.rows.map((r) => {
      const sentRate = rate(r.sent_returned, r.sent_matured);
      const holdRate = rate(r.holdout_returned, r.holdout_matured);
      return { ...r, sent_rate: sentRate, holdout_rate: holdRate, lift: sentRate !== null && holdRate !== null ? sentRate - holdRate : null };
    }),
    nudges: nudgesOut,
    lifecycle: lifecycle.rows,
    recent: recent.rows,
  });
});

adminMarketing.post('/run', async (c) => {
  const r = await marketingTick({ forceTraits: true });
  await logAdmin(c, 'marketing.run', null, r);
  return c.json(r);
});
