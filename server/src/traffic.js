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

// ---- behaviour: page views, engagement and clicks ----
const ID_RE = /^[A-Za-z0-9_-]{8,40}$/;
const id = (s) => (typeof s === 'string' && ID_RE.test(s) ? s : null);
/** Internal path only (no query: it may carry tokens), or null. */
const pathOf = (s) => {
  if (typeof s !== 'string' || !s.startsWith('/') || s.startsWith('//')) return null;
  try {
    return clip(new URL(s, 'https://goriant.com').pathname, 300);
  } catch {
    return null;
  }
};
const MAX_ENGAGED_MS = 4 * 60 * 60 * 1000;
const CLICK_KINDS = new Set(['outbound', 'cta']);
const MAX_VIEWS_PER_SESSION = 500;
const MAX_CLICKS_PER_VIEW = 50;

/**
 * POST /api/track/pv  body (JSON as text/plain), one of:
 *   { t: 'view',  pv, sid, cid, path, prev?, ref?, lang? }  a page was opened (prev = our previous page in this tab)
 *   { t: 'leave', pv, ms, scroll }                           cumulative engaged time and max scroll %, sent when hidden
 *   { t: 'click', pv, kind: 'outbound'|'cta', target }       a link to another site, or an element with data-track
 * → 204. The first view of a session carries its source (same rules as /api/track).
 */
track.post('/pv', bodyLimit({ maxSize: 4096, onError: (c) => c.body(null, 413) }), async (c) => {
  const ua = c.req.header('user-agent') || '';
  if (!ua || BOT_RE.test(ua)) return c.body(null, 204);
  if (counterLimited(c, 'pv')) return c.body(null, 429);
  let b;
  try {
    b = JSON.parse(await c.req.text());
  } catch {
    return c.json({ error: 'invalid json' }, 400);
  }
  const pv = id(b?.pv);
  if (!pv) return c.json({ error: 'invalid pv' }, 400);
  const visitor = visitorOf(c, null);

  if (b.t === 'view') {
    const sid = id(b.sid);
    const cid = id(b.cid) || visitor;
    const path = pathOf(b.path);
    if (!sid || !path) return c.json({ error: 'invalid view' }, 400);
    const prev = pathOf(b.prev);
    const refRaw = typeof b.ref === 'string' ? b.ref : '';
    let params;
    try {
      params = new URL(b.path, 'https://goriant.com').searchParams;
    } catch {
      params = new URLSearchParams();
    }
    const src = classify(params, hostOf(refRaw));
    const country = /^[A-Z]{2}$/.test(c.req.header('cf-ipcountry') || '') ? c.req.header('cf-ipcountry') : null;
    const lang = b.lang === 'en' || b.lang === 'vi' ? b.lang : null;
    // The session's first view keeps its source; returning = this browser had an earlier session.
    const { rowCount } = await pool.query(
      `with e as (select not exists (select 1 from page_views where sid = $2) as is_entry)
       insert into page_views (pv, sid, cid, visitor, path, prev_path, entry, is_return, source, medium, lang, country, device)
       select $1, $2, $3, $4, $5, $6, f.is_entry,
              exists (select 1 from page_views where cid = $3 and sid <> $2 and created_at < now()),
              case when f.is_entry then $7 end, case when f.is_entry then $8 end, $9, $10, $11
       from e f
       where (select count(*) from page_views where sid = $2) < ${MAX_VIEWS_PER_SESSION}
       on conflict (pv) do nothing`,
      [pv, sid, cid, visitor, path, prev, src.source, src.medium, lang, country, deviceOf(ua)],
    );
    c.header('X-Counted', rowCount ? '1' : '0');
    return c.body(null, 204);
  }

  if (b.t === 'leave') {
    const ms = Math.min(MAX_ENGAGED_MS, Math.max(0, Math.round(Number(b.ms) || 0)));
    const scroll = Math.min(100, Math.max(0, Math.round(Number(b.scroll) || 0)));
    const { rowCount } = await pool.query(
      `update page_views set engaged_ms = greatest(engaged_ms, $3), scroll = greatest(scroll, $4)
       where pv = $1 and visitor = $2 and created_at > now() - interval '1 day'`,
      [pv, visitor, ms, scroll],
    );
    c.header('X-Counted', rowCount ? '1' : '0');
    return c.body(null, 204);
  }

  if (b.t === 'click') {
    const kind = CLICK_KINDS.has(b.kind) ? b.kind : null;
    let target = clip(b.target, 200);
    if (!kind || !target) return c.json({ error: 'invalid click' }, 400);
    if (kind === 'outbound') {
      // Host + path only, like referrers.
      try {
        const u = new URL(target);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return c.json({ error: 'invalid click' }, 400);
        target = clip(u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, ''), 200);
      } catch {
        return c.json({ error: 'invalid click' }, 400);
      }
    }
    const { rowCount } = await pool.query(
      `insert into page_clicks (pv, sid, path, kind, target)
       select v.pv, v.sid, v.path, $3, $4 from page_views v
       where v.pv = $1 and v.visitor = $2 and v.created_at > now() - interval '1 day'
         and (select count(*) from page_clicks where pv = $1) < ${MAX_CLICKS_PER_VIEW}`,
      [pv, visitor, kind, target],
    );
    c.header('X-Counted', rowCount ? '1' : '0');
    return c.body(null, 204);
  }

  return c.json({ error: 'invalid t' }, 400);
});

