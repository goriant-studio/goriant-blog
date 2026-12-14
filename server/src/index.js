import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { auth, enabledProviders, isAllowedOrigin, SIWE_DOMAIN, siweEnabled } from './auth.js';
import { roninChain } from './ronin.js';
import { pool } from './db.js';
import { comments, adminComments } from './comments.js';
import { checkAchievementsLater, gamesApi, users } from './community.js';
import { announcements, follows, notifications } from './notify.js';
import { admin } from './admin.js';
import { wallets } from './wallets.js';
import { adminMoney, supporters, webhooks } from './monetization.js';
import { closePreviousSeasonLater, recordSeasonScore, seasonOf, SEASON_RE } from './seasons.js';
import { adminDigest } from './digest.js';
import { postsApi } from './posts.js';
import { subscribe } from './subscribers.js';
import { adminTraffic, startVisitRetention, track } from './traffic.js';
import { brief } from './brief.js';
import { funnel } from './funnel.js';
import { xpost } from './xpost.js';
import { adminMarketing, emit, marketing, nudges, recordOvertakes, startMarketingWorker } from './marketing.js';
import { push, pushPublicKey } from './push.js';
import { limiter, requireUser, viewerId } from './util.js';

const MAX_SAVE_BYTES = 256 * 1024;
const GAME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const app = new Hono();

app.use(
  '/api/*',
  cors({
    origin: (origin) => (isAllowedOrigin(origin) ? origin : null),
    credentials: true,
    allowHeaders: ['Content-Type'],
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/health', async (c) => {
  await pool.query('select 1');
  return c.json({ ok: true });
});

// Which login buttons the frontend should show. siwe: what a Sign in with Ronin message must contain, or null when off.
const siweConfig = siweEnabled ? { domain: SIWE_DOMAIN, chainId: roninChain.id } : null;
// push: VAPID public key for Web Push subscriptions, or null while push is off (see push.js).
app.get('/api/config', (c) => {
  const publicKey = pushPublicKey();
  return c.json({ providers: enabledProviders, emailPassword: true, siwe: siweConfig, push: publicKey ? { publicKey } : null });
});

// Wallet sign-in stays dark until SIWE_ENABLED=1 (the plugin is always registered for its schema).
app.all('/api/auth/siwe/*', async (c, next) => (siweEnabled ? next() : c.json({ error: 'not found' }, 404)));
app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

// ---- game saves (require a session; banned players act as signed out) ----
const saves = new Hono();

saves.use('*', requireUser, async (c, next) => {
  c.set('userId', c.get('user').id);
  await next();
});

saves.use('/:gameId', async (c, next) => {
  if (!GAME_ID_RE.test(c.req.param('gameId'))) return c.json({ error: 'invalid gameId' }, 400);
  await next();
});

saves.get('/', async (c) => {
  const { rows } = await pool.query(
    'select game_id, version, updated_at from game_saves where user_id = $1 order by updated_at desc',
    [c.get('userId')],
  );
  return c.json({ saves: rows });
});

saves.get('/:gameId', async (c) => {
  const { rows } = await pool.query(
    'select data, version, updated_at from game_saves where user_id = $1 and game_id = $2',
    [c.get('userId'), c.req.param('gameId')],
  );
  if (!rows[0]) return c.json({ error: 'not found' }, 404);
  return c.json(rows[0]);
});

saves.put(
  '/:gameId',
  bodyLimit({ maxSize: MAX_SAVE_BYTES, onError: (c) => c.json({ error: 'save too large' }, 413) }),
  async (c) => {
    let body;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'invalid json' }, 400);
    }
    if (body === null || typeof body !== 'object' || !('data' in body)) {
      return c.json({ error: 'body must be {"data": ...}' }, 400);
    }
    const { rows } = await pool.query(
      `insert into game_saves (user_id, game_id, data)
       values ($1, $2, $3)
       on conflict (user_id, game_id)
       do update set data = excluded.data, version = game_saves.version + 1, updated_at = now()
       returning version, updated_at`,
      [c.get('userId'), c.req.param('gameId'), JSON.stringify(body.data)],
    );
    return c.json(rows[0]);
  },
);

saves.delete('/:gameId', async (c) => {
  await pool.query('delete from game_saves where user_id = $1 and game_id = $2', [
    c.get('userId'),
    c.req.param('gameId'),
  ]);
  return c.json({ ok: true });
});

app.route('/api/saves', saves);

