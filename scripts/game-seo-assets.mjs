// Raster SEO images for the smaller games (web-seo-task.md W1.6), same recipe as neon-seo-assets.mjs:
//   public/images/<slug>-og.jpg          1200×630 social preview (og:image, schema image)
//   public/images/<slug>-screenshot.jpg  one gameplay frame (schema screenshot)
//   public/images/snake-3d-gameplay.webp animated WebP copy of the GIF, served first on the game page
// Run again after replacing a source image: node scripts/game-seo-assets.mjs [slug] (one game only)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import sharp from "sharp";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const require = createRequire(import.meta.url);
const OUT = "public/images";
const font = (w, set = "latin") => readFileSync(require.resolve(`@fontsource/be-vietnam-pro/files/be-vietnam-pro-${set}-${w}-normal.woff`));
const fonts = [{ name: "BVPV", data: font(400, "vietnamese"), weight: 400 }, { name: "BVPV", data: font(800, "vietnamese"), weight: 800 }, { name: "BVP", data: font(400), weight: 400 }, { name: "BVP", data: font(800), weight: 800 }];

const GAMES = [
  { slug: "snake-3d", src: "public/images/snake-3d-gameplay.gif", page: 60, crop: { left: 0, top: 0, width: 600, height: 306 }, brighten: 1.8, kicker: "FREE · 3D · BROWSER", name: "SNAKE 3D", line: "The classic snake game in 3D · Play free at goriant.com", color: "#4ade80" },
  { slug: "maze-escape", src: "public/images/maze-escape.png", kicker: "FREE · MAZE · BROWSER", name: "MAZE ESCAPE", line: "Dodge enemies, find the treasure · Play free at goriant.com", color: "#c084fc" },
  { slug: "juice-fruit", src: "public/images/juice-fruit-game.jpg", kicker: "FREE · MEMORY · BROWSER", name: "JUICE FRUIT", line: "Flip cards, match the pairs · Play free at goriant.com", color: "#f9a8d4" },
  { slug: "kien-oi", src: "public/images/kien-oi.jpg", kicker: "FREE · STRATEGY · BROWSER", name: "KIẾN ƠI!", line: "Vẽ một đường, cả đàn kiến đi theo · goriant.com", color: "#fbbf24" },
];
const only = process.argv[2];

const h = (type, style, children) => ({ type, props: { style, children } });

for (const g of GAMES.filter((x) => !only || x.slug === only)) {
  // crop: cut the caption bar baked into the GIF; brighten: the board is dark and previews show up small.
  let frame = sharp(g.src, g.page !== undefined ? { page: g.page } : {});
  if (g.crop) frame = sharp(await frame.extract(g.crop).png().toBuffer());
  if (g.brighten) frame = sharp(await frame.modulate({ brightness: g.brighten }).png().toBuffer());
  await frame.clone().resize({ width: 1280, withoutEnlargement: true }).jpeg({ quality: 85, mozjpeg: true })
    .toFile(`${OUT}/${g.slug}-screenshot.jpg`);

  const bg = await frame.clone().resize(1200, 630, { fit: "cover" }).png().toBuffer();
  const svg = await satori(
    h("div", { width: 1200, height: 630, display: "flex", position: "relative", fontFamily: "BVP, BVPV" }, [
      { type: "img", props: { src: `data:image/png;base64,${bg.toString("base64")}`, width: 1200, height: 630, style: { position: "absolute", top: 0, left: 0 } } },
      h("div", {
        position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", flexDirection: "column",
        justifyContent: "flex-end", padding: "0 64px 56px",
        backgroundImage: "linear-gradient(180deg, rgba(2,6,23,0.05) 0%, rgba(2,6,23,0.55) 45%, rgba(2,6,23,0.95) 100%)",
      }, [
        h("div", { display: "flex", fontSize: 26, fontWeight: 800, letterSpacing: 6, color: g.color }, g.kicker),
        h("div", { display: "flex", fontSize: 112, fontWeight: 800, lineHeight: 1, color: "#ffffff", marginTop: 8 }, g.name),
        h("div", { display: "flex", fontSize: 36, fontWeight: 400, color: "#e2e8f0", marginTop: 16 }, g.line),
      ]),
    ]),
    { width: 1200, height: 630, fonts },
  );
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
  await sharp(png).jpeg({ quality: 85, mozjpeg: true }).toFile(`${OUT}/${g.slug}-og.jpg`);
}

if (!only || only === "snake-3d") await sharp("public/images/snake-3d-gameplay.gif", { animated: true }).webp({ quality: 50, effort: 6 })
  .toFile(`${OUT}/snake-3d-gameplay.webp`);
console.log("done");
