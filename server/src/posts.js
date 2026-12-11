// Blog post views (B4.1) and reactions (B4.2). Posts are keyed by slug, shared by the EN and VI versions.
// Visitors are the signed-in user ("u:<id>") or a salted IP+UA hash ("a:<hash>"), as for game plays.
import { Hono } from 'hono';
import { pool } from './db.js';
import { visitorOf } from './community.js';
import { isKnownPost } from './known-slugs.js';
import { counterLimited, viewerId } from './util.js';

export const POST_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,199}$/;
export const REACTIONS = ['fire', 'game', 'idea', 'heart'];
const MAX_REACTIONS_PER_VISITOR = 2000;

export const postsApi = new Hono();

const statsFor = async (slugs, visitor) => {
  const [{ rows: views }, { rows: reacts }, { rows: mine }] = await Promise.all([
    pool.query(
      `select s.slug, (select count(*) from post_views v where v.slug = s.slug)::int as views
       from unnest($1::text[]) as s(slug)`,
      [slugs],
    ),
    pool.query('select slug, kind, count(*)::int as n from post_reactions where slug = any($1) group by slug, kind', [slugs]),
    pool.query('select slug, kind from post_reactions where slug = any($1) and visitor = $2', [slugs, visitor]),
  ]);
  const out = Object.fromEntries(
    views.map((v) => [v.slug, { views: v.views, reactions: Object.fromEntries(REACTIONS.map((k) => [k, 0])), mine: [] }]),
  );
  for (const r of reacts) out[r.slug].reactions[r.kind] = r.n;
  for (const r of mine) out[r.slug].mine.push(r.kind);
  return out;
};

const slugParam = (c) => {
  const slug = c.req.param('slug');
  return POST_SLUG_RE.test(slug) && isKnownPost(slug) ? slug : null;
};

// ?ids=a,b,c (max 50) → { stats: { slug: { views, reactions: { fire, game, idea, heart }, mine: [kind] } } }
postsApi.get('/stats', async (c) => {
  const slugs = [...new Set((c.req.query('ids') || '').split(',').filter((s) => POST_SLUG_RE.test(s)))].slice(0, 50);
  if (!slugs.length) return c.json({ error: 'ids required' }, 400);
  c.header('Cache-Control', 'private, max-age=30');
  return c.json({ stats: await statsFor(slugs, visitorOf(c, await viewerId(c))) });
});

// Most viewed posts: ?days=1..365 (default 30), ?limit=1..20 (default 5) → { days, posts: [{ slug, views }] }
postsApi.get('/popular', async (c) => {
  const days = Math.min(Math.max(parseInt(c.req.query('days'), 10) || 30, 1), 365);
  const limit = Math.min(Math.max(parseInt(c.req.query('limit'), 10) || 5, 1), 20);
  const { rows } = await pool.query(
    `select slug, count(*)::int as views from post_views
     where day > current_date - $1::int group by slug order by views desc, slug limit $2`,
    [days, limit],
  );
  c.header('Cache-Control', 'public, max-age=300');
  return c.json({ days, posts: rows });
});

// One view per visitor per post per day.
postsApi.post('/:slug/view', async (c) => {
  const slug = slugParam(c);
  if (!slug) return c.json({ error: 'invalid slug' }, 400);
  if (counterLimited(c, 'view')) return c.json({ error: 'too many requests' }, 429);
  const { rowCount } = await pool.query(
    'insert into post_views (slug, visitor) values ($1, $2) on conflict do nothing',
    [slug, visitorOf(c, await viewerId(c))],
  );
  return c.json({ ok: true, counted: rowCount > 0 });
});

// React / un-react. Guests can react too (by visitor hash); signed-in reactions also keep the user id.
const react = (on) => async (c) => {
  const slug = slugParam(c);
  const kind = c.req.param('kind');
  if (!slug) return c.json({ error: 'invalid slug' }, 400);
  if (!REACTIONS.includes(kind)) return c.json({ error: `kind must be one of ${REACTIONS.join(', ')}` }, 400);
  if (counterLimited(c, 'react')) return c.json({ error: 'too many requests' }, 429);
  const uid = await viewerId(c);
  const visitor = visitorOf(c, uid);
  if (on) {
    const { rows: [n] } = await pool.query('select count(*)::int as n from post_reactions where visitor = $1', [visitor]);
    if (n.n >= MAX_REACTIONS_PER_VISITOR) return c.json({ error: 'too many reactions' }, 429);
    await pool.query(
      'insert into post_reactions (slug, kind, visitor, user_id) values ($1, $2, $3, $4) on conflict do nothing',
      [slug, kind, visitor, uid],
    );
  } else {
    await pool.query('delete from post_reactions where slug = $1 and kind = $2 and visitor = $3', [slug, kind, visitor]);
  }
  return c.json((await statsFor([slug], visitor))[slug]);
};
postsApi.put('/:slug/reactions/:kind', react(true));
postsApi.delete('/:slug/reactions/:kind', react(false));
