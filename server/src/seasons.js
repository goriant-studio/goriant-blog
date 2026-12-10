// Monthly leaderboard seasons (T3.4). A season is a UTC calendar month "YYYY-MM".
// Every score submitted during a month counts for that month's board (best per player per game).
// When a month is over, its season is closed once: the #1 of each game with at least
// CHAMPION_MIN_PLAYERS players gets the `season:<game>:<YYYY-MM>` achievement and a notification.
import { pool } from './db.js';
import { notify } from './notify.js';
import { SCORE_GAME_SLUGS } from './util.js';

export const SEASON_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const CHAMPION_MIN_PLAYERS = 3;

/** "YYYY-MM" of a date in UTC. */
export const seasonOf = (d = new Date()) => d.toISOString().slice(0, 7);

/** The month before `season`. */
export const previousSeason = (season = seasonOf()) => {
  const [y, m] = season.split('-').map(Number);
  return seasonOf(new Date(Date.UTC(y, m - 2, 1)));
};

/** Keeps the player's best score of the current season. */
export const recordSeasonScore = (userId, gameId, score) =>
  pool.query(
    `insert into game_season_scores (season, user_id, game_id, score) values ($1, $2, $3, $4)
     on conflict (season, game_id, user_id) do update
       set score = excluded.score, updated_at = now()
       where excluded.score > game_season_scores.score`,
    [seasonOf(), userId, gameId, score],
  );

/**
 * Closes a finished season once (no-op if already closed or not finished).
 * Returns { season, champions, closed } where `closed` is true only for the call that closed it.
 */
export async function closeSeason(season) {
  if (!SEASON_RE.test(season) || season >= seasonOf()) return { season, champions: [], closed: false };
  const done = await pool.query('select champions from seasons_closed where season = $1', [season]);
  if (done.rows[0]) return { season, champions: done.rows[0].champions, closed: false };

  const { rows } = await pool.query(
    `select s.game_id, s.user_id, s.score, u.name, s.players
     from (
       select *, row_number() over (partition by game_id order by score desc, updated_at asc) as rn,
              count(*) over (partition by game_id) as players
       from game_season_scores where season = $1
     ) s join "user" u on u.id = s.user_id
     where s.rn = 1 and s.players >= $2
     order by s.game_id`,
    [season, CHAMPION_MIN_PLAYERS],
  );
  const champions = rows.map((r) => ({
    game_id: r.game_id,
    slug: SCORE_GAME_SLUGS[r.game_id] ?? null,
    user_id: r.user_id,
    name: r.name || 'Player',
    score: Number(r.score),
    players: Number(r.players),
  }));

  // The insert is the lock: only one caller closes the season.
  const { rowCount } = await pool.query(
    'insert into seasons_closed (season, champions) values ($1, $2) on conflict do nothing',
    [season, JSON.stringify(champions)],
  );
  if (!rowCount) return closeSeason(season);
  for (const ch of champions) {
    const id = `season:${ch.slug ?? ch.game_id}:${season}`;
    const { rowCount: isNew } = await pool.query(
      'insert into user_achievements (user_id, achievement) values ($1, $2) on conflict do nothing',
      [ch.user_id, id],
    );
    if (isNew) await notify(ch.user_id, 'achievement', { id });
  }
  return { season, champions, closed: true };
}

// Closes last month's season the first time anything asks after the month ends (no cron needed).
let lastChecked = '';
export const closePreviousSeasonLater = () => {
  const prev = previousSeason();
  if (lastChecked === prev) return;
  lastChecked = prev;
  closeSeason(prev).catch((e) => {
    lastChecked = '';
    console.error('closeSeason', e);
  });
};
