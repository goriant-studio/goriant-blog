// Game plays + likes (for the portal's "Hot" list), public player profiles and achievements.
import { createHash } from 'node:crypto';
import { Hono } from 'hono';
import { pool } from './db.js';
import { notify } from './notify.js';
import { isSupporter } from './monetization.js';
import { isKnownGame } from './known-slugs.js';
import { playSource, recordPlayFromPost } from './funnel.js';
import {
  clientIp,
  counterLimited,
  readJson,
  requireUser,
  SCORE_GAME_SLUGS,
  sessionOf,
  SLUG_RE,
  USER_ID_RE,
  viewerId,
} from './util.js';

const SECRET = process.env.BETTER_AUTH_SECRET || '';
const HOT_LIKE_WEIGHT = 3;

// ---------------------------------------------------------------- achievements
// Fixed achievements are checked against a user's counters; per-game ones come from leaderboard ranks.
const FIXED = [
  ['first_play', (s) => s.played >= 1],
  ['explorer', (s) => s.played >= 5],
  ['first_comment', (s) => s.comments >= 1],
  ['chatterbox', (s) => s.comments >= 20],
  ['fan', (s) => s.likes >= 3],
  ['on_the_board', (s) => s.scored >= 1],
];
const CHAMPION_MIN_PLAYERS = 3;

async function userStats(userId, db = pool) {
  const [{ rows: [c] }, { rows: ranks }, { rows: played }] = await Promise.all([
    db.query(
      `select (select count(*) from comments where user_id = $1 and status = 'visible')::int as comments,
              (select count(*) from game_likes where user_id = $1)::int as likes`,
      [userId],
    ),
    db.query(
      `select s.game_id, s.score, s.updated_at,
              (select count(*) from game_scores o
                 where o.game_id = s.game_id
                   and (o.score > s.score or (o.score = s.score and o.updated_at < s.updated_at)))::int + 1 as rank,
              (select count(*) from game_scores o where o.game_id = s.game_id)::int as players
       from game_scores s where s.user_id = $1 order by s.updated_at desc`,
      [userId],
    ),
    db.query(
      `select game_id, max(created_at) as last_played, count(*)::int as days
       from game_plays where user_id = $1 group by game_id order by last_played desc`,
      [userId],
    ),
  ]);
  // Players who scored before play tracking existed still count as having played.
  const games = new Set(played.map((p) => p.game_id));
  for (const r of ranks) games.add(SCORE_GAME_SLUGS[r.game_id] ?? r.game_id);
  return {
    counts: { played: games.size, comments: c.comments, likes: c.likes, scored: ranks.length },
    ranks: ranks.map((r) => ({
      game_id: r.game_id,
      slug: SCORE_GAME_SLUGS[r.game_id] ?? null,
      score: Number(r.score),
      rank: r.rank,
      players: r.players,
      updated_at: r.updated_at,
    })),
    played,
  };
}

const earned = ({ counts, ranks }) => {
  const ids = FIXED.filter(([, test]) => test(counts)).map(([id]) => id);
  for (const r of ranks) {
    const g = r.slug ?? r.game_id;
    if (r.rank <= 10) ids.push(`top10:${g}`);
    if (r.rank === 1 && r.players >= CHAMPION_MIN_PLAYERS) ids.push(`champion:${g}`);
  }
  return ids;
};

/**
 * Records newly earned achievements (and notifies the player). Never revokes one.
 * Returns the user's stats so callers can reuse them.
 */
export async function checkAchievements(userId) {
  const stats = await userStats(userId);
  const ids = earned(stats);
  if (ids.length) {
    const { rows } = await pool.query(
      `insert into user_achievements (user_id, achievement)
       select $1, unnest($2::text[]) on conflict do nothing returning achievement`,
      [userId, ids],
    );
    for (const r of rows) await notify(userId, 'achievement', { id: r.achievement });
  }
  return stats;
}

/** Fire-and-forget variant for request handlers. */
export const checkAchievementsLater = (userId) =>
  checkAchievements(userId).catch((e) => console.error('achievements', e));

// ---------------------------------------------------------------- games: plays, likes, stats
export const gamesApi = new Hono();

export const visitorOf = (c, userId) => {
  if (userId) return `u:${userId}`;
  const ua = c.req.header('user-agent') || '';
  return 'a:' + createHash('sha256').update(`${SECRET}|${clientIp(c)}|${ua}`).digest('base64url').slice(0, 22);
};

const statsFor = async (slugs, uid) => {
  const { rows } = await pool.query(
    `select g.id as game_id,
            (select count(*) from game_plays p where p.game_id = g.id)::int as plays,
            (select count(*) from game_plays p where p.game_id = g.id and p.day > current_date - 7)::int as plays_7d,
            (select count(*) from game_likes l where l.game_id = g.id)::int as likes,
            exists (select 1 from game_likes l where l.game_id = g.id and l.user_id = $2) as liked
     from unnest($1::text[]) as g(id)`,
    [slugs, uid],
  );
  return Object.fromEntries(rows.map((r) => [r.game_id, { ...r, hot: r.plays_7d + r.likes * HOT_LIKE_WEIGHT }]));
};

