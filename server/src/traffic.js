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

// ---- behaviour: page views, engagement, events, web vitals ----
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
const MAX_VIEWS_PER_SESSION = 500;
const MAX_EVENTS_PER_VIEW = 50;
/** Whole milliseconds in 0..max, or null. */
const msOf = (v, max = 120_000) => (Number.isFinite(v) && v >= 0 ? Math.min(max, Math.round(v)) : null);
const SIGNUP_METHODS = new Set(['email', 'github', 'google', 'wallet', 'other']);
/** Events counted once per session and target (a reload must not double a play or a signup). */
const ONCE_PER_SESSION = new Set(['play', 'signup', 'subscribe']);
/** Events counted once per page view and target. */
const ONCE_PER_VIEW = new Set(['search', 'jserror', 'notfound']);
/** Error text without query strings (they may carry tokens), on one line. */
const scrub = (s, n) => clip(String(s ?? '').replace(/\?[^\s'")]*/g, '').replace(/\s+/g, ' '), n);

/** { target, value, detail } for an event, or null when it is not valid. */
export const eventOf = (kind, target, value, detail) => {
  if (typeof target !== 'string') return null;
  switch (kind) {
    case 'notfound': {
      // target = the missing path; detail = the referrer's host + path, "internal" or null (typed / bookmark)
      const path = pathOf(target);
      if (!path) return null;
      const host = hostOf(typeof detail === 'string' ? detail : '');
      let from = null;
      if (host) {
        try {
          from = OWN_RE.test(host) ? `internal:${new URL(detail).pathname}` : clip(host + new URL(detail).pathname, 200);
        } catch {
          from = null;
        }
      }
      return { target: path, value: null, detail: clip(from, 200) };
    }
    case 'jserror': {
      // target = message; detail = source file:line:col (path only) or "game:<iframe src>"
      const msg = scrub(target, 200);
      return msg ? { target: msg, value: null, detail: scrub(detail, 200) } : null;
    }
    case 'outbound': {
      // Host + path only, like referrers.
      try {
        const u = new URL(target);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
        return { target: clip(u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/$/, ''), 200), value: null };
      } catch {
        return null;
      }
    }
    case 'cta':
      return clip(target, 100) ? { target: clip(target, 100), value: null } : null;
    case 'play':
      return /^[a-z0-9-]{1,60}$/.test(target) ? { target, value: null } : null;
    case 'signup':
      return SIGNUP_METHODS.has(target) ? { target, value: null } : null;
    case 'subscribe':
      return /^[a-z0-9_-]{1,40}$/.test(target) ? { target, value: null } : null;
    case 'search': {
      const q = target.toLowerCase().replace(/\s+/g, ' ').trim().slice(0, 100);
      const n = Number(value);
      return q.length >= 2 ? { target: q, value: Number.isFinite(n) && n >= 0 ? Math.min(10_000, Math.round(n)) : null } : null;
    }
    default:
      return null;
  }
};

/**
 * POST /api/track/pv  body (JSON as text/plain), one of:
 *   { t: 'view',  pv, sid, cid, path, prev?, ref?, lang? }   a page was opened (prev = our previous page in this tab)
 *   { t: 'leave', pv, ms, scroll, vitals? }                    cumulative engaged time, max scroll %, and web vitals
 *       { lcp, inp, cls, fcp, ttfb }; sent when the tab is hidden and every minute while in use (marks it online)
 *   { t: 'event', pv, kind, target, value? }                   outbound link, data-track element, game play, signup,
 *       newsletter subscribe, or site search (target = query, value = result count)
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
    // The session's first view keeps its source; is_return = this browser had an earlier session.
    const { rowCount } = await pool.query(
      `with e as (select not exists (select 1 from page_views where sid = $2) as is_entry)
       insert into page_views (pv, sid, cid, visitor, path, prev_path, entry, is_return, source, medium, campaign, lang, country, device)
       select $1, $2, $3, $4, $5, $6, f.is_entry,
              exists (select 1 from page_views where cid = $3 and sid <> $2 and created_at < now()),
              case when f.is_entry then $7 end, case when f.is_entry then $8 end, case when f.is_entry then $9 end, $10, $11, $12
       from e f
       where (select count(*) from page_views where sid = $2) < ${MAX_VIEWS_PER_SESSION}
       on conflict (pv) do nothing`,
      [pv, sid, cid, visitor, path, prev, src.source, src.medium, src.campaign, lang, country, deviceOf(ua)],
    );
    c.header('X-Counted', rowCount ? '1' : '0');
    return c.body(null, 204);
  }

  if (b.t === 'leave') {
    const ms = msOf(Number(b.ms), MAX_ENGAGED_MS) ?? 0;
    const scroll = Math.min(100, Math.max(0, Math.round(Number(b.scroll) || 0)));
    const v = b.vitals && typeof b.vitals === 'object' ? b.vitals : {};
    const cls = Number.isFinite(v.cls) && v.cls >= 0 ? Math.min(10, v.cls) : null;
    const { rowCount } = await pool.query(
      `update page_views set engaged_ms = greatest(engaged_ms, $3), scroll = greatest(scroll, $4), seen_at = now(),
              lcp_ms = coalesce($5, lcp_ms), inp_ms = coalesce($6, inp_ms), cls = coalesce($7, cls),
              fcp_ms = coalesce($8, fcp_ms), ttfb_ms = coalesce($9, ttfb_ms)
       where pv = $1 and visitor = $2 and created_at > now() - interval '1 day'`,
      [pv, visitor, ms, scroll, msOf(v.lcp), msOf(v.inp), cls, msOf(v.fcp), msOf(v.ttfb)],
    );
    c.header('X-Counted', rowCount ? '1' : '0');
    return c.body(null, 204);
  }

  if (b.t === 'event' || b.t === 'click') {
    const ev = eventOf(b.kind, b.target, b.value, b.detail);
    if (!ev) return c.json({ error: 'invalid event' }, 400);
    const scope = ONCE_PER_SESSION.has(b.kind) ? 'session' : ONCE_PER_VIEW.has(b.kind) ? 'view' : 'none';
    const { rowCount } = await pool.query(
      `insert into page_events (pv, sid, path, kind, target, value, detail)
       select v.pv, v.sid, v.path, $3, $4, $5, $7 from page_views v
       where v.pv = $1 and v.visitor = $2 and v.created_at > now() - interval '1 day'
         and (select count(*) from page_events where pv = $1) < ${MAX_EVENTS_PER_VIEW}
         and not exists (
           select 1 from page_events e
           where e.kind = $3 and e.target = $4
             and (case $6::text when 'session' then e.sid = v.sid when 'view' then e.pv = v.pv else false end))`,
      [pv, visitor, b.kind, ev.target, ev.value, scope, ev.detail ?? null],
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
  for (const table of ['site_visits', 'page_views', 'page_events']) total += await pruneTable(table);
  // Search Console copies: 16 months, like Google keeps them.
  for (const table of ['gsc_rows', 'gsc_days'])
    total += (await pool.query(`delete from ${table} where day < current_date - interval '16 months'`)).rowCount;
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
const VN = "'Asia/Ho_Chi_Minh'";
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
/** p75 of each web vital over the rows of `from`. */
const P75 = ['lcp_ms', 'inp_ms', 'cls', 'fcp_ms', 'ttfb_ms']
  .map((col) => `round((percentile_cont(0.75) within group (order by ${col}))::numeric, ${col === 'cls' ? 3 : 0})::float as ${col.replace('_ms', '')}`)
  .join(', ');

const parseDays = (c) => {
  const raw = c.req.query('days');
  const days = raw === undefined || raw === '' ? 30 : /^\d{1,3}$/.test(raw) ? Number(raw) : 0;
  return days >= 1 && days <= 365 ? days : null;
};

/**
 * GET /api/admin/traffic/behavior?days=1..365 (default 30)&source=&medium=
 * What visitors do once here: per-session and per-page engagement, paths between pages, clicks, busy hours,
 * the blog → game → account funnel, site searches and web vitals. source / medium apply to the session's first view.
 */
adminTraffic.get('/behavior', async (c) => {
  const days = parseDays(c);
  if (!days) return c.json({ error: 'days must be 1-365' }, 400);
  const args = [days, lowerClip(c.req.query('source'), 60), lowerClip(c.req.query('medium'), 40)];
  const q = (sql) => pool.query(sql, args).then((r) => r.rows);
  const S = sessions(CUR);
  const E = `${S}, ev as (select e.* from page_events e join s using (sid) where e.${CUR})`;

  const [kpi, previous, pages, flows, hours, durations, depth, bySource, scroll, clicks, journeys, funnel, games, searches, vitals, vitalPages] =
    await Promise.all([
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
         select extract(isodow from started at time zone ${VN})::int as dow,
                extract(hour from started at time zone ${VN})::int as hour, count(*)::int as sessions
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
      q(`${E}
         select kind, target, count(*)::int as clicks, count(distinct sid)::int as sessions
         from ev where kind in ('outbound', 'cta')
         group by kind, target order by clicks desc, target limit ${TOP}`),
      q(`${S}
         select s.started, s.views, (s.ms / 1000)::int as sec, s.source, s.medium, s.device, s.country, s.is_return as returning,
                (select json_agg(json_build_object('path', x.path, 'sec', x.engaged_ms / 1000, 'scroll', x.scroll) order by x.created_at, x.id)
                 from (select * from fv where fv.sid = s.sid order by created_at, id limit 30) x) as pages,
                (select json_agg(json_build_object('kind', e.kind, 'target', e.target) order by e.created_at)
                 from page_events e where e.sid = s.sid and e.kind in ('play', 'signup', 'subscribe')) as events
         from s order by s.started desc limit 25`),
      // Funnel per source: read a post → opened a game page → started a game → made an account / subscribed.
      q(`${E},
         g as (select sid, bool_or(path ~ '/blog/[^/]+') as post, bool_or(path ~ '^/(vi|en)/games/[^/]+') as game from fv group by sid),
         x as (select sid, bool_or(kind = 'play') as played, bool_or(kind = 'signup') as signed, bool_or(kind = 'subscribe') as subbed
               from ev group by sid)
         select coalesce(s.source, '?') as source, coalesce(s.medium, '?') as medium, count(*)::int as sessions,
                count(*) filter (where g.post)::int as read_post, count(*) filter (where g.game)::int as saw_game,
                count(*) filter (where x.played)::int as played, count(*) filter (where x.signed)::int as signed_up,
                count(*) filter (where x.subbed)::int as subscribed
         from s join g using (sid) left join x using (sid)
         group by 1, 2 order by sessions desc, source limit 20`),
      q(`${E}
         select target as game, count(distinct sid)::int as sessions,
                count(distinct sid) filter (where exists (
                  select 1 from page_views p where p.sid = ev.sid and p.path ~ '/blog/[^/]+' and p.created_at < ev.created_at))::int as after_post
         from ev where kind = 'play' group by target order by sessions desc, target limit 20`),
      q(`${E}
         select target as query, count(*)::int as n, count(distinct sid)::int as sessions,
                round(avg(value))::int as avg_results, count(*) filter (where value = 0)::int as zero
         from ev where kind = 'search' group by target order by n desc, target limit 50`),
      q(`${S} select coalesce(device, 'all') as device, count(lcp_ms)::int as n, ${P75}
         from fv group by rollup(device) order by device nulls first`),
      q(`${S} select path, count(lcp_ms)::int as n, ${P75}
         from fv group by path having count(lcp_ms) > 0 order by count(*) desc, path limit 20`),
    ]);

  return c.json({
    days,
    filter: { source: args[1], medium: args[2] },
    kpi: kpi[0], previous: previous[0], pages, flows, hours, durations, depth, bySource, scroll: scroll[0], clicks, journeys,
    funnel, games, searches, vitals, vitalPages,
  });
});

/**
 * GET /api/admin/traffic/retention?weeks=4..12 (default 8)&source=&medium=
 * Weekly cohorts by the week (VN time) a browser (cid) was first seen: how many came back in each later week.
 * source / medium filter on the browser's first session.
 */
adminTraffic.get('/retention', async (c) => {
  const raw = c.req.query('weeks');
  const weeks = raw === undefined || raw === '' ? 8 : /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  if (weeks < 4 || weeks > 12) return c.json({ error: 'weeks must be 4-12' }, 400);
  const { rows } = await pool.query(
    `with a as (select cid, date_trunc('week', created_at at time zone ${VN})::date as wk from page_views group by 1, 2),
     first as (select cid, min(wk) as w0 from a group by cid),
     src as (select distinct on (cid) cid, source, medium from page_views where entry order by cid, created_at),
     c as (
       select f.cid, f.w0 from first f left join src using (cid)
       where f.w0 > date_trunc('week', now() at time zone ${VN})::date - 7 * $1::int
         and ($2::text is null or coalesce(src.source, '?') = $2) and ($3::text is null or coalesce(src.medium, '?') = $3)
     )
     select to_char(c.w0, 'YYYY-MM-DD') as week, ((a.wk - c.w0) / 7)::int as week_offset, count(*)::int as browsers
     from c join a using (cid) group by c.w0, a.wk order by c.w0, a.wk`,
    [weeks, lowerClip(c.req.query('source'), 60), lowerClip(c.req.query('medium'), 40)],
  );
  const cohorts = new Map();
  for (const r of rows) {
    if (!cohorts.has(r.week)) cohorts.set(r.week, { week: r.week, size: 0, weeks: [] });
    const co = cohorts.get(r.week);
    if (r.week_offset === 0) co.size = r.browsers;
    co.weeks[r.week_offset] = r.browsers;
  }
  const list = [...cohorts.values()].map((co) => ({ ...co, weeks: Array.from(co.weeks, (n) => n ?? 0) }));
  return c.json({ weeks, cohorts: list });
});

/**
 * GET /api/admin/traffic/live → who is on the site now: sessions with a page opened or in use in the last 5 minutes,
 * and page views per minute over the last 30 minutes.
 */
adminTraffic.get('/live', async (c) => {
  const [now, minutes] = await Promise.all([
    pool.query(
      `select v.path, v.created_at as opened, greatest(v.created_at, coalesce(v.seen_at, v.created_at)) as last_at,
              v.device, v.country, v.lang, x.views, x.started, x.source, x.medium, x.is_return as returning
       from (select distinct on (sid) * from page_views where created_at > now() - interval '4 hours' order by sid, created_at desc) v
       cross join lateral (
         select count(*)::int as views, min(created_at) as started, max(source) as source, max(medium) as medium, bool_or(is_return) as is_return
         from page_views p where p.sid = v.sid
       ) x
       where greatest(v.created_at, coalesce(v.seen_at, v.created_at)) > now() - interval '5 minutes'
       order by last_at desc limit 100`,
    ),
    pool.query(
      `select to_char(m at time zone ${VN}, 'HH24:MI') as minute, count(v.id)::int as views
       from generate_series(date_trunc('minute', now()) - interval '29 minutes', date_trunc('minute', now()), interval '1 minute') m
       left join page_views v on v.created_at >= m and v.created_at < m + interval '1 minute'
       group by m order by m`,
    ),
  ]);
  return c.json({ online: now.rows.length, sessions: now.rows, minutes: minutes.rows });
});

// ---- chart notes ----
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

// GET /api/admin/traffic/notes?days=1..365 → { notes: [{ id, day, text }] } in the period
adminTraffic.get('/notes', async (c) => {
  const days = parseDays(c);
  if (!days) return c.json({ error: 'days must be 1-365' }, 400);
  const { rows } = await pool.query(
    `select id::int, to_char(day, 'YYYY-MM-DD') as day, text from traffic_notes
     where day > current_date - $1::int order by day, id`,
    [days],
  );
  return c.json({ notes: rows });
});

// POST /api/admin/traffic/notes { day: 'YYYY-MM-DD', text } → { note }
adminTraffic.post('/notes', async (c) => {
  let b;
  try {
    b = await c.req.json();
  } catch {
    return c.json({ error: 'invalid json' }, 400);
  }
  const text = clip(b?.text, 200);
  if (!DAY_RE.test(b?.day ?? '') || Number.isNaN(Date.parse(b.day)) || !text) return c.json({ error: 'day and text required' }, 400);
  const { rows } = await pool.query(
    `insert into traffic_notes (day, text, created_by) values ($1::date, $2, $3)
     returning id::int, to_char(day, 'YYYY-MM-DD') as day, text`,
    [b.day, text, c.get('user')?.email ?? null],
  );
  return c.json({ note: rows[0] });
});

// DELETE /api/admin/traffic/notes/:id → 204
adminTraffic.delete('/notes/:id', async (c) => {
  const nid = c.req.param('id');
  if (!/^\d{1,18}$/.test(nid)) return c.json({ error: 'invalid id' }, 400);
  await pool.query('delete from traffic_notes where id = $1', [nid]);
  return c.body(null, 204);
});

// ---- alerts: unusual traffic, new sources, new errors (shown on /admin/traffic and in the daily brief) ----
// Days are whole server days (UTC), "yesterday" = current_date - 1, like the brief.
export const ALERT_RULES = {
  spike: { min: 20, factor: 2 }, // yesterday ≥ max(20, 2 × the 7-day average before it)
  drop: { minAvg: 20, share: 0.5 }, // yesterday ≤ half the 7-day average (when that average ≥ 20)
  surge: { min: 10, factor: 3 }, // a source / landing page: yesterday ≥ max(10, 3 × its 28-day daily average)
  newSourceDays: 90, // a source not seen in this many days before yesterday is "new"
  newErrorDays: 30, // a JS error message not seen in this many days before yesterday is "new"
  notFoundMin: 3, // a missing page hit this many times yesterday (any 404 linked from our own pages always counts)
};
const ICON = { red: '🔴', orange: '🟠', yellow: '🟡', green: '🟢', new: '🆕' };
const r1 = (x) => Math.round(x * 10) / 10;

/** → [{ level, icon, kind, text }] in Vietnamese plain text (no Markdown). Empty when all is normal. */
export async function trafficAlerts() {
  const R = ALERT_RULES;
  const surgeSql = (col) => `
    with t as (
      select ${col} as k, count(*) filter (where day = current_date - 1)::int as y,
             count(*) filter (where day >= current_date - 29 and day < current_date - 1) / 28.0 as avg28
      from site_visits where day >= current_date - 29 and day < current_date group by ${col}
    )
    select k, y, round(avg28, 1)::float as avg28 from t
    where avg28 > 0 and y >= ${R.surge.min} and y >= ${R.surge.factor} * avg28 order by y desc limit 3`;
  const q = (sql) => pool.query(sql).then((r) => r.rows);
  const [[day], topY, fresh, sources, landings, newErrors, [errDay], notFound] = await Promise.all([
    q(`select count(*) filter (where day = current_date - 1)::int as y,
              (count(*) filter (where day >= current_date - 8 and day < current_date - 1) / 7.0)::float as avg7
       from site_visits where day >= current_date - 8 and day < current_date`),
    q(`select source, count(*)::int as n from site_visits where day = current_date - 1 group by source order by n desc limit 3`),
    q(`select y.source, y.medium, count(*)::int as visits,
              (array_agg(distinct y.ref_url) filter (where y.ref_url is not null))[1:2] as refs
       from site_visits y
       where y.day = current_date - 1 and y.medium not in ('none', 'internal')
         and not exists (select 1 from site_visits o where o.source = y.source
                         and o.day >= current_date - ${R.newSourceDays + 1} and o.day < current_date - 1)
       group by y.source, y.medium order by visits desc limit 5`),
    q(surgeSql('source')),
    q(surgeSql('landing')),
    q(`select y.target as message, min(y.path) as path, count(*)::int as n, count(distinct y.sid)::int as sessions
       from page_events y
       where y.kind = 'jserror' and y.day = current_date - 1
         and not exists (select 1 from page_events o where o.kind = 'jserror' and o.target = y.target
                         and o.day >= current_date - ${R.newErrorDays + 1} and o.day < current_date - 1)
       group by y.target order by n desc limit 3`),
    q(`select count(*) filter (where day = current_date - 1)::int as y,
              (count(*) filter (where day >= current_date - 8 and day < current_date - 1) / 7.0)::float as avg7
       from page_events where kind = 'jserror' and day >= current_date - 8 and day < current_date`),
    q(`select target as path, count(*)::int as n,
              (array_agg(distinct substr(detail, 10)) filter (where detail like 'internal:%'))[1:3] as from_pages
       from page_events where kind = 'notfound' and day = current_date - 1
       group by target
       having count(*) >= ${R.notFoundMin} or count(*) filter (where detail like 'internal:%') > 0
       order by n desc limit 5`),
  ]);
  const out = [];
  const add = (level, kind, text) => out.push({ level, icon: ICON[level], kind, text });

  const share = (n) => (day.y ? `${Math.round((n / day.y) * 100)}%` : '');
  if (day.y >= Math.max(R.spike.min, R.spike.factor * day.avg7))
    add('green', 'spike', `Hôm qua có ${day.y} lượt vào, gấp ${r1(day.y / Math.max(day.avg7, 1))} lần trung bình 7 ngày trước (${r1(day.avg7)}/ngày). ` +
      `Nguồn chính: ${topY.map((s) => `${s.source} ${share(s.n)}`).join(', ')}.`);
  if (day.avg7 >= R.drop.minAvg && day.y > 0 && day.y <= R.drop.share * day.avg7)
    add('orange', 'drop', `Hôm qua chỉ có ${day.y} lượt vào, giảm ${Math.round((1 - day.y / day.avg7) * 100)}% so với trung bình 7 ngày trước (${r1(day.avg7)}/ngày).`);
  for (const s of fresh)
    add('new', 'new_source', `Nguồn mới: ${s.source} / ${s.medium}, ${s.visits} lượt vào hôm qua${s.refs?.length ? ` (từ ${s.refs.join(', ')})` : ''}. Chưa từng thấy trong ${R.newSourceDays} ngày.`);
  for (const s of sources)
    add('green', 'source_surge', `Nguồn ${s.k} tăng vọt: ${s.y} lượt vào hôm qua, thường chỉ ${s.avg28}/ngày.`);
  for (const p of landings)
    add('green', 'page_surge', `Trang ${p.k} tăng vọt: ${p.y} lượt vào đầu tiên hôm qua, thường chỉ ${p.avg28}/ngày.`);
  if (errDay.y >= Math.max(10, 3 * errDay.avg7))
    add('red', 'error_spike', `Lỗi JavaScript tăng: ${errDay.y} lỗi hôm qua, trung bình 7 ngày trước ${r1(errDay.avg7)}/ngày.`);
  for (const e of newErrors)
    add('orange', 'new_error', `Lỗi JavaScript mới trên ${e.path}: "${e.message}" (${e.n} lần, ${e.sessions} phiên).`);
  for (const p of notFound)
    add(p.from_pages?.length ? 'orange' : 'yellow', 'not_found',
      p.from_pages?.length
        ? `Link hỏng trong site: ${p.path} (404) được bấm từ ${p.from_pages.join(', ')}, ${p.n} lần hôm qua.`
        : `Trang không tồn tại ${p.path} bị vào ${p.n} lần hôm qua.`);
  return out;
}

// GET /api/admin/traffic/alerts → { alerts: [...], rules }
adminTraffic.get('/alerts', async (c) => c.json({ alerts: await trafficAlerts(), rules: ALERT_RULES }));

/** 404s and JS errors in the last `days` days. */
export async function errorsReport(days) {
  const q = (sql) => pool.query(sql, [days]).then((r) => r.rows);
  const [notFound, jsErrors, daily, [rate]] = await Promise.all([
    q(`select target as path, count(*)::int as hits, count(distinct sid)::int as sessions, max(created_at) as last_at,
              (array_agg(distinct substr(detail, 10)) filter (where detail like 'internal:%'))[1:5] as internal_from,
              (array_agg(distinct detail) filter (where detail is not null and detail not like 'internal:%'))[1:5] as external_from
       from page_events where kind = 'notfound' and day > current_date - $1::int
       group by target order by hits desc, path limit 50`),
    q(`select e.target as message, e.detail, count(*)::int as n, count(distinct e.sid)::int as sessions,
              min(e.created_at) as first_at, max(e.created_at) as last_at,
              (array_agg(distinct e.path))[1:5] as paths,
              array_remove(array_agg(distinct v.device), null) as devices
       from page_events e left join page_views v on v.pv = e.pv
       where e.kind = 'jserror' and e.day > current_date - $1::int
       group by e.target, e.detail order by n desc, message limit 50`),
    q(`select to_char(d, 'YYYY-MM-DD') as day,
              count(e.id) filter (where e.kind = 'jserror')::int as jserrors,
              count(e.id) filter (where e.kind = 'notfound')::int as notfound
       from generate_series(current_date - ($1::int - 1), current_date, interval '1 day') d
       left join page_events e on e.day = d::date and e.kind in ('jserror', 'notfound')
       group by d order by d`),
    q(`select (select count(distinct sid) from page_views where day > current_date - $1::int)::int as sessions,
              (select count(distinct sid) from page_events where kind = 'jserror' and day > current_date - $1::int)::int as with_error`),
  ]);
  return { days, notFound, jsErrors, daily, sessions: rate.sessions, sessionsWithError: rate.with_error };
}

// GET /api/admin/traffic/errors?days=1..365
adminTraffic.get('/errors', async (c) => {
  const days = parseDays(c);
  if (!days) return c.json({ error: 'days must be 1-365' }, 400);
  return c.json(await errorsReport(days));
});

// ---- Google Search Console (copied daily by scripts/gsc-sync.mjs through POST /api/admin/brief/gsc) ----
/**
 * GET /api/admin/traffic/search-console?days=7..90 (default 28)
 * The window ends on the last day Google has data for (it lags 2–3 days) and is compared with the window before.
 * Position = average, weighted by impressions.
 */
adminTraffic.get('/search-console', async (c) => {
  const raw = c.req.query('days');
  const days = raw === undefined || raw === '' ? 28 : /^\d{1,2}$/.test(raw) ? Number(raw) : 0;
  if (days < 7 || days > 90) return c.json({ error: 'days must be 7-90' }, 400);
  const sync = (await pool.query(`select synced_at, site, to_char(first_day, 'YYYY-MM-DD') as first_day,
                                         to_char(last_day, 'YYYY-MM-DD') as last_day, rows, note from gsc_sync where id = 1`)).rows[0] ?? null;
  const end = (await pool.query(`select to_char(max(day), 'YYYY-MM-DD') as d from gsc_days`)).rows[0].d;
  if (!end) return c.json({ days, sync, end: null });
  const args = [end, days];
  const W = `day > $1::date - $2::int and day <= $1::date`;
  const WP = `day > $1::date - 2 * $2::int and day <= $1::date - $2::int`;
  const agg = `sum(clicks)::int as clicks, sum(impressions)::int as impressions,
               case when sum(impressions) > 0 then sum(clicks)::float / sum(impressions) else 0 end as ctr,
               case when sum(impressions) > 0 then round((sum(position * impressions) / sum(impressions))::numeric, 1)::float end as position`;
  const q = (sql) => pool.query(sql, args).then((r) => r.rows);
  const [[cur], [prev], daily, queries, pages, near, lowCtr] = await Promise.all([
    q(`select ${agg} from gsc_days where ${W}`),
    q(`select ${agg} from gsc_days where ${WP}`),
    q(`select to_char(d, 'YYYY-MM-DD') as day, coalesce(g.clicks, 0)::int as clicks, coalesce(g.impressions, 0)::int as impressions,
              g.position
       from generate_series($1::date - ($2::int - 1), $1::date, interval '1 day') d left join gsc_days g on g.day = d::date
       order by d`),
    q(`with cur as (select query, ${agg} from gsc_rows where ${W} group by query),
            prev as (select query, sum(clicks)::int as clicks,
                            case when sum(impressions) > 0 then round((sum(position * impressions) / sum(impressions))::numeric, 1)::float end as position
                     from gsc_rows where ${WP} group by query)
       select cur.*, prev.clicks as prev_clicks, prev.position as prev_position,
              (select page from gsc_rows r where r.query = cur.query and r.day > $1::date - $2::int and r.day <= $1::date
               group by page order by sum(impressions) desc limit 1) as top_page
       from cur left join prev using (query) order by cur.impressions desc, cur.clicks desc, query limit 200`),
    q(`select page, ${agg}, count(distinct query)::int as queries from gsc_rows where ${W}
       group by page order by impressions desc, clicks desc, page limit 100`),
    q(`select query, ${agg} from gsc_rows where ${W} group by query
       having sum(impressions) >= 5 and sum(position * impressions) / sum(impressions) between 8 and 20
       order by impressions desc limit 20`),
    q(`select query, page, ${agg} from gsc_rows where ${W} group by query, page
       having sum(impressions) >= 50 and sum(position * impressions) / sum(impressions) <= 15
          and sum(clicks)::float / sum(impressions) < 0.02
       order by impressions desc limit 20`),
  ]);
  return c.json({
    days, sync, end, totals: cur, previous: prev, daily, queries, pages, near, lowCtr,
  });
});
