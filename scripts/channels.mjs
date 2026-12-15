#!/usr/bin/env node
// Growth Engine M3.2: hand-posting channels (src/data/channels.ts) — which subreddits fit a post, and whose turn it is.
//
//   node scripts/channels.mjs          # each subreddit: last posted, next allowed day, rules link
//
// Used by distribution-pack.mjs (subredditsFor), marketing-brief.mjs (redditDue) and lint-content.mjs (checkChannels).
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { reddit } from '../src/data/channels.ts';
import { games } from '../src/data/games.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DAY = 86_400_000;
const FRESH_DAYS = 14; // the brief only suggests posts this recent
const VOICES = ['lesson', 'show', 'play'];
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
const addDays = (date, n) => new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);

export { reddit };
export const kindOf = (slug) => (slug.startsWith('tutorial-') ? 'tutorial' : 'devlog');

/** Subreddits that fit a post: { slug, tags: string[], playable: boolean }. */
export function subredditsFor({ slug, tags, playable }) {
  const t = tags.map((x) => x.toLowerCase());
  return reddit.subreddits.filter(
    (s) =>
      (!s.kinds || s.kinds.includes(kindOf(slug))) &&
      (!s.tags || s.tags.some((x) => t.includes(x.toLowerCase()))) &&
      (!s.playable || playable),
  );
}

/** First day we may post there again (YYYY-MM-DD): lastPosted + minDays, moved to an allowed weekday. */
export function nextAllowed(sub, today = todayVN()) {
  let day = sub.lastPosted ? addDays(sub.lastPosted, sub.minDays) : today;
  if (day < today) day = today;
  if (sub.days?.length) for (let i = 0; i < 7 && !sub.days.includes(new Date(`${day}T00:00:00Z`).getUTCDay()); i++) day = addDays(day, 1);
  return day;
}

// Live, listed posts with their tags and game (English file first, the Vietnamese one when there is no English).
function readPosts(today) {
  const bySlug = new Map();
  for (const lang of ['en', 'vi']) {
    const dir = join(ROOT, 'src', 'content', `blog-${lang}`);
    for (const file of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
      const slug = file.replace(/\.mdx?$/, '');
      if (bySlug.has(slug)) continue;
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, file), 'utf8'))?.[1] ?? '';
      const get = (k) => new RegExp(`^${k}:\\s*(.*)$`, 'm').exec(fm)?.[1]?.trim().replace(/^(['"])(.*)\1$/, '$2');
      const date = /^\d{4}-\d{2}-\d{2}/.exec(get('date') ?? '')?.[0];
      if (!date || date > today || get('draft') === 'true' || get('unlisted') === 'true') continue;
      const tags = (/^\[(.*)\]$/.exec(get('tags') ?? '')?.[1] ?? '').split(',').map((x) => x.trim().replace(/^(['"])(.*)\1$/, '$2')).filter(Boolean);
      const game = games.find((g) => g.devlog?.key && g.devlog.key === get('game'));
      bySlug.set(slug, { slug, title: get('title') ?? slug, date, tags, playable: !!game?.playable });
    }
  }
  return [...bySlug.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/**
 * For the brief: subreddits whose turn it is, each with the newest fitting post from the last FRESH_DAYS days.
 * Empty until `reddit.account` is set. Returns [{ sub, post, since }].
 */
export function redditDue(today = todayVN()) {
  if (!reddit.account) return [];
  const fresh = readPosts(today).filter((p) => Date.parse(today) - Date.parse(p.date) <= FRESH_DAYS * DAY);
  const out = [];
  for (const sub of reddit.subreddits) {
    if (nextAllowed(sub, today) > today) continue;
    // A post dated before the last time we posted there was probably the one we posted.
    const post = fresh.find((p) => (!sub.lastPosted || p.date > sub.lastPosted) && subredditsFor(p).includes(sub));
    if (post) out.push({ sub, post });
  }
  return out;
}

/** Problems in channels.ts, for lint-content.mjs: [{ name, msg }]. */
export function checkChannels() {
  const out = [];
  const seen = new Set();
  for (const s of reddit.subreddits) {
    const name = s.name ?? '(no name)';
    if (!/^[A-Za-z0-9_]{2,21}$/.test(s.name ?? '')) out.push({ name, msg: 'name must be the subreddit name without r/' });
    if (seen.has(s.name?.toLowerCase())) out.push({ name, msg: 'duplicate subreddit' });
    seen.add(s.name?.toLowerCase());
    if (!VOICES.includes(s.voice)) out.push({ name, msg: `voice must be one of ${VOICES.join(', ')}` });
    if (!(Number.isInteger(s.minDays) && s.minDays >= 0)) out.push({ name, msg: 'minDays must be a whole number of days' });
    if (s.days && !s.days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6)) out.push({ name, msg: 'days must be weekdays 0–6 (0 = Sunday)' });
    if (s.kinds && !s.kinds.every((k) => k === 'devlog' || k === 'tutorial')) out.push({ name, msg: 'kinds must be "devlog" and/or "tutorial"' });
    if (s.lastPosted && !/^\d{4}-\d{2}-\d{2}$/.test(s.lastPosted)) out.push({ name, msg: 'lastPosted must be YYYY-MM-DD' });
    if (!s.rules?.trim() || !/^https:\/\//.test(s.rulesUrl ?? '')) out.push({ name, msg: 'needs rules and an https rulesUrl' });
  }
  return out;
}

// ---------------------------------------------------------------- CLI
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const today = todayVN();
  console.log(`Reddit account: ${reddit.account ? `u/${reddit.account}` : 'not set (the brief stays quiet about Reddit)'}\n`);
  for (const s of reddit.subreddits) {
    const next = nextAllowed(s, today);
    console.log(`r/${s.name}  [${s.voice}]  last ${s.lastPosted ?? 'never'}, every ${s.minDays}+ days → ${next <= today ? 'open now' : `from ${next}`}`);
    console.log(`  ${s.rules}\n  ${s.rulesUrl}`);
  }
  const due = redditDue(today);
  if (due.length) console.log(`\nDue now:\n${due.map((d) => `  r/${d.sub.name}: ${d.post.slug}`).join('\n')}`);
  const problems = checkChannels();
  for (const p of problems) console.log(`ERROR r/${p.name}: ${p.msg}`);
  if (problems.length) process.exitCode = 1;
}
