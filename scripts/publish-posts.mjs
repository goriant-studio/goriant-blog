// Publishes blog posts that just went live: follower announcement (in-app + email), Facebook Page, Discord.
// Replaces announce-devlogs.mjs, post-facebook.mjs and post-discord.mjs (M2.1 scheduled posts).
//
//   node scripts/publish-posts.mjs [<base-sha> <head-sha>] [--dry-run]
//
// Which posts:
//   - new:  Markdown files added under src/content/blog-{en,vi}/ between the two commits (a push), once live.
//           A slug the API had already announced (a late translation) is not shared again.
//   - due:  scheduled posts whose date came in the last DUE_DAYS days (the daily rebuild, or a run that GitHub
//           delayed or skipped). Shared only if the API announces them for the first time: devlog_announcements
//           is the record of "already published", so Discord never gets the same post twice. Needs
//           ANNOUNCE_TOKEN; without it due posts are left alone. Only posts dated on/after DUE_SINCE count, so
//           the posts from before this script existed are never shared late.
// Every post must be live (not a draft, date ≤ BUILD_TIME, the instant the site was built) and dated within the
// last 14 days (a late translation or backfill of an old post is not news).
//
// Channels skip themselves when their settings are missing:
//   ANNOUNCE_TOKEN (+ ANNOUNCE_API_URL)       follower announcement, POST /api/admin/devlogs/announce
//   FB_PAGE_ID + FB_PAGE_TOKEN (+ FB_POST_LANG) one Page post per slug (skips a link already on the Page)
//   DISCORD_WEBHOOK_URL                        one embed per slug, VI + EN
//   X: through the API (POST /api/admin/x/post with ANNOUNCE_TOKEN), which holds the X account's tokens and posts
//      once per slug. Skipped until X is connected on /admin/devlogs/. X_POST_LANG picks the language (default en).
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { games } from '../src/data/games.ts';

const args = process.argv.slice(2);
const DRY = args.includes('--dry-run');
const [base, head] = args.filter((a) => !a.startsWith('--'));
const env = process.env;
const NOW = env.BUILD_TIME ? new Date(env.BUILD_TIME) : new Date();
const SITE = 'https://goriant.com';
const DAY = 864e5;
const MAX_AGE_DAYS = 14;
const DUE_DAYS = 3;
const DUE_SINCE = new Date('2026-12-15T00:00:00Z');
const DIRS = { en: 'src/content/blog-en', vi: 'src/content/blog-vi' };

if (Number.isNaN(NOW.valueOf())) throw new Error(`BUILD_TIME is not a date: ${env.BUILD_TIME}`);

// Tiny frontmatter reader: scalar fields plus inline arrays kept raw ("tags: [a, b]").
const frontmatter = (text) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const data = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return data;
};

const readPost = (lang, file) => {
  const fm = frontmatter(readFileSync(join(DIRS[lang], file), 'utf8'));
  const date = fm.date ? new Date(fm.date) : null;
  return { lang, slug: file.replace(/\.mdx?$/, ''), fm, date: date && !Number.isNaN(date.valueOf()) ? date : null };
};

const live = (p) => p.fm.title && p.fm.draft !== 'true' && p.fm.unlisted !== 'true' && p.date && p.date <= NOW;
const recent = (p) => NOW - p.date <= MAX_AGE_DAYS * DAY;

// Posts added by the push (base..head).
const added = new Set();
if (base && head && !/^0+$/.test(base)) {
  const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=A', base, head, '--', DIRS.en, DIRS.vi], { encoding: 'utf8' });
  for (const f of out.split('\n').filter((f) => /\.mdx?$/.test(f))) added.add(f.replace(/\\/g, '/'));
}

const all = Object.keys(DIRS).flatMap((lang) =>
  readdirSync(DIRS[lang]).filter((f) => /\.mdx?$/.test(f)).map((f) => ({ ...readPost(lang, f), file: `${DIRS[lang]}/${f}` })),
);

const bySlug = new Map();
for (const p of all) {
  const isNew = added.has(p.file);
  const isDue = !isNew && p.date && p.date >= DUE_SINCE && NOW - p.date <= DUE_DAYS * DAY;
  if (!isNew && !isDue) continue;
  if (!live(p)) {
    if (isNew && p.date > NOW) console.log(`${p.slug} (${p.lang}): scheduled for ${p.fm.date}; published on that day`);
    continue;
  }
  if (!recent(p)) {
    console.log(`${p.slug} (${p.lang}): dated ${p.fm.date}, older than ${MAX_AGE_DAYS} days; skipping`);
    continue;
  }
  const entry = bySlug.get(p.slug) ?? { slug: p.slug, isNew: false, posts: {} };
  entry.isNew ||= isNew;
  entry.posts[p.lang] = p;
  bySlug.set(p.slug, entry);
}

