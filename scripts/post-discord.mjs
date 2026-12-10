// Posts newly added blog posts to the Goriant Discord server through a channel webhook (T3.1).
//
//   node scripts/post-discord.mjs <base-sha> <head-sha>
//
// Same detection as post-facebook.mjs: Markdown files added under src/content/blog-{en,vi}/ between the
// two commits, grouped by slug, drafts skipped. One message per slug with both languages when available.
// Needs DISCORD_WEBHOOK_URL (Server Settings → Integrations → Webhooks); skips when it isn't set.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const [base, head] = process.argv.slice(2);
const WEBHOOK = process.env.DISCORD_WEBHOOK_URL;
const SITE = 'https://goriant.com';
const UTM = '?utm_source=discord&utm_medium=social&utm_campaign=devlog';

if (!WEBHOOK) {
  console.log('DISCORD_WEBHOOK_URL not set; skipping Discord posts');
  process.exit(0);
}
if (!/^https:\/\/(discord\.com|discordapp\.com)\/api\/webhooks\//.test(WEBHOOK)) {
  console.log('DISCORD_WEBHOOK_URL is not a Discord webhook URL; skipping');
  process.exit(1);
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
  posts[lang] = { title: fm.title, description: fm.description, url: `${SITE}/${lang}/blog/${slug}/${UTM}` };
  bySlug.set(slug, posts);
}

let failed = 0;
for (const [slug, posts] of bySlug) {
  const main = posts.vi ?? posts.en;
  const other = posts.vi && posts.en ? posts.en : null;
  const body = {
    username: 'Goriant Devlog',
    // Plain text with links only: no @everyone / role pings from post content.
    allowed_mentions: { parse: [] },
    embeds: [
      {
        title: main.title.slice(0, 256),
        url: main.url,
        description: [main.description, other && `🇬🇧 [${other.title}](${other.url})`].filter(Boolean).join('\n\n').slice(0, 4000),
        color: 0xa600f4,
      },
    ],
  };
  const res = await fetch(`${WEBHOOK}?wait=true`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  console.log(`${slug}: HTTP ${res.status}`);
  if (!res.ok) failed++;
}
process.exit(failed ? 1 : 0);
