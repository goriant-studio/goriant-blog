// Supporters (public credits + "am I a supporter"), the admin revenue log and the Ko-fi webhook.
import { timingSafeEqual } from 'node:crypto';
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

/** Days of supporter badge each Ko-fi payment (tip or monthly membership) adds. */
export const SUPPORT_DAYS = 31;

/**
 * Turns the badge on (or extends it) by `days` from max(now, current end). A badge without an end
 * date (granted by an admin) stays without one. Unlocks the `supporter` achievement once.
 */
export async function extendSupporter(userId, days, note) {
  await pool.query(
    `insert into supporters (user_id, note, until) values ($1, $2, now() + make_interval(days => $3::int))
     on conflict (user_id) do update set
       note = coalesce(excluded.note, supporters.note),
       until = case when supporters.until is null then null
                    else greatest(supporters.until, now()) + make_interval(days => $3::int) end`,
    [userId, note, days],
  );
  const { rowCount } = await pool.query(
    `insert into user_achievements (user_id, achievement) values ($1, 'supporter') on conflict do nothing`,
    [userId],
  );
  if (rowCount) await notify(userId, 'achievement', { id: 'supporter' });
}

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

// ---------------------------------------------------------------- Ko-fi: /api/webhooks/kofi (T3.5)
// Ko-fi → Settings → API → Webhook URL https://api.goriant.com/api/webhooks/kofi ; the verification token
// goes in KOFI_VERIFICATION_TOKEN. Ko-fi POSTs a form with one field `data` (JSON). Every payment is
// stored once (by transaction id), added to the revenue log, and — when its email matches a verified goriant.com
// account — turns that player's supporter badge on for SUPPORT_DAYS days (extended by each payment).
export const webhooks = new Hono();

const tokenMatches = (given) => {
  const expected = process.env.KOFI_VERIFICATION_TOKEN || '';
  if (!expected || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};

const monthOf = (iso) => {
  const d = new Date(iso);
  return (Number.isNaN(d.getTime()) ? new Date() : d).toISOString().slice(0, 7);
};

webhooks.post('/kofi', async (c) => {
  let data = null;
  try {
    const form = await c.req.parseBody();
    data = JSON.parse(String(form.data ?? ''));
  } catch {
    return c.json({ error: 'invalid payload' }, 400);
  }
  if (!tokenMatches(data?.verification_token)) return c.json({ error: 'unauthorized' }, 401);

  const id = String(data.kofi_transaction_id ?? '').slice(0, 100);
  const amount = String(data.amount ?? '').trim();
  const currency = String(data.currency ?? '').trim().toUpperCase();
  if (!id || !AMOUNT_RE.test(amount) || !/^[A-Z]{3}$/.test(currency)) return c.json({ error: 'invalid payment' }, 400);
  const email = typeof data.email === 'string' ? data.email.trim().toLowerCase().slice(0, 320) : null;
  const sub = data.is_subscription_payment === true;
  const name = typeof data.from_name === 'string' ? data.from_name.trim().slice(0, 100) : null;

  // Verified addresses only: email/password sign-up does not verify, so anyone could claim a payer's address.
  // Unmatched payments stay in the admin list and can be linked by hand (/payments/:id/link).
  const { rows: [user] } = email
    ? await pool.query('select id from "user" where lower(email) = $1 and "emailVerified" = true limit 1', [email])
    : { rows: [] };
  const { rowCount } = await pool.query(
    `insert into support_payments (id, provider, type, email, from_name, amount, currency, is_subscription, tier_name, message, user_id, created_at)
     values ($1, 'kofi', $2, $3, $4, $5::numeric, $6, $7, $8, $9, $10, coalesce($11::timestamptz, now()))
     on conflict (id) do nothing`,
    [
      id, String(data.type ?? 'Donation').slice(0, 40), email, name, amount, currency, sub,
      typeof data.tier_name === 'string' ? data.tier_name.slice(0, 100) : null,
      typeof data.message === 'string' ? data.message.slice(0, 500) : null,
      user?.id ?? null, Number.isNaN(Date.parse(data.timestamp)) ? null : data.timestamp,
    ],
  );
  if (!rowCount) return c.json({ ok: true, duplicate: true }); // Ko-fi retries: never count twice

  await pool.query(
    `insert into revenue_entries (month, source, amount, currency, note)
     values (($1 || '-01')::date, $2, $3::numeric, $4, $5)`,
    [monthOf(data.timestamp), sub ? 'membership' : 'tips', amount, currency, `Ko-fi ${id}${name ? ` · ${name}` : ''}`.slice(0, 200)],
  );
  if (user) await extendSupporter(user.id, SUPPORT_DAYS, `Ko-fi${sub ? ' membership' : ''}`);
  return c.json({ ok: true, matched: !!user });
});

// Ko-fi payments, newest first; unmatched ones can be linked to a player by an admin.
adminMoney.get('/payments', async (c) => {
  const { rows } = await pool.query(
    `select p.id, p.type, p.email, p.from_name, p.amount::text as amount, p.currency, p.is_subscription, p.tier_name,
            p.message, p.created_at, p.user_id, u.name as user_name
     from support_payments p left join "user" u on u.id = p.user_id
     order by p.created_at desc limit 100`,
  );
  return c.json({ payments: rows });
});

// Link a payment to a player (e.g. they used another email on Ko-fi): { user_id }. Turns the badge on.
adminMoney.post('/payments/:id/link', async (c) => {
  const id = c.req.param('id');
  const b = (await readJson(c)) ?? {};
  const userId = String(b.user_id ?? '');
  if (!USER_ID_RE.test(userId)) return c.json({ error: 'invalid user id' }, 400);
  const { rows: [user] } = await pool.query('select id from "user" where id = $1', [userId]);
  if (!user) return c.json({ error: 'user not found' }, 404);
  const { rows: [p] } = await pool.query(
    'update support_payments set user_id = $2 where id = $1 and user_id is null returning is_subscription',
    [id, userId],
  );
  if (!p) return c.json({ error: 'payment not found or already linked' }, 404);
  await extendSupporter(userId, SUPPORT_DAYS, `Ko-fi${p.is_subscription ? ' membership' : ''}`);
  await logAdmin(c, 'payment.link', userId, { payment: id });
  return c.json({ ok: true });
});
