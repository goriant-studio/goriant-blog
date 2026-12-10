// Supporters (public credits + "am I a supporter") and the admin revenue log.
import { Hono } from 'hono';
import { pool } from './db.js';
import { notify } from './notify.js';
import { logAdmin, readJson, requireAdmin, sessionOf, USER_ID_RE } from './util.js';

/** SQL condition: supporter row `s` is active. */
export const ACTIVE_SUPPORTER = '(s.until is null or s.until > now())';

export const REVENUE_SOURCES = ['neon_shop', 'adsense', 'tips', 'membership', 'itch', 'portal', 'steam', 'affiliate', 'other'];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const AMOUNT_RE = /^\d{1,12}(\.\d{1,2})?$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isSupporter = async (userId) => {
  const { rowCount } = await pool.query(`select 1 from supporters s where s.user_id = $1 and ${ACTIVE_SUPPORTER}`, [userId]);
  return rowCount > 0;
};

// ---------------------------------------------------------------- public: /api/supporters
export const supporters = new Hono();

// Credits list: active supporters, longest first (max 200). Never exposes email or notes.
supporters.get('/', async (c) => {
  const { rows } = await pool.query(
    `select u.id, u.name, u.image, s.since
     from supporters s join "user" u on u.id = s.user_id
     where ${ACTIVE_SUPPORTER}
     order by s.since asc limit 200`,
  );
  c.header('Cache-Control', 'public, max-age=300');
  return c.json({ supporters: rows.map((r) => ({ id: r.id, name: r.name || 'Player', image: r.image || null, since: r.since })) });
});

// { supporter: bool } for the current visitor (false for guests). Games use it to turn ads off.
supporters.get('/me', async (c) => {
  c.header('Cache-Control', 'private, no-store');
  const session = await sessionOf(c);
  return c.json({ supporter: session ? await isSupporter(session.user.id) : false });
});

// ---------------------------------------------------------------- admin: /api/admin/money
export const adminMoney = new Hono();
adminMoney.use('*', requireAdmin);

const parseUntil = (v) => {
  if (v == null || v === '') return { ok: true, value: null };
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? { ok: false } : { ok: true, value: d.toISOString() };
};

// Grant or update a supporter: { note?, until? (ISO date, empty = no end) }. Logged as supporter.grant.
// First grant also unlocks the `supporter` achievement (kept after the support ends).
adminMoney.post('/supporters/:userId', async (c) => {
  const id = c.req.param('userId');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid user id' }, 400);
  const b = (await readJson(c)) ?? {};
  const note = b.note == null || b.note === '' ? null : String(b.note).trim();
  if (note && note.length > 200) return c.json({ error: 'note must be at most 200 characters' }, 400);
  const until = parseUntil(b.until);
  if (!until.ok) return c.json({ error: 'invalid until date' }, 400);

  const { rows: [user] } = await pool.query('select id from "user" where id = $1', [id]);
  if (!user) return c.json({ error: 'not found' }, 404);

  await pool.query(
    `insert into supporters (user_id, note, until, granted_by) values ($1, $2, $3, $4)
     on conflict (user_id) do update set note = excluded.note, until = excluded.until, granted_by = excluded.granted_by`,
    [id, note, until.value, c.get('user').id],
  );
  const { rowCount } = await pool.query(
    `insert into user_achievements (user_id, achievement) values ($1, 'supporter') on conflict do nothing`,
    [id],
  );
  if (rowCount) await notify(id, 'achievement', { id: 'supporter' });
  await logAdmin(c, 'supporter.grant', id, { note, until: until.value });
  return c.json({ ok: true, supporter: { user_id: id, note, until: until.value } });
});

// End a supporter's badge now (the achievement stays). Logged as supporter.revoke.
adminMoney.delete('/supporters/:userId', async (c) => {
  const id = c.req.param('userId');
  if (!USER_ID_RE.test(id)) return c.json({ error: 'invalid user id' }, 400);
  const { rowCount } = await pool.query('delete from supporters where user_id = $1', [id]);
  if (!rowCount) return c.json({ error: 'not found' }, 404);
  await logAdmin(c, 'supporter.revoke', id);
  return c.json({ ok: true });
});

