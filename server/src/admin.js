// Admin API (mounted at /api/admin). Every route here requires an admin session.
import { Hono } from 'hono';
import { pool } from './db.js';
import { requireAdmin } from './util.js';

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
