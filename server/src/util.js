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
// Optional: admins by user id (comma list). Ids cannot be claimed by signing up with someone else's address.
export const ADMIN_USER_IDS = new Set(
  (process.env.ADMIN_USER_IDS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
// The email must be verified: email/password sign-up does not verify addresses, so anyone could register
// an admin's address. OAuth providers (GitHub, Google) mark it verified when the provider reports it verified.
export const isAdmin = (user) =>
  !!user?.id &&
  (ADMIN_USER_IDS.has(user.id) ||
    (user.emailVerified === true && !!user.email && ADMIN_EMAILS.has(user.email.toLowerCase())));

/**
 * Client IP. Only X-Real-IP is trusted: nginx sets it from the real_ip module (CF-Connecting-IP, accepted only
 * from Cloudflare ranges) and overwrites whatever the client sent. Without nginx (dev, CI) it falls back to
 * the socket address. Never read CF-Connecting-IP / X-Forwarded-For directly: anyone can send them.
 */
export const clientIp = (c) =>
  (c.req.header('x-real-ip') || '').trim() || c.env?.incoming?.socket?.remoteAddress || '';

/**
 * In-memory fixed-window limiter: limiter(max, windowMs)(key) → true when over the limit.
 * Per process; old windows are dropped on a timer so the map cannot grow without bound.
 */
export const limiter = (max, windowMs) => {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (now - v.start >= windowMs) hits.delete(k);
  }, windowMs).unref();
  return (key) => {
    const now = Date.now();
    let v = hits.get(key);
    if (!v || now - v.start >= windowMs) {
      if (!v && hits.size >= 100_000) return true; // under a flood, refuse new keys rather than grow
      hits.set(key, (v = { start: now, n: 0 }));
    }
    return ++v.n > max;
  };
};

/**
 * Per-IP limit for the anonymous counters (views, reactions, plays, traffic beacons): the visitor hash includes
 * the User-Agent, which the client chooses, so it cannot be the only key. One budget per group and IP.
 */
const counterHits = limiter(Number(process.env.COUNTER_LIMIT_PER_MIN) || 60, 60_000);
export const counterLimited = (c, group) => counterHits(`${group}|${clientIp(c)}`);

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
