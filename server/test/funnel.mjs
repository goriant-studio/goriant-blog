// Growth Engine M1.5: blog → game → account funnel (play.from_post, signup.from_post) and its brief section.
// Needs a running API and its DATABASE_URL / BETTER_AUTH_SECRET / BRIEF_TOKEN:
//   DATABASE_URL=... BETTER_AUTH_SECRET=... BRIEF_TOKEN=... API_URL=http://127.0.0.1:8795 node test/funnel.mjs
import assert from 'node:assert/strict';

const { pool } = await import('../src/db.js');

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const SIGNUP_GAP_MS = 11_000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const client = (ua) => {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
        'User-Agent': ua,
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.getSetCookie?.() ?? [];
    if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {}
    return { status: res.status, json, text };
  };
};
const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${r.text}`);
  return r.json;
};

const stamp = Date.now();
const post = `ci-funnel-post-${stamp}`;
const game = `ci-funnel-${stamp}`;
const events = async (name) =>
  (await pool.query(`select user_id, visitor, props from events where name = $1 and props->>'source_post' = $2`, [name, post])).rows;

// ---- plays
const guest = client(`funnel-guest-${stamp}`);
ok(await guest('POST', `/api/games/${game}/play`), 'play without body');
assert.equal((await events('play.from_post')).length, 0, 'no body → nothing credited');
ok(await guest('POST', `/api/games/${game}/play`, { source_post: post, lang: 'en', place: 'post_embed' }), 'play from post');
ok(await guest('POST', `/api/games/${game}/play`, { source_post: post, lang: 'en', place: 'post_embed' }), 'again');
let rows = await events('play.from_post');
assert.equal(rows.length, 1, 'one credit per visitor, game and post per day');
assert.deepEqual(
  { ...rows[0].props },
  { game_id: game, source_post: post, lang: 'en', place: 'post_embed', counted: false },
  'second play of the day is not counted, the first credit stays',
);
ok(await guest('POST', `/api/games/${game}/play`, { source_post: '../../etc', place: 'x' }), 'bad post slug');
ok(await client(`funnel-guest2-${stamp}`)('POST', `/api/games/${game}/play`, { source_post: post, place: 'evil' }), 'unknown place');
rows = await events('play.from_post');
assert.equal(rows.length, 2);
assert.equal(rows.find((r) => r.props.place !== 'post_embed').props.place, null, 'unknown place → null');
assert.equal(rows.find((r) => r.props.place !== 'post_embed').props.lang, 'vi', 'default lang');

// ---- signups
assert.equal((await guest('POST', '/api/funnel/signup', { source_post: post })).status, 401, 'signed-out → 401');
const s = client(`funnel-player-${stamp}`);
await sleep(SIGNUP_GAP_MS);
const email = `funnel-${stamp}@example.com`;
ok(await s('POST', '/api/auth/sign-up/email', { email, password: 'funnel-password-123', name: 'Funnel Reader' }), 'sign up');
const { user: me } = ok(await s('GET', '/api/auth/get-session'), 'session');
assert.equal((await s('POST', '/api/funnel/signup', { source_post: 'bad slug!' })).status, 400);
assert.equal((await s('POST', '/api/funnel/signup', { source_post: post, lang: 'vi' })).status, 204);
assert.equal((await s('POST', '/api/funnel/signup', { source_post: post, lang: 'vi' })).status, 204);
rows = await events('signup.from_post');
assert.equal(rows.length, 1, 'once per account');
assert.equal(rows[0].user_id, me.id);

// An old account is never credited.
await pool.query(`delete from events where name = 'signup.from_post' and user_id = $1`, [me.id]);
await pool.query(`update "user" set "createdAt" = now() - interval '2 hours' where id = $1`, [me.id]);
assert.equal((await s('POST', '/api/funnel/signup', { source_post: post })).status, 204);
assert.equal((await events('signup.from_post')).length, 0, 'old accounts are not new signups');
await pool.query(
  `insert into events (name, user_id, visitor, props, created_at) values ('signup.from_post', $1, $2, $3, now() - interval '1 day')`,
  [me.id, `u:${me.id}`, JSON.stringify({ source_post: post, lang: 'vi' })],
);

// ---- brief (whole days ending yesterday): move the plays to yesterday
await pool.query(
  `update events set created_at = created_at - interval '1 day' where name = 'play.from_post' and props->>'source_post' = $1`,
  [post],
);
// M2.5: visits that started on a blog post, yesterday (in the window) and 61 days ago (the window before)
const blogSlug = `funnel-blog-${Date.now()}`;
await pool.query(
  `insert into site_visits (day, visitor, source, medium, landing) values
     (current_date - 1, 'v1', 'google', 'organic', $1), (current_date - 1, 'v2', 'direct', 'none', $2),
     (current_date - 61, 'v3', 'google', 'organic', $1), (current_date - 1, 'v4', 'google', 'organic', $3)`,
  [`/en/blog/${blogSlug}/`, `/vi/blog/${blogSlug}`, `/en/blog/${blogSlug}/?x=1`],
);
const res = await fetch(`${B}/api/admin/brief`, { headers: { Authorization: `Bearer ${process.env.BRIEF_TOKEN}` } });
assert.equal(res.status, 200);
const brief = await res.json();
const line = brief.posts.find((p) => p.post === post);
assert.ok(line, `post in brief: ${JSON.stringify(brief.posts)}`);
assert.deepEqual({ ...line }, { post, players: 2, embed_plays: 1, plays: 2, signups: 1 });
assert.equal(brief.blog_traffic.days, 60);
const bt = brief.blog_traffic.posts.find((p) => p.slug === blogSlug);
// The ?x=1 landing cannot happen (only the pathname is stored), so it is not matched; EN and VI add up.
assert.deepEqual({ ...bt }, { slug: blogSlug, visits: 2, prev_visits: 1 }, `blog traffic: ${JSON.stringify(bt)}`);


// ---- brief by email: auth, validation; CI has no email provider → 503 (never a 500)
const mail = (headers, body) =>
  fetch(`${B}/api/admin/brief/email`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
const bearer = { Authorization: `Bearer ${process.env.BRIEF_TOKEN}` };
assert.equal((await mail({}, { subject: 's', markdown: 'm' })).status, 401, 'brief email without token');
assert.equal((await mail({ Authorization: 'Bearer wrong' }, { subject: 's', markdown: 'm' })).status, 401, 'brief email bad token');
assert.equal((await mail(bearer, { subject: 's' })).status, 400, 'brief email without markdown');
assert.equal((await mail(bearer, { subject: 's', markdown: 'x'.repeat(60_001) })).status, 413, 'brief email too long');
assert.equal((await mail(bearer, { subject: 'Goriant brief', markdown: '# Brief\n- ok' })).status, 503, 'brief email without provider');

await pool.end();
console.log('funnel test passed');
