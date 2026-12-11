// Traffic sources: where visitors come from (referrer + UTM), recorded once per visit (landing), not per page.
// The browser sends { ref, url, lang } with navigator.sendBeacon (text/plain, so no CORS preflight).
// Visitors are the salted IP+UA hash used for plays and views; the IP itself is never stored.
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { pool } from './db.js';
import { visitorOf } from './community.js';
import { counterLimited, requireAdmin } from './util.js';

const BOT_RE = /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|embedly|curl|wget|python|node-fetch|axios|go-http|java\//i;
/** Same visitor + same source + same campaign within this window is one visit. */
const VISIT_GAP = '30 minutes';
const MAX_VISITS_PER_DAY = 200;

const clip = (s, n) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, n) : null);
const lowerClip = (s, n) => clip(s, n)?.toLowerCase() ?? null;

/** Known referrer hosts → [source, medium]. Matched on the host and every parent domain. */
const KNOWN = [
  [/(^|\.)gemini\.google\.com$/, 'gemini', 'ai'],
  [/(^|\.)google\.[a-z.]+$/, 'google', 'organic'],
  [/(^|\.)bing\.com$/, 'bing', 'organic'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo', 'organic'],
  [/(^|\.)yahoo\.[a-z.]+$/, 'yahoo', 'organic'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex', 'organic'],
  [/(^|\.)coccoc\.com$/, 'coccoc', 'organic'],
  [/(^|\.)baidu\.com$/, 'baidu', 'organic'],
  [/(^|\.)ecosia\.org$/, 'ecosia', 'organic'],
  [/(^|\.)(chatgpt\.com|openai\.com)$/, 'chatgpt', 'ai'],
  [/(^|\.)perplexity\.ai$/, 'perplexity', 'ai'],
  [/(^|\.)claude\.ai$/, 'claude', 'ai'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'facebook', 'social'],
  [/(^|\.)instagram\.com$/, 'instagram', 'social'],
  [/(^|\.)threads\.(net|com)$/, 'threads', 'social'],
  [/(^|\.)(zalo\.me|zaloapp\.com|zalo\.vn)$/, 'zalo', 'social'],
  [/(^|\.)reddit\.com$/, 'reddit', 'social'],
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, 'x', 'social'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube', 'social'],
  [/(^|\.)tiktok\.com$/, 'tiktok', 'social'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin', 'social'],
  [/(^|\.)(discord\.com|discordapp\.com|discord\.gg)$/, 'discord', 'social'],
  [/(^|\.)(t\.me|telegram\.org)$/, 'telegram', 'social'],
  [/(^|\.)news\.ycombinator\.com$/, 'hackernews', 'social'],
  [/(^|\.)github\.com$/, 'github', 'referral'],
  [/(^|\.)itch\.io$/, 'itch', 'referral'],
];
const OWN_RE = /(^|\.)goriant\.com$/;

/** Host of a referrer URL without "www.", or null. */
const hostOf = (ref) => {
  try {
    const u = new URL(ref);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.hostname.toLowerCase().replace(/^www\./, '') : null;
  } catch {
    return null;
  }
};

/**
 * Decides source / medium / campaign from the landing URL's query and the referrer.
 * UTM wins, then ad click ids, then the referrer host; nothing at all is "direct".
 */
export const classify = (params, refHost) => {
  const utmSource = lowerClip(params.get('utm_source'), 60);
  const utm = {
    campaign: clip(params.get('utm_campaign'), 100),
    term: clip(params.get('utm_term'), 100),
    content: clip(params.get('utm_content'), 100),
  };
  if (utmSource) return { source: utmSource, medium: lowerClip(params.get('utm_medium'), 40) || 'utm', ...utm };
  if (params.has('gclid') || params.has('gbraid') || params.has('wbraid')) return { source: 'google', medium: 'cpc', ...utm };
  if (params.has('fbclid')) return { source: 'facebook', medium: 'social', ...utm };
  if (params.has('ttclid')) return { source: 'tiktok', medium: 'social', ...utm };
  if (params.has('msclkid')) return { source: 'bing', medium: 'cpc', ...utm };
  if (!refHost) return { source: 'direct', medium: 'none', ...utm };
  if (OWN_RE.test(refHost)) return { source: refHost, medium: 'internal', ...utm };
  for (const [re, source, medium] of KNOWN) if (re.test(refHost)) return { source, medium, ...utm };
  return { source: refHost.slice(0, 60), medium: 'referral', ...utm };
};

const deviceOf = (ua) => (/ipad|tablet|kindle|silk/i.test(ua) ? 'tablet' : /mobi|iphone|ipod|android/i.test(ua) ? 'mobile' : 'desktop');

export const track = new Hono();

// POST /api/track  body (JSON, may be sent as text/plain): { ref?, url, lang? } → 204
track.post('/', bodyLimit({ maxSize: 4096, onError: (c) => c.body(null, 413) }), async (c) => {
  const ua = c.req.header('user-agent') || '';
  if (!ua || BOT_RE.test(ua)) return c.body(null, 204);
  if (counterLimited(c, 'track')) return c.body(null, 429);
  let body;
  try {
    body = JSON.parse(await c.req.text());
  } catch {
    return c.json({ error: 'invalid json' }, 400);
  }
  let landing;
  try {
    landing = new URL(String(body?.url ?? ''), 'https://goriant.com');
  } catch {
    return c.json({ error: 'invalid url' }, 400);
  }
  const refRaw = typeof body.ref === 'string' ? body.ref : '';
  const refHost = hostOf(refRaw);
  const v = classify(landing.searchParams, refHost);
  // Only the referrer's host and path: its query string may carry someone else's search terms or ids.
  const refUrl = refHost ? clip(refHost + new URL(refRaw).pathname, 300) : null;
  const lang = body.lang === 'en' || body.lang === 'vi' ? body.lang : null;
  const country = /^[A-Z]{2}$/.test(c.req.header('cf-ipcountry') || '') ? c.req.header('cf-ipcountry') : null;
  const visitor = visitorOf(c, null);

  const { rowCount } = await pool.query(
    `insert into site_visits
       (visitor, source, medium, campaign, term, content, ref_host, ref_url, landing, lang, country, device)
     select $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
     where not exists (
       select 1 from site_visits
       where visitor = $1 and source = $2 and campaign is not distinct from $4
         and created_at > now() - interval '${VISIT_GAP}'
     )
     and (select count(*) from site_visits where visitor = $1 and day = current_date) < ${MAX_VISITS_PER_DAY}`,
    [visitor, v.source, v.medium, v.campaign, v.term, v.content, refHost, refUrl,
      clip(landing.pathname, 300) || '/', lang, country, deviceOf(ua)],
  );
  c.header('X-Counted', rowCount ? '1' : '0');
  return c.body(null, 204);
});

// ---- retention: visits older than a year are deleted ----
const PRUNE_BATCH = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes visits older than one year, in batches so the table is never locked for long. Returns the count. */
export async function pruneOldVisits() {
  let total = 0;
  for (;;) {
    const { rowCount } = await pool.query(
      `delete from site_visits where id in (
         select id from site_visits where day < current_date - interval '1 year' limit ${PRUNE_BATCH}
       )`,
    );
    total += rowCount;
    if (rowCount < PRUNE_BATCH) return total;
  }
}

/** Prunes shortly after start, then once a day. Errors are logged, never thrown. */
export function startVisitRetention() {
  const run = () =>
    pruneOldVisits()
      .then((n) => n && console.log(`site_visits: deleted ${n} visits older than 1 year`))
      .catch((err) => console.error('site_visits prune failed:', err));
  setTimeout(run, 60_000).unref();
  setInterval(run, DAY_MS).unref();
}

export const adminTraffic = new Hono();
adminTraffic.use('*', requireAdmin);

const TOP = 30;

/**
 * GET /api/admin/traffic?days=1..365 (default 30)&source=&medium=
 * → { days, filter, totals, previous, daily, sources, mediums, campaigns, referrers, landings, countries, devices, langs, recent }
 * "visits" = landings, "visitors" = distinct visitor hashes. `previous` = the same totals for the period before.
 */
adminTraffic.get('/', async (c) => {
  const rawDays = c.req.query('days');
  const days = rawDays === undefined || rawDays === '' ? 30 : /^\d{1,3}$/.test(rawDays) ? Number(rawDays) : 0;
  if (days < 1 || days > 365) return c.json({ error: 'days must be 1-365' }, 400);
  const source = lowerClip(c.req.query('source'), 60);
  const medium = lowerClip(c.req.query('medium'), 40);

  const where = `day > current_date - $1::int and ($2::text is null or source = $2) and ($3::text is null or medium = $3)`;
  const args = [days, source, medium];
  const top = (col, extra = '') =>
    pool.query(
      `select ${col}, count(*)::int as visits, count(distinct visitor)::int as visitors
       from site_visits where ${where} ${extra}
       group by ${col} order by visits desc, ${col.split(',')[0]} nulls last limit ${TOP}`,
      args,
    );

  const [totals, previous, daily, sources, mediums, campaigns, referrers, landings, countries, devices, langs, recent] =
    await Promise.all([
      pool.query(`select count(*)::int as visits, count(distinct visitor)::int as visitors from site_visits where ${where}`, args),
      pool.query(
        `select count(*)::int as visits, count(distinct visitor)::int as visitors from site_visits
         where day > current_date - 2 * $1::int and day <= current_date - $1::int
           and ($2::text is null or source = $2) and ($3::text is null or medium = $3)`,
        args,
      ),
      pool.query(
        `select to_char(d, 'YYYY-MM-DD') as day, coalesce(v.visits, 0)::int as visits, coalesce(v.visitors, 0)::int as visitors
         from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
         left join (
           select day, count(*)::int as visits, count(distinct visitor)::int as visitors
           from site_visits where ${where} group by day
         ) v on v.day = d::date
         order by d`,
        args,
      ),
      top('source, medium'),
      top('medium'),
      top('source, medium, campaign', 'and campaign is not null'),
      top('ref_url', 'and ref_url is not null'),
      top('landing'),
      top('country'),
      top('device'),
      top('lang'),
      pool.query(
        `select created_at, source, medium, campaign, ref_url, landing, country, device, lang
         from site_visits where ${where} order by created_at desc limit 50`,
        args,
      ),
    ]);

  return c.json({
    days,
    filter: { source, medium },
    totals: totals.rows[0],
    previous: previous.rows[0],
    daily: daily.rows,
    sources: sources.rows,
    mediums: mediums.rows,
    campaigns: campaigns.rows,
    referrers: referrers.rows,
    landings: landings.rows,
    countries: countries.rows,
    devices: devices.rows,
    langs: langs.rows,
    recent: recent.rows,
  });
});
