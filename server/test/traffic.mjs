// Smoke test for traffic sources: POST /api/track (referrer + UTM classification, merging, bots) and the admin report.
// Needs a running API with COMMENT_ADMIN_EMAILS including ci-admin@example.com, and its DATABASE_URL:
//   DATABASE_URL=... API_URL=http://127.0.0.1:8795 COMMENT_ADMIN_EMAILS=ci-admin@example.com node test/traffic.mjs
import assert from 'node:assert/strict';
import { markEmailVerified } from './verify-email.mjs';

const B = (process.env.API_URL || 'http://127.0.0.1:8795').replace(/\/$/, '');
const ORIGIN = 'http://localhost:4321';
const ADMIN_EMAIL = 'ci-admin@example.com';
const PASSWORD = 'admin-password-123';
const RUN = Date.now().toString(36);

/** Beacon as the browser sends it: text/plain JSON, no cookies. A different UA is a different visitor. */
const beacon = async (ua, body, extra = {}) => {
  const res = await fetch(`${B}/api/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'User-Agent': ua, ...extra },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, counted: res.headers.get('x-counted') };
};

const camp = `ci-${RUN}`;
const ua = (n) => `traffic-test-${RUN}-${n} (iPhone; Mobile)`;

// UTM wins over the referrer; the same visit again within 30 min is merged; another campaign is a new visit.
let r = await beacon(ua(1), { ref: 'https://www.facebook.com/groups/x?y=1', url: `/vi/blog/a?utm_source=Reddit&utm_medium=social&utm_campaign=${camp}`, lang: 'vi' }, { 'CF-IPCountry': 'VN' });
assert.equal(r.status, 204);
assert.equal(r.counted, '1');
r = await beacon(ua(1), { ref: '', url: `/vi/blog/b?utm_source=reddit&utm_campaign=${camp}`, lang: 'vi' });
assert.equal(r.counted, '0', 'same source + campaign within 30 min is one visit');
assert.equal((await beacon(ua(1), { url: `/en/?utm_source=reddit&utm_campaign=${camp}-2` })).counted, '1');

// Referrer only: known hosts are named, unknown hosts are referrals, own subdomains are internal, nothing is direct.
assert.equal((await beacon(ua(2), { ref: 'https://www.google.com.vn/', url: '/vi/' })).counted, '1');
assert.equal((await beacon(ua(3), { ref: 'https://l.facebook.com/l.php?u=secret', url: '/vi/games/maze-escape/' })).counted, '1');
assert.equal((await beacon(ua(4), { ref: 'https://some-blog.example/post/1?token=abc', url: '/en/' })).counted, '1');
assert.equal((await beacon(ua(5), { ref: '', url: '/en/' })).counted, '1');
assert.equal((await beacon(ua(6), { ref: '', url: '/en/?fbclid=abc' })).counted, '1');

// Bots and bad bodies
assert.equal((await beacon('Mozilla/5.0 (compatible; Googlebot/2.1)', { url: '/' })).counted, null);
assert.equal((await beacon(ua(7), 'not json')).status, 400);
assert.equal((await beacon(ua(7), 'x'.repeat(5000))).status, 413);

// ---- admin report ----
const guestReport = await fetch(`${B}/api/admin/traffic`, { headers: { Origin: ORIGIN } });
assert.equal(guestReport.status, 401);

let cookie = '';
const req = async (method, path, body) => {
  const res = await fetch(B + path, {
    method,
    headers: { Origin: ORIGIN, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.getSetCookie?.() ?? [];
  if (set.length) cookie = set.map((c) => c.split(';')[0]).join('; ');
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null, text };
};
let s = await req('POST', '/api/auth/sign-in/email', { email: ADMIN_EMAIL, password: PASSWORD });
if (s.status !== 200) s = await req('POST', '/api/auth/sign-up/email', { email: ADMIN_EMAIL, password: PASSWORD, name: 'CI Admin' });
assert.equal(s.status, 200, `admin sign-in: ${s.text}`);
await markEmailVerified(ADMIN_EMAIL);

assert.equal((await req('GET', '/api/admin/traffic?days=0')).status, 400);
const rep = await req('GET', '/api/admin/traffic?days=7');
assert.equal(rep.status, 200, rep.text);
const t = rep.json;
assert.equal(t.days, 7);
assert.equal(t.daily.length, 7);
assert.ok(t.totals.visits >= 7);
const src = (source, medium) => t.sources.find((x) => x.source === source && x.medium === medium);
for (const [a, b] of [['reddit', 'social'], ['reddit', 'utm'], ['google', 'organic'], ['facebook', 'social'], ['some-blog.example', 'referral'], ['direct', 'none']]) {
  assert.ok(src(a, b), `source ${a} / ${b} in ${JSON.stringify(t.sources)}`);
}
assert.ok(t.campaigns.some((x) => x.campaign === camp && x.source === 'reddit'));
// Referrer query strings are dropped.
assert.ok(t.referrers.some((x) => x.ref_url === 'some-blog.example/post/1'));
assert.ok(!t.referrers.some((x) => String(x.ref_url).includes('token')));
assert.ok(t.landings.some((x) => x.landing === '/vi/blog/a'));
assert.ok(t.countries.some((x) => x.country === 'VN'));
assert.ok(t.devices.some((x) => x.device === 'mobile'));

// Filter by source
const f = (await req('GET', '/api/admin/traffic?days=7&source=reddit')).json;
assert.equal(f.filter.source, 'reddit');
assert.ok(f.sources.every((x) => x.source === 'reddit'));
assert.ok(f.recent.every((x) => x.source === 'reddit'));

// ---- behaviour: page views, engagement, clicks ----
const pvBeacon = async (u, body) => {
  const res = await fetch(`${B}/api/track/pv`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8', 'User-Agent': u, 'CF-IPCountry': 'VN' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
  return { status: res.status, counted: res.headers.get('x-counted') };
};
const bua = ua('behaviour');
const sid = `sid${RUN}aaaaaaaa`;
const cid = `cid${RUN}aaaaaaaa`;
const pvA = `pva${RUN}aaaaaaaa`, pvB = `pvb${RUN}aaaaaaaa`;
const postPath = `/vi/blog/ci-${RUN}`;
r = await pvBeacon(bua, { t: 'view', pv: pvA, sid, cid, path: `${postPath}?utm_source=ci-${RUN}&utm_medium=test&token=x`, ref: '', lang: 'vi' });
assert.equal(r.status, 204);
assert.equal(r.counted, '1');
assert.equal((await pvBeacon(bua, { t: 'view', pv: pvA, sid, cid, path: postPath })).counted, '0', 'same pv twice');
assert.equal((await pvBeacon(bua, { t: 'leave', pv: pvA, ms: 42_000, scroll: 80, vitals: { lcp: 1800, inp: 120, cls: 0.05, fcp: 900, ttfb: 300 } })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'leave', pv: pvA, ms: 5_000, scroll: 30 })).counted, '1', 'smaller values never lower');
assert.equal((await pvBeacon(bua, { t: 'click', pv: pvA, kind: 'outbound', target: 'https://www.youtube.com/watch/?v=secret' })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'click', pv: pvA, kind: 'cta', target: `play-${RUN}` })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'view', pv: pvB, sid, cid, path: '/vi/games/maze-escape/', prev: postPath, lang: 'vi' })).counted, '1');
// Funnel events: a play and a signup count once per session; searches keep their result count.
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvB, kind: 'play', target: 'maze-escape' })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvB, kind: 'play', target: 'maze-escape' })).counted, '0', 'one play per session');
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvB, kind: 'signup', target: 'email' })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvA, kind: 'search', target: `  CI ${RUN}  Query `, value: 0 })).counted, '1');
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvA, kind: 'signup', target: 'hacker' })).status, 400);
assert.equal((await pvBeacon(bua, { t: 'event', pv: pvA, kind: 'play', target: '../x' })).status, 400);
// Another browser cannot touch this page view; bad bodies are refused.
assert.equal((await pvBeacon(ua('other'), { t: 'leave', pv: pvA, ms: 999_999, scroll: 100 })).counted, '0');
assert.equal((await pvBeacon(bua, { t: 'view', pv: 'short', sid, cid, path: '/' })).status, 400);
assert.equal((await pvBeacon(bua, { t: 'view', pv: `pvc${RUN}aaaaaaaa`, sid, cid, path: 'https://evil.example/' })).status, 400);
assert.equal((await pvBeacon(bua, { t: 'click', pv: pvA, kind: 'outbound', target: 'javascript:alert(1)' })).status, 400);
assert.equal((await pvBeacon(bua, 'nope')).status, 400);
assert.equal((await pvBeacon('Googlebot/2.1', { t: 'view', pv: pvA, sid, cid, path: '/' })).counted, null);
// A second session of the same browser is a returning one.
const sid2 = `sie${RUN}aaaaaaaa`;
assert.equal((await pvBeacon(bua, { t: 'view', pv: `pvd${RUN}aaaaaaaa`, sid: sid2, cid, path: '/en/', ref: 'https://www.google.com/' })).counted, '1');

assert.equal((await fetch(`${B}/api/admin/traffic/behavior`, { headers: { Origin: ORIGIN } })).status, 401);
assert.equal((await req('GET', '/api/admin/traffic/behavior?days=999')).status, 400);
const bh = await req('GET', `/api/admin/traffic/behavior?days=1&source=ci-${RUN}`);
assert.equal(bh.status, 200, bh.text);
const b = bh.json;
assert.equal(b.kpi.sessions, 1, JSON.stringify(b.kpi));
assert.equal(b.kpi.views, 2);
assert.equal(b.kpi.pages_per_session, 2);
assert.equal(b.kpi.avg_sec, 42);
assert.equal(b.kpi.bounce_pct, 0);
assert.equal(b.kpi.returning_pct, 0);
const page = b.pages.find((p) => p.path === postPath);
assert.ok(page, JSON.stringify(b.pages));
assert.deepEqual([page.views, page.avg_sec, page.avg_scroll, page.entries, page.exits], [1, 42, 80, 1, 0]);
assert.equal(b.pages.find((p) => p.path === '/vi/games/maze-escape/').exits, 1);
assert.ok(b.flows.some((f) => f.from_path === postPath && f.to_path === '/vi/games/maze-escape/'));
assert.ok(b.clicks.some((k) => k.kind === 'outbound' && k.target === 'youtube.com/watch'), JSON.stringify(b.clicks));
assert.ok(b.clicks.some((k) => k.kind === 'cta' && k.target === `play-${RUN}`));
assert.equal(b.scroll.views, 1);
assert.equal(b.scroll.p75, 1);
assert.equal(b.scroll.p90, 0);
assert.equal(b.bySource[0].source, `ci-${RUN}`);
assert.equal(b.journeys[0].pages.map((p) => p.path).join(' '), `${postPath} /vi/games/maze-escape/`);
assert.equal(b.hours.reduce((a, h) => a + h.sessions, 0), 1);
const g = (await req('GET', '/api/admin/traffic/behavior?days=1&source=google')).json;
assert.ok(g.journeys.some((j) => j.returning && j.pages[0].path === '/en/'), 'second session is returning');

// Funnel, games, searches, vitals
assert.deepEqual(
  [b.funnel[0].sessions, b.funnel[0].read_post, b.funnel[0].saw_game, b.funnel[0].played, b.funnel[0].signed_up, b.funnel[0].subscribed],
  [1, 1, 1, 1, 1, 0], JSON.stringify(b.funnel),
);
assert.deepEqual(b.games, [{ game: 'maze-escape', sessions: 1, after_post: 1 }]);
assert.ok(b.searches.some((x) => x.query === `ci ${RUN} query` && x.zero === 1), JSON.stringify(b.searches));
const all = b.vitals.find((v) => v.device === 'all');
assert.deepEqual([all.n, all.lcp, all.inp, all.cls, all.fcp, all.ttfb], [1, 1800, 120, 0.05, 900, 300]);
assert.ok(b.vitalPages.some((v) => v.path === postPath));
assert.ok(b.journeys[0].events.some((e) => e.kind === 'play' && e.target === 'maze-escape'));

// Live: the sessions above were active a moment ago.
const live = await req('GET', '/api/admin/traffic/live');
assert.equal(live.status, 200, live.text);
assert.ok(live.json.online >= 2);
assert.equal(live.json.minutes.length, 30);
assert.ok(live.json.sessions.some((x) => x.path === '/vi/games/maze-escape/'));

// Retention: this browser's first week has two sessions in week 0.
assert.equal((await req('GET', '/api/admin/traffic/retention?weeks=2')).status, 400);
const ret = await req('GET', `/api/admin/traffic/retention?weeks=8&source=ci-${RUN}`);
assert.equal(ret.status, 200, ret.text);
assert.equal(ret.json.cohorts.length, 1);
assert.equal(ret.json.cohorts[0].size, 1);

// Chart notes
assert.equal((await req('POST', '/api/admin/traffic/notes', { day: 'nope', text: 'x' })).status, 400);
const today = new Date().toISOString().slice(0, 10);
const note = await req('POST', '/api/admin/traffic/notes', { day: today, text: `ci note ${RUN}` });
assert.equal(note.status, 200, note.text);
assert.ok((await req('GET', '/api/admin/traffic/notes?days=7')).json.notes.some((n) => n.id === note.json.note.id));
assert.equal((await req('DELETE', `/api/admin/traffic/notes/${note.json.note.id}`)).status, 204);
assert.ok(!(await req('GET', '/api/admin/traffic/notes?days=7')).json.notes.some((n) => n.id === note.json.note.id));

console.log('traffic test passed');
