// Search Console + GA4 Data API for the daily brief (Growth Engine M1.3, M1.4). No dependencies: a service-account
// JWT is signed with node:crypto and exchanged for an access token.
//
// Env:
//   GOOGLE_SERVICE_ACCOUNT_JSON  the service account key (JSON text). It needs read access to the Search Console
//                                property (Users and permissions → add its email, "Restricted") and Viewer on GA4.
//   GSC_SITE                     Search Console property (default sc-domain:goriant.com; or https://goriant.com/)
//   GA4_PROPERTY_ID              numeric GA4 property id (Admin → Property details), not the G-… measurement id
// Each part is skipped (null) when its settings are missing; errors are thrown to the caller.
import { createSign } from 'node:crypto';

const SCOPES = [
  'https://www.googleapis.com/auth/webmasters.readonly',
  'https://www.googleapis.com/auth/analytics.readonly',
].join(' ');

// "CTR thấp" rule (M1.3): enough impressions, already on page 1–2, but almost nobody clicks → fix title/description.
export const LOW_CTR = { minImpressions: 100, maxPosition: 15, maxCtr: 0.02 };
// Search Console data lags ~2–3 days: windows end 3 days ago.
const GSC_LAG_DAYS = 3;
const GSC_DAYS = 28;
// seo-task.md P5: one page group + query family tracked on its own (S5.1–S5.3). Pages match a RE2 regex.
export const SEO_FOCUS = {
  name: 'Neon Survivor',
  pageRegex: '/games/neon-survivor/|^https://neon\\.goriant\\.com/',
  query: 'neon survivor',
  // S5.3: queries sitting just off the top (positions 8–20) are worth an H2 or a paragraph.
  near: { min: 8, max: 20 },
};
export const GA4_EVENTS = ['game_play', 'sign_up', 'newsletter_signup', 'support_click', 'outbound_portal', 'template_click'];

const b64url = (buf) => Buffer.from(buf).toString('base64url');
const isoDay = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => isoDay(new Date(Date.now() - n * 86_400_000));

let tokenCache = null;

async function accessToken() {
  if (tokenCache && tokenCache.exp > Date.now() + 60_000) return tokenCache.token;
  const key = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({ iss: key.client_email, scope: SCOPES, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 }),
  );
  const sig = createSign('RSA-SHA256').update(`${head}.${claim}`).sign(key.private_key, 'base64url');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claim}.${sig}` }),
    signal: AbortSignal.timeout(20_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Google token: HTTP ${res.status} ${json.error ?? ''}`);
  tokenCache = { token: json.access_token, exp: Date.now() + json.expires_in * 1000 };
  return tokenCache.token;
}

async function post(url, body, what) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${what}: HTTP ${res.status} ${json.error?.message?.slice(0, 160) ?? ''}`);
  return json;
}

export const googleConfigured = () => !!process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
export const gscSite = () => process.env.GSC_SITE || 'sc-domain:goriant.com';

/** One Search Console searchAnalytics.query call on GSC_SITE (used by gsc-sync.mjs). */
export const gscQuery = (body) =>
  post(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(gscSite())}/searchAnalytics/query`, body, 'Search Console');

