// Admin API (mounted at /api/admin). Every route here requires an admin session.
import { Hono } from 'hono';
import { pool } from './db.js';
import { requireAdmin, logAdmin, isAdmin, readJson, USER_ID_RE } from './util.js';
import { emailEnabled, sendDevlogEmails } from './notify.js';

/** Leaderboard game ids (same rule as the score routes). */
const GAME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

export const admin = new Hono();

admin.use('*', requireAdmin);

// Who is calling: { admin: true, user: { id, name, email } }
admin.get('/me', (c) => {
  const user = c.get('user');
  return c.json({ admin: true, user: { id: user.id, name: user.name, email: user.email } });
});

// Dashboard counters. All counts are ints; top games are by plays in the last 7 days.
admin.get('/stats', async (c) => {
  const [users, plays, comments, likes, follows, top] = await Promise.all([
    pool.query(
      `select count(*)::int as total,
              count(*) filter (where "createdAt" > now() - interval '7 days')::int as new_7d
       from "user"`,
    ),
    pool.query(
      `select count(*)::int as total,
              count(*) filter (where day > current_date - 7)::int as last_7d,
              count(*) filter (where day = current_date)::int as today
       from game_plays`,
    ),
    pool.query(
      `select count(*)::int as total,
              count(*) filter (where created_at > now() - interval '7 days')::int as new_7d,
              count(*) filter (where status = 'hidden')::int as hidden,
              (select count(distinct comment_id)::int from comment_reports) as reported
       from comments`,
    ),
    pool.query('select count(*)::int as total from game_likes'),
    pool.query(
      `select count(*)::int as total,
              count(*) filter (where email)::int as email_on
       from follows`,
    ),
    pool.query(
      `select p.game_id, p.plays, coalesce(l.likes, 0)::int as likes
       from (
         select game_id, count(*)::int as plays
         from game_plays
         where day > current_date - 7
         group by game_id
         order by plays desc
         limit 10
       ) p
       left join (select game_id, count(*)::int as likes from game_likes group by game_id) l
         on l.game_id = p.game_id
       order by p.plays desc`,
    ),
  ]);

  return c.json({
    users: { total: users.rows[0].total, new_7d: users.rows[0].new_7d },
    plays: {
      total: plays.rows[0].total,
      last_7d: plays.rows[0].last_7d,
      today: plays.rows[0].today,
    },
    comments: {
      total: comments.rows[0].total,
      new_7d: comments.rows[0].new_7d,
      hidden: comments.rows[0].hidden,
      reported: comments.rows[0].reported,
    },
    likes: { total: likes.rows[0].total },
    follows: { total: follows.rows[0].total, email_on: follows.rows[0].email_on },
    top_games_7d: top.rows.map((r) => ({ game_id: r.game_id, plays: r.plays, likes: r.likes })),
  });
});

// Plays per day for the dashboard chart, oldest first, zero-filled.
// ?days= 1-365 (default 30), ?game= optional game id filter.
admin.get('/plays/daily', async (c) => {
  const rawDays = c.req.query('days');
  const days = rawDays === undefined || rawDays === '' ? 30 : /^\d{1,3}$/.test(rawDays) ? Number(rawDays) : 0;
  if (days < 1 || days > 365) return c.json({ error: 'days must be 1-365' }, 400);
  const game = c.req.query('game') || null;
  if (game !== null && !GAME_ID_RE.test(game)) return c.json({ error: 'invalid game' }, 400);

  const { rows } = await pool.query(
    `select to_char(d, 'YYYY-MM-DD') as day, coalesce(p.plays, 0)::int as plays
     from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
     left join (
       select day, count(*)::int as plays
       from game_plays
       where day > current_date - $1::int and ($2::text is null or game_id = $2)
       group by day
     ) p on p.day = d::date
     order by d`,
    [days, game],
  );
  return c.json({ days, game, series: rows });
});

// Query-string limit: positive integer, default 50, max 200.
const parseLimit = (v) => {
  const s = typeof v === 'string' ? v : '';
  return /^\d{1,6}$/.test(s) && Number(s) > 0 ? Math.min(Number(s), 200) : 50;
};

// Devlog announcements, newest first. ?limit=
admin.get('/announcements', async (c) => {
  const limit = parseLimit(c.req.query('limit'));
  const { rows } = await pool.query(
    `select slug, game, posts, recipients, emailed, created_at
     from devlog_announcements
     order by created_at desc
     limit $1`,
    [limit],
  );
  return c.json({ announcements: rows, email_enabled: emailEnabled() });
});

