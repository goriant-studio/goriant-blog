// Post and game slugs that really exist on goriant.com, so anonymous counters (views, reactions, plays) only
// accept those. The site and the API deploy separately, so a list built at API deploy time would miss new
// posts: the list is read from the live site instead and refreshed every 10 minutes.
//   posts: /{en,vi}/blog/<slug>/ in the sitemap
//   games: /{en,vi}/games/<slug>/ in the sitemap + data-slug cards on /en/games/ (external games have no page)
// KNOWN_SLUGS_SITE: site to read (default https://goriant.com in production, off elsewhere; "off" disables).
// Until a list has loaded (disabled, site down, fetch blocked), any slug in the right format is accepted, as before.
const env = process.env;
const SITE = (env.KNOWN_SLUGS_SITE ?? (env.NODE_ENV === 'production' ? 'https://goriant.com' : '')).replace(/\/$/, '');
const enabled = !!SITE && SITE !== 'off';
const REFRESH_MS = 10 * 60 * 1000;
/** An unknown slug triggers an early refresh (a post published minutes ago), at most this often. */
const MIN_REFRESH_GAP_MS = 60 * 1000;

let posts = null;
let games = null;
let lastRefresh = 0;
let running = null;

const fetchText = async (url) => {
  const res = await fetch(url, { signal: AbortSignal.timeout(10_000), headers: { 'User-Agent': 'goriant-api' } });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return res.text();
};
const locsOf = (xml) => [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);

const refresh = async () => {
  lastRefresh = Date.now();
  try {
    let urls = locsOf(await fetchText(`${SITE}/sitemap-index.xml`));
    const subs = urls.filter((u) => u.endsWith('.xml'));
    if (subs.length) urls = (await Promise.all(subs.map(async (u) => locsOf(await fetchText(u))))).flat();
    const p = new Set();
    const g = new Set();
    for (const u of urls) {
      let path;
      try {
        path = new URL(u).pathname;
      } catch {
        continue;
      }
      const m = /^\/(?:en|vi)\/(blog|games)\/([a-z0-9][a-z0-9-]*)\/$/.exec(path);
      if (m) (m[1] === 'blog' ? p : g).add(m[2]);
    }
    for (const m of (await fetchText(`${SITE}/en/games/`)).matchAll(/data-slug="([a-z0-9][a-z0-9-]*)"/g)) g.add(m[1]);
    // An empty or broken page must not lock every counter out: keep the previous list.
    if (p.size && g.size) {
      posts = p;
      games = g;
    }
  } catch (err) {
    console.error('known-slugs refresh failed:', err.message);
  }
};
const refreshSoon = () => {
  if (!enabled || running || Date.now() - lastRefresh < MIN_REFRESH_GAP_MS) return;
  running = refresh().finally(() => (running = null));
};

if (enabled) {
  refreshSoon();
  setInterval(refreshSoon, REFRESH_MS).unref();
}

const known = (set, slug) => {
  if (!set) return true;
  if (set.has(slug)) return true;
  refreshSoon();
  return false;
};
export const isKnownPost = (slug) => known(posts, slug);
export const isKnownGame = (slug) => known(games, slug);
