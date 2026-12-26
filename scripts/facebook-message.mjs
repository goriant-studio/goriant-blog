// Text of a blog post's Facebook Page post, in Vietnamese and English. Used by publish-posts.mjs (new posts) and
// refresh-facebook.mjs (mode "rewrite", for posts already on the Page).

const SITE = 'https://goriant.com';
const UTM = '?utm_source=facebook&utm_medium=social&utm_campaign=devlog';
const FLAGS = { vi: '🇻🇳', en: '🇬🇧' };
const CTA = { vi: 'Đọc tiếng Việt', en: 'Read in English' };

export const POST_DIRS = { en: 'src/content/blog-en', vi: 'src/content/blog-vi' };
export const postUrl = (lang, slug) => `${SITE}/${lang}/blog/${slug}/`;

// Tiny frontmatter reader: scalar fields plus inline arrays kept raw ("tags: [a, b]").
export const frontmatter = (text) => {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  const data = {};
  for (const line of (m?.[1] ?? '').split(/\r?\n/)) {
    const kv = /^(\w+):\s*(.*)$/.exec(line);
    if (kv) data[kv[1]] = kv[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return data;
};

const tagList = (raw = '') =>
  (/^\[(.*)\]$/.exec(raw)?.[1] ?? '')
    .split(',')
    .map((t) => t.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/[^\p{L}\p{N}_]/gu, ''))
    .filter(Boolean);

/**
 * fms: { vi?: frontmatter, en?: frontmatter }. Both languages go in one post, `first` on top; its URL is also the
 * link preview. A post without a translation is shared in the language it has.
 */
export function facebookPost(slug, fms, first = 'vi') {
  const langs = [first, first === 'vi' ? 'en' : 'vi'].filter((l) => fms[l]);
  const link = (lang) => postUrl(lang, slug) + UTM;
  const blocks = langs.map((l) =>
    [`${langs.length > 1 ? `${FLAGS[l]} ` : ''}${fms[l].title}`, fms[l].description, `👉 ${CTA[l]}: ${link(l)}`].filter(Boolean).join('\n\n'),
  );
  const tags = new Map(); // same tag in both languages (NeonSurvivor / neon-survivor) once
  for (const t of langs.flatMap((l) => tagList(fms[l].tags))) if (!tags.has(t.toLowerCase())) tags.set(t.toLowerCase(), `#${t}`);
  return { message: [blocks.join('\n\n———\n\n'), [...tags.values()].join(' ')].filter(Boolean).join('\n\n'), link: link(langs[0]) };
}