/** Announcement slugs (same rule as POST /api/admin/devlogs/announce). */
const ANNOUNCE_SLUG_RE = /^[A-Za-z0-9_-]{1,200}$/;

// Resend a devlog's emails to followers who were notified but not emailed yet (failed or partial send).
// Never re-notifies in-app and never emails anyone twice. Logged as devlog.resend.
admin.post('/announcements/:slug/resend', async (c) => {
  const slug = c.req.param('slug');
  if (!ANNOUNCE_SLUG_RE.test(slug)) return c.json({ error: 'invalid slug' }, 400);

  const { rows: [ann] } = await pool.query(
    `select emailed, exists (select 1 from devlog_emails e where e.slug = a.slug) as tracked
     from devlog_announcements a where slug = $1`,
    [slug],
  );
  if (!ann) return c.json({ error: 'not found' }, 404);
  if (!emailEnabled()) return c.json({ error: 'email is not configured on the server' }, 503);
  // Sent before per-recipient tracking existed: we cannot tell who already got it.
  if (ann.emailed > 0 && !ann.tracked) {
    return c.json({ error: 'emails were sent before per-recipient tracking; resend would duplicate' }, 409);
  }

  const result = await sendDevlogEmails(slug);
  if (result.busy) return c.json({ error: 'a send for this devlog is already running' }, 409);
  await logAdmin(c, 'devlog.resend', slug, { emailed: result.emailed });
  const { rows: [after] } = await pool.query('select emailed from devlog_announcements where slug = $1', [slug]);
  return c.json({ slug, emailed: result.emailed, total_emailed: after.emailed });
});

// Audit log, newest first. ?limit= ; admin may be null if the admin account was deleted.
admin.get('/actions', async (c) => {
  const limit = parseLimit(c.req.query('limit'));
  const { rows } = await pool.query(
    `select a.id, a.action, a.target, a.data, a.created_at, a.admin_id, u.name as admin_name
     from admin_actions a
     left join "user" u on u.id = a.admin_id
     order by a.created_at desc
     limit $1`,
    [limit],
  );
  return c.json({
    actions: rows.map((r) => ({
      id: r.id,
      action: r.action,
      target: r.target,
      data: r.data,
      created_at: r.created_at,
      admin: r.admin_id ? { id: r.admin_id, name: r.admin_name } : null,
    })),
  });
});

// Integer query param: missing → default; malformed or outside [min, max] → null (caller returns 400).
const parseIntParam = (v, def, min, max) => {
  if (v === undefined || v === '') return def;
  if (!/^\d{1,6}$/.test(v)) return null;
  const n = Number(v);
  return n >= min && n <= max ? n : null;
};

