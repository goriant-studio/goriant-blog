// B3.1 Social preview image (1200×630 PNG) for a post without a heroImage: title, game and site name on the game's
// accent colours. Rendered at build time by src/pages/og/[lang]/[slug].png.ts with satori (layout → SVG) + resvg (PNG).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";
import { games, type Accent, type Lang } from "../data/games";

const require = createRequire(import.meta.url);
const font = (subset: string, weight: 400 | 800) =>
  readFileSync(require.resolve(`@fontsource/be-vietnam-pro/files/be-vietnam-pro-${subset}-${weight}-normal.woff`));

// One family name per subset: satori falls back to other *families* for a missing glyph (subsets sharing one name
// lose the Vietnamese letters). latin first, then latin-ext and vietnamese.
let fonts: Parameters<typeof satori>[1]["fonts"] | null = null;
const loadFonts = () =>
  (fonts ??= (["latin", "latin-ext", "vietnamese"] as const).flatMap((s) => [
    { name: `BVP-${s}`, data: font(s, 400), weight: 400 as const, style: "normal" as const },
    { name: `BVP-${s}`, data: font(s, 800), weight: 800 as const, style: "normal" as const },
  ]));

const ACCENT: Record<Accent | "default", [string, string]> = {
  cyan: ["#0e7490", "#1e1b4b"],
  purple: ["#7e22ce", "#1e1b4b"],
  violet: ["#6d28d9", "#172554"],
  amber: ["#b45309", "#1c1917"],
  orange: ["#c2410c", "#1c1917"],
  pink: ["#be185d", "#1e1b4b"],
  green: ["#047857", "#0f172a"],
  default: ["#a600f4", "#0f172a"],
};

// No emoji font is loaded: drop emoji so they don't render as empty boxes.
const noEmoji = (s: string) => s.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}]/gu, "").replace(/\s+/g, " ").trim();

const h = (type: string, style: Record<string, unknown>, children?: unknown) => ({ type, props: { style, children } });

export async function ogImage(o: { title: string; game?: string; lang: Lang; date: Date; tags?: string[] }) {
  const game = o.game ? games.find((g) => g.devlog?.key === o.game) : undefined;
  const [c1, c2] = ACCENT[game?.accent ?? "default"];
  const title = noEmoji(o.title);
  const size = title.length > 70 ? 52 : title.length > 45 ? 62 : 72;
  const kicker = [game ? game.name[o.lang] : "Goriant", o.lang === "vi" ? "Nhật ký làm game" : "Devlog"].join(" · ");
  const date = o.date.toLocaleDateString(o.lang === "vi" ? "vi-VN" : "en-US", { year: "numeric", month: "short", day: "numeric" });

  const svg = await satori(
    h(
      "div",
      {
        width: "100%",
        height: "100%",
        boxSizing: "border-box", // else the padding pushes the bottom row out of the 630px frame
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "64px 72px",
        backgroundImage: `linear-gradient(135deg, ${c1} 0%, ${c2} 70%)`,
        color: "#fff",
        fontFamily: "BVP-latin",
      },
      [
        h("div", { display: "flex", fontSize: 30, fontWeight: 400, color: "rgba(255,255,255,0.8)" }, noEmoji(kicker)),
        h("div", { display: "flex", width: "100%", fontSize: size, fontWeight: 800, lineHeight: 1.15, letterSpacing: -1 }, title),
        h("div", { display: "flex", width: "100%", justifyContent: "space-between", alignItems: "flex-end", fontSize: 28 }, [
          h("div", { display: "flex", color: "rgba(255,255,255,0.75)" }, [date, ...(o.tags ?? []).slice(0, 3).map((t) => `  #${t}`)].join("")),
          h("div", { display: "flex", fontWeight: 800, fontSize: 40, color: "#fde047" }, "GORIANT"),
        ]),
      ],
    ) as any,
    { width: 1200, height: 630, fonts: loadFonts() },
  );
  return new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
}

/** URL of the generated image for a post (only exists for posts without a heroImage). */
export const ogUrl = (lang: Lang, slug: string) => `/og/${lang}/${slug}.png`;
