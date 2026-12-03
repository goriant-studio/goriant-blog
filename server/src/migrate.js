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

await pool.end();
