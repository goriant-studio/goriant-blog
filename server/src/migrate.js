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

// Comments: top-level (parent_id null) or one-level replies; reports auto-hide via the API.
await pool.query(`
  create table if not exists comments (
    id         uuid        primary key default gen_random_uuid(),
    target     text        not null check (char_length(target) between 1 and 200),
    user_id    text        not null references "user"(id) on delete cascade,
    parent_id  uuid        references comments(id) on delete cascade,
    body       text        not null check (char_length(body) between 1 and 2000),
    status     text        not null default 'visible' check (status in ('visible', 'hidden')),
    created_at timestamptz not null default now(),
    edited_at  timestamptz
  );
  create index if not exists comments_target_idx on comments (target, created_at desc, id desc) where parent_id is null;
  create index if not exists comments_parent_idx on comments (parent_id, created_at, id);
  create index if not exists comments_user_recent_idx on comments (user_id, created_at);

  create table if not exists comment_reports (
    comment_id uuid        not null references comments(id) on delete cascade,
    user_id    text        not null references "user"(id) on delete cascade,
    reason     text,
    created_at timestamptz not null default now(),
    primary key (comment_id, user_id)
  );
`);
console.log('comments: ok');

await pool.end();