if (!bySlug.size) {
  console.log('no posts to publish');
  process.exit(0);
}

// Frontmatter `game` holds the devlog key ("Maze Escape"); map it to the site slug.
const slugForKey = new Map(games.filter((g) => g.devlog).map((g) => [g.devlog.key, g.slug]));
const url = (p) => `${SITE}/${p.lang}/blog/${p.slug}/`;

let failed = 0;
const fail = (what, err) => {
  console.log(`${what}: ${err.message ?? err}`);
  failed++;
};

// ---------------------------------------------------------------- 1. follower announcement (and the dedupe gate)
async function announce(entry) {
  const posts = {};
  let game = null;
  for (const [lang, p] of Object.entries(entry.posts)) {
    game ??= slugForKey.get(p.fm.game) ?? null;
    posts[lang] = { title: p.fm.title, url: url(p), ...(p.fm.description ? { description: p.fm.description } : {}) };
  }
  const api = (env.ANNOUNCE_API_URL || 'https://api.goriant.com').replace(/\/$/, '');
  const res = await fetch(`${api}/api/admin/devlogs/announce`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.ANNOUNCE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug: entry.slug, game, posts }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`announce HTTP ${res.status} ${JSON.stringify(json)}`);
  return json; // { slug, skipped: true } or { slug, recipients, emailed }
}

// ---------------------------------------------------------------- 2. Facebook Page
const FB = env.FB_PAGE_ID && env.FB_PAGE_TOKEN;
const GRAPH = `https://graph.facebook.com/${env.FB_GRAPH_VERSION || 'v23.0'}`;
const graph = async (path, init) => {
  const res = await fetch(`${GRAPH}/${path}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json;
};
const hashtags = (raw = '') =>
  (/^\[(.*)\]$/.exec(raw)?.[1] ?? '')
    .split(',')
    .map((t) => t.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean)
    .map((t) => `#${t}`)
    .join(' ');
let fbRecent = null;
async function postFacebook(entry) {
  const lang = env.FB_POST_LANG === 'en' ? 'en' : 'vi';
  const p = entry.posts[lang] ?? entry.posts.en ?? entry.posts.vi;
  fbRecent ??= await graph(`${env.FB_PAGE_ID}/posts?fields=message&limit=50&access_token=${encodeURIComponent(env.FB_PAGE_TOKEN)}`);
  // Plain URL for the duplicate check (older posts have no UTM); tagged URL so GA4 shows Facebook traffic.
  if (fbRecent.data?.some((x) => x.message?.includes(url(p)))) return 'already on the Page';
  const link = `${url(p)}?utm_source=facebook&utm_medium=social&utm_campaign=devlog`;
  const message = [p.fm.title, p.fm.description, hashtags(p.fm.tags)].filter(Boolean).join('\n\n');
  const { id } = await graph(`${env.FB_PAGE_ID}/feed`, {
    method: 'POST',
    body: new URLSearchParams({ message: `${message}\n\n👉 ${link}`, link, access_token: env.FB_PAGE_TOKEN }),
  });
  return `posted ${id}`;
}

// ---------------------------------------------------------------- 3. Discord
const DISCORD = env.DISCORD_WEBHOOK_URL;
const discordOk = DISCORD && /^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(DISCORD);
if (DISCORD && !discordOk) fail('discord', 'DISCORD_WEBHOOK_URL is not a Discord webhook URL');
async function postDiscord(entry) {
  const utm = '?utm_source=discord&utm_medium=social&utm_campaign=devlog';
  const main = entry.posts.vi ?? entry.posts.en;
  const other = entry.posts.vi && entry.posts.en ? entry.posts.en : null;
  const body = {
    username: 'Goriant Devlog',
    // Plain text with links only: no @everyone / role pings from post content.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: main.fm.title.slice(0, 256),
        url: url(main) + utm,
        description: [main.fm.description, other && `🇬🇧 [${other.fm.title}](${url(other)}${utm})`].filter(Boolean).join('\n\n').slice(0, 4000),
        color: 0xa600f4,
      },
    ],
  };
  const res = await fetch(`${DISCORD}?wait=true`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return `HTTP ${res.status}`;
}

// ---------------------------------------------------------------- 4. X (via the API, which owns the tokens)
// X counts any link as 23 characters and most letters (Vietnamese included) as 1; the post must fit 280.
const X_URL_LEN = 23;
const X_MAX = 280;
function xText(p, link) {
  const tags = (/^\[(.*)\]$/.exec(p.fm.tags ?? '')?.[1] ?? '')
    .split(',')
    .map((t) => t.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean)
    .slice(0, 2)
    .map((t) => `#${t}`)
    .join(' ');
  const budget = X_MAX - X_URL_LEN - 2;
  const len = (s) => [...s].length;
  const cut = (s, n) => (len(s) <= n ? s : `${[...s].slice(0, n - 1).join('').trimEnd()}…`);
  let body = cut(p.fm.title, budget);
  for (const extra of [p.fm.description, tags]) {
    if (extra && len(body) + 2 + len(extra) <= budget) body += `\n\n${extra}`;
  }
  return `${body}\n\n${link}`;
}
async function postX(entry) {
  const lang = env.X_POST_LANG === 'vi' ? 'vi' : 'en';
  const p = entry.posts[lang] ?? entry.posts.en ?? entry.posts.vi;
  const link = `${url(p)}?utm_source=x&utm_medium=social&utm_campaign=devlog`;
  const api = (env.ANNOUNCE_API_URL || 'https://api.goriant.com').replace(/\/$/, '');
  const res = await fetch(`${api}/api/admin/x/post`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.ANNOUNCE_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ key: `post:${entry.slug}`, text: xText(p, link) }),
    signal: AbortSignal.timeout(60_000),
  });
  const json = await res.json().catch(() => ({}));
  // Not connected yet (409) or no X app on the server (503): setup still to do, not a failure.
  if (res.status === 409 || res.status === 503) return `skipped (${json.error ?? res.status})`;
  if (!res.ok) throw new Error(`HTTP ${res.status} ${json.error ?? ''}`);
  return json.skipped ? 'already posted' : `posted https://x.com/i/status/${json.id}`;
}

