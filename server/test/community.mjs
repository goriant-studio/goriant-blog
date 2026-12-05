// Smoke test for plays/likes, profiles + achievements, notifications, follows and devlog announcements.
// Needs a running API with a fresh DB and ANNOUNCE_TOKEN set:  API_URL=http://127.0.0.1:8795 ANNOUNCE_TOKEN=... node test/community.mjs
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const TOKEN = process.env.ANNOUNCE_TOKEN;
assert.ok(TOKEN, 'ANNOUNCE_TOKEN must be set');
const ORIGIN = 'http://localhost:4321';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Minimal cookie-keeping client. */
const client = () => {
  let cookie = '';
  return async (method, path, body, headers = {}) => {
    const res = await fetch(B + path, {
      method,
      headers: {
        Origin: ORIGIN,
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

const guest = client();
const alice = client();
const bob = client();

const ok = (r, what) => {
  assert.ok(r.status >= 200 && r.status < 300, `${what}: HTTP ${r.status} ${r.text}`);
  return r.json;
};

const A = ok(await alice('POST', '/api/auth/sign-up/email', { email: 'alice@example.com', password: 'password-123', name: 'Alice' }), 'sign up A').user.id;
const Bid = ok(await bob('POST', '/api/auth/sign-up/email', { email: 'bob@example.com', password: 'password-123', name: 'Bob' }), 'sign up B').user.id;

// plays: once per visitor per day
assert.equal(ok(await guest('POST', '/api/games/snake-3d/play'), 'play').counted, true);
assert.equal(ok(await guest('POST', '/api/games/snake-3d/play'), 'play again').counted, false);
assert.equal(ok(await alice('POST', '/api/games/snake-3d/play'), 'play A').counted, true);
assert.equal((await guest('POST', '/api/games/BAD_SLUG/play')).status, 400);

// likes
assert.equal((await guest('PUT', '/api/games/snake-3d/like')).status, 401);
assert.deepEqual(
  (({ likes, liked }) => ({ likes, liked }))(ok(await alice('PUT', '/api/games/snake-3d/like'), 'like')),
  { likes: 1, liked: true },
);
assert.equal(ok(await alice('PUT', '/api/games/snake-3d/like'), 'like twice').likes, 1);
const stats = ok(await guest('GET', '/api/games/stats?ids=snake-3d,maze-escape'), 'stats').stats;
assert.equal(stats['snake-3d'].plays, 2);
assert.equal(stats['snake-3d'].hot, 2 + 3);
assert.equal(stats['snake-3d'].liked, false);
assert.equal(stats['maze-escape'].plays, 0);
assert.equal((await guest('GET', '/api/games/stats')).status, 400);
assert.equal(ok(await alice('DELETE', '/api/games/snake-3d/like'), 'unlike').likes, 0);

// scores → leaderboard exposes user_id; profile shows rank and achievements
ok(await alice('PUT', '/api/scores/Snake3D', { score: 50 }), 'score');
assert.equal(ok(await guest('GET', '/api/leaderboard/Snake3D'), 'lb').top[0].user_id, A);
await sleep(300);
const profile = ok(await guest('GET', `/api/users/${A}`), 'profile');
assert.equal(profile.me, false);
assert.equal('email' in profile.user, false);
assert.equal(profile.scores[0].slug, 'snake-3d');
assert.equal(profile.scores[0].rank, 1);
const ach = profile.achievements.map((a) => a.id);
for (const id of ['first_play', 'on_the_board', 'top10:snake-3d']) assert.ok(ach.includes(id), `achievement ${id} in ${ach}`);
assert.ok(!ach.includes('champion:snake-3d'), 'champion needs 3 players');
assert.equal(ok(await alice('GET', `/api/users/${A}`), 'own profile').me, true);
assert.equal((await guest('GET', '/api/users/nope')).status, 404);
assert.equal(ok(await alice('PATCH', '/api/users/me', { name: '  Alice   W ' }), 'rename').name, 'Alice W');
assert.equal((await alice('PATCH', '/api/users/me', { name: '' })).status, 400);
assert.equal((await guest('PATCH', '/api/users/me', { name: 'x' })).status, 401);

// reply → one notification for the parent's author (not for self-replies)
const parent = ok(await alice('POST', '/api/comments', { target: 'game:snake-3d', body: 'first!' }), 'comment').id;
assert.equal(ok(await alice('POST', '/api/comments', { target: 'game:snake-3d', body: 'self', parent_id: parent }), 'self reply').author.id, A);
ok(await bob('POST', '/api/comments', { target: 'game:snake-3d', body: 'nice one', parent_id: parent }), 'reply');
await sleep(300);
let notes = ok(await alice('GET', '/api/notifications'), 'notifications');
const replies = notes.notifications.filter((n) => n.kind === 'reply');
assert.equal(replies.length, 1);
assert.equal(replies[0].data.by.name, 'Bob');
assert.equal(replies[0].data.by.id, Bid);
assert.equal(replies[0].data.excerpt, 'nice one');
assert.ok(notes.notifications.some((n) => n.kind === 'achievement' && n.data.id === 'first_comment'));
assert.ok(notes.unread > 0);
assert.equal((await guest('GET', '/api/notifications')).status, 401);
ok(await alice('POST', '/api/notifications/read', { ids: [replies[0].id] }), 'read one');
notes = ok(await alice('GET', '/api/notifications'), 'notifications');
assert.equal(notes.notifications.find((n) => n.id === replies[0].id).read, true);
ok(await alice('POST', '/api/notifications/read', {}), 'read all');
assert.equal(ok(await alice('GET', '/api/notifications'), 'notifications').unread, 0);

// follows + announcements
assert.equal(ok(await bob('PUT', '/api/follows/game:snake-3d', { lang: 'en' }), 'follow').email, true);
ok(await alice('PUT', '/api/follows/all', { email: false }), 'follow all');
assert.equal((await alice('PUT', '/api/follows/game:BAD')).status, 400);
assert.equal((await guest('GET', '/api/follows')).status, 401);
const bf = ok(await bob('GET', '/api/follows'), 'list follows');
assert.equal(bf.follows[0].topic, 'game:snake-3d');
assert.equal(bf.follows[0].lang, 'en');

const ann = {
  slug: 'snake3d-devlog-03',
  game: 'snake-3d',
  posts: {
    en: { title: 'Devlog 3', url: 'https://goriant.com/en/blog/snake3d-devlog-03' },
    vi: { title: 'Devlog 3 VI', url: 'https://goriant.com/vi/blog/snake3d-devlog-03' },
  },
};
assert.equal((await guest('POST', '/api/admin/devlogs/announce', ann)).status, 401);
assert.equal((await guest('POST', '/api/admin/devlogs/announce', ann, { Authorization: 'Bearer wrong' })).status, 401);
assert.equal((await alice('POST', '/api/admin/devlogs/announce', ann)).status, 401, 'non-admin session');
const auth = { Authorization: `Bearer ${TOKEN}` };
assert.equal(
  (await guest('POST', '/api/admin/devlogs/announce', { ...ann, posts: { en: { title: 'x', url: 'https://evil.com/x' } } }, auth)).status,
  400,
);
const sent = ok(await guest('POST', '/api/admin/devlogs/announce', ann, auth), 'announce');
assert.equal(sent.recipients, 2);
assert.equal(ok(await guest('POST', '/api/admin/devlogs/announce', ann, auth), 'announce again').skipped, true);
const bobNotes = ok(await bob('GET', '/api/notifications'), 'bob notifications').notifications;
const dev = bobNotes.filter((n) => n.kind === 'devlog');
assert.equal(dev.length, 1);
assert.equal(dev[0].data.posts.vi.title, 'Devlog 3 VI');

// one-click unsubscribe rejects bad signatures
assert.equal((await guest('GET', `/api/follows/unsubscribe?u=${Bid}&t=game:snake-3d&s=bad`)).status, 400);
if (process.env.BETTER_AUTH_SECRET) {
  const sig = createHmac('sha256', process.env.BETTER_AUTH_SECRET).update(`unsub|${Bid}|game:snake-3d`).digest('base64url');
  assert.equal((await guest('GET', `/api/follows/unsubscribe?u=${Bid}&t=game:snake-3d&s=${sig}`)).status, 200);
  assert.equal(ok(await bob('GET', '/api/follows'), 'list').follows[0].email, false);
}
ok(await bob('DELETE', '/api/follows/game:snake-3d'), 'unfollow');
assert.equal(ok(await bob('GET', '/api/follows'), 'list').follows.length, 0);

console.log('community smoke test passed');
