#!/usr/bin/env node
// Copies Google Search Console numbers into the API so /admin/traffic can show them (queries, pages, impressions,
// clicks, position per day). The Google key stays here (GitHub secret); the server only gets the numbers.
// Run daily by .github/workflows/marketing-brief.yml after the brief.
//
//   BRIEF_TOKEN=... GOOGLE_SERVICE_ACCOUNT_JSON="$(cat key.json)" node scripts/gsc-sync.mjs
//   node scripts/gsc-sync.mjs --days 120     # backfill this many days (default: from the last stored day, or 90)
//
// Env: BRIEF_API (default https://api.goriant.com), BRIEF_TOKEN, GOOGLE_SERVICE_ACCOUNT_JSON, GSC_SITE.
// Each run re-fetches the last 4 stored days: Google keeps filling recent days for ~3 days.
// When Google returns nothing, the properties the key can see are recorded as a note (shown on /admin/traffic).
import { googleConfigured, gscQuery, gscSite, gscSites } from './google-data.mjs';

const API = (process.env.BRIEF_API || 'https://api.goriant.com').replace(/\/$/, '');
const TOKEN = process.env.BRIEF_TOKEN || '';
const DEFAULT_BACKFILL = 90;
const MAX_BACKFILL = 480; // Google keeps 16 months
const REFETCH_DAYS = 4;
const PAGE = 25_000;

const isoDay = (d) => d.toISOString().slice(0, 10);
const addDays = (day, n) => isoDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000));
const warn = (msg) => console.log(process.env.GITHUB_ACTIONS ? `::warning title=Search Console sync::${msg}` : `warning: ${msg}`);

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path}: HTTP ${res.status} ${json.error ?? ''}`);
  return json;
}

/** Explains an empty result: which properties the key can read, and at what level. */
async function emptyNote(site) {
  try {
    const sites = await gscSites();
    if (!sites.length) return `Google không trả dữ liệu: service account chưa được thêm vào property nào trong Search Console (cần thêm email của nó vào ${site}).`;
    const list = sites.map((s) => `${s.siteUrl} (${s.permissionLevel})`).join(', ');
    const has = sites.some((s) => s.siteUrl === site);
    return has
      ? `Google chưa có số liệu cho ${site} trong khoảng này (property mới xác minh, hoặc site chưa có lượt hiển thị nào). Key thấy: ${list}.`
      : `Key không có quyền trên ${site}. Key thấy: ${list}. Sửa biến GSC_SITE hoặc thêm quyền.`;
  } catch (err) {
    return `Google không trả dữ liệu; không liệt kê được property: ${err.message}`;
  }
}

async function main() {
  if (!googleConfigured()) return warn('GOOGLE_SERVICE_ACCOUNT_JSON is not set: nothing to sync.');
  if (!TOKEN) return warn('BRIEF_TOKEN is not set: cannot send to the API.');
  const site = gscSite();
  const daysArg = process.argv.indexOf('--days');
  const backfill = daysArg > 0 ? Math.min(MAX_BACKFILL, Math.max(1, Number(process.argv[daysArg + 1]) || DEFAULT_BACKFILL)) : null;

  const end = addDays(isoDay(new Date()), -1);
  const { last_day: last } = await api('GET', '/api/admin/brief/gsc');
  const start = backfill ? addDays(end, -(backfill - 1)) : last ? addDays(last, -(REFETCH_DAYS - 1)) : addDays(end, -(DEFAULT_BACKFILL - 1));
  console.log(`Search Console ${site}: ${start} → ${end}`);

  // dataState "all" includes the last 1–3 days that Google is still filling; they are fetched again next time.
  const base = { startDate: start, endDate: end, dataState: 'all' };
  const totals = new Map();
  for (const r of (await gscQuery({ ...base, dimensions: ['date'], rowLimit: 1000 })).rows ?? [])
    totals.set(r.keys[0], { clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position });
  const rows = new Map();
  for (let startRow = 0; ; startRow += PAGE) {
    const page = (await gscQuery({ ...base, dimensions: ['date', 'query', 'page'], rowLimit: PAGE, startRow })).rows ?? [];
    for (const r of page) {
      const [day, query, url] = r.keys;
      if (!rows.has(day)) rows.set(day, []);
      rows.get(day).push({ query, page: url, clicks: r.clicks, impressions: r.impressions, position: r.position });
    }
    if (page.length < PAGE) break;
  }

  const days = [...totals.keys()].sort();
  const impressions = days.reduce((a, d) => a + totals.get(d).impressions, 0);
  const note = impressions ? null : await emptyNote(site);
  if (note) warn(note);
  if (!days.length) {
    await api('POST', '/api/admin/brief/gsc', { site, note });
    return console.log('no days returned by Google');
  }
  // Every day from the first one Google returned to the last, zeros included.
  let sent = 0;
  for (let d = days[0]; d <= days[days.length - 1]; d = addDays(d, 1)) {
    const t = totals.get(d) ?? { clicks: 0, impressions: 0, ctr: 0, position: null };
    const r = await api('POST', '/api/admin/brief/gsc', { site, day: d, totals: t, rows: rows.get(d) ?? [], note });
    sent += r.rows;
  }
  console.log(`synced ${days[0]} → ${days[days.length - 1]}: ${impressions} impressions, ${sent} query/page rows`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exitCode = 1;
});
