// Refreshes the link preview (image/title) of blog posts already shared to the Goriant Facebook Page.
//
//   node scripts/refresh-facebook.mjs <mode> <slug[:postId]> [...]
//
// mode "scrape": asks Facebook to re-read the post's og: tags, then prints what each Page post shows.
// mode "repost": scrape, then delete the Page post(s) linking to the slug and post it again with the same
//                text, so the new preview image is used. Likes/comments on the old post are lost.
// mode "rewrite": replace the text of the Page post(s) linking to the slug with today's Vietnamese + English
//                text (facebook-message.mjs). Same post, so likes/comments stay.
// Facebook's API can't change the picture of an existing link post, hence "repost".
// Needs FB_PAGE_ID and FB_PAGE_TOKEN; FB_POST_LANG picks the URL language (default "vi").
import { existsSync, readFileSync } from 'node:fs';
import { POST_DIRS, facebookPost, frontmatter } from './facebook-message.mjs';

const [mode, ...slugs] = process.argv.slice(2);
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const LANG = process.env.FB_POST_LANG === 'en' ? 'en' : 'vi';
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v23.0'}`;
const SITE = 'https://goriant.com';

if (!PAGE_ID || !TOKEN) throw new Error('FB_PAGE_ID / FB_PAGE_TOKEN not set');
if (!['scrape', 'repost', 'rewrite'].includes(mode) || !slugs.length) throw new Error('usage: refresh-facebook.mjs <scrape|repost|rewrite> <slug...>');

const graph = async (path, init) => {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${GRAPH}/${path}${init ? '' : `${sep}access_token=${encodeURIComponent(TOKEN)}`}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json;
};
const post = (path, params) => graph(path, { method: 'POST', body: new URLSearchParams({ ...params, access_token: TOKEN }) });

const { data: recent = [] } = await graph(`${PAGE_ID}/posts?fields=id,message,full_picture,permalink_url&limit=50`);
const byId = (id) => graph(`${id}?fields=id,message,full_picture,permalink_url`);
const textFor = (slug) => {
  const fms = {};
  for (const [lang, dir] of Object.entries(POST_DIRS)) {
    const file = ['md', 'mdx'].map((ext) => `${dir}/${slug}.${ext}`).find((f) => existsSync(f));
    if (file) fms[lang] = frontmatter(readFileSync(file, 'utf8'));
  }
  if (!Object.keys(fms).length) throw new Error('no such post');
  return facebookPost(slug, fms, LANG).message;
};

let failed = 0;
for (const arg of slugs) {
  // "slug" or "slug:postId" (postId with or without the "<pageId>_" prefix) when the post isn't listed.
  const [slug, postId] = arg.split(':');
  const url = `${SITE}/${LANG}/blog/${slug}/`;
  try {
    const og = await post('', { id: url, scrape: 'true' });
    console.log(`${slug}: scraped, og:image = ${og.image?.[0]?.url ?? '(none)'}`);

    const matches = postId
      ? [await byId(postId.includes('_') ? postId : `${PAGE_ID}_${postId}`)]
      : recent.filter((p) => p.message?.includes(url));
    if (!matches.length) console.log(`${slug}: no Page post links to ${url}`);
    for (const p of matches) {
      console.log(`${slug}: post ${p.id} ${p.permalink_url}\n  picture: ${p.full_picture ?? '(none)'}`);
      if (mode === 'rewrite') {
        await post(p.id, { message: textFor(slug) });
        console.log(`${slug}: text of ${p.id} is now\n${(await byId(p.id)).message}`);
      }
      if (mode !== 'repost') continue;
      await graph(p.id, { method: 'DELETE', body: new URLSearchParams({ access_token: TOKEN }) });
      const { id } = await post(`${PAGE_ID}/feed`, { message: p.message, link: `${url}?utm_source=facebook&utm_medium=social&utm_campaign=devlog` });
      console.log(`${slug}: deleted ${p.id}, reposted as ${id}`);
    }
  } catch (err) {
    console.log(`${slug}: ${err.message}`);
    failed++;
  }
}
process.exit(failed ? 1 : 0);
