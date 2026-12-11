// B4.4 Key of a post in the browser's reading-position store (localStorage "goriant:reading").
import type { Lang } from "../data/games";

export const READING_STORE = "goriant:reading";
export const readingKey = (lang: Lang, slug: string) => `${lang}/${slug}`;
