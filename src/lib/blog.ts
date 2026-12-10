import { getCollection, type CollectionEntry } from "astro:content";
import type { Lang } from "../data/games";

export type Post = CollectionEntry<"blog-en"> | CollectionEntry<"blog-vi">;

export const collectionFor = (lang: Lang) => (lang === "en" ? "blog-en" : "blog-vi");

export const slugOf = (post: { id: string }) =>
  post.id.split("/").pop()!.replace(/\.(md|mdx)$/, "");

export const postUrl = (lang: Lang, post: { id: string }) => `/${lang}/blog/${slugOf(post)}/`;

export const tagUrl = (lang: Lang, tag: string) => `/${lang}/blog/tags/${encodeURIComponent(tag)}/`;

/**
 * Plain-text summary of a Markdown/MDX body for <meta name="description">:
 * strips code, imports, HTML/JSX, images, link syntax and headings, then cuts at a word boundary.
 */
export function excerpt(body: string | undefined, max = 155): string {
  if (!body) return "";
  const text = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(import|export)\s.*$/gm, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** Description for a post: its frontmatter description, else an excerpt of the body. */
export const postDescription = (post: { data: { description?: string }; body?: string }) =>
  post.data.description?.trim() || excerpt(post.body);

/** Published posts of one language, newest first. */
export async function getPosts(lang: Lang): Promise<Post[]> {
  const posts = (await getCollection(collectionFor(lang))) as Post[];
  return posts
    .filter((p) => !p.data.draft && !p.data.unlisted && p.data.date)
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Posts that get a page (drafts never do), any order. */
export async function getPublished(lang: Lang): Promise<Post[]> {
  return ((await getCollection(collectionFor(lang))) as Post[]).filter((p) => !p.data.draft);
}

/** Tag → number of posts, sorted by count then name. */
export function tagCounts(posts: Post[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const t of p.data.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
