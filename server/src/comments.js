// Comments: top-level comments per target (blog slug or game page), one level of replies.
// Public reads; signed-in writes; reports auto-hide a comment after REPORTS_TO_HIDE reports; admins moderate.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { auth } from './auth.js';
import { pool } from './db.js';
import { notify } from './notify.js';
import { checkAchievementsLater } from './community.js';

export const TARGET_RE = /^[A-Za-z0-9_:./-]{1,200}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const CURSOR_TS_RE = /^\d{4}-\d{2}-\d{2}[ T][\d:.]+(Z|[+-]\d{2}(:?\d{2})?)?$/;
const MAX_BODY = 2000; // characters (code points)
const MAX_REASON = 200;
const RATE_WINDOW_SEC = 30;
const RATE_MAX = 5; // new comments per user per window
const REPORTS_TO_HIDE = 3;
const ADMIN_EMAILS = new Set(
  (process.env.COMMENT_ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);

const sessionOf = (c) => auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null);
const viewerId = async (c) => (await sessionOf(c))?.user.id ?? null;
const isAdmin = (user) => !!user?.email && ADMIN_EMAILS.has(user.email.toLowerCase());

const requireUser = async (c, next) => {
  const session = await sessionOf(c);
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', session.user);
  await next();
};

const requireAdmin = async (c, next) => {
  const session = await sessionOf(c);
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  if (!isAdmin(session.user)) return c.json({ error: 'forbidden' }, 403);
  c.set('user', session.user);
  await next();
};

const readJson = async (c) => {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
};

const cleanText = (v) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : '');
const validBody = (s) => s.length > 0 && [...s].length <= MAX_BODY && !CONTROL_RE.test(s);
const validId = (v) => typeof v === 'string' && UUID_RE.test(v);
const validTarget = (v) => typeof v === 'string' && TARGET_RE.test(v);
const bodyTooLarge = bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json({ error: 'body too large' }, 413) });

// Cursor = base64url("<created_at text>|<id>"). Base64 avoids '+' in timezone offsets being read as spaces in a query string.
const encodeCursor = (r) => Buffer.from(`${r.cursor_ts}|${r.id}`).toString('base64url');
const decodeCursor = (s) => {
  const parts = Buffer.from(s, 'base64url').toString().split('|');
  const [ts, id] = parts;
  if (parts.length !== 2 || !CURSOR_TS_RE.test(ts) || !validId(id)) return null;
  return { ts, id };
};

const COLS = `c.id, c.target, c.parent_id, c.user_id, c.body, c.status, c.created_at, c.edited_at,
  c.created_at::text as cursor_ts, u.name, u.image,
  (select count(*)::int from comments r where r.parent_id = c.id and r.status = 'visible') as reply_count`;
const FROM = 'from comments c join "user" u on u.id = c.user_id';

const shape = (r, uid) => ({
  id: r.id,
  target: r.target,
  parent_id: r.parent_id,
  body: r.body,
  created_at: r.created_at,
  edited_at: r.edited_at,
  reply_count: r.reply_count ?? 0,
  me: !!uid && r.user_id === uid,
  author: { id: r.user_id, name: r.name || 'Player', image: r.image || null },
});

const loadOne = async (id) =>
  (await pool.query(`select ${COLS} ${FROM} where c.id = $1`, [id])).rows[0];

export const comments = new Hono();

// Top-level visible comments for a target, newest first. ?target=&limit=(max 50)&cursor=
comments.get('/', async (c) => {
  const target = c.req.query('target');
  if (!validTarget(target)) return c.json({ error: 'invalid target' }, 400);
  const limit = Math.min(Math.max(parseInt(c.req.query('limit'), 10) || 20, 1), 50);

  const params = [target, limit + 1];
  let cursorSql = '';
  const cursorRaw = c.req.query('cursor');
  if (cursorRaw) {
    const cur = decodeCursor(cursorRaw);
    if (!cur) return c.json({ error: 'invalid cursor' }, 400);
    params.push(cur.ts, cur.id);
    cursorSql = 'and (c.created_at, c.id) < ($3::timestamptz, $4::uuid)';
  }

  const { rows } = await pool.query(
    `select ${COLS} ${FROM}
     where c.target = $1 and c.parent_id is null and c.status = 'visible' ${cursorSql}
     order by c.created_at desc, c.id desc
     limit $2`,
    params,
  );
  const page = rows.slice(0, limit);
  const uid = await viewerId(c);
  return c.json({
    comments: page.map((r) => shape(r, uid)),
    next_cursor: rows.length > limit ? encodeCursor(page[page.length - 1]) : null,
  });
});

// Replies to one top-level comment, oldest first (max 100).
comments.get('/:id/replies', async (c) => {
  const id = c.req.param('id');
  if (!validId(id)) return c.json({ error: 'invalid id' }, 400);
  const { rows } = await pool.query(
    `select ${COLS} ${FROM}
     where c.parent_id = $1 and c.status = 'visible'
       and exists (select 1 from comments p where p.id = $1 and p.status = 'visible')
     order by c.created_at asc, c.id asc
     limit 100`,
    [id],
  );
  const uid = await viewerId(c);
  return c.json({ replies: rows.map((r) => shape(r, uid)) });
});

