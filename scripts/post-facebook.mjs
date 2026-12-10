// Shares newly added blog posts to the Goriant Facebook Page (one post per slug, linking to the blog).
//
//   node scripts/post-facebook.mjs <base-sha> <head-sha>
//
// Looks for Markdown files added under src/content/blog-{en,vi}/ between the two commits, groups the
// EN/VI versions by slug and posts the preferred language (FB_POST_LANG, default "vi"). Skips a slug
// whose URL already appears in a recent Page post, so re-running is safe.
// Needs FB_PAGE_ID and FB_PAGE_TOKEN (a non-expiring Page access token); skips when they aren't set.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [base, head] = process.argv.slice(2);
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const LANG = process.env.FB_POST_LANG === 'en' ? 'en' : 'vi';
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v23.0'}`;
const SITE = 'https://goriant.com';

if (!PAGE_ID || !TOKEN) {
  console.log('FB_PAGE_ID / FB_PAGE_TOKEN not set; skipping Facebook posts');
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
  console.log('no new blog posts');
  process.exit(0);
}

// Tiny frontmatter reader: scalar fields plus inline tag arrays ("tags: [a, b]").
const frontmatter = (file) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(file, 'utf8'));
  const data = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return data;
};

const hashtags = (raw = '') =>
  (/^\[(.*)\]$/.exec(raw)?.[1] ?? '')
    .split(',')
    .map((t) => t.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean)
    .map((t) => `#${t}`)
    .join(' ');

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
  const posts = bySlug.get(slug) ?? {};
  posts[lang] = {
    url: `${SITE}/${lang}/blog/${slug}/`,
    message: [fm.title, fm.description, hashtags(fm.tags)].filter(Boolean).join('\n\n'),
  };
  bySlug.set(slug, posts);
}

const graph = async (path, init) => {
  const res = await fetch(`${GRAPH}/${path}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json;
};

// Links already shared recently, so a re-run doesn't post twice.
const recent = await graph(`${PAGE_ID}/posts?fields=message&limit=50&access_token=${encodeURIComponent(TOKEN)}`);
const alreadyShared = (url) => recent.data?.some((p) => p.message?.includes(url));

let failed = 0;
for (const [slug, posts] of bySlug) {
  const post = posts[LANG] ?? posts.en ?? posts.vi;
  // Plain URL for the duplicate check (older posts have no UTM); tagged URL so GA4 shows Facebook traffic.
  const link = `${post.url}?utm_source=facebook&utm_medium=social&utm_campaign=devlog`;
  if (alreadyShared(post.url)) {
    console.log(`${slug}: already on the Page; skipping`);
    continue;
  }
  try {
    const { id } = await graph(`${PAGE_ID}/feed`, {
      method: 'POST',
      body: new URLSearchParams({ message: `${post.message}\n\n👉 ${link}`, link, access_token: TOKEN }),
    });
    console.log(`${slug}: posted ${id}`);
  } catch (err) {
    console.log(`${slug}: ${err.message}`);
    failed++;
  }
}
process.exit(failed ? 1 : 0);
