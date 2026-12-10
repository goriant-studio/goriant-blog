// Announces newly added devlog posts to followers via api.goriant.com (in-app notification + email).
//
//   node scripts/announce-devlogs.mjs <base-sha> <head-sha>
//
// Looks for Markdown files added under src/content/blog-{en,vi}/ between the two commits, groups the
// EN/VI versions of a post by slug, and POSTs one announcement per slug. The API ignores slugs it has
// already announced, so re-running is safe. Needs ANNOUNCE_TOKEN (and optionally ANNOUNCE_API_URL).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { games } from '../src/data/games.ts';

const [base, head] = process.argv.slice(2);
const API = (process.env.ANNOUNCE_API_URL || 'https://api.goriant.com').replace(/\/$/, '');
const TOKEN = process.env.ANNOUNCE_TOKEN;
const SITE = 'https://goriant.com';

if (!TOKEN) {
  console.log('ANNOUNCE_TOKEN not set; skipping devlog announcements');
  process.exit(0);
}
if (!base || !head || /^0+$/.test(base)) {
  console.log('no base commit; skipping');
  process.exit(0);
}

const added = execFileSync('git', ['diff', '--name-only', '--diff-filter=A', base, head, '--', 'src/content/blog-en', 'src/content/blog-vi'], {
  encoding: 'utf8',
})
  .split('\n')
  .filter((f) => /\.mdx?$/.test(f));

if (!added.length) {
  console.log('no new devlogs');
  process.exit(0);
}

// Tiny frontmatter reader: only the scalar fields we need.
const frontmatter = (file) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  const data = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return data;
};

// Frontmatter `game` holds the devlog key ("Maze Escape"); map it to the site slug.
const slugForKey = new Map(games.filter((g) => g.devlog).map((g) => [g.devlog.key, g.slug]));

const bySlug = new Map();
for (const file of added) {
  const lang = file.includes('/blog-en/') ? 'en' : 'vi';
  const slug = file.split('/').pop().replace(/\.mdx?$/, '');
  const fm = frontmatter(file);
  if (fm.draft === 'true' || !fm.title) continue;
  // A file added for an old post (a late translation, a backfill) is not news: skip posts dated > 14 days ago.
  if (fm.date && Date.now() - new Date(fm.date).getTime() > 14 * 864e5) {
    console.log(`${slug} (${lang}): dated ${fm.date}, older than 14 days; skipping`);
    continue;
  }
  const entry = bySlug.get(slug) ?? { slug, game: null, posts: {} };
  entry.game ??= slugForKey.get(fm.game) ?? null;
  entry.posts[lang] = {
    title: fm.title,
    url: `${SITE}/${lang}/blog/${slug}/`,
    ...(fm.description ? { description: fm.description } : {}),
  };
  bySlug.set(slug, entry);
}

let failed = 0;
for (const body of bySlug.values()) {
  const res = await fetch(`${API}/api/admin/devlogs/announce`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  console.log(`${body.slug}: HTTP ${res.status} ${text}`);
  if (!res.ok) failed++;
}
process.exit(failed ? 1 : 0);
