// Smoke test for blog post views + reactions (B4.1, B4.2) and email-only subscribers (B4.3).
// Needs a running API with BETTER_AUTH_SECRET set and email NOT configured (no RESEND_API_KEY), as in CI:
//   API_URL=http://127.0.0.1:8795 node test/blog.mjs
import assert from 'node:assert/strict';

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';

/** Guest client; a different User-Agent is a different anonymous visitor. */
const guest = (ua) => async (method, path, body) => {
  const res = await fetch(B + path, {
    method,
    headers: { Origin: ORIGIN, 'User-Agent': ua, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {}
  return { status: res.status, json, text };
};
const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${r.text}`);
  return r.json;
};

const g1 = guest('blog-test-1');
const g2 = guest('blog-test-2');
const SLUG = `ci-post-${Date.now()}`;

// views: once per visitor per day
assert.equal(ok(await g1('POST', `/api/posts/${SLUG}/view`), 'view').counted, true);
assert.equal(ok(await g1('POST', `/api/posts/${SLUG}/view`), 'view again').counted, false);
assert.equal(ok(await g2('POST', `/api/posts/${SLUG}/view`), 'view 2').counted, true);
assert.equal((await g1('POST', '/api/posts/Bad_Slug/view')).status, 400);

let s = ok(await g1('GET', `/api/posts/stats?ids=${SLUG},other-post`), 'stats').stats;
assert.equal(s[SLUG].views, 2);
assert.deepEqual(s[SLUG].reactions, { fire: 0, game: 0, idea: 0, heart: 0 });
assert.deepEqual(s[SLUG].mine, []);
assert.equal(s['other-post'].views, 0);
assert.equal((await g1('GET', '/api/posts/stats')).status, 400);

// reactions: guests can react, toggling is idempotent, unknown kinds are rejected
s = ok(await g1('PUT', `/api/posts/${SLUG}/reactions/fire`), 'react');
assert.equal(s.reactions.fire, 1);
assert.deepEqual(s.mine, ['fire']);
s = ok(await g1('PUT', `/api/posts/${SLUG}/reactions/fire`), 'react again');
assert.equal(s.reactions.fire, 1);
s = ok(await g2('PUT', `/api/posts/${SLUG}/reactions/fire`), 'react 2');
assert.equal(s.reactions.fire, 2);
assert.deepEqual(s.mine, ['fire']);
s = ok(await g1('DELETE', `/api/posts/${SLUG}/reactions/fire`), 'unreact');
assert.equal(s.reactions.fire, 1);
assert.deepEqual(s.mine, []);
assert.equal((await g1('PUT', `/api/posts/${SLUG}/reactions/angry`)).status, 400);

// popular
const pop = ok(await g1('GET', '/api/posts/popular?days=7&limit=20'), 'popular');
assert.equal(pop.days, 7);
assert.ok(pop.posts.some((p) => p.slug === SLUG && p.views === 2), 'popular lists the post');

// subscribers: no email configured in CI → 503; signed links are checked
assert.equal((await g1('POST', '/api/subscribe', { email: 'reader@example.com', lang: 'en' })).status, 503);
assert.equal((await g1('GET', '/api/subscribe/confirm?i=00000000-0000-0000-0000-000000000000&s=bad')).status, 400);
assert.equal((await g1('POST', '/api/subscribe/confirm?i=00000000-0000-0000-0000-000000000000&s=bad')).status, 400);
assert.equal((await g1('GET', '/api/subscribe/unsubscribe?i=nope&s=bad')).status, 400);

console.log('blog test passed');
