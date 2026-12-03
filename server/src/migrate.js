// Creates/updates Better Auth tables, then the app's own tables. Safe to re-run.
import { getMigrations } from 'better-auth/db/migration';
import { auth } from './auth.js';
import { pool } from './db.js';

const { toBeCreated, toBeAdded, runMigrations } = await getMigrations(auth.options);
if (toBeCreated.length || toBeAdded.length) {
  console.log('better-auth: creating', toBeCreated.map((t) => t.table), 'altering', toBeAdded.map((t) => t.table));
  await runMigrations();
} else {
  console.log('better-auth: schema up to date');
}

await pool.query(`
  create table if not exists game_saves (
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    data       jsonb       not null,
    version    integer     not null default 1,
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id)
  );
`);
console.log('game_saves: ok');

// Leaderboard: one best score per player per game.
await pool.query(`
  create table if not exists game_scores (
    user_id    text        not null references "user"(id) on delete cascade,
    game_id    text        not null,
    score      bigint      not null,
    updated_at timestamptz not null default now(),
    primary key (user_id, game_id)
  );
  create index if not exists game_scores_rank on game_scores (game_id, score desc, updated_at asc);
`);
// Backfill from Snake3D cloud saves ({ best }) made before the leaderboard existed.
await pool.query(`
  insert into game_scores (user_id, game_id, score, updated_at)
  select user_id, game_id, (data->>'best')::bigint, updated_at
  from game_saves
  where game_id = 'Snake3D' and data->>'best' ~ '^[0-9]{1,12}$' and (data->>'best')::bigint > 0
  on conflict (user_id, game_id) do update set score = greatest(game_scores.score, excluded.score);
`);
console.log('game_scores: ok');

await pool.end();