// ?ids=a,b,c (max 50) → { stats: { slug: { plays, plays_7d, likes, liked, hot } } }
gamesApi.get('/stats', async (c) => {
  const slugs = [...new Set((c.req.query('ids') || '').split(',').filter((s) => SLUG_RE.test(s)))].slice(0, 50);
  if (!slugs.length) return c.json({ error: 'ids required' }, 400);
  c.header('Cache-Control', 'private, max-age=30');
  return c.json({ stats: await statsFor(slugs, await viewerId(c)) });
});

// Counts one play per visitor per game per day. Anonymous visitors are counted by a salted hash.
// Optional JSON body { source_post, lang, place }: the blog post read just before (M1.5 funnel, src/funnel.js).
gamesApi.post('/:slug/play', async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_RE.test(slug) || !isKnownGame(slug)) return c.json({ error: 'invalid game' }, 400);
  if (counterLimited(c, 'play')) return c.json({ error: 'too many requests' }, 429);
  const uid = await viewerId(c);
  const visitor = visitorOf(c, uid);
  const { rowCount } = await pool.query(
    `insert into game_plays (game_id, visitor, user_id) values ($1, $2, $3) on conflict do nothing`,
    [slug, visitor, uid],
  );
  if (uid && rowCount) checkAchievementsLater(uid);
  const len = Number(c.req.header('content-length') || 0);
  const json = (c.req.header('content-type') || '').includes('application/json');
  const src = json && len <= 1024 ? playSource(await readJson(c)) : null;
  if (src) await recordPlayFromPost(src, { gameId: slug, userId: uid, visitor, counted: rowCount > 0 });
  return c.json({ ok: true, counted: rowCount > 0 });
});

gamesApi.put('/:slug/like', requireUser, async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_RE.test(slug)) return c.json({ error: 'invalid game' }, 400);
  const uid = c.get('user').id;
  const { rows: [n] } = await pool.query('select count(*)::int as n from game_likes where user_id = $1', [uid]);
  if (n.n >= 500) return c.json({ error: 'too many likes' }, 429);
  const { rowCount } = await pool.query('insert into game_likes (user_id, game_id) values ($1, $2) on conflict do nothing', [uid, slug]);
  if (rowCount) checkAchievementsLater(uid);
  return c.json((await statsFor([slug], uid))[slug]);
});

gamesApi.delete('/:slug/like', requireUser, async (c) => {
  const slug = c.req.param('slug');
  if (!SLUG_RE.test(slug)) return c.json({ error: 'invalid game' }, 400);
  const uid = c.get('user').id;
  await pool.query('delete from game_likes where user_id = $1 and game_id = $2', [uid, slug]);
  return c.json((await statsFor([slug], uid))[slug]);
});

// ---------------------------------------------------------------- profiles
export const users = new Hono();

// Public profile. Never exposes email.
users.get('/:id', async (c) => {
  const id = c.req.param('id');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid id' }, 400);
  const { rows: [u] } = await pool.query('select id, name, image, "createdAt" as created_at from "user" where id = $1', [id]);
  if (!u) return c.json({ error: 'not found' }, 404);

  // Backfills achievements for players who earned them before this feature existed.
  const stats = await checkAchievements(id);
  const [{ rows: achievements }, { rows: likes }, { rows: comments }] = await Promise.all([
    pool.query('select achievement as id, unlocked_at from user_achievements where user_id = $1 order by unlocked_at', [id]),
    pool.query('select game_id from game_likes where user_id = $1 order by created_at desc', [id]),
    pool.query(
      `select id, target, parent_id, left(body, 200) as body, created_at from comments
       where user_id = $1 and status = 'visible' order by created_at desc limit 10`,
      [id],
    ),
  ]);
  const [session, supporter] = await Promise.all([sessionOf(c), isSupporter(id)]);
  return c.json({
    user: { id: u.id, name: u.name || 'Player', image: u.image || null, created_at: u.created_at, supporter },
    me: session?.user.id === id,
    stats: stats.counts,
    played: stats.played,
    scores: stats.ranks,
    likes: likes.map((l) => l.game_id),
    comments,
    achievements,
  });
});

// Rename yourself: { name } (1–40 chars). Avatar comes from the login provider.
users.patch('/me', requireUser, async (c) => {
  const b = await readJson(c);
  const name = typeof b?.name === 'string' ? b.name.trim().replace(/\s+/g, ' ') : '';
  if (!name || [...name].length > 40 || /[\u0000-\u001F\u007F]/.test(name)) {
    return c.json({ error: 'name must be 1-40 characters' }, 400);
  }
  await pool.query('update "user" set name = $2, "updatedAt" = now() where id = $1', [c.get('user').id, name]);
  return c.json({ name });
});