// ---- leaderboard ----
// Scores come from the browser, so they can only be bounded, not proven: a cap per game (well above a real
// best), and a per-player submit rate. SCORE_CAPS="Game:cap,..." overrides/extends the defaults below.
// In production only these game ids are accepted (SCORE_GAME_IDS="Id1,Id2" adds more, with DEFAULT_SCORE_CAP).
const SCORE_CAPS = {
  Snake3D: 10_000, // 20×20 grid, 10 points a food → ~4,000 at most
  JuiceFruite: 10_000, // best level reached
  Maze: 100_000,
  NeonSurvivor: 10_000_000,
};
const DEFAULT_SCORE_CAP = 1_000_000;
for (const pair of (process.env.SCORE_CAPS || '').split(',')) {
  const [id, cap] = pair.split(':').map((s) => s?.trim());
  if (id && GAME_ID_RE.test(id) && Number.isSafeInteger(Number(cap)) && Number(cap) > 0) SCORE_CAPS[id] = Number(cap);
}
const SCORE_GAME_IDS = new Set([
  ...Object.keys(SCORE_CAPS),
  ...(process.env.SCORE_GAME_IDS || '').split(',').map((s) => s.trim()).filter(Boolean),
]);
const strictScoreGames = process.env.NODE_ENV === 'production';
const scoreLimited = limiter(Number(process.env.SCORE_SUBMITS_PER_MIN) || 20, 60_000);
const clampLimit = (v, def) => Math.min(Math.max(parseInt(v, 10) || def, 1), 50);

// Submit a score; only the player's best per game is kept.
app.put('/api/scores/:gameId', requireUser, async (c) => {
  const uid = c.get('user').id;
  const gameId = c.req.param('gameId');
  if (!GAME_ID_RE.test(gameId)) return c.json({ error: 'invalid gameId' }, 400);
  if (strictScoreGames && !SCORE_GAME_IDS.has(gameId)) return c.json({ error: 'unknown game' }, 400);
  if (scoreLimited(uid)) return c.json({ error: 'too many score submits' }, 429);
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: 'invalid json' }, 400);
  }
  const score = body?.score;
  const cap = SCORE_CAPS[gameId] ?? DEFAULT_SCORE_CAP;
  if (!Number.isSafeInteger(score) || score < 0 || score > cap) {
    return c.json({ error: `score must be an integer from 0 to ${cap}` }, 400);
  }
  const { rows } = await pool.query(
    `insert into game_scores (user_id, game_id, score)
     values ($1, $2, $3)
     on conflict (user_id, game_id) do update
       set score = excluded.score, updated_at = now()
       where excluded.score > game_scores.score
     returning score`,
    [uid, gameId, score],
  );
  const best = rows[0]
    ? Number(rows[0].score)
    : Number(
        (await pool.query('select score from game_scores where user_id = $1 and game_id = $2', [uid, gameId]))
          .rows[0].score,
      );
  if (rows[0]) checkAchievementsLater(uid);
  // Monthly season board. `sync: true` = re-sending an old best (e.g. on game load), not a new run.
  if (body.sync !== true) {
    const season = seasonOf();
    const { rows: [prev] } = await pool.query(
      'select score from game_season_scores where season = $1 and game_id = $2 and user_id = $3',
      [season, gameId, uid],
    );
    const { rowCount: seasonBest } = await recordSeasonScore(uid, gameId, score);
    // Proactive marketing: players this run pushed out of their top-10 spot get a `score.beaten` event.
    if (seasonBest) recordOvertakes(uid, gameId, prev ? Number(prev.score) : null, score, season);
  }
  emit('score.submit', { userId: uid, props: { game_id: gameId, score, improved: !!rows[0], sync: body.sync === true } });
  return c.json({ best, improved: !!rows[0], season: seasonOf() });
});

const publicEntry = (r, i, uid) => ({
  rank: i + 1,
  user_id: r.user_id,
  me: !!uid && r.user_id === uid,
  name: r.name || 'Player',
  image: r.image || null,
  score: Number(r.score),
  updated_at: r.updated_at,
});

/**
 * ?season= absent → all-time board; "current" → this month; "YYYY-MM" → that month.
 * Returns { season: null | "YYYY-MM" } or { error }.
 */
