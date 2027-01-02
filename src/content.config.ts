import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

/* --------------------------------------------------
 * Shared schema pieces
 * -------------------------------------------------- */
const baseBlogSchema = ({ image }: { image: any }) =>
  z.object({
    title: z.string(),
    description: z.string().optional(),

    // ngày publish (bắt buộc)
    date: z.coerce.date(),

    // ngày update (optional)
    updatedDate: z.coerce.date().optional(),

    // gắn bài viết với game (rất quan trọng)
    // ví dụ: "maze-escape"
    game: z.string().optional(),

    // tag tự do
    tags: z.array(z.string()).optional().default([]),

    // nháp
    draft: z.boolean().optional().default(false),

    // SEO: <title> for search results when `title` is too long (the H1 keeps `title`). Keep it ≤ 55 chars.
    seoTitle: z.string().max(70).optional(),

    // SEO: this file is an untranslated copy; the canonical page is the same slug in that language.
    canonicalTo: z.enum(["en", "vi"]).optional(),

    // Not listed in the blog, tags, RSS or sidebars, but the URL still works (e.g. app privacy policies
    // linked from app stores).
    unlisted: z.boolean().optional().default(false),

    // hero image nếu cần + mô tả alt riêng (W0.5)
    heroImage: image().optional(),
    heroAlt: z.string().optional(),

    // B2.2: series name shared by every part (shown as-is, e.g. "Maze Escape Devlog") + position in it
    series: z.string().optional(),
    seriesOrder: z.number().int().optional(),

    // B5.1: false = no playable game block under the post (default: shown when the post's game is playable)
    embed: z.boolean().optional(),

    // B5.4: game version this devlog ships ("0.3"); listed in the changelog on the game page
    version: z.string().optional(),

    // T4.2: id trong src/data/products.ts → hộp bán template dưới bài
    product: z.string().optional(),
  });

/* --------------------------------------------------
 * Blog tiếng Việt (primary)
 * -------------------------------------------------- */
const blogVi = defineCollection({
  loader: glob({
    base: "./src/content/blog-vi",
    pattern: "**/*.{md,mdx}",
  }),
  schema: baseBlogSchema,
});

/* --------------------------------------------------
 * Blog tiếng Anh
 * -------------------------------------------------- */
const blogEn = defineCollection({
  loader: glob({
    base: "./src/content/blog-en",
    pattern: "**/*.{md,mdx}",
  }),
  schema: baseBlogSchema,
});

/* --------------------------------------------------
 * Export collections
 * -------------------------------------------------- */
export const collections = {
  "blog-vi": blogVi,
  "blog-en": blogEn,
};
