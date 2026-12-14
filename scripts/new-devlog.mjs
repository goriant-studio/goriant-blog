// Starts a new devlog in both languages as drafts (T3.2: one devlog a week).
//
//   node scripts/new-devlog.mjs "Neon Survivor Devlog #2: Boss mới" [--game "Neon Survivor"] [--slug my-slug]
//   node scripts/new-devlog.mjs --idea <id>   # from the idea queue (src/data/content-ideas.ts, M2.3)
//
// Creates src/content/blog-vi/<slug>.md and src/content/blog-en/<slug>.md with `draft: true` and a
// short outline (what changed, what I learned, what's next, call to action). Drafts are not built,
// announced or posted to Facebook/Discord; set `draft: false` (or delete the line) to publish.
import { existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { games } from '../src/data/games.ts';
import { loadIdeas } from './ideas.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const ideaId = opt('idea');
const idea = ideaId ? loadIdeas().find((i) => i.id === ideaId) : null;
if (ideaId && !idea) {
  console.error(`no idea "${ideaId}" in src/data/content-ideas.ts (list them: node scripts/ideas.mjs)`);
  process.exit(1);
}
if (idea && idea.status !== 'idea') console.log(`note: idea "${idea.id}" is already ${idea.status}; only missing files are created`);
const game = opt('game') ?? idea?.game;
let slug = opt('slug') ?? idea?.id;
const title = args.join(' ').trim() || idea?.title || '';
if (!title) {
  console.error('usage: node scripts/new-devlog.mjs "Title" [--game "Neon Survivor"] [--slug my-slug] | --idea <id>');
  process.exit(1);
}
const keys = games.filter((g) => g.devlog).map((g) => g.devlog.key);
if (game && !keys.includes(game)) {
  console.error(`unknown game "${game}". Devlog keys: ${keys.join(', ')}`);
  process.exit(1);
}
slug ??= title
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/gi, 'd')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 80);

const date = new Date().toISOString().slice(0, 10);
const tag = game ? game.toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'devlog';
const q = (s) => JSON.stringify(s);
const body = {
  vi: `## Tuần này có gì mới

-

## Mình học được gì

-

## Tiếp theo

-

---

Bạn muốn thấy gì tiếp theo? Để lại bình luận bên dưới, hoặc vào chơi thử và cho mình biết nhé!
`,
  en: `## What's new this week

-

## What I learned

-

## What's next

-

---

What would you like to see next? Leave a comment below, or play it and tell me what you think!
`,
};

const root = resolve(import.meta.dirname, '..');
for (const lang of ['vi', 'en'].filter((l) => !idea || idea.langs.includes(l))) {
  const file = join(root, `src/content/blog-${lang}/${slug}.md`);
  if (existsSync(file)) {
    if (idea) {
      console.log(`exists, kept: ${file}`);
      continue;
    }
    console.error(`exists: ${file}`);
    process.exit(1);
  }
  const fm = [
    '---',
    `title: ${q(title)}`,
    `description: ""`,
    `date: ${date}`,
    ...(game ? [`game: ${q(game)}`] : []),
    `tags: [${q(tag)}, "devlog"]`,
    'draft: true',
    '---',
    '',
  ].join('\n');
  writeFileSync(file, fm + body[lang]);
  console.log(`created ${file}`);
}