// Create a comment or a reply. Body: { target, body, parent_id? }
comments.post('/', requireUser, bodyTooLarge, async (c) => {
  const user = c.get('user');
  const b = await readJson(c);
  if (!b || typeof b !== 'object') return c.json({ error: 'invalid json' }, 400);
  if (!validTarget(b.target)) return c.json({ error: 'invalid target' }, 400);
  const body = cleanText(b.body);
  if (!validBody(body)) return c.json({ error: `body must be 1-${MAX_BODY} characters of text` }, 400);
  const parentId = b.parent_id ?? null;
  if (parentId !== null && !validId(parentId)) return c.json({ error: 'invalid parent_id' }, 400);

  const {
    rows: [recent],
  } = await pool.query(
    `select count(*)::int as n from comments
     where user_id = $1 and created_at > now() - make_interval(secs => $2)`,
    [user.id, RATE_WINDOW_SEC],
  );
  if (recent.n >= RATE_MAX) return c.json({ error: 'too many comments, try again shortly' }, 429);

  let parent = null;
  if (parentId) {
    ({
      rows: [parent],
    } = await pool.query('select target, parent_id, status, user_id from comments where id = $1', [parentId]));
    if (!parent || parent.status !== 'visible') return c.json({ error: 'parent not found' }, 404);
    if (parent.target !== b.target) return c.json({ error: 'parent belongs to another target' }, 400);
    if (parent.parent_id) return c.json({ error: 'replies can only be one level deep' }, 400);
  }

  const {
    rows: [created],
  } = await pool.query(
    'insert into comments (target, user_id, parent_id, body) values ($1, $2, $3, $4) returning id',
    [b.target, user.id, parentId, body],
  );
  // Tell the parent's author someone replied (not when replying to yourself).
  if (parent && parent.user_id !== user.id) {
    await notify(parent.user_id, 'reply', {
      comment_id: created.id,
      parent_id: parentId,
      target: b.target,
      excerpt: [...body].slice(0, 140).join(''),
      by: { id: user.id, name: user.name || 'Player' },
    });
  }
  checkAchievementsLater(user.id);
  return c.json(shape(await loadOne(created.id), user.id), 201);
});

// Edit your own comment.
comments.patch('/:id', requireUser, bodyTooLarge, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!validId(id)) return c.json({ error: 'invalid id' }, 400);
  const b = await readJson(c);
  const body = cleanText(b?.body);
  if (!validBody(body)) return c.json({ error: `body must be 1-${MAX_BODY} characters of text` }, 400);

  const {
    rows: [owner],
  } = await pool.query('select user_id from comments where id = $1', [id]);
  if (!owner) return c.json({ error: 'not found' }, 404);
  if (owner.user_id !== user.id) return c.json({ error: 'forbidden' }, 403);

  await pool.query('update comments set body = $2, edited_at = now() where id = $1', [id, body]);
  return c.json(shape(await loadOne(id), user.id));
});

// Delete your own comment (replies cascade). Admins may delete any comment.
comments.delete('/:id', requireUser, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!validId(id)) return c.json({ error: 'invalid id' }, 400);
  const {
    rows: [owner],
  } = await pool.query('select user_id from comments where id = $1', [id]);
  if (!owner) return c.json({ error: 'not found' }, 404);
  if (owner.user_id !== user.id && !isAdmin(user)) return c.json({ error: 'forbidden' }, 403);
  await pool.query('delete from comments where id = $1', [id]);
  return c.json({ ok: true });
});

// Report a comment. Reaching REPORTS_TO_HIDE distinct reporters hides it until an admin restores it.
comments.post('/:id/report', requireUser, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  if (!validId(id)) return c.json({ error: 'invalid id' }, 400);
  const b = await readJson(c);
  const reason = typeof b?.reason === 'string' ? b.reason.trim().slice(0, MAX_REASON) : null;

  const {
    rows: [target],
  } = await pool.query('select user_id, status from comments where id = $1', [id]);
  if (!target || target.status !== 'visible') return c.json({ error: 'not found' }, 404);
  if (target.user_id === user.id) return c.json({ error: 'cannot report your own comment' }, 400);

  await pool.query(
    `insert into comment_reports (comment_id, user_id, reason) values ($1, $2, $3)
     on conflict (comment_id, user_id) do nothing`,
    [id, user.id, reason || null],
  );
  await pool.query(
    `update comments set status = 'hidden'
     where id = $1 and (select count(*) from comment_reports where comment_id = $1) >= $2`,
    [id, REPORTS_TO_HIDE],
  );
  return c.json({ ok: true });
});

// ---- admin moderation (mounted at /api/admin/comments; admin emails from COMMENT_ADMIN_EMAILS) ----
export const adminComments = new Hono();

// Comments with at least one report, most-reported first (includes hidden ones).
adminComments.get('/reported', requireAdmin, async (c) => {
  const { rows } = await pool.query(
    `select c.id, c.target, c.parent_id, c.user_id, c.body, c.status, c.created_at, c.edited_at,
            u.name, u.image, r.report_count
     from comments c
     join "user" u on u.id = c.user_id
     join (select comment_id, count(*)::int as report_count from comment_reports group by comment_id) r
       on r.comment_id = c.id
     order by r.report_count desc, c.created_at desc
     limit 100`,
  );
  return c.json({
    comments: rows.map((r) => ({ ...shape(r, null), status: r.status, report_count: r.report_count })),
  });
});

// Set a comment's visibility: { status: "visible" | "hidden" }
adminComments.patch('/:id', requireAdmin, async (c) => {
  const id = c.req.param('id');
  if (!validId(id)) return c.json({ error: 'invalid id' }, 400);
  const b = await readJson(c);
  if (b?.status !== 'visible' && b?.status !== 'hidden') {
    return c.json({ error: 'status must be visible or hidden' }, 400);
  }
  const { rows } = await pool.query('update comments set status = $2 where id = $1 returning id', [id, b.status]);
  if (!rows[0]) return c.json({ error: 'not found' }, 404);
  return c.json({ id, status: b.status });
});
