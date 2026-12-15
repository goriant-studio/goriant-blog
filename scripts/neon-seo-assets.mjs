// SEO images for Neon Survivor (seo-task.md S0.3, S0.5), made from the gameplay GIF:
//   public/images/neon-survivor-og.jpg          1200×630 social preview (og:image, schema image)
//   public/images/neon-survivor-screenshot.jpg  one gameplay frame (schema screenshot)
//   public/images/neon-survivor-gameplay.webp   animated WebP, same clip as the GIF at a fraction of the size
// Run again after replacing the GIF: node scripts/neon-seo-assets.mjs
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import sharp from "sharp";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const require = createRequire(import.meta.url);
const GIF = "public/images/neon-survivor-gameplay.gif";
const OUT = "public/images";
const FRAME = 60; // a busy frame: swarm, tether and pop-ups on screen

const font = (w) => readFileSync(require.resolve(`@fontsource/be-vietnam-pro/files/be-vietnam-pro-latin-${w}-normal.woff`));

const frame = sharp(GIF, { page: FRAME });
await frame.clone().jpeg({ quality: 85, mozjpeg: true }).toFile(`${OUT}/neon-survivor-screenshot.jpg`);

const bg = await frame.clone().resize(1200, 630, { fit: "cover" }).png().toBuffer();
const h = (type, style, children) => ({ type, props: { style, children } });
const svg = await satori(
  h("div", { width: 1200, height: 630, display: "flex", position: "relative", fontFamily: "BVP" }, [
    { type: "img", props: { src: `data:image/png;base64,${bg.toString("base64")}`, width: 1200, height: 630, style: { position: "absolute", top: 0, left: 0 } } },
    h("div", {
      position: "absolute", top: 0, left: 0, width: 1200, height: 630, display: "flex", flexDirection: "column",
      justifyContent: "flex-end", padding: "0 64px 56px",
      backgroundImage: "linear-gradient(180deg, rgba(2,6,23,0.05) 0%, rgba(2,6,23,0.55) 45%, rgba(2,6,23,0.95) 100%)",
    }, [
      h("div", { display: "flex", fontSize: 26, fontWeight: 800, letterSpacing: 6, color: "#67e8f9" }, "FREE · CO-OP · BROWSER"),
      h("div", { display: "flex", fontSize: 112, fontWeight: 800, lineHeight: 1, color: "#ffffff", marginTop: 8, textShadow: "0 0 24px rgba(34,211,238,0.8)" }, "NEON SURVIVOR"),
      h("div", { display: "flex", fontSize: 36, fontWeight: 400, color: "#e2e8f0", marginTop: 16 }, "Co-op bullet heaven · Play online free at goriant.com"),
    ]),
  ]),
  { width: 1200, height: 630, fonts: [{ name: "BVP", data: font(400), weight: 400 }, { name: "BVP", data: font(800), weight: 800 }] },
);
const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng();
await sharp(png).jpeg({ quality: 85, mozjpeg: true }).toFile(`${OUT}/neon-survivor-og.jpg`);

await sharp(GIF, { animated: true }).webp({ quality: 45, effort: 6 }).toFile(`${OUT}/neon-survivor-gameplay.webp`);
console.log("done");