const seasonParam = (c) => {
  const s = c.req.query('season');
  if (s === undefined || s === '') return { season: null };
  if (s === 'current') return { season: seasonOf() };
  return SEASON_RE.test(s) ? { season: s } : { error: 'season must be "current" or YYYY-MM' };
};
// Rows of the chosen board as a subquery with the same columns as game_scores.
const boardSql = (season) =>
  season ? `(select user_id, game_id, score, updated_at from game_season_scores where season = $2)` : 'game_scores';

// Top N for every game that has scores: { season, games: [{ game_id, players, top: [...] }] }
app.get('/api/leaderboard', async (c) => {
  const limit = clampLimit(c.req.query('limit'), 5);
  const { season, error } = seasonParam(c);
  if (error) return c.json({ error }, 400);
  closePreviousSeasonLater();
  const { rows } = await pool.query(
    `select s.game_id, s.user_id, s.score, s.updated_at, u.name, u.image, s.rn, s.players
     from (
       select *, row_number() over w as rn, count(*) over (partition by game_id) as players
       from ${boardSql(season)} b
       window w as (partition by game_id order by score desc, updated_at asc)
     ) s
     join "user" u on u.id = s.user_id
     where s.rn <= $1
     order by s.players desc, s.game_id, s.rn`,
    season ? [limit, season] : [limit],
  );
  const uid = await viewerId(c);
  const games = [];
  for (const r of rows) {
    let g = games[games.length - 1];
    if (!g || g.game_id !== r.game_id) games.push((g = { game_id: r.game_id, players: Number(r.players), top: [] }));
    g.top.push(publicEntry(r, g.top.length, uid));
  }
  return c.json({ season, games });
});

app.get('/api/leaderboard/:gameId', async (c) => {
  const gameId = c.req.param('gameId');
  if (!GAME_ID_RE.test(gameId)) return c.json({ error: 'invalid gameId' }, 400);
  const limit = clampLimit(c.req.query('limit'), 10);
  const { season, error } = seasonParam(c);
  if (error) return c.json({ error }, 400);
  const { rows } = await pool.query(
    season
      ? `select s.user_id, s.score, s.updated_at, u.name, u.image
         from game_season_scores s join "user" u on u.id = s.user_id
         where s.game_id = $1 and s.season = $3
         order by s.score desc, s.updated_at asc
         limit $2`
      : `select s.user_id, s.score, s.updated_at, u.name, u.image
         from game_scores s join "user" u on u.id = s.user_id
         where s.game_id = $1
         order by s.score desc, s.updated_at asc
         limit $2`,
    season ? [gameId, limit, season] : [gameId, limit],
  );
  const uid = await viewerId(c);
  return c.json({ game_id: gameId, season, top: rows.map((r, i) => publicEntry(r, i, uid)) });
});

// ---- Ronin wallets of the signed-in user ----
app.route('/api/wallets', wallets);

// ---- comments ----
app.route('/api/comments', comments);
app.route('/api/admin/comments', adminComments);

// ---- community: plays/likes, profiles + achievements, notifications, follows ----
app.route('/api/games', gamesApi);
app.route('/api/users', users);
app.route('/api/notifications', notifications);
app.route('/api/follows', follows);
app.route('/api/admin/devlogs', announcements);

// ---- blog: post views/reactions (B4.1, B4.2), email-only subscribers (B4.3) ----
app.route('/api/posts', postsApi);
app.route('/api/subscribe', subscribe);

// ---- traffic sources: one beacon per visit (referrer + UTM), admin report ----
app.route('/api/track', track);
app.route('/api/admin/traffic', adminTraffic);

// ---- proactive marketing: on-site nudges, reminder-email opt-out, campaign report (worker: marketing.js) ----
app.route('/api/nudges', nudges);
app.route('/api/marketing', marketing);
app.route('/api/push', push);
app.route('/api/admin/marketing', adminMarketing);
app.route('/api/admin/brief', brief);
app.route('/api/funnel', funnel);
app.route('/api/admin/x', xpost);

// ---- supporters (credits, ad-free check) + admin revenue log ----
app.route('/api/supporters', supporters);
app.route('/api/admin/money', adminMoney);
app.route('/api/admin/digest', adminDigest);
app.route('/api/webhooks', webhooks);

// ---- admin (requireAdmin applies to everything under /api/admin) ----
app.route('/api/admin', admin);

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal error' }, 500);
});

const port = Number(process.env.PORT || 8795);
const hostname = process.env.HOST || '127.0.0.1';
serve({ fetch: app.fetch, port, hostname }, () => console.log(`goriant-api listening on ${hostname}:${port}`));
startVisitRetention();
startMarketingWorker();
