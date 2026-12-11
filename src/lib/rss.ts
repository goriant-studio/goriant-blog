import rss from "@astrojs/rss";
import { experimental_AstroContainer as AstroContainer } from "astro/container";
import { loadRenderers } from "astro:container";
import { getContainerRenderer as mdxRenderer } from "@astrojs/mdx";
import { render } from "astro:content";
import type { Lang } from "../data/games";
import { getPosts, postDescription, postUrl, slugOf, type Post } from "./blog";
import { ogUrl } from "./og";
import { mdxComponents } from "../components/mdx";

const META = {
  en: { title: "Goriant Devlog", description: "Indie games, devlogs, and game development journey." },
  vi: { title: "Goriant Devlog (Tiếng Việt)", description: "Game indie, nhật ký phát triển và hành trình làm game." },
};

let container: AstroContainer | null = null;
const getContainer = async () =>
  (container ??= await AstroContainer.create({ renderers: await loadRenderers([mdxRenderer()]) }));

/**
 * B3.4 Full post HTML for feed readers: rendered with the Astro container, then made self-contained —
 * site-relative links/images become absolute, and page-only bits (scripts, styles, "#" heading links,
 * Expressive Code's copy button) are removed.
 */
export async function postHtml(post: Post, site: URL): Promise<string> {
  const { Content } = await render(post);
  const html = await (await getContainer()).renderToString(Content, { props: { components: mdxComponents } });
  return html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[\s\S]*?<\/style>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace(/<a\b[^>]*class="heading-anchor"[^>]*>[\s\S]*?<\/a>/gi, "")
    .replace(/<div class="copy">[\s\S]*?<\/div>/gi, "")
    .replace(/\s(src|href|srcset)="(\/(?!\/)[^"]*)"/g, (_, attr, path) =>
      attr === "srcset"
        ? ` srcset="${path.split(",").map((p: string) => new URL(p.trim(), site).href.replace(/%20/g, " ")).join(", ")}"`
        : ` ${attr}="${new URL(path, site).href}"`,
    );
}

/** Cover (or generated OG image) of a post, absolute. */
export const coverUrl = (post: Post, lang: Lang, site: URL) =>
  new URL(post.data.heroImage?.src ?? ogUrl(lang, slugOf(post)), site).href;

const feedItems = async (site: URL, langs: Lang[]) =>
  (
    await Promise.all(
      langs.map(async (lang) =>
        Promise.all(
          (await getPosts(lang)).map(async (post) => ({
            post,
            lang,
            url: new URL(postUrl(lang, post), site).href,
            html: await postHtml(post, site),
            image: coverUrl(post, lang, site),
          })),
        ),
      ),
    )
  )
    .flat()
    .sort((a, b) => b.post.data.date.valueOf() - a.post.data.date.valueOf());

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** RSS feed of one language, or of both when `langs` has two entries. Items carry the whole post. */
export async function devlogFeed(site: URL | undefined, langs: Lang[]) {
  const items = (await feedItems(site!, langs)).map(({ post, url, html, image }) => ({
    title: post.data.title,
    description: postDescription(post),
    pubDate: post.data.date,
    categories: post.data.tags,
    link: url,
    content: `<p><img src="${escAttr(image)}" alt="" /></p>${html}`,
    customData: `<media:content url="${escAttr(image)}" medium="image" />`,
  }));

  const meta = langs.length === 1 ? META[langs[0]] : { title: "Goriant Devlog", description: META.en.description };
  return rss({
    ...meta,
    site: site!,
    items,
    xmlns: { media: "http://search.yahoo.com/mrss/" },
    customData: langs.length === 1 ? `<language>${langs[0]}</language>` : "",
  });
}

/** B3.4 JSON Feed 1.1 (https://jsonfeed.org) of one language. */
export async function jsonFeed(site: URL | undefined, lang: Lang) {
  const items = (await feedItems(site!, [lang])).map(({ post, url, html, image }) => ({
    id: url,
    url,
    title: post.data.title,
    summary: postDescription(post),
    content_html: html,
    image,
    date_published: post.data.date.toISOString(),
    ...(post.data.updatedDate ? { date_modified: post.data.updatedDate.toISOString() } : {}),
    tags: post.data.tags,
  }));
  const body = {
    version: "https://jsonfeed.org/version/1.1",
    title: META[lang].title,
    description: META[lang].description,
    home_page_url: new URL(`/${lang}/blog/`, site).href,
    feed_url: new URL(`/${lang}/feed.json`, site).href,
    icon: new URL("/favicon.png", site).href,
    language: lang,
    authors: [{ name: "Goriant", url: site!.origin }],
    items,
  };
  return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/feed+json; charset=utf-8" } });
}