// Player list, newest signup first. ?q= matches name or email (case-insensitive),
// ?limit= default 50 max 100, ?offset= default 0 max 10000.
admin.get('/users', async (c) => {
  const q = (c.req.query('q') ?? '').trim();
  if (q.length > 100) return c.json({ error: 'q must be at most 100 characters' }, 400);
  const limit = parseIntParam(c.req.query('limit'), 50, 1, 100);
  const offset = parseIntParam(c.req.query('offset'), 0, 0, 10000);
  if (limit === null || offset === null) {
    return c.json({ error: 'limit must be 1-100 and offset 0-10000' }, 400);
  }

  // Escape LIKE wildcards so user input is matched literally (Postgres default ESCAPE is backslash).
  const pattern = q ? `%${q.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
  const where = `($1::text is null or u.name ilike $1 or u.email ilike $1)`;

  const [list, count] = await Promise.all([
    pool.query(
      `select u.id, u.name, u.email, u.image, u."createdAt" as created_at,
              (select count(*)::int from game_plays p where p.user_id = u.id) as plays,
              (select count(*)::int from comments c where c.user_id = u.id) as comments,
              (select count(*)::int from game_scores s where s.user_id = u.id) as scores
       from "user" u
       where ${where}
       order by u."createdAt" desc, u.id
       limit $2 offset $3`,
      [pattern, limit, offset],
    ),
    pool.query(`select count(*)::int as total from "user" u where ${where}`, [pattern]),
  ]);

  return c.json({ users: list.rows, total: count.rows[0].total });
});

// Player detail: profile (incl. email), scores, 20 latest comments (hidden too),
// active session count, and 20 audit-log entries targeting this user.
admin.get('/users/:id', async (c) => {
  const id = c.req.param('id');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid user id' }, 400);

  const { rows: [user] } = await pool.query(
    'select id, name, email, image, "createdAt" as created_at from "user" where id = $1',
    [id],
  );
  if (!user) return c.json({ error: 'not found' }, 404);

  const [scores, comments, sessions, actions, bans, supporter] = await Promise.all([
    pool.query(
      'select game_id, score, updated_at from game_scores where user_id = $1 order by updated_at desc',
      [id],
    ),
    pool.query(
      `select id, target, body, status, created_at
       from comments where user_id = $1
       order by created_at desc limit 20`,
      [id],
    ),
    pool.query(
      'select count(*)::int as active from session where "userId" = $1 and "expiresAt" > now()',
      [id],
    ),
    pool.query(
      `select id, action, target, data, created_at
       from admin_actions where target = $1
       order by created_at desc limit 20`,
      [id],
    ),
    pool.query('select reason, banned_at from user_bans where user_id = $1', [id]),
    pool.query(
      `select note, since, until, (until is null or until > now()) as active from supporters where user_id = $1`,
      [id],
    ),
  ]);

  return c.json({
    user,
    scores: scores.rows.map((r) => ({ game_id: r.game_id, score: Number(r.score), updated_at: r.updated_at })),
    comments: comments.rows,
    active_sessions: sessions.rows[0].active,
    actions: actions.rows,
    ban: bans.rows[0] ? { reason: bans.rows[0].reason, banned_at: bans.rows[0].banned_at } : null,
    supporter: supporter.rows[0] ?? null,
  });
});

// Ban a player: they act as signed out from now on, and their sessions are deleted. Logged as user.ban.
admin.post('/users/:id/ban', async (c) => {
  const id = c.req.param('id');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid user id' }, 400);
  const body = (await readJson(c)) ?? {};
  const reason = body.reason == null || body.reason === '' ? null : String(body.reason).trim();
  if (reason && reason.length > 200) return c.json({ error: 'reason must be at most 200 characters' }, 400);
  if (id === c.get('user').id) return c.json({ error: 'cannot ban yourself' }, 400);

  const { rows: [user] } = await pool.query('select id, email, "emailVerified" from "user" where id = $1', [id]);
  if (!user) return c.json({ error: 'not found' }, 404);
  if (isAdmin(user)) return c.json({ error: 'cannot ban an admin' }, 400);

  await pool.query(
    `insert into user_bans (user_id, reason, banned_by) values ($1, $2, $3)
     on conflict (user_id) do update set reason = excluded.reason, banned_by = excluded.banned_by, banned_at = now()`,
    [id, reason, c.get('user').id],
  );
  await pool.query('delete from session where "userId" = $1', [id]);
  await logAdmin(c, 'user.ban', id, { reason });
  return c.json({ ok: true, banned: true });
});

// Lift a ban. Sessions were already removed at ban time, so the player must sign in again. Logged as user.unban.
admin.post('/users/:id/unban', async (c) => {
  const id = c.req.param('id');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid user id' }, 400);
  const { rows: [user] } = await pool.query('select id from "user" where id = $1', [id]);
  if (!user) return c.json({ error: 'not found' }, 404);

  const { rowCount } = await pool.query('delete from user_bans where user_id = $1', [id]);
  await logAdmin(c, 'user.unban', id, { was_banned: rowCount > 0 });
  return c.json({ ok: true, banned: false });
});

// Remove one player's leaderboard entry for a game. Logged as score.delete.
admin.delete('/scores/:gameId/:userId', async (c) => {
  const gameId = c.req.param('gameId');
  const userId = c.req.param('userId');
  if (!GAME_ID_RE.test(gameId)) return c.json({ error: 'invalid gameId' }, 400);
  if (!USER_ID_RE.test(userId)) return c.json({ error: 'invalid user id' }, 400);

  const { rows } = await pool.query(
    'delete from game_scores where game_id = $1 and user_id = $2 returning score',
    [gameId, userId],
  );
  if (!rows[0]) return c.json({ error: 'not found' }, 404);

  const score = Number(rows[0].score);
  await logAdmin(c, 'score.delete', userId, { game_id: gameId, score });
  return c.json({ ok: true, score });
});
