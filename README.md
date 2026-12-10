# goriant-blog

Personal blog for **[goriant.com](https://goriant.com)** — an indie game dev journey. Built with Astro + Tailwind CSS.

## Stack

- **[Astro 5](https://astro.build)** — static site generator
- **Tailwind CSS v4** — styling via `@tailwindcss/vite`
- **MDX** — rich markdown with components
- **Bilingual** — content in both `/blog-en` (English) and `/blog-vi` (Vietnamese)
- **RSS + Sitemap** — auto-generated

## Project Structure

```
src/
├── components/       # Shared UI components
├── content/
│   ├── blog-en/      # English posts
│   └── blog-vi/      # Vietnamese posts
├── layouts/          # Page layouts
├── pages/
│   ├── en/           # English routes
│   └── vi/           # Vietnamese routes
├── i18n/             # Translations
└── consts.ts         # Site title & description
```

## Commands

| Command           | Action                              |
| :---------------- | :---------------------------------- |
| `npm install`     | Install dependencies                |
| `npm run dev`     | Dev server at `localhost:4321`      |
| `npm run build`   | Build to `./dist/`                  |
| `npm run preview` | Preview production build locally    |

## Post Frontmatter

```yaml
---
title: "My Post"
date: 2024-01-01
description: "Optional description"
game: "maze-escape"   # optional — links post to a game
tags: ["devlog"]      # optional
draft: false          # optional, defaults to false
heroImage: ./img.png  # optional
series: "Maze Escape Devlog"  # optional — groups parts of a series ("Part 3 of 8" box)
seriesOrder: 3                # optional — position in the series
version: "0.3"                # optional — listed in the changelog on the game page
embed: false                  # optional — hide the "▶ Play" block that playable games get under each post
---
```

MDX posts (`.mdx`) can use these without an import: `<PlayableEmbed game="snake-3d" />`,
`<BeforeAfter before="/a.png" after="/b.png" />`, `<Video src="/clip.webm" poster="/clip.jpg" />`,
`<Callout type="tip|warn|danger|note" title="…">…</Callout>`, `<Changelog version="0.3">…</Changelog>`.

Roadmaps per game live in `src/data/roadmap.ts` (shown on the game page and `/<lang>/now/`).
Posts without a `heroImage` get a generated social image (`/og/<lang>/<slug>.png`).
`node scripts/check-i18n.mjs` lists posts missing a translation (also runs, as warnings, in the deploy workflow).

Code blocks use Expressive Code (Copy button): ` ```js title="main.js" ` adds a file title, ` ```js {2,4-6} ` marks lines.

Search is built by Pagefind after `astro build` (`npm run build`), so it only works on a build
(`npm run build && npm run preview`), not in `npm run dev`.

## Facebook Auto-post

New blog posts are shared to the **Goriant Gaming** Facebook Page automatically.

- **When:** on every push to `master`, after deploy, the `facebook` job in `.github/workflows/deploys.yml` runs `scripts/post-facebook.mjs`.
- **What:** posts added in that push (`src/content/blog-{en,vi}/`, not `draft: true`) are shared with title, description, `tags` as hashtags, and a link to the post. One Facebook post per slug; the Vietnamese version is used unless the `FB_POST_LANG` repo variable is `en`.
- **Safe to re-run:** a post whose link is already on the Page is skipped.
- **Secrets:** `FB_PAGE_ID` and `FB_PAGE_TOKEN` (a non-expiring Page token). The job skips itself when they're missing.

### Renewing the Page token

Needed only if the token stops working (Facebook password changed, app access removed, 403 errors).

1. In [Graph API Explorer](https://developers.facebook.com/tools/explorer), pick the Goriant Gaming app, add `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, then **Generate Access Token** and allow the Page.
2. Run the script below and paste the App ID, App Secret (App settings → Basic) and that user token. It saves both secrets to GitHub via `gh`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/fb-page-token.ps1
   ```

No App Review or business verification is needed: the app only posts to a Page its own admin manages (Standard Access).
