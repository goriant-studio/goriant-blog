import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { bodyLimit } from 'hono/body-limit';
import { auth, enabledProviders, isAllowedOrigin } from './auth.js';
import { pool } from './db.js';

const MAX_SAVE_BYTES = 256 * 1024;
const GAME_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

const app = new Hono();

app.use(
  '/api/*',
  cors({
    origin: (origin) => (isAllowedOrigin(origin) ? origin : null),
    credentials: true,
    allowHeaders: ['Content-Type'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    maxAge: 86400,
  }),
);

app.get('/health', async (c) => {
  await pool.query('select 1');
  return c.json({ ok: true });
});

// Which login buttons the frontend should show.
app.get('/api/config', (c) => c.json({ providers: enabledProviders, emailPassword: true }));

app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

// ---- game saves (require a session) ----
const saves = new Hono();

saves.use('*', async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) return c.json({ error: 'unauthorized' }, 401);
  c.set('userId', session.user.id);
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

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'internal error' }, 500);
});

const port = Number(process.env.PORT || 8795);
const hostname = process.env.HOST || '127.0.0.1';
serve({ fetch: app.fetch, port, hostname }, () => console.log(`goriant-api listening on ${hostname}:${port}`));