// ---------------------------------------------------------------- run
for (const entry of bySlug.values()) {
  const tag = `${entry.slug} [${entry.isNew ? 'new' : 'due'}: ${Object.keys(entry.posts).join('+')}]`;
  if (DRY) {
    console.log(`${tag}: would announce${FB ? ', post to Facebook' : ''}${discordOk ? ', post to Discord' : ''}${env.ANNOUNCE_TOKEN ? ', post to X' : ''}`);
    const xp = entry.posts[env.X_POST_LANG === 'vi' ? 'vi' : 'en'] ?? entry.posts.en ?? entry.posts.vi;
    console.log(`  X text:\n${xText(xp, `${url(xp)}?utm_source=x&utm_medium=social&utm_campaign=devlog`).replace(/^/gm, '    ')}`);
    continue;
  }
  // Share when the API announced it just now. If the API can't tell (no token, or it failed), a post added by
  // this push is still shared, as before; a due post is not (it may have gone out already).
  let share = entry.isNew;
  if (env.ANNOUNCE_TOKEN) {
    try {
      const r = await announce(entry);
      console.log(`${tag}: announce ${r.skipped ? 'already done' : `${r.recipients} followers, ${r.emailed} emailed`}`);
      share = !r.skipped;
    } catch (err) {
      fail(tag, err);
    }
  } else if (!entry.isNew) {
    console.log(`${tag}: ANNOUNCE_TOKEN not set, cannot tell whether it was shared; skipping`);
  }
  if (!share) {
    if (entry.isNew) console.log(`${tag}: already published (e.g. a late translation); not shared again`);
    continue;
  }
  if (FB) await postFacebook(entry).then((r) => console.log(`${tag}: facebook ${r}`), (e) => fail(`${tag}: facebook`, e));
  if (discordOk) await postDiscord(entry).then((r) => console.log(`${tag}: discord ${r}`), (e) => fail(`${tag}: discord`, e));
  if (env.ANNOUNCE_TOKEN) await postX(entry).then((r) => console.log(`${tag}: x ${r}`), (e) => fail(`${tag}: x`, e));
}
if (!FB) console.log('FB_PAGE_ID / FB_PAGE_TOKEN not set; Facebook skipped');
if (!DISCORD) console.log('DISCORD_WEBHOOK_URL not set; Discord skipped');
process.exitCode = failed ? 1 : 0;