// All supporters with notes (admin view), newest first.
adminMoney.get('/supporters', async (c) => {
  const { rows } = await pool.query(
    `select s.user_id, u.name, u.email, s.note, s.since, s.until, ${ACTIVE_SUPPORTER} as active
     from supporters s join "user" u on u.id = s.user_id
     order by s.since desc limit 500`,
  );
  return c.json({ supporters: rows });
});

// Revenue log. ?months= 1-60 (default 12). Returns entries plus totals per month and currency.
adminMoney.get('/revenue', async (c) => {
  const raw = c.req.query('months');
  const months = raw === undefined || raw === '' ? 12 : /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  if (months < 1 || months > 60) return c.json({ error: 'months must be 1-60' }, 400);
  const since = `date_trunc('month', current_date) - make_interval(months => $1::int - 1)`;
  const [entries, totals] = await Promise.all([
    pool.query(
      `select r.id, to_char(r.month, 'YYYY-MM') as month, r.source, r.amount::text as amount, r.currency, r.note,
              r.created_at, u.name as created_by_name
       from revenue_entries r left join "user" u on u.id = r.created_by
       where r.month >= ${since}
       order by r.month desc, r.created_at desc`,
      [months],
    ),
    pool.query(
      `select to_char(month, 'YYYY-MM') as month, currency, sum(amount)::text as total
       from revenue_entries where month >= ${since}
       group by month, currency order by month desc, currency`,
      [months],
    ),
  ]);
  return c.json({ months, sources: REVENUE_SOURCES, entries: entries.rows, totals: totals.rows });
});

// Add an entry: { month: "YYYY-MM", source, amount: "12.50", currency: "USD", note? }. Logged as revenue.add.
adminMoney.post('/revenue', async (c) => {
  const b = (await readJson(c)) ?? {};
  const month = String(b.month ?? '');
  const source = String(b.source ?? '');
  const amount = String(b.amount ?? '').trim();
  const currency = String(b.currency ?? '').trim().toUpperCase();
  const note = b.note == null || b.note === '' ? null : String(b.note).trim();
  if (!MONTH_RE.test(month)) return c.json({ error: 'month must be YYYY-MM' }, 400);
  if (!REVENUE_SOURCES.includes(source)) return c.json({ error: `source must be one of ${REVENUE_SOURCES.join(', ')}` }, 400);
  if (!AMOUNT_RE.test(amount)) return c.json({ error: 'amount must be a positive number with at most 2 decimals' }, 400);
  if (!/^[A-Z]{3}$/.test(currency)) return c.json({ error: 'currency must be a 3-letter code' }, 400);
  if (note && note.length > 200) return c.json({ error: 'note must be at most 200 characters' }, 400);

  const { rows: [row] } = await pool.query(
    `insert into revenue_entries (month, source, amount, currency, note, created_by)
     values (($1 || '-01')::date, $2, $3::numeric, $4, $5, $6)
     returning id, to_char(month, 'YYYY-MM') as month, source, amount::text as amount, currency, note, created_at`,
    [month, source, amount, currency, note, c.get('user').id],
  );
  await logAdmin(c, 'revenue.add', row.id, { month, source, amount, currency });
  return c.json({ entry: row });
});

adminMoney.delete('/revenue/:id', async (c) => {
  const id = c.req.param('id');
  if (!UUID_RE.test(id)) return c.json({ error: 'invalid id' }, 400);
  const { rows: [row] } = await pool.query(
    `delete from revenue_entries where id = $1 returning to_char(month, 'YYYY-MM') as month, source, amount::text as amount, currency`,
    [id],
  );
  if (!row) return c.json({ error: 'not found' }, 404);
  await logAdmin(c, 'revenue.delete', id, row);
  return c.json({ ok: true });
});
