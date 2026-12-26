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

## UTM conventions

Every link we put somewhere else carries `utm_source`, `utm_medium` and `utm_campaign`, so the visit log
(`/admin/traffic`, the daily brief) can tell channels apart. Rules: lowercase, `snake_case` campaigns, no personal data.
The link builder on `/admin/traffic` makes tagged links by hand.

| Where the link goes out | `utm_source` | `utm_medium` | `utm_campaign` | `utm_content` |
|---|---|---|---|---|
| New post on the Facebook Page (`publish-posts.mjs`, `refresh-facebook.mjs`) | `facebook` | `social` | `devlog` | — |
| New post in Discord (`publish-posts.mjs`) | `discord` | `social` | `devlog` | — |
| Weekly leaderboard post (`post-weekly-board.mjs`) | `facebook` / `discord` | `social` | `weekly_board` | ISO week `2026-W50` |
| Devlog email to followers / subscribers (`server/src/notify.js`) | `newsletter` | `email` | `devlog` | — |
| Digest email (`server/src/digest.js`) | `newsletter` | `email` | `digest` | — |
| Reminder from a marketing campaign (`server/src/marketing.js`) | `reminder` | `email` / `push` / `inapp` | campaign id (`overtaken`, `winback`, …) | — |
| On-site nudge (`Nudge.astro`) | `nudge` | `onsite` | nudge id (`support_ask`) | — |
| Reader's share button (`ShareButtons.astro`) | `share` | network (`facebook`, `x`, …) | `post` | — |
| Posted by hand (Reddit, YouTube, X/Threads, itch.io, forums; drafts from `distribution-pack.mjs`) | site name (`reddit`, `youtube`, `x`, `threads`, `itch`, …) | `social` (`video` for YouTube, `devlog` for an itch.io devlog) | `devlog`, `tutorial` or the launch name | post slug or subreddit |

New automatic channels add a row here. Visits without UTM are classified from the referrer (`server/src/traffic.js`).

## Refreshing old posts

The daily brief has a "Làm mới bài cũ" section (`scripts/refresh-posts.mjs`, fixed rules). A post whose
`updatedDate` (or `date`) is 180+ days old is listed when the visits that start on it fell by half (60 days vs the 60
before, at least 6 before), when Search Console reports a low CTR for it (once Google is configured), or when it
still brings 5+ visits but lacks a link to its game or to newer posts of its series. Each entry says what to do:
link the game, link the newest post, rewrite the title / description, update the content and set `updatedDate`.

## Idea queue

`src/data/content-ideas.ts` lists post ideas in priority order. Each idea has an `id` (the slug the post will use),
a working title, a `source` (`search`, `devlog`, `roadmap`, `reader`) with a note on where it came from, and
optionally the game's devlog key and languages. Its status comes from the blog: `idea` until
`src/content/blog-{en,vi}/<id>.md` exists, then `draft`, `scheduled` (future date) and `published`. Set
`dropped: true` to take an idea out of the queue.

- `node scripts/ideas.mjs` lists the queue by status.
- `node scripts/new-devlog.mjs --idea <id>` creates the draft from an idea (title, slug, game, languages).
- The daily brief shows the next ideas, suggests them when no post has gone up for 14 days, and warns when fewer
  than 5 ideas are left. `lint-content.mjs` checks the file (slug ids, sources, game keys).
- Search ideas (M2.4, `scripts/search-ideas.mjs`): the brief's Google section lists queries with 10+ impressions in
  28 days that no post answers (no blog page in the top 10 whose title or slug has 60% of the query's words, not
  the brand, not already covered by an idea). `node scripts/ideas.mjs add-search "<query>" [--impressions N]` adds
  one to the end of the queue with `source: "search"`.

## Scheduling posts

