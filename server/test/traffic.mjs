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

console.log('traffic test passed');
