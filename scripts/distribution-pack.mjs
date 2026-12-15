// M3.1 distribution pack: copy-ready drafts of one post for every channel we post to by hand, built from the
// post's frontmatter and headings with fixed templates (no AI). It only writes a file; nothing is posted.
//
//   node scripts/distribution-pack.mjs <slug> [--out <dir>]
//
// Writes <dir>/<slug>.md (default dist-pack/, gitignored) with drafts for Facebook, Discord, X, Threads, Reddit
// (one per subreddit that fits the post's tags), YouTube (title, description, 30–60 s Shorts outline), and an itch.io
// devlog when the post's game has an itch.io page (`stores.itch` in src/data/games.ts).
// Every link has its own UTM tags (README "UTM conventions": the "Posted by hand" row).
// Facebook and Discord are already posted automatically by publish-posts.mjs; their drafts are for a re-share or
// a group post.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { games } from '../src/data/games.ts';
import { nextAllowed, subredditsFor } from './channels.mjs';

const SITE = 'https://goriant.com';
const DIRS = { en: 'src/content/blog-en', vi: 'src/content/blog-vi' };
const X_MAX = 280;
const X_URL = 23; // X counts every link as 23 characters
const THREADS_MAX = 500;

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const outDir = opt('out') ?? 'dist-pack';
const slug = args[0]?.replace(/\.mdx?$/, '');
if (!slug) {
  console.error('usage: node scripts/distribution-pack.mjs <slug> [--out <dir>]');
  process.exit(1);
}

// ---------------------------------------------------------------- read the post
const unquote = (s) => s.trim().replace(/^(['"])(.*)\1$/, '$2');
const parse = (text) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
  const fm = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) fm[kv[1]] = unquote(kv[2]);
  }
  fm.tags = (/^\[(.*)\]$/.exec(fm.tags ?? '')?.[1] ?? '').split(',').map(unquote).filter(Boolean);
  return { fm, body: m?.[2] ?? text };
};