Write a post with a future `date` and push it: it is left out of the build (no page, list, RSS, sitemap, search or
social card) until its date. The deploy workflow rebuilds the site every day at 00:05 UTC (07:05 in Vietnam;
GitHub sometimes starts it later), which publishes it. A bare date (`date: 2026-12-20`) means 00:00 UTC, so the
post goes up with that morning's rebuild. `npm run dev` shows scheduled posts so you can preview them.

- `node scripts/lint-content.mjs` fails a post that links to a draft, or to a post scheduled after it goes live.
- It also warns when a post from the last 30 days (or a scheduled or draft one) with `game` has no link to that
  game's page, or no link to an earlier post of its `series` (or of the same game when there is no series).
- `/admin` counts scheduled posts next to drafts; the daily brief lists them and warns when nothing is scheduled.

## Sharing new posts (followers, Facebook, Discord)

After every deploy, the `publish` job in `.github/workflows/deploys.yml` runs `scripts/publish-posts.mjs`:

- **What:** posts added in the push that are live, and scheduled posts whose date came in the last 3 days
  (`src/content/blog-{en,vi}/`, not `draft: true` or `unlisted: true`, dated within 14 days). Followers get an
  in-app notification and email (`ANNOUNCE_TOKEN`), the **Goriant Gaming** Facebook Page gets one post per slug
  with title, description and `tags` as hashtags (Vietnamese and English in the same post; the `FB_POST_LANG` repo variable, default `vi`, picks which
  comes first and gets the link preview), and
  the Discord devlog channel gets one embed with both languages (`DISCORD_WEBHOOK_URL`).
- **Once per post:** the API's announcement record decides. A slug it has already announced (a re-run, a late
  translation) is not shared again; a scheduled post is shared only when the API announces it for the first time,
  so it needs `ANNOUNCE_TOKEN`. Facebook also skips a link already on the Page.
- **Secrets:** `ANNOUNCE_TOKEN`, `FB_PAGE_ID` + `FB_PAGE_TOKEN` (a non-expiring Page token), `DISCORD_WEBHOOK_URL`.
  Each channel skips itself when its secret is missing.
- **Check by hand:** `node scripts/publish-posts.mjs --dry-run` lists what would go out now
  (`BUILD_TIME=2026-12-20T00:05:00Z` to try another day).

### Renewing the Page token

Needed only if the token stops working (Facebook password changed, app access removed, 403 errors).

1. In [Graph API Explorer](https://developers.facebook.com/tools/explorer), pick the Goriant Gaming app, add `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, then **Generate Access Token** and allow the Page.
2. Run the script below and paste the App ID, App Secret (App settings → Basic) and that user token. It saves both secrets to GitHub via `gh`:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/fb-page-token.ps1
   ```

No App Review or business verification is needed: the app only posts to a Page its own admin manages (Standard Access).

## Distribution pack (posting by hand)

`node scripts/distribution-pack.mjs <slug>` writes `dist-pack/<slug>.md` (gitignored) with copy-ready drafts of a
post for the channels we post to by hand: X and Threads (EN + VI, fitted to 280 / 500 characters), Reddit (one
draft per subreddit that fits the tags, each in that subreddit's voice), YouTube (title, description, a 30–60 s
Shorts outline), an itch.io devlog when the game has an itch.io page (`stores.itch`), plus Facebook and Discord drafts for groups and other servers. Built from the frontmatter and the
`##` headings with fixed templates; every link has its own UTM tags. It posts nothing.

### Subreddits

`src/data/channels.ts` lists the subreddits: the voice of each draft (`lesson`, `show`, `play`), which posts fit
(kind, tags, playable game), how many days to wait between posts (`minDays`), allowed weekdays, a summary of the
self-promotion rules with a link, and `lastPosted`. The rule summaries were not checked against Reddit yet: read
the rules page before the first post and update the summary.

- `node scripts/channels.mjs` shows each subreddit's last post and the next day it is open.
- Once `reddit.account` is set, the daily brief suggests one subreddit a day whose turn it is, with the newest
  fitting post from the last 14 days. After posting, set `lastPosted` and push.
- `lint-content.mjs` checks the file.
