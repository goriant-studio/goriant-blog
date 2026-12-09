// Small helpers shared by the route modules.
import { auth } from './auth.js';
import { pool } from './db.js';

// Returns the session, or null when signed out or when the user is banned (banned users act as guests).
export const sessionOf = async (c) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers }).catch(() => null);
  if (!session) return null;
  const { rowCount } = await pool.query('select 1 from user_bans where user_id = $1', [session.user.id]);
  return rowCount ? null : session;
};
export const viewerId = async (c) => (await sessionOf(c))?.user.id ?? null;

export const ADMIN_EMAILS = new Set(
  (process.env.COMMENT_ADMIN_EMAILS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),
);
export const isAdmin = (user) => !!user?.email && ADMIN_EMAILS.has(user.email.toLowerCase());

/** Middleware: 401 unless signed in; sets c.get('user'). */
export const requireUser = async (c, next) => {
  const session = await sessionOf(c);
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  c.set('user', session.user);
  await next();
};

/** Middleware: 401 unless signed in, 403 unless admin; sets c.get('user'). */
export const requireAdmin = async (c, next) => {
  const session = await sessionOf(c);
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  if (!isAdmin(session.user)) return c.json({ error: 'forbidden' }, 403);
  c.set('user', session.user);
  await next();
};

/** Records an admin action; never throws (logging must not break the request). */
export const logAdmin = async (c, action, target, data = {}) => {
  try {
    await pool.query(
      'insert into admin_actions (admin_id, action, target, data) values ($1, $2, $3, $4)',
      [c.get('user')?.id ?? null, action, target ?? null, JSON.stringify(data)],
    );
  } catch (err) {
    console.error('logAdmin failed:', err);
  }
};

export const readJson = async (c) => {
  try {
    return await c.req.json();
  } catch {
    return null;
  }
};

/** Site game slug, e.g. "juice-fruit". */
export const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Better Auth user ids. */
export const USER_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

/** Score/save game ids used by the games themselves → site slug. */
export const SCORE_GAME_SLUGS = {
  Snake3D: 'snake-3d',
  JuiceFruite: 'juice-fruit',
  Maze: 'maze-escape',
  NeonSurvivor: 'neon-survivor',
};
