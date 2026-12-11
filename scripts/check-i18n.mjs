// B3.3 Lists posts that exist in only one language (blog-vi vs blog-en). Warns only, never fails:
// on GitHub Actions each missing translation shows as a ::warning:: annotation.
// Skipped: drafts, `unlisted` posts and posts with `canonicalTo` (untranslated copies by design).
//   node scripts/check-i18n.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';

const fm = (file) => /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
const posts = (lang) => {
  const dir = `src/content/blog-${lang}`;
  const out = new Map();
  for (const name of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
    const meta = fm(`${dir}/${name}`);
    if (/^(draft|unlisted):\s*true/m.test(meta) || /^canonicalTo:/m.test(meta)) continue;
    out.set(name.replace(/\.mdx?$/, ''), `${dir}/${name}`);
  }
  return out;
};

const vi = posts('vi');
const en = posts('en');
const ci = !!process.env.GITHUB_ACTIONS;
let missing = 0;
for (const [have, lack, other] of [[vi, en, 'en'], [en, vi, 'vi']]) {
  for (const [slug, file] of have) {
    if (lack.has(slug)) continue;
    missing++;
    const copy = existsSync(`src/content/blog-${other}/${slug}.md`) || existsSync(`src/content/blog-${other}/${slug}.mdx`);
    const msg = `${slug}: ${copy ? `${other.toUpperCase()} file is only an untranslated copy (canonicalTo)` : `no ${other.toUpperCase()} version`}`;
    console.log(ci ? `::warning file=${file}::${msg}` : `⚠ ${msg}`);
  }
}
console.log(missing ? `${missing} post(s) missing a translation` : 'every post has both languages ✓');