// Markdown → plain text for a line of copy.
const plain = (s) =>
  s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`]+/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const posts = {};
for (const [lang, dir] of Object.entries(DIRS)) {
  const file = ['md', 'mdx'].map((ext) => join(dir, `${slug}.${ext}`)).find(existsSync);
  if (!file) continue;
  const { fm, body } = parse(readFileSync(file, 'utf8'));
  const headings = [...body.matchAll(/^##\s+(.+)$/gm)].map((h) => plain(h[1]).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, ""));
  // First real paragraph: the hook for Reddit and the Shorts intro.
  const paragraphs = body
    .replace(/```[\s\S]*?```/g, '')
    .split(/\r?\n\s*\r?\n/)
    .map((b) => b.trim())
    .filter((b) => b && !/^(#|!\[|<|import |>|[-*] |\||👉|---)/.test(b));
  const lead = paragraphs[0];
  // Posts with one `##` title heading keep their sections under `###`.
  const sections = headings.length > 1 ? headings : [...body.matchAll(/^###\s+(.+)$/gm)].map((h) => plain(h[1]).replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, ''));
  // The opening for a longer post (itch.io devlog): the first two paragraphs that say something, not a greeting.
  const intro = paragraphs.map(plain).filter((b) => b.length >= 40).slice(0, 2);
  posts[lang] = { lang, fm, headings, sections, intro, lead: lead ? plain(lead) : '' };
}
if (!posts.en && !posts.vi) {
  console.error(`no post "${slug}" in ${DIRS.en} or ${DIRS.vi}`);
  process.exit(1);
}
const en = posts.en ?? posts.vi;
const vi = posts.vi ?? posts.en;
const warnings = [];
if (!posts.en) warnings.push('no English version: the English drafts use the Vietnamese text.');
if (!posts.vi) warnings.push('no Vietnamese version: the Vietnamese drafts use the English text.');
if (en.fm.draft === 'true' || vi.fm.draft === 'true') warnings.push('the post is a draft: its links 404 until it is published.');
if (!en.fm.description) warnings.push('no `description`: the drafts are shorter than they should be.');
if (en.fm.date && new Date(en.fm.date) > new Date()) warnings.push(`scheduled for ${en.fm.date}: post the drafts after that.`);

// ---------------------------------------------------------------- links
const game = games.find((g) => g.devlog?.key && g.devlog.key === en.fm.game);
const campaign = slug.startsWith('tutorial-') ? 'tutorial' : 'devlog';
const utm = (href, source, medium = 'social', content = slug) => {
  const u = new URL(href);
  u.searchParams.set('utm_source', source);
  u.searchParams.set('utm_medium', medium);
  u.searchParams.set('utm_campaign', campaign);
  u.searchParams.set('utm_content', content);
  return u.toString();
};
const postUrl = (lang, source, medium, content) => utm(`${SITE}/${posts[lang] ? lang : en.lang}/blog/${slug}/`, source, medium, content);
const playUrl = (lang, source, medium, content) =>
  game?.playable ? utm(game.playUrl ?? `${SITE}/${lang}/games/${game.slug}/play/`, source, medium, content) : null;

const hashtags = (tags, n) =>
  tags
    .map((t) => t.replace(/[^\p{L}\p{N}]/gu, ''))
    .filter(Boolean)
    .slice(0, n)
    .map((t) => `#${t}`)
    .join(' ');

// X counts a link as 23 and an emoji or CJK character as 2.
const xLength = (s) =>
  [...s.replace(/https?:\/\/\S+/g, 'x'.repeat(X_URL))].reduce((n, ch) => n + (/[\p{Extended_Pictographic}ᄀ-￿]/u.test(ch) && !/[À-ɏḀ-ỿ]/.test(ch) ? 2 : 1), 0);
const clip = (s, fits) => {
  if (fits(s)) return s;
  const words = s.split(' ');
  while (words.length > 1 && !fits(`${words.join(' ')}…`)) words.pop();
  return `${words.join(' ').replace(/[,.;:!?-]+$/, '')}…`;
};

// A short post: title, as much of the description as fits, link, a couple of hashtags.
const shortPost = (p, link, max, length) => {
  const tags = hashtags(p.fm.tags, 2);
  const build = (desc) => [plain(p.fm.title), desc, `${link}${tags ? `\n${tags}` : ''}`].filter(Boolean).join('\n\n');
  const desc = p.fm.description ? clip(p.fm.description, (d) => length(build(d)) <= max) : '';
  const text = build(desc);
  return length(text) <= max ? text : build('');
};

// ---------------------------------------------------------------- Reddit
// Subreddits come from src/data/channels.ts (M3.2): which posts fit each one and its voice. r/gamedev wants the
// lesson (no "play my game"), r/WebGames wants a direct play link, engine subs want the technical part.
const redditPost = (sub) => {
  const tags = en.fm.tags.map((t) => t.toLowerCase());
  const link = postUrl('en', 'reddit', 'social', sub.name.toLowerCase());
  const play = playUrl('en', 'reddit', 'social', sub.name.toLowerCase());
  const inside = en.headings.slice(0, 6).map((h) => `- ${h}`).join('\n');
  const title = plain(en.fm.title).replace(/\s*[\p{Extended_Pictographic}️]+\s*$/u, '');
  if (sub.voice === 'play') {
    return {
      title: `${game.name.en} – ${plain(game.desc.en)}`.slice(0, 300),
      body: [`Free, runs in the browser, no download or sign-up.`, play && `Play: ${play}`, `Latest devlog: ${link}`, `Feedback on difficulty and controls is very welcome.`]
        .filter(Boolean)
        .join('\n\n'),
    };
  }
  if (sub.voice === 'lesson') {
    return {
      title: en.headings[0] && campaign === 'devlog' ? `${en.headings[0]} (${title.split(':')[0]})`.slice(0, 300) : title.slice(0, 300),
      body: [
        en.lead || en.fm.description,
        inside && `What the write-up covers:\n\n${inside}`,
        `Full write-up with code and screenshots: ${link}`,
        `Happy to answer questions here. How would you have approached it?`,
      ]
        .filter(Boolean)
        .join('\n\n'),
    };
  }
  return {
    title: title.slice(0, 300),
    body: [en.fm.description || en.lead, inside && `In this devlog:\n\n${inside}`, `Devlog: ${link}`, play && `Play it free in the browser: ${play}`, `What would you like to see next?`]
      .filter(Boolean)
      .join('\n\n'),
  };
};

// ---------------------------------------------------------------- YouTube
const youtube = () => {
  const name = game?.name.en ?? plain(en.fm.title).split(/[:#]/)[0].trim();
  const title = clip(plain(en.fm.title).replace(/\s*[\p{Extended_Pictographic}️]+\s*$/u, ''), (t) => t.length <= 100);
  const play = playUrl('en', 'youtube', 'video');
  const description = [
    en.fm.description,
    play && `▶ Play free in your browser: ${play}`,
    `📝 Full devlog: ${postUrl('en', 'youtube', 'video')}`,
    `🇻🇳 Bản tiếng Việt: ${postUrl('vi', 'youtube', 'video')}`,
    hashtags([...en.fm.tags, 'indiedev', 'gamedev'], 5),
  ]
    .filter(Boolean)
    .join('\n\n');
  // 30–60 s: hook, up to four beats from the headings, call to action.
  const beats = en.headings.slice(0, 4);
  const per = beats.length ? Math.floor(40 / beats.length) : 0;
  let t = 3;
  const lines = [`- 0:00–0:03 Hook: gameplay clip with on-screen text "${clip(plain(en.fm.title), (s) => s.length <= 50)}"`];
  for (const b of beats) {
    lines.push(`- 0:${String(t).padStart(2, '0')}–0:${String(t + per).padStart(2, '0')} ${b}: show it in-game, one line of text`);
    t += per;
  }
  lines.push(`- 0:${String(t).padStart(2, '0')}–0:${String(t + 7).padStart(2, '0')} Call to action: "${play ? `Play ${name} free, link in the description` : 'Full devlog linked in the description'}"`);
  return { title, description, shorts: lines.join('\n') };
};

// ---------------------------------------------------------------- itch.io devlog
// Posted on the game's itch.io page (Edit game → Devlog → Create new post): followers of the game get it in their
// feed. The game is already embedded there, so the links go to the full devlog and the other games, not to play.
const itchDevlog = () => {
  const title = clip(plain(en.fm.title), (t) => t.length <= 100);
  const inside = en.sections.filter((h) => !/^(thanks|cảm ơn)/i.test(h)).slice(0, 8).map((h) => `- ${h}`).join('\n');
  const body = [
    ...(en.intro.length ? en.intro : [en.fm.description]),
    inside && `In this update:\n\n${inside}`,
    `Full devlog with screenshots: ${postUrl('en', 'itch', 'devlog')}`,
    `Bản tiếng Việt: ${postUrl('vi', 'itch', 'devlog')}`,
    `More free browser games: ${utm(`${SITE}/en/games/`, 'itch', 'devlog')}`,
  ]
    .filter(Boolean)
    .join('\n\n');
  return { title, summary: clip(plain(en.fm.description ?? en.lead), (t) => t.length <= 140), body };
};

// ---------------------------------------------------------------- write the pack
const block = (s) => `\`\`\`text\n${s}\n\`\`\``;
const fbText = (p, link) => [plain(p.fm.title), p.fm.description, `👉 ${link}`, hashtags(p.fm.tags, 5)].filter(Boolean).join('\n\n');
const xEn = shortPost(en, postUrl('en', 'x'), X_MAX, xLength);
const xVi = shortPost(vi, postUrl('vi', 'x'), X_MAX, xLength);
const thEn = shortPost(en, postUrl('en', 'threads'), THREADS_MAX, (s) => [...s].length);
const thVi = shortPost(vi, postUrl('vi', 'threads'), THREADS_MAX, (s) => [...s].length);
const subs = subredditsFor({ slug, tags: en.fm.tags, playable: !!game?.playable });
const today = new Date().toISOString().slice(0, 10);
const yt = youtube();
const itch = game?.stores?.itch ? itchDevlog() : null;

const md = [
  `# Distribution pack: ${plain(en.fm.title)}`,
  `Generated ${new Date().toISOString().slice(0, 10)} by scripts/distribution-pack.mjs. Drafts only; nothing was posted.`,
  warnings.length && warnings.map((w) => `> ⚠️ ${w}`).join('\n'),
  `## Facebook (group or re-share; the Page post is automatic)`,
  block(fbText(vi, postUrl('vi', 'facebook'))),
  `## Discord (another server; the Goriant channel is automatic)`,
  block(`**${plain(vi.fm.title)}**\n${vi.fm.description ?? ''}\n${postUrl('vi', 'discord')}`.replace(/\n\n+/g, '\n')),
  `## X (post by hand; free on the web or app)`,
  `English, ${xLength(xEn)}/${X_MAX}:`,
  block(xEn),
  `Tiếng Việt, ${xLength(xVi)}/${X_MAX}:`,
  block(xVi),
  `## Threads`,
  `English, ${[...thEn].length}/${THREADS_MAX}:`,
  block(thEn),
  `Tiếng Việt, ${[...thVi].length}/${THREADS_MAX}:`,
  block(thVi),
  `## Reddit`,
  `Read each subreddit's self-promotion rules first, and post to one subreddit a day at most. After posting, set \`lastPosted\` in src/data/channels.ts.`,
  ...subs.flatMap((s) => {
    const r = redditPost(s);
    const next = nextAllowed(s, today);
    const when = `Last posted ${s.lastPosted ?? 'never'}; ${next <= today ? 'open now' : `wait until ${next}`} (every ${s.minDays}+ days).`;
    return [`### r/${s.name}`, `${when} Rules: ${s.rules} ${s.rulesUrl}`, `Title:`, block(r.title), `Body:`, block(r.body)];
  }),
  `## YouTube`,
  `Title (${yt.title.length}/100):`,
  block(yt.title),
  `Description:`,
  block(yt.description),
  `Shorts outline (30–60 s, vertical 1080×1920):`,
  yt.shorts,
  ...(itch
    ? [
        `## itch.io devlog`,
        `Post on ${game.stores.itch} (Edit game → Devlog → Create new post; type General update, or Tutorial for a tutorial; add the tags and the language).`,
        `Title:`,
        block(itch.title),
        `Summary:`,
        block(itch.summary),
        `Body:`,
        block(itch.body),
      ]
    : []),
]
  .filter(Boolean)
  .join('\n\n');

mkdirSync(outDir, { recursive: true });
const out = join(outDir, `${slug}.md`);
writeFileSync(out, `${md}\n`);
console.log(`wrote ${out}`);
for (const w of warnings) console.log(`warning: ${w}`);
