// Retention for site_visits: rows older than one year are deleted, newer ones stay.
// Talks to the database directly (after `npm run migrate`):
//   DATABASE_URL=postgres://... node test/traffic-retention.mjs
import assert from 'node:assert/strict';
import { pool } from '../src/db.js';
import { pruneOldVisits } from '../src/traffic.js';

const visitor = `ci-retention-${Date.now()}`;
const insert = (age) =>
  pool.query(
    `insert into site_visits (visitor, source, medium, landing, day, created_at)
     values ($1, 'ci', 'test', $2, current_date - $3::interval, now() - $3::interval)`,
    [visitor, `/${age.replace(' ', '-')}`, age],
  );

await insert('400 days');
await insert('370 days'); // not 366: in a leap year, 1 year back can be 366 days
await insert('300 days');
await insert('1 day');

const deleted = await pruneOldVisits();
assert.ok(deleted >= 2, `deleted ${deleted}`);
const { rows } = await pool.query('select landing from site_visits where visitor = $1 order by landing', [visitor]);
assert.deepEqual(rows.map((r) => r.landing), ['/1-day', '/300-days']);

await pool.query('delete from site_visits where visitor = $1', [visitor]);
await pool.end();
console.log('traffic retention test passed');
