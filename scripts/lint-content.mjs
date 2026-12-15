#!/usr/bin/env node
// Content lint for blog posts (Growth Engine M1.6 / task.md B6.1). Runs in the deploy workflow before the build.
//
//   node scripts/lint-content.mjs            # errors fail (exit 1), warnings only print
//   node scripts/lint-content.mjs --strict   # warnings fail too
//
// Errors:   internal link to a post / game / page that does not exist, image without alt text, missing local image.
// Warnings: description missing or > 160 chars, seoTitle > 55 chars (or title > 55 with no seoTitle), public/ image > 500 KB
//           (images under src/ are optimized by astro:assets).
// Internal links (M2.6, warnings, only posts dated in the last NEW_DAYS days, scheduled or draft): a post with
//           `game` should link to that game's page (/<lang>/games/<slug>/, its /play page or its own site), and a post
//           with earlier posts in the same `series` (or, without series, the same `game`) should link to one of them.
// Also checks the idea queue (src/data/content-ideas.ts, M2.3: ids, sources, game keys) and the hand-posting
// channels (src/data/channels.ts, M3.2: subreddit names, voices, dates) as errors.
// Drafts are checked too (they will be published); in GitHub Actions problems show as annotations on the file.
import { readdir, readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkIdeas } from './ideas.mjs';
import { checkChannels } from './channels.mjs';
import { games as GAMES } from '../src/data/games.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'vi'];
const DESC_MAX = 160;
const SEO_TITLE_MAX = 55;
const IMAGE_MAX = 500 * 1024;
const NEW_DAYS = 30; // M2.6 checks posts this recent (and scheduled / draft ones)
const STRICT = process.argv.includes('--strict');
const GH = !!process.env.GITHUB_ACTIONS;

