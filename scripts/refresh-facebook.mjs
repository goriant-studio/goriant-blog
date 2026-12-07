// Refreshes the link preview (image/title) of blog posts already shared to the Goriant Facebook Page.
//
//   node scripts/refresh-facebook.mjs <mode> <slug> [slug...]
//
// mode "scrape": asks Facebook to re-read the post's og: tags, then prints what each Page post shows.
// mode "repost": scrape, then delete the Page post(s) linking to the slug and post it again with the same
//                text, so the new preview image is used. Likes/comments on the old post are lost.
// Facebook's API can't change the picture of an existing link post, hence "repost".
// Needs FB_PAGE_ID and FB_PAGE_TOKEN; FB_POST_LANG picks the URL language (default "vi").

const [mode, ...slugs] = process.argv.slice(2);
const PAGE_ID = process.env.FB_PAGE_ID;
const TOKEN = process.env.FB_PAGE_TOKEN;
const LANG = process.env.FB_POST_LANG === 'en' ? 'en' : 'vi';
const GRAPH = `https://graph.facebook.com/${process.env.FB_GRAPH_VERSION || 'v23.0'}`;
const SITE = 'https://goriant.com';

if (!PAGE_ID || !TOKEN) throw new Error('FB_PAGE_ID / FB_PAGE_TOKEN not set');
if (!['scrape', 'repost'].includes(mode) || !slugs.length) throw new Error('usage: refresh-facebook.mjs <scrape|repost> <slug...>');

const graph = async (path, init) => {
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${GRAPH}/${path}${init ? '' : `${sep}access_token=${encodeURIComponent(TOKEN)}`}`, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status} ${JSON.stringify(json.error ?? json)}`);
  return json;
};
const post = (path, params) => graph(path, { method: 'POST', body: new URLSearchParams({ ...params, access_token: TOKEN }) });

const fields = 'id,message,full_picture,permalink_url,attachments{url,unshimmed_url,target{url}}';
const lists = await Promise.all(['posts', 'feed'].map((edge) => graph(`${PAGE_ID}/${edge}?fields=${fields}&limit=50`)));
const recent = [...new Map(lists.flatMap((l) => l.data ?? []).map((p) => [p.id, p])).values()];
console.log(`Page posts found: ${recent.map((p) => p.id).join(', ')}`);
const links = (p) => [p.message ?? '', ...(p.attachments?.data ?? []).flatMap((a) => [a.url, a.unshimmed_url, a.target?.url])].join(' ');

let failed = 0;
for (const slug of slugs) {
  const url = `${SITE}/${LANG}/blog/${slug}/`;
  try {
    const og = await post('', { id: url, scrape: 'true' });
    console.log(`${slug}: scraped, og:image = ${og.image?.[0]?.url ?? '(none)'}`);

    const matches = recent.filter((p) => links(p).includes(url));
    if (!matches.length) console.log(`${slug}: no Page post links to ${url}`);
    for (const p of matches) {
      console.log(`${slug}: post ${p.id} ${p.permalink_url}\n  picture: ${p.full_picture ?? '(none)'}`);
      if (mode !== 'repost') continue;
      await graph(p.id, { method: 'DELETE', body: new URLSearchParams({ access_token: TOKEN }) });
      const { id } = await post(`${PAGE_ID}/feed`, { message: p.message, link: url });
      console.log(`${slug}: deleted ${p.id}, reposted as ${id}`);
    }
  } catch (err) {
    console.log(`${slug}: ${err.message}`);
    failed++;
  }
}
process.exit(failed ? 1 : 0);
