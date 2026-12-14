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
  const text = plainText(body);
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), max - 20)).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** Markdown/MDX body as plain text (no code, imports, HTML/JSX, images, link syntax, heading marks). */
export function plainText(body: string | undefined): string {
  if (!body) return "";
  return body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/^\s*(import|export)\s.*$/gm, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * B1.1 Minutes to read a post. Words per minute: ~230 (EN); Vietnamese words are single syllables, so ~260.
 * Code blocks are read slower than prose: each code line counts as 4 words.
 */
export function readingMinutes(body: string | undefined, lang: Lang): number {
  if (!body) return 1;
  const words = plainText(body).split(" ").filter(Boolean).length;
  const codeLines = [...body.matchAll(/```[\s\S]*?```/g)].reduce((n, m) => n + m[0].split("\n").length - 2, 0);
  return Math.max(1, Math.round((words + codeLines * 4) / (lang === "en" ? 230 : 260)));
}

/** Description for a post: its frontmatter description, else an excerpt of the body. */
export const postDescription = (post: { data: { description?: string }; body?: string }) =>
  post.data.description?.trim() || excerpt(post.body);

/**
 * M2.1 Scheduled posts: a post whose `date` is after the build is not built at all (no page, list, RSS,
 * sitemap, search or OG image). The daily rebuild (deploys.yml, 07:05 Vietnam time) publishes it on its
 * date; a bare date ("2026-12-20") means 00:00 UTC = 07:00 in Vietnam. CI passes BUILD_TIME so the build and
 * scripts/publish-posts.mjs agree on "now". `npm run dev` shows scheduled posts so they can be previewed.
 */
export const BUILD_TIME = new Date(process.env.BUILD_TIME || Date.now());
const SHOW_SCHEDULED = import.meta.env.DEV;

/** Not a draft, and its date has come (or it is a dev preview). */
export const isLive = (p: { data: { draft?: boolean; date?: Date } }) =>
  !p.data.draft && !!p.data.date && (SHOW_SCHEDULED || p.data.date.valueOf() <= BUILD_TIME.valueOf());

/** Published posts of one language, newest first. */
export async function getPosts(lang: Lang): Promise<Post[]> {
  const posts = (await getCollection(collectionFor(lang))) as Post[];
  return posts
    .filter((p) => isLive(p) && !p.data.unlisted)
    .sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}

/** Posts that get a page (drafts and scheduled posts never do), any order. */
export async function getPublished(lang: Lang): Promise<Post[]> {
  return ((await getCollection(collectionFor(lang))) as Post[]).filter(isLive);
}

/** Tag → number of posts, sorted by count then name. */
export function tagCounts(posts: Post[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const t of p.data.tags ?? []) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * B1.5 Neighbours of a post for the "previous / next" links, oldest → newest.
 * Same game first (a devlog reads in order); a post without a game uses every listed post.
 * `posts` = listed posts of the language (getPosts).
 */
export function prevNext(posts: Post[], current: Post): { prev?: Post; next?: Post } {
  const game = current.data.game;
  const pool = (game ? posts.filter((p) => p.data.game === game) : posts).filter((p) => p.id !== current.id);
  const t = current.data.date.valueOf();
  const older = pool.filter((p) => p.data.date.valueOf() <= t).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const newer = pool.filter((p) => p.data.date.valueOf() > t).sort((a, b) => a.data.date.valueOf() - b.data.date.valueOf());
  return { prev: older[0], next: newer[0] };
}

/** B2.2 Every listed post of `current`'s series, in reading order (seriesOrder, then date). */
export function seriesPosts(posts: Post[], current: Post): Post[] {
  const name = current.data.series;
  if (!name) return [];
  const list = posts.filter((p) => p.data.series === name || p.id === current.id);
  return list.sort(
    (a, b) =>
      (a.data.seriesOrder ?? Infinity) - (b.data.seriesOrder ?? Infinity) ||
      a.data.date.valueOf() - b.data.date.valueOf(),
  );
}

/** B2.3 Up to `max` posts sharing the most tags with `current` (ties: newest first). */
export function relatedByTags(posts: Post[], current: Post, max = 4): Post[] {
  const mine = new Set(current.data.tags ?? []);
  if (mine.size === 0) return [];
  return posts
    .filter((p) => p.id !== current.id)
    .map((p) => ({ p, n: (p.data.tags ?? []).filter((t) => mine.has(t)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.p.data.date.valueOf() - a.p.data.date.valueOf())
    .slice(0, max)
    .map((x) => x.p);
}

/** B2.5 Posts per page on the blog index. */
export const PAGE_SIZE = 12;

export const blogPageUrl = (lang: Lang, page: number) => (page <= 1 ? `/${lang}/blog/` : `/${lang}/blog/page/${page}/`);

/** B2.4 Listed posts grouped by year, then month (both newest first). Months are 0-based. */
export function byYearMonth(posts: Post[]): [number, [number, Post[]][]][] {
  const years = new Map<number, Map<number, Post[]>>();
  for (const p of posts) {
    const d = p.data.date;
    const months = years.get(d.getFullYear()) ?? years.set(d.getFullYear(), new Map()).get(d.getFullYear())!;
    (months.get(d.getMonth()) ?? months.set(d.getMonth(), []).get(d.getMonth())!).push(p);
  }
  return [...years]
    .sort((a, b) => b[0] - a[0])
    .map(([y, months]) => [y, [...months].sort((a, b) => b[0] - a[0])]);
}
