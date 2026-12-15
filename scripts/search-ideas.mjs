// Growth Engine M2.4: Search Console queries we show up for but have no post answering them → idea candidates.
// Fixed rules, no AI. Used by marketing-brief.mjs; add one to the queue with
//   node scripts/ideas.mjs add-search "<query>" [--impressions N]
//
// A query is a gap when, over the Search Console window (28 days):
//   - it had at least MIN_IMPRESSIONS impressions, summed over pages,
//   - it is not about the brand (BRAND) and no idea in src/data/content-ideas.ts covers it (same word rule),
//   - no blog post covers it: no /blog/<slug>/ page ranks within COVERED_POSITION for it with a title or slug that
//     contains at least COVER_SHARE of the query's words.
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ideas } from '../src/data/content-ideas.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_IMPRESSIONS = 10;
const COVERED_POSITION = 10;
const COVER_SHARE = 0.6;
const BRAND = /goriant/i;
export const SEARCH_IDEAS_SHOWN = 5;

/** Lowercase words without Vietnamese accents, 2+ characters. */
export const words = (s) =>
  String(s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2);

// slug → words of its slug and its titles (both languages)
function postWords() {
  const out = new Map();
  for (const lang of ['en', 'vi']) {
    const dir = join(ROOT, 'src', 'content', `blog-${lang}`);
    for (const file of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
      const slug = file.replace(/\.mdx?$/, '');
      const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(join(dir, file), 'utf8'))?.[1] ?? '';
      const title = /^title:\s*(.*)$/m.exec(fm)?.[1] ?? '';
      const set = out.get(slug) ?? new Set(words(slug));
      for (const w of words(title)) set.add(w);
      out.set(slug, set);
    }
  }
  return out;
}

/** pairs: [{ page, query, impressions, position }] from searchConsole(). → [{ query, impressions, position, page }] */
export function searchGaps(pairs = []) {
  const posts = postWords();
  const queued = ideas.filter((i) => !i.dropped).map((i) => new Set(words(`${i.id} ${i.title}`)));
  const byQuery = new Map();
  for (const r of pairs) {
    const q = byQuery.get(r.query) ?? { query: r.query, impressions: 0, position: Infinity, page: null, rows: [] };
    q.impressions += r.impressions;
    if (r.position < q.position) Object.assign(q, { position: r.position, page: r.page });
    q.rows.push(r);
    byQuery.set(r.query, q);
  }
  const covered = (q) => {
    const qw = words(q.query);
    if (!qw.length) return true;
    return q.rows.some((r) => {
      const slug = /\/blog\/([a-z0-9-]+)\/?/.exec(r.page)?.[1];
      const pw = slug && posts.get(slug);
      return pw && r.position <= COVERED_POSITION && qw.filter((w) => pw.has(w)).length / qw.length >= COVER_SHARE;
    });
  };
  return [...byQuery.values()]
    .filter((q) => q.impressions >= MIN_IMPRESSIONS && !BRAND.test(q.query))
    .filter((q) => {
      const qw = words(q.query);
      return !queued.some((iw) => qw.filter((w) => iw.has(w)).length / qw.length >= COVER_SHARE);
    })
    .filter((q) => !covered(q))
    .sort((a, b) => b.impressions - a.impressions)
    .map(({ query, impressions, position, page }) => ({ query, impressions, position, page }));
}