/** Properties the service account can read: [{ siteUrl, permissionLevel }] (to explain an empty result). */
export async function gscSites() {
  const res = await fetch('https://searchconsole.googleapis.com/webmasters/v3/sites', {
    headers: { Authorization: `Bearer ${await accessToken()}` },
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Search Console sites: HTTP ${res.status} ${json.error?.message?.slice(0, 160) ?? ''}`);
  return json.siteEntry ?? [];
}

/**
 * → { start, end, totals, prev, queries: top 10, pages: top 10, lowCtr: [{ page, query, impressions, ctr, position }],
 *     pairs: every page + query row (up to 1000, for M2.4 search-ideas.mjs) }
 * Totals: { clicks, impressions, ctr, position }.
 */
export async function searchConsole() {
  if (!googleConfigured()) return null;
  const site = process.env.GSC_SITE || 'sc-domain:goriant.com';
  const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
  const end = daysAgo(GSC_LAG_DAYS);
  const start = daysAgo(GSC_LAG_DAYS + GSC_DAYS - 1);
  const prevEnd = daysAgo(GSC_LAG_DAYS + GSC_DAYS);
  const prevStart = daysAgo(GSC_LAG_DAYS + 2 * GSC_DAYS - 1);
  const q = (body) => post(url, { startDate: start, endDate: end, dataState: 'final', ...body }, 'Search Console');
  const focusPage = { dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'includingRegex', expression: SEO_FOCUS.pageRegex }] }] };
  const focusQuery = { dimensionFilterGroups: [{ filters: [{ dimension: 'query', operator: 'contains', expression: SEO_FOCUS.query }] }] };
  const [cur, prev, queries, pages, pairs, fCur, fPrev, fQueries, fPageQueries] = await Promise.all([
    q({}),
    post(url, { startDate: prevStart, endDate: prevEnd, dataState: 'final' }, 'Search Console'),
    q({ dimensions: ['query'], rowLimit: 10 }),
    q({ dimensions: ['page'], rowLimit: 10 }),
    q({ dimensions: ['page', 'query'], rowLimit: 1000 }),
    q(focusPage),
    post(url, { startDate: prevStart, endDate: prevEnd, dataState: 'final', ...focusPage }, 'Search Console'),
    q({ dimensions: ['query'], rowLimit: 25, ...focusQuery }),
    q({ dimensions: ['query'], rowLimit: 100, ...focusPage }),
  ]);
  const totals = (r) => {
    const row = r.rows?.[0];
    return row ? { clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position } : { clicks: 0, impressions: 0, ctr: 0, position: null };
  };
  const flat = (r) => (r.rows ?? []).map((row) => ({ key: row.keys, clicks: row.clicks, impressions: row.impressions, ctr: row.ctr, position: row.position }));
  const lowCtr = flat(pairs)
    .filter((r) => r.impressions >= LOW_CTR.minImpressions && r.position <= LOW_CTR.maxPosition && r.ctr < LOW_CTR.maxCtr)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, 10)
    .map((r) => ({ page: r.key[0], query: r.key[1], impressions: r.impressions, ctr: r.ctr, position: r.position }));
  return {
    start,
    end,
    totals: totals(cur),
    prev: totals(prev),
    queries: flat(queries).map(({ key, ...r }) => ({ query: key[0], ...r })),
    pages: flat(pages).map(({ key, ...r }) => ({ page: key[0], ...r })),
    lowCtr,
    pairs: flat(pairs).map((r) => ({ page: r.key[0], query: r.key[1], clicks: r.clicks, impressions: r.impressions, position: r.position })),
    focus: {
      totals: totals(fCur),
      prev: totals(fPrev),
      queries: flat(fQueries).map(({ key, ...r }) => ({ query: key[0], ...r })),
      near: flat(fPageQueries)
        .filter((r) => r.position >= SEO_FOCUS.near.min && r.position <= SEO_FOCUS.near.max)
        .sort((a, b) => b.impressions - a.impressions)
        .slice(0, 10)
        .map(({ key, ...r }) => ({ query: key[0], ...r })),
    },
  };
}

/**
 * → { events: { name: { count, prev } }, landings: [{ landing, total, byEvent: { name: count } }],
 *     playSources: top 10 [{ source: "google / organic", count }] of game_play (S5.5) } for 28 days.
 */
export async function ga4() {
  const id = process.env.GA4_PROPERTY_ID;
  if (!googleConfigured() || !id) return null;
  if (!/^\d{1,20}$/.test(id)) throw new Error('GA4_PROPERTY_ID must be the numeric property id');
  const url = `https://analyticsdata.googleapis.com/v1beta/properties/${id}:runReport`;
  const filter = { filter: { fieldName: 'eventName', inListFilter: { values: GA4_EVENTS } } };
  const [totals, landings, sources] = await Promise.all([
    post(
      url,
      {
        dateRanges: [
          { startDate: '28daysAgo', endDate: 'yesterday', name: 'cur' },
          { startDate: '56daysAgo', endDate: '29daysAgo', name: 'prev' },
        ],
        dimensions: [{ name: 'eventName' }],
        metrics: [{ name: 'eventCount' }],
        dimensionFilter: filter,
      },
      'GA4',
    ),
    post(
      url,
      {
        dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }],
        dimensions: [{ name: 'landingPage' }, { name: 'eventName' }],
        metrics: [{ name: 'eventCount' }],
        dimensionFilter: filter,
        limit: 1000,
      },
      'GA4',
    ),
    post(
      url,
      {
        dateRanges: [{ startDate: '28daysAgo', endDate: 'yesterday' }],
        dimensions: [{ name: 'sessionSourceMedium' }],
        metrics: [{ name: 'eventCount' }],
        dimensionFilter: { filter: { fieldName: 'eventName', stringFilter: { value: 'game_play' } } },
        orderBys: [{ metric: { metricName: 'eventCount' }, desc: true }],
        limit: 10,
      },
      'GA4',
    ),
  ]);
  const events = Object.fromEntries(GA4_EVENTS.map((e) => [e, { count: 0, prev: 0 }]));
  for (const row of totals.rows ?? []) {
    const [name, range] = row.dimensionValues.map((d) => d.value);
    const n = Number(row.metricValues[0].value) || 0;
    if (events[name]) events[name][range === 'prev' ? 'prev' : 'count'] += n;
  }
  const byLanding = new Map();
  for (const row of landings.rows ?? []) {
    const [landing, name] = row.dimensionValues.map((d) => d.value);
    const n = Number(row.metricValues[0].value) || 0;
    const entry = byLanding.get(landing) ?? { landing, total: 0, byEvent: {} };
    entry.total += n;
    entry.byEvent[name] = (entry.byEvent[name] ?? 0) + n;
    byLanding.set(landing, entry);
  }
  const playSources = (sources.rows ?? []).map((row) => ({ source: row.dimensionValues[0].value, count: Number(row.metricValues[0].value) || 0 }));
  return { events, landings: [...byLanding.values()].sort((a, b) => b.total - a.total).slice(0, 10), playSources };
}
