// B3.1 /og/<lang>/<slug>.png — generated social image for every published post without a heroImage.
import type { APIRoute, GetStaticPaths } from "astro";
import type { Lang } from "../../../data/games";
import { getPublished, slugOf, type Post } from "../../../lib/blog";
import { ogImage } from "../../../lib/og";

export const getStaticPaths = (async () => {
  const out = [];
  for (const lang of ["en", "vi"] as Lang[]) {
    for (const post of await getPublished(lang)) {
      if (!post.data.heroImage) out.push({ params: { lang, slug: slugOf(post) }, props: { post, lang } });
    }
  }
  return out;
}) satisfies GetStaticPaths;

export const GET: APIRoute = async ({ props }) => {
  const { post, lang } = props as { post: Post; lang: Lang };
  const png = await ogImage({ title: post.data.title, game: post.data.game, lang, date: post.data.date, tags: post.data.tags });
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
};
