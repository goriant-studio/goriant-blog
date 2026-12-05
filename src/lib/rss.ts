import rss from "@astrojs/rss";
import type { Lang } from "../data/games";
import { getPosts, postUrl } from "./blog";

const META = {
  en: { title: "Goriant Devlog", description: "Indie games, devlogs, and game development journey." },
  vi: { title: "Goriant Devlog (Tiếng Việt)", description: "Game indie, nhật ký phát triển và hành trình làm game." },
};

/** RSS feed of one language, or of both when `langs` has two entries. */
export async function devlogFeed(site: URL | undefined, langs: Lang[]) {
  const items = (
    await Promise.all(
      langs.map(async (lang) =>
        (await getPosts(lang)).map((post) => ({
          title: post.data.title,
          description: post.data.description,
          pubDate: post.data.date,
          categories: post.data.tags,
          link: postUrl(lang, post),
        })),
      ),
    )
  )
    .flat()
    .sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  const meta = langs.length === 1 ? META[langs[0]] : { title: "Goriant Devlog", description: META.en.description };
  return rss({ ...meta, site: site!, items });
}
