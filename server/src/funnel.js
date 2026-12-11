// Growth Engine M1.5: blog → game → account funnel. The site remembers the post read in the tab (30 min) and sends it
// with a play (POST /api/games/:slug/play body) and once after a new account is made (POST /api/funnel/signup).
// Stored as events: play.from_post { game_id, source_post, lang, place, counted }, signup.from_post { source_post, lang }.
// The daily brief (src/brief.js) groups them per post.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { pool } from './db.js';
import { counterLimited, readJson, requireUser } from './util.js';

/** Post slugs are file names in src/content/blog-{en,vi}. */
const POST_RE = /^[A-Za-z0-9_-]{1,200}$/;
const PLACES = new Set(['post_embed', 'play_page', 'portal']);
/** Only accounts made this recently are credited to a post. */
const NEW_ACCOUNT = '30 minutes';

/** { source_post, lang, place } from a play body, or null without a valid post. */
export const playSource = (b) => {
  if (!b || typeof b !== 'object' || !POST_RE.test(b.source_post || '')) return null;
  return {
    source_post: b.source_post,
    lang: b.lang === 'en' ? 'en' : 'vi',
    place: PLACES.has(b.place) ? b.place : null,
  };
};

const insertEvent = (name, userId, visitor, props) =>
  pool
    .query('insert into events (name, user_id, visitor, props) values ($1, $2, $3, $4)', [name, userId, visitor, JSON.stringify(props)])
    .catch((e) => console.error('funnel event', name, e.message));

/** One play.from_post per visitor, game and post per day (repeat clicks are not new plays). */
export const recordPlayFromPost = (src, { gameId, userId, visitor, counted }) =>
  pool
    .query(
      `insert into events (name, user_id, visitor, props)
       select 'play.from_post', $1, $2, $3::jsonb
       where not exists (
         select 1 from events where name = 'play.from_post' and visitor = $2 and created_at >= current_date
           and props->>'game_id' = $4 and props->>'source_post' = $5)`,
      [userId, visitor, JSON.stringify({ game_id: gameId, ...src, counted }), gameId, src.source_post],
    )
    .catch((e) => console.error('funnel event play.from_post', e.message));

export const funnel = new Hono();

// POST /api/funnel/signup { source_post, lang } (signed in) → 204; recorded once per account, only when the account
// is less than 30 minutes old.
funnel.post('/signup', bodyLimit({ maxSize: 1024, onError: (c) => c.body(null, 413) }), requireUser, async (c) => {
  if (counterLimited(c, 'funnel')) return c.body(null, 429);
  const src = playSource(await readJson(c));
  if (!src) return c.json({ error: 'invalid source_post' }, 400);
  const uid = c.get('user').id;
  const { rows } = await pool.query(
    `select ("createdAt" > now() - interval '${NEW_ACCOUNT}') as fresh,
            exists (select 1 from events where name = 'signup.from_post' and user_id = $1) as done
     from "user" where id = $1`,
    [uid],
  );
  if (rows[0]?.fresh && !rows[0].done) await insertEvent('signup.from_post', uid, `u:${uid}`, { source_post: src.source_post, lang: src.lang });
  return c.body(null, 204);
});
