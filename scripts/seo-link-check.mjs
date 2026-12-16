// Internal-link check (web-seo-task.md W3.1). Lists posts that break the linking rules:
//   - a post about a game (frontmatter `game`) links to that game's page /<lang>/games/<slug>/
//   - a tutorial (tag "tutorial") links to the tutorials hub /<lang>/tutorials/
//   - no "click here" / "here" / "tại đây" anchors
// Untranslated copies (`canonicalTo`), drafts and unlisted posts are skipped.
// Run: node scripts/seo-link-check.mjs   (exit code 1 when something is missing)
import { readdirSync, readFileSync } from "node:fs";
import { games } from "../src/data/games.ts";

const gameByKey = Object.fromEntries(games.filter((g) => g.devlog).map((g) => [g.devlog.key, g]));
// Only indexable game pages count: playable, with a page, in that language (see GameDetailPage.astro).
const indexable = (g, lang) => g.playable && g.hasPage !== false && g.page && (!g.langs || g.langs.includes(lang));
const BAD_ANCHOR = /\[(here|click here|this|link|tại đây|ở đây|bấm vào đây)\]\(/i;

let problems = 0;
for (const lang of ["en", "vi"]) {
  const dir = `src/content/blog-${lang}`;
  for (const file of readdirSync(dir).filter((f) => /\.mdx?$/.test(f))) {
    const src = readFileSync(`${dir}/${file}`, "utf8");
    const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(src)?.[1] ?? "";
    if (/^(canonicalTo:|draft:\s*true|unlisted:\s*true)/m.test(fm)) continue;
    const body = src.slice(fm.length + 8);
    const game = /^game:\s*["']?([^"'\n]+)/m.exec(fm)?.[1]?.trim();
    const tags = /^tags:\s*\[([^\]]*)\]/m.exec(fm)?.[1] ?? "";
    const missing = [];
    const g = game && gameByKey[game];
    if (game && !g) missing.push(`unknown game "${game}"`);
    const slug = g && indexable(g, lang) ? g.slug : null;
    if (slug && !body.includes(`/${lang}/games/${slug}/`)) missing.push(`link to /${lang}/games/${slug}/`);
    if (/["']tutorial["']/.test(tags) && !body.includes(`/${lang}/tutorials/`)) missing.push(`link to /${lang}/tutorials/`);
    if (BAD_ANCHOR.test(body)) missing.push(`vague anchor text: ${BAD_ANCHOR.exec(body)[0]}`);
    if (missing.length) {
      problems++;
      console.log(`${lang}/${file}\n  - ${missing.join("\n  - ")}`);
    }
  }
}
console.log(problems ? `\n${problems} post(s) to fix.` : "All posts follow the linking rules.");
process.exit(problems ? 1 : 0);