const problems = [];
const report = (level, file, line, msg) => problems.push({ level, file: relative(ROOT, file).replace(/\\/g, '/'), line, msg });

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const out = {};
  if (!m) return { data: out, end: 0 };
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z]+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].trim().replace(/^(["'])(.*)\1$/, '$2');
  }
  return { data: out, end: m[0].length };
}

const lineOf = (text, index) => text.slice(0, index).split('\n').length;

async function listPosts() {
  const posts = {};
  for (const lang of LANGS) {
    const dir = join(ROOT, 'src', 'content', `blog-${lang}`);
    posts[lang] = (await readdir(dir, { recursive: true }))
      .filter((f) => /\.mdx?$/.test(f))
      .map((f) => ({ lang, file: join(dir, f), slug: f.split(/[\\/]/).pop().replace(/\.mdx?$/, '') }));
    for (const post of posts[lang]) {
      const { data } = frontmatter(await readFile(post.file, 'utf8'));
      post.draft = data.draft === 'true' || data.draft === true;
      post.date = data.date ? new Date(data.date) : null;
      post.game = data.game || null;
      post.series = data.series || null;
      post.unlisted = data.unlisted === 'true';
    }
  }
  return posts;
}

async function gameSlugs() {
  const src = await readFile(join(ROOT, 'src', 'data', 'games.ts'), 'utf8');
  return new Set([...src.matchAll(/^\s{4}slug:\s*"([a-z0-9-]+)"/gm)].map((m) => m[1]));
}

/** First path segments that exist under src/pages/<lang>/ (blog, games, now, support, …). */
async function pageRoots(lang) {
  const entries = await readdir(join(ROOT, 'src', 'pages', lang));
  return new Set(entries.map((e) => e.replace(/\.(astro|ts|md|mdx)$/, '').replace(/\.(xml|json)$/, '.$1')));
}

async function checkImage(file, text, index, src) {
  if (/^(https?:)?\/\//.test(src) || src.startsWith('data:')) return;
  const clean = decodeURI(src.split(/[?#]/)[0]);
  const path = clean.startsWith('/') ? join(ROOT, 'public', clean) : resolve(dirname(file), clean);
  if (!existsSync(path)) return report('error', file, lineOf(text, index), `image not found: ${src}`);
  // Images under src/ go through astro:assets (resized, WebP); only public/ files are served as they are.
  if (!path.startsWith(join(ROOT, 'public'))) return;
  const { size } = await stat(path);
  if (size > IMAGE_MAX)
    report('warning', file, lineOf(text, index), `image ${src} is ${Math.round(size / 1024)} KB (> ${IMAGE_MAX / 1024} KB): compress it`);
}

async function lintPost(post, ctx) {
  const { file } = post;
  const text = await readFile(file, 'utf8');
  const { data, end } = frontmatter(text);

  // ---- SEO frontmatter
  if (!data.description) report('warning', file, 1, 'description is missing (search results and social cards use it)');
  else if ([...data.description].length > DESC_MAX)
    report('warning', file, 1, `description is ${[...data.description].length} chars (> ${DESC_MAX}): search engines cut it`);
  if (data.seoTitle && [...data.seoTitle].length > SEO_TITLE_MAX)
    report('warning', file, 1, `seoTitle is ${[...data.seoTitle].length} chars (> ${SEO_TITLE_MAX})`);
  else if (!data.seoTitle && data.title && [...data.title].length > SEO_TITLE_MAX)
    report('warning', file, 1, `title is ${[...data.title].length} chars: add a seoTitle ≤ ${SEO_TITLE_MAX}`);
  if (data.heroImage) await checkImage(file, text, 0, data.heroImage);

  // ---- body: skip fenced code so examples are not linted
  const body = text.slice(end).replace(/```[\s\S]*?```/g, (m) => m.replace(/[^\n]/g, ' '));
  const at = (i) => end + i;

  // Markdown images ![alt](src "title")
  for (const m of body.matchAll(/!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    if (!m[1].trim()) report('error', file, lineOf(text, at(m.index)), `image without alt text: ${m[2]}`);
    await checkImage(file, text, at(m.index), m[2]);
  }
  // HTML / MDX images
  for (const m of body.matchAll(/<img\b[^>]*>/gi)) {
    const alt = /\balt\s*=\s*(["'{])([^"'}]*)/i.exec(m[0]);
    if (!alt || (alt[1] !== '{' && !alt[2].trim()))
      report('error', file, lineOf(text, at(m.index)), 'image without alt text (<img>)');
    const src = /\bsrc\s*=\s*["']([^"']+)["']/i.exec(m[0]);
    if (src) await checkImage(file, text, at(m.index), src[1]);
  }

  // Internal links: [text](/lang/...) and href="/lang/..."
  const links = [
    ...[...body.matchAll(/(?<!!)\[[^\]]*\]\(\s*<?(\/[^)\s>]*)>?/g)].map((m) => [m.index, m[1]]),
    ...[...body.matchAll(/\bhref\s*=\s*["'](\/[^"']*)["']/g)].map((m) => [m.index, m[1]]),
  ];
  for (const [i, href] of links) {
    const msg = checkLink(href.split(/[?#]/)[0], ctx, post);
    if (msg) report('error', file, lineOf(text, at(i)), `broken link ${href}: ${msg}`);
  }
  // Absolute links to the site count as internal for M2.6.
  const absolute = [...body.matchAll(/https?:\/\/(?:www\.)?goriant\.com(\/[^)\s"'>]*)/g)].map((m) => m[1]);
  checkInternalLinks(post, [...links.map(([, h]) => h), ...absolute].map((h) => h.split(/[?#]/)[0]), body, ctx);
}

// ---- M2.6: links to the game page and to the series
function checkInternalLinks(post, paths, body, { all }) {
  if (post.unlisted || !post.date) return;
  const recent = post.draft || Date.now() - post.date.valueOf() <= NEW_DAYS * 86_400_000;
  if (!recent) return;
  const { lang, file } = post;
  const norm = (p) => (p.endsWith('/') ? p : `${p}/`);
  const linked = new Set(paths.map(norm));
  const game = post.game && GAMES.find((g) => g.devlog?.key === post.game);
  if (game) {
    const page = `/${lang}/games/${game.slug}/`;
    const external = game.playUrl && body.includes(game.playUrl.replace(/\/$/, ''));
    if (!external && ![...linked].some((p) => p.startsWith(page)))
      report('warning', file, 1, `no link to the game: add [${game.name[lang]}](${game.hasPage === false && game.playUrl ? game.playUrl : page})`);
  }
  const key = post.series ? ['series', post.series] : post.game ? ['game', post.game] : null;
  if (!key) return;
  const group = all[lang].filter((p) => p !== post && !p.unlisted && !p.draft && p[key[0]] === key[1] && p.date && p.date < post.date);
  if (!group.length) return; // the first post of its series
  if (!group.some((p) => linked.has(`/${lang}/blog/${p.slug}/`))) {
    const prev = group.sort((a, b) => b.date - a.date)[0];
    report('warning', file, 1, `no link to an earlier post of the ${key[0]} "${key[1]}": e.g. /${lang}/blog/${prev.slug}/`);
  }
}

function checkLink(path, { posts, games, roots }, from) {
  if (path === '/' || path === '') return null;
  const parts = path.split('/').filter(Boolean);
  const lang = parts[0];
  if (!LANGS.includes(lang)) {
    // A file served from public/ (/images/…, /games/…, /js/…) or a top-level page (/neon/).
    if (existsSync(join(ROOT, 'public', decodeURI(path)))) return null;
    if (existsSync(join(ROOT, 'public', decodeURI(path), 'index.html'))) return null;
    const page = join(ROOT, 'src', 'pages', parts[0] ?? '');
    if (parts.length === 1 && (existsSync(`${page}.astro`) || existsSync(page))) return null;
    return 'no such file in public/ or page';
  }
  if (parts.length === 1) return null;
  if (!roots[lang].has(parts[1])) return `no page /${lang}/${parts[1]}/`;
  if (parts[1] === 'blog' && parts[2] && parts[2] !== 'tags' && parts[2] !== 'archive') {
    const target = posts[lang].get(parts[2]);
    if (!target) return `no ${lang} post "${parts[2]}"`;
    if (target.draft && !from.draft) return `${lang} post "${parts[2]}" is a draft (no page)`;
    // M2.1: a scheduled post has no page until its date; linking to it from a post that goes live first is a 404.
    const live = (p) => Math.max(p.date?.valueOf() ?? 0, Date.now());
    if (target.date && live(target) > live(from))
      return `${lang} post "${parts[2]}" is scheduled for ${target.date.toISOString().slice(0, 10)}, after this post goes live`;
  }
  if (parts[1] === 'games' && parts[2] && !games.has(parts[2])) return `no game "${parts[2]}"`;
  return null;
}

async function main() {
  const all = await listPosts();
  const ctx = {
    all,
    posts: Object.fromEntries(LANGS.map((l) => [l, new Map(all[l].map((p) => [p.slug, p]))])),
    games: await gameSlugs(),
    roots: Object.fromEntries(await Promise.all(LANGS.map(async (l) => [l, await pageRoots(l)]))),
  };
  for (const lang of LANGS) for (const post of all[lang]) await lintPost(post, ctx);
  const ideasFile = join(ROOT, 'src', 'data', 'content-ideas.ts');
  const ideasText = await readFile(ideasFile, 'utf8');
  for (const p of checkIdeas()) {
    const at = ideasText.indexOf(`id: "${p.id}"`);
    report('error', ideasFile, at >= 0 ? lineOf(ideasText, at) : 1, `idea ${p.id}: ${p.msg}`);
  }
  const channelsFile = join(ROOT, 'src', 'data', 'channels.ts');
  const channelsText = await readFile(channelsFile, 'utf8');
  for (const p of checkChannels()) {
    const at = channelsText.indexOf(`name: "${p.name}"`);
    report('error', channelsFile, at >= 0 ? lineOf(channelsText, at) : 1, `r/${p.name}: ${p.msg}`);
  }

  const errors = problems.filter((p) => p.level === 'error');
  const warnings = problems.filter((p) => p.level === 'warning');
  for (const p of problems) {
    if (GH) console.log(`::${p.level} file=${p.file},line=${p.line}::${p.msg.replace(/\r?\n/g, ' ')}`);
    else console.log(`${p.level === 'error' ? 'ERROR' : 'warn '} ${p.file}:${p.line} ${p.msg}`);
  }
  const count = LANGS.reduce((n, l) => n + all[l].length, 0);
  console.log(`\nlint-content: ${count} posts, ${errors.length} errors, ${warnings.length} warnings`);
  if (errors.length || (STRICT && warnings.length)) process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
