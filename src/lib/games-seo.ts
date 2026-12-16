// SEO for the /{lang}/games/ hub (web-seo-task.md W1.1): title, description and CollectionPage + ItemList.
import { detailUrl, gamesFor, isExternal, type Lang } from "../data/games";

export const gamesHubMeta: Record<Lang, { title: string; description: string }> = {
  en: {
    title: "Free Browser Games — Play Online, No Download | Goriant",
    description:
      "Play free browser games online, no download: co-op Neon Survivor, Snake 3D, Maze Escape, alchemy tower defense and more indie games that run on PC and mobile.",
  },
  vi: {
    title: "Game Online Miễn Phí Trên Trình Duyệt | Goriant",
    description:
      "Chơi game online miễn phí ngay trên trình duyệt, không cần tải: Neon Survivor co-op, Snake 3D, Maze Escape, game thủ thành giả kim và nhiều game indie khác.",
  },
};

/** Games listed on the hub that have an indexable page of their own (playable, with a detail page). */
export function hubGames(lang: Lang) {
  return gamesFor(lang).filter((g) => g.playable && g.hasPage !== false && g.page);
}

export function gamesHubJsonLd(lang: Lang, site: URL) {
  const url = new URL(`/${lang}/games/`, site).href;
  const items = hubGames(lang)
    .map((g) => detailUrl(g, lang))
    .filter((u): u is string => !!u && !isExternal(u));
  return {
    "@type": "CollectionPage",
    "@id": `${url}#page`,
    url,
    name: gamesHubMeta[lang].title,
    description: gamesHubMeta[lang].description,
    inLanguage: lang,
    isPartOf: { "@id": `${site.origin}/#website` },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: items.length,
      itemListElement: items.map((u, i) => ({ "@type": "ListItem", position: i + 1, url: new URL(u, site).href })),
    },
  };
}
