#!/usr/bin/env node
// Growth Engine M2.3: the post idea queue (src/data/content-ideas.ts) with each idea's status read from the blog.
//
//   node scripts/ideas.mjs            # list the queue: open ideas in order, then drafts, scheduled, published
//
// Status: idea (no post file yet) → draft (src/content/blog-{en,vi}/<id>.md with draft: true) → scheduled (date in
// the future) → published; `dropped: true` in the file → dropped. Also used by marketing-brief.mjs (next ideas),
// new-devlog.mjs --idea and lint-content.mjs (checkIdeas).
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ideas } from '../src/data/content-ideas.ts';
import { games } from '../src/data/games.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LANGS = ['en', 'vi'];
const SOURCES = ['search', 'devlog', 'roadmap', 'reader'];
const todayVN = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());

const postFile = (lang, id) => ['md', 'mdx'].map((ext) => join(ROOT, 'src', 'content', `blog-${lang}`, `${id}.${ext}`)).find(existsSync);
const field = (text, name) => new RegExp(`^${name}:\\s*["']?([^"'\\r\\n]*)`, 'm').exec(/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '')?.[1]?.trim();

// One post file → its stage. A post in two languages takes the earlier stage (a missing translation is not done).
const ORDER = ['idea', 'draft', 'scheduled', 'published'];
function stageOf(lang, id, today) {
  const file = postFile(lang, id);
  if (!file) return 'idea';
  const text = readFileSync(file, 'utf8');
  if (field(text, 'draft') === 'true') return 'draft';
  const date = /^\d{4}-\d{2}-\d{2}/.exec(field(text, 'date') ?? '')?.[0];
  return date && date > today ? 'scheduled' : 'published';
}

/** The ideas in file order, each with `status`, `langs` and `date` (of the post, when there is one). */
export function loadIdeas(today = todayVN()) {
  return ideas.map((idea) => {
    const langs = idea.langs?.length ? idea.langs : LANGS;
    if (idea.dropped) return { ...idea, langs, status: 'dropped' };
    const stages = langs.map((l) => stageOf(l, idea.id, today));
    const started = stages.filter((s) => s !== 'idea');
    // Once any language has a file, the idea is at least a draft; otherwise it is the least advanced language.
    const status = started.length ? ORDER[Math.max(1, Math.min(...stages.map((s) => ORDER.indexOf(s))))] : 'idea';
    return { ...idea, langs, status };
  });
}

/** Problems in content-ideas.ts, for lint-content.mjs: [{ id, msg }]. */
export function checkIdeas() {
  const out = [];
  const keys = new Set(games.filter((g) => g.devlog).map((g) => g.devlog.key));
  const seen = new Set();
  for (const idea of ideas) {
    const id = idea.id ?? '(no id)';
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(idea.id ?? '')) out.push({ id, msg: 'id must be a slug: lowercase a-z, 0-9 and dashes' });
    if (seen.has(idea.id)) out.push({ id, msg: 'duplicate id' });
    seen.add(idea.id);
    if (!idea.title?.trim()) out.push({ id, msg: 'missing title' });
    if (!SOURCES.includes(idea.source)) out.push({ id, msg: `source must be one of ${SOURCES.join(', ')}` });
    if (!idea.note?.trim()) out.push({ id, msg: 'missing note (where the idea came from)' });
    if (idea.game && !keys.has(idea.game)) out.push({ id, msg: `unknown game "${idea.game}"; devlog keys: ${[...keys].join(', ')}` });
    if (idea.langs?.some((l) => !LANGS.includes(l))) out.push({ id, msg: 'langs must be "en" and/or "vi"' });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(idea.added ?? '')) out.push({ id, msg: 'added must be YYYY-MM-DD' });
  }
  return out;
}

// ---------------------------------------------------------------- CLI
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const all = loadIdeas();
  const label = { idea: 'Open (next first)', draft: 'Draft', scheduled: 'Scheduled', published: 'Published', dropped: 'Dropped' };
  for (const status of ['idea', 'draft', 'scheduled', 'published', 'dropped']) {
    const list = all.filter((i) => i.status === status);
    if (!list.length) continue;
    console.log(`\n${label[status]} (${list.length})`);
    for (const i of list) console.log(`  ${i.id}  [${i.source}${i.game ? `, ${i.game}` : ''}, ${i.langs.join('+')}]  ${i.title}`);
  }
  const problems = checkIdeas();
  for (const p of problems) console.log(`ERROR ${p.id}: ${p.msg}`);
  console.log(`\n${all.filter((i) => i.status === 'idea').length} open ideas. Start one: node scripts/new-devlog.mjs --idea <id>`);
  if (problems.length) process.exitCode = 1;
}