// ---- retention: visits older than a year are deleted ----
const PRUNE_BATCH = 10_000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Deletes rows of `table` older than one year, in batches so the table is never locked for long. */
async function pruneTable(table) {
  let total = 0;
  for (;;) {
    const { rowCount } = await pool.query(
      `delete from ${table} where id in (
         select id from ${table} where day < current_date - interval '1 year' limit ${PRUNE_BATCH}
       )`,
    );
    total += rowCount;
    if (rowCount < PRUNE_BATCH) return total;
  }
}

/** Deletes visits, page views and clicks older than one year. Returns the count. */
export async function pruneOldVisits() {
  let total = 0;
  for (const table of ['site_visits', 'page_views', 'page_clicks']) total += await pruneTable(table);
  return total;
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

const CUR = 'day > current_date - $1::int';
const PREV = 'day > current_date - 2 * $1::int and day <= current_date - $1::int';
/** Sessions (s) and their page views (fv) in a period, filtered by the session's source / medium ($2 / $3). */
const sessions = (period) => `
  with v as (select * from page_views where ${period}),
  s0 as (
    select sid, min(created_at) as started, count(*)::int as views, sum(engaged_ms)::bigint as ms,
           max(source) as source, max(medium) as medium, bool_or(is_return) as is_return,
           max(cid) as cid, max(device) as device, max(country) as country, max(lang) as lang
    from v group by sid
  ),
  s as (
    select *, (views = 1 and ms < 10000) as bounced from s0
    where ($2::text is null or coalesce(source, '?') = $2) and ($3::text is null or coalesce(medium, '?') = $3)
  ),
  fv as (select v.* from v join s using (sid))`;
const kpiSql = (period) => `${sessions(period)}
  select (select count(*) from fv)::int as views,
         count(*)::int as sessions,
         count(distinct cid)::int as visitors,
         coalesce(round(avg(views), 2), 0)::float as pages_per_session,
         coalesce(round(avg(ms) / 1000.0), 0)::int as avg_sec,
         coalesce(round(100.0 * avg(bounced::int)), 0)::int as bounce_pct,
         coalesce(round(100.0 * avg(is_return::int)), 0)::int as returning_pct,
         (select coalesce(round(avg(scroll)), 0) from fv)::int as avg_scroll
  from s`;

/**
 * GET /api/admin/traffic/behavior?days=1..365 (default 30)&source=&medium=
 * What visitors do once here: per-session and per-page engagement, paths between pages, clicks, busy hours.
 * The source / medium filter applies to the session's first page view.
 */
adminTraffic.get('/behavior', async (c) => {
  const rawDays = c.req.query('days');
  const days = rawDays === undefined || rawDays === '' ? 30 : /^\d{1,3}$/.test(rawDays) ? Number(rawDays) : 0;
  if (days < 1 || days > 365) return c.json({ error: 'days must be 1-365' }, 400);
  const args = [days, lowerClip(c.req.query('source'), 60), lowerClip(c.req.query('medium'), 40)];
  const q = (sql) => pool.query(sql, args).then((r) => r.rows);
  const S = sessions(CUR);

  const [kpi, previous, pages, flows, hours, durations, depth, bySource, scroll, clicks, journeys] = await Promise.all([
    q(kpiSql(CUR)),
    q(kpiSql(PREV)),
    q(`${S}, r as (select fv.*, row_number() over (partition by sid order by created_at desc, id desc) as from_end from fv)
       select path, count(*)::int as views, count(distinct cid)::int as visitors,
              round(avg(engaged_ms) / 1000.0)::int as avg_sec, round(avg(scroll))::int as avg_scroll,
              count(*) filter (where entry)::int as entries, count(*) filter (where from_end = 1)::int as exits
       from r group by path order by views desc, path limit ${TOP}`),
    q(`${S}, t as (select lag(path) over (partition by sid order by created_at, id) as from_path, path as to_path from fv)
       select from_path, to_path, count(*)::int as n from t
       where from_path is not null and from_path <> to_path
       group by from_path, to_path order by n desc, from_path limit ${TOP}`),
    q(`${S}
       select extract(isodow from started at time zone 'Asia/Ho_Chi_Minh')::int as dow,
              extract(hour from started at time zone 'Asia/Ho_Chi_Minh')::int as hour, count(*)::int as sessions
       from s group by 1, 2`),
    q(`${S}
       select case when ms < 10000 then 0 when ms < 30000 then 1 when ms < 60000 then 2
                   when ms < 180000 then 3 when ms < 600000 then 4 else 5 end as bucket, count(*)::int as sessions
       from s group by 1 order by 1`),
    q(`${S} select least(views, 6) as pages, count(*)::int as sessions from s group by 1 order by 1`),
    q(`${S}
       select coalesce(source, '?') as source, coalesce(medium, '?') as medium, count(*)::int as sessions,
              round(avg(views), 1)::float as pages_per_session, round(avg(ms) / 1000.0)::int as avg_sec,
              round(100.0 * avg(bounced::int))::int as bounce_pct, round(100.0 * avg(is_return::int))::int as returning_pct
       from s group by 1, 2 order by sessions desc, source limit 20`),
    q(`${S}
       select count(*)::int as views, count(*) filter (where scroll >= 25)::int as p25,
              count(*) filter (where scroll >= 50)::int as p50, count(*) filter (where scroll >= 75)::int as p75,
              count(*) filter (where scroll >= 90)::int as p90
       from fv where path ~ '/blog/[^/]+'`),
    q(`${S}
       select k.kind, k.target, count(*)::int as clicks, count(distinct k.sid)::int as sessions
       from page_clicks k join s using (sid) where k.${CUR}
       group by k.kind, k.target order by clicks desc, k.target limit ${TOP}`),
    q(`${S}
       select s.started, s.views, (s.ms / 1000)::int as sec, s.source, s.medium, s.device, s.country, s.is_return as returning,
              (select json_agg(json_build_object('path', x.path, 'sec', x.engaged_ms / 1000, 'scroll', x.scroll) order by x.created_at, x.id)
               from (select * from fv where fv.sid = s.sid order by created_at, id limit 30) x) as pages
       from s order by s.started desc limit 25`),
  ]);

  return c.json({
    days,
    filter: { source: args[1], medium: args[2] },
    kpi: kpi[0], previous: previous[0], pages, flows, hours, durations, depth, bySource, scroll: scroll[0], clicks, journeys,
  });
});
