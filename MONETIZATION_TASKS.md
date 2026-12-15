# Goriant — Monetization Tasks (game community → revenue)

Source: review of `goriant-blog/` on 2026-12-10.

## Where we stand

What already exists and can earn money with little extra work:

| Asset | Where | Notes |
|---|---|---|
| 9 games listed (Hearth, Quantum, Echoes of Memory, Neon Survivor, Alchecode TD, Snake 3D, Juice Fruit, Maze Escape, Your City) | `src/data/games.ts` | Mostly free web games on `*.goriant.com` subdomains |
| Accounts, cloud saves, leaderboards, likes, comments, achievements, profiles | `server/` (api.goriant.com) | Strong base for a community and for supporter perks |
| Follows + devlog emails (Resend) + in-app notifications | `server/src/notify.js`, `scripts/announce-devlogs.mjs` | An email list we own |
| Facebook Page auto-post | `scripts/post-facebook.mjs` | Only social channel |
| **Neon shop** (cosmetics paid in RON, Ronin wallet) + admin sales report | `src/pages/admin/neon-shop.astro`, `src/components/legal/NeonShopTerms.astro` | Built and tested on Saigon testnet; **not live yet** (mainnet deploy is neon-survivor `shop-task.md` S6.4) |
| GA4 (`G-NKK2J5VMHS`) with `game_play`, `game_fullscreen` events | `src/layouts/BaseLayout.astro`, `GamePlayPage.astro` | No funnel or revenue events yet |

Gaps: no ads, no tip/donation option, no fiat payments, no Discord/YouTube, no `ads.txt`/`robots.txt`, games are not on
any revenue-share game portal, and blog posts stopped between 2026-03-16 and 2026-11-07 (traffic needs steady posting).

Rule for every task: games stay free to play and fair. Money comes from ads around the content, cosmetics,
supporters, and distribution — never pay-to-win.

---

## Phase 0–2 status (2026-12-10, branch `feat/monetization`)

The code for Phase 0–2 is done. Every money feature is **off until you fill in its value** in
`src/data/monetization.ts` (Ko-fi URL, VietQR, AdSense ids, Discord) and rebuild. Server changes need a deploy
(the server workflow runs `migrate`, which creates the `supporters` and `revenue_entries` tables).

### What only you can do [OWNER]

- [x] **Search Console:** verify goriant.com, submit `https://goriant.com/sitemap-index.xml`. (2026-12-15: `sc-domain:goriant.com`
      verified, sitemap submitted via the API.)
- [x] **GA4:** mark `sign_up`, `support_click` (and later `shop_purchase`) as key events in GA4 → Admin → Events.
      (2026-12-15: `sign_up` and `support_click` created via Admin API `keyEvents.create`, once per event.
      `shop_purchase` is still to do when the shop goes live.)
- [ ] **Tips:** create a Ko-fi page; make a VietQR image (put it in `public/images/support/`) and/or a MoMo link;
      fill `support` in `src/data/monetization.ts`. The Support box then shows on posts, play pages and `/support`.
- [ ] **AdSense:** apply with goriant.com; when approved, fill `adsense.client` + the 3 slot ids. `/ads.txt` is generated.
      In AdSense → Privacy & messaging, turn on the Google consent message (certified CMP) for EEA/UK/CH.
- [ ] **AdSense H5 game ads** (optional, T2.3): apply, then set `adsense.inGame = true` (keep `inGameTest` true until approved).
- [x] **itch.io:** create pages and upload `dist-portal/Snake3D-itch.zip` and Neon Survivor's `npm run zip:itch`.
      Then add the URLs to `stores` in `src/data/games.ts`. Snake 3D done 2026-12-15:
      https://mrkingdom75.itch.io/snake-3d (free, no payments until payouts are set up; AI disclosure: code, graphics).
      Neon Survivor done 2026-12-15: https://mrkingdom75.itch.io/neon-survivor is a splash page whose button opens
      goriant.com's play page (utm_source=itch); the build is not uploaded, on purpose. Both pages have a 10 s gameplay GIF (2026-12-15).
- [ ] **Portals:** sign up on CrazyGames / Poki (apply) / GameDistribution and upload the zips (see T2.2). Add each
      live URL to `stores`.
- [ ] **Steam (T2.4):** pay the Steam Direct fee, create the store page for Hearth or Echoes of Memory, put the URL in
      `stores.steam` — the "Wishlist on Steam" button appears on its game page.
- [ ] **Neon shop:** after mainnet (S6.4), set `shop.live: true` for neon-survivor in `src/data/games.ts`.
- [ ] **Each month:** enter revenue per source at `/admin/money`; grant supporter badges at `/admin/user?id=…`.

## Phase 0 — Measure first

- [x] **T0.1 Revenue page.** `/admin/money`: add/delete revenue per month, source and currency; totals per month.
      API `GET/POST/DELETE /api/admin/money/revenue` (admin, audit-logged).
- [x] **T0.2 GA4 events.** `sign_up`, `login`, `follow`, `support_click`, `outbound_portal`, `shop_view` (site side).
      `shop_purchase` belongs in the Neon game itself — not added yet.
- [x] **T0.3 UTM.** Facebook auto-posts (`utm_source=facebook`) and devlog emails (`utm_source=newsletter`).
- [x] **T0.4 `robots.txt`** with the sitemap. Search Console is an [OWNER] step.

## Phase 1 — Quick wins

- [x] **T1.1 Support Goriant.** `SupportBox` under every blog post and game play page, `/en/support` + `/vi/support`,
      footer link. Shows only the methods configured.
- [x] **T1.2 Supporter badge.** Admin grants/extends/revokes on the player page; `supporter` achievement (kept
      forever), ⭐ badge on profile and comments, credits list on game pages and `/support`, no ads for supporters.
      Public API `GET /api/supporters`, `GET /api/supporters/me`.
- [x] **T1.3 AdSense on content pages.** `AdSlot` on blog posts, game pages and the games portal (never in game frames
      or admin), generated `/ads.txt`, new site privacy policy `/en/legal/privacy` + `/vi/legal/privacy` (footer link).
      Waiting on AdSense approval [OWNER].
- [x] **T1.4 Neon shop on the site.** Shop block on the Neon Survivor page and `/neon` ("coming soon + follow" until
      `shop.live`), with the purchase-terms link. The shop launch devlog is **not written**: write it when the shop
      goes live, so the Facebook auto-post doesn't announce a shop that isn't open.
- [x] **T1.5 itch.io packages.** `node scripts/build-portal.mjs Snake3D itch`; Neon: `npm run zip:itch`. Upload is [OWNER].

## Phase 2 — Distribution with revenue share

- [x] **T2.1 Picked:** Neon Survivor (action) and **Snake 3D** (casual) instead of Juice Fruit — only Juice Fruit's
      built files are in this repo, so its SDK can't be added without the source.
- [x] **T2.2 Portal builds.** One adapter for all games: `public/js/goriant-portal.js` (CrazyGames v3, Poki v2,
      GameDistribution, AdSense H5). Midgame ad only between runs, one optional rewarded "continue/revive" per run,
      portal builds have no goriant.com sign-in, shop, wallet or outside links.
      - Snake 3D: `node scripts/build-portal.mjs Snake3D <crazygames|poki|gamedistribution|itch> [--gd-id=…]`
        → `dist-portal/`. Still loads Tailwind + three.js from jsDelivr; bundle them if a portal refuses CDN requests.
      - Neon Survivor (goriant-tasty-twin, branch `feat/portal-builds`, not pushed): `npm run build:<portal>` /
        `zip:<portal>`; GameDistribution id via `VITE_GD_GAME_ID`. Co-op network code still ships unused; Google
        Fonts still loaded from Google.
      - Not tried with real portal SDKs yet: test each with the portal's QA tool before submitting.
- [x] **T2.3 In-game ads on goriant.com.** `/js/goriant-ads-config.js` is generated from `adsense.inGame`; Snake 3D
      already loads it (rewarded continue only, supporters skipped). Off by default. Neon Survivor on goriant.com does
      not load it yet.
- [x] **T2.4 Steam button.** `stores.steam` → "Wishlist on Steam" button. Page creation is [OWNER].

## Phase 3 — Grow the community that pays (code done 2026-12-10, branch `feat/community-phase3`)

### What only you can do [OWNER]

- [ ] **Discord:** create the server (channels: announcements/devlogs, one per game, bug reports, supporters).
      Put the invite in `community.discordUrl` (footer, Support page, every game page). Create a webhook in the
      devlog channel and save it as the repo secret `DISCORD_WEBHOOK_URL`.
- [ ] **Ko-fi:** turn on monthly memberships (tiers + perks text from `/support`). Ko-fi → Settings → API: webhook URL
      `https://api.goriant.com/api/webhooks/kofi`; copy the verification token into `KOFI_VERIFICATION_TOKEN` in
      `/etc/goriant-api.env` on star and restart `goriant-api`.
- [ ] **Email:** the digest needs `RESEND_API_KEY` + `EMAIL_FROM` on the server (same as devlog emails).
- [ ] **Every week:** one devlog (`node scripts/new-devlog.mjs "Title" --game "Neon Survivor"`, then write, set
      `draft: false`). The admin dashboard warns when the last post is more than 7 days old.
- [ ] **First days of each month:** `/admin/digest` → pick last month, write a short intro (VI + EN), preview, send.
- [ ] **YouTube / Shorts (T3.6):** make the channel and clips; put the URL in `community.youtubeUrl`.
- [ ] **Sponsors (T3.4, later):** once seasons have regular players, pitch small sponsors for monthly prizes.

### Done in code

- [x] **T3.1 Discord.** `scripts/post-discord.mjs` + `discord` job in `deploys.yml` posts each new devlog (VI + EN link,
      UTM `utm_source=discord`) to the webhook; Discord button on game pages, footer and Support page when the URL is set.
- [x] **T3.2 Posting rhythm.** "Nhịp đăng devlog" box on `/admin` (days since last post, posts in 30 days, drafts;
      amber after 7 days) and `scripts/new-devlog.mjs` (EN + VI draft with a what's-new / learned / next outline).
- [x] **T3.3 Monthly digest.** `/admin/digest`: preview (VI/EN) and send to "all" followers with email on; content =
      devlogs announced that month, season champions, new supporters, admin intro. Once per player per month
      (`digest_emails`), one-click unsubscribe, UTM `utm_campaign=digest`. Follow box ("Get new devlogs") under every
      blog post.
- [x] **T3.4 Monthly seasons.** Every run score counts for the month's board (`game_season_scores`); `?season=current`
      on both leaderboard APIs; home/portal leaderboard has "This month / All time". A finished month closes itself on
      the first leaderboard request (or digest preview): #1 of each game with 3+ players gets the
      `season:<game>:<YYYY-MM>` 🏆 achievement + notification. Snake 3D now submits every run (load-time re-sends are
      `sync`). Prize is the badge for now; an exclusive Neon cosmetic for champions is not built.
- [x] **T3.5 Membership.** Ko-fi webhook stores each payment once, logs it to revenue (`tips` / `membership`) and, when
      the Ko-fi email matches a goriant.com account, turns the Supporter badge on for 31 days (each payment extends it;
      admin-granted badges without an end date stay). Unmatched payments: "Gắn" button on `/admin/money`.
- [ ] **T3.6 YouTube.** Only the footer link (`community.youtubeUrl`); content is [OWNER].

Notes: Neon Survivor now submits each run's score and re-sends its saved best with `sync` (goriant-tasty-twin, branch
`feat/neon-season-scores`). Juice Fruit (built files only here) still re-sends its saved best on load without `sync`,
so that best enters the month's board once; add `{ sync: true }` when its source is next touched.

## Phase 4 — Sell to developers (code done 2026-12-10, branch `feat/dev-audience-phase4`)

The devlogs (Godot, Phaser, Three.js, "AI + zero assets") attract other indie devs, who buy tools and templates.

### What only you can do [OWNER]

- [ ] **Read the 4 tutorials** (EN + VI, tag `tutorial`) before merging. They are published (`draft: false`); merging adds
      4 new posts at once, so Facebook/Discord auto-post 4 times in one deploy. To spread them out, merge one per week
      (or set `draft: true` on 3 of them; note a draft later flipped to `false` is **not** auto-posted).
- [ ] **Gumroad and/or itch.io:** `node scripts/build-template.mjs snake3d-starter` and `… coop-relay-starter`
      → `dist-templates/<id>-v<version>.zip`. Run each once (`npx serve .` / `npm install && npm start`), then upload.
      Pick a price, put the store URLs (and `price`) in `src/data/products.ts`. The box then shows under the tutorial
      and on `/templates`. Read `templates/LICENSE-TEMPLATE.txt` first: it is the license buyers get.
- [ ] **Godot Maze Kit:** the Godot source of Maze Escape is not in this repo. Copy a cleaned project into
      `templates/godot-maze-kit/`, set `source: "godot-maze-kit"` and a store URL to sell it.
- [ ] **Referral links:** join the programs you really use and put the link in `ref` in `src/data/affiliates.ts`
      (`humble` is ready; add your VPS provider; Cloudflare has no general referral program). Posts link to `/go/<id>`;
      the disclosure line appears on a post only once one of its `/go/` links has a `ref`.
- [ ] **GA4:** mark `template_click` (and `affiliate_click`) as key events.

### Done in code

- [x] **T4.1 Tutorials** (EN + VI), each linking back to its game and devlog:
      `tutorial-snake-3d-threejs`, `tutorial-browser-coop-binary-websocket` (the relay started as a Cloudflare Worker
      and now runs on Node: the post tells that story instead of "co-op with Workers"),
      `tutorial-godot-fog-of-war-tilemaplayer`, `tutorial-godot-event-driven-game-flow`. They use `seoTitle`, which takes
      effect once `fix/seo` is merged (ignored until then).
- [x] **T4.2 Templates.** `src/data/products.ts` (off until a store URL is set), `ProductBox` under a post with
      `product: <id>` in its frontmatter, `/en/templates` + `/vi/templates` (live products, or "coming soon + follow",
      plus the list of tutorials), footer link, GA4 `template_click`. Sources in `templates/`: Snake 3D Starter
      (no build, config/input/game modules, input queue, free-cell food, README with ideas) and Browser Co-op Starter
      (Node `ws` relay with rooms, shared binary codec, delta sending, server-owned team score, heartbeat, host migration,
      canvas demo). `scripts/build-template.mjs` zips a product with the shared license.
- [x] **T4.3 Affiliates.** `src/data/affiliates.ts` + `/go/<id>` redirect pages (noindex, `Disallow: /go/` in robots.txt),
      `rel="sponsored nofollow"` and GA4 `affiliate_click` on those links, automatic disclosure line on posts.
      Privacy policy (EN + VI) now covers `/go/` affiliate links and template sales via Gumroad / itch.io.

## Phase 5 — Payments beyond crypto (when Neon shop data justifies it)

- [ ] **T5.1 Fiat checkout for the Neon shop.** RON-only limits buyers to Ronin wallet owners. Add a merchant-of-record
      option (Paddle, Lemon Squeezy or Xsolla — they handle VAT) that grants the same items to the goriant.com account.
      Update `NeonShopTerms.astro` (EN + VI) and the admin sales report to show both currencies.
- [ ] **T5.2 Reuse the shop for other games.** Generalise the shop API (`/api/admin/shop/*`) so Hearth / Alchecode TD can
      sell cosmetics with the same admin, refunds and audit log.

## Legal & admin (do alongside Phase 1)

- [ ] Update privacy policy (EN + VI) for ads, cookies, consent, affiliate links, tips.
- [ ] Set up payout accounts (AdSense, Ko-fi/PayPal, itch.io, portals) and keep a simple monthly revenue sheet.
- [ ] Check Vietnam tax / business registration needs for online income once revenue becomes regular.

---

## Suggested order

1. T0.1–T0.4 → 2. T1.1, T1.4, T1.5 → 3. T1.3 + legal → 4. T3.1, T3.2 (start now, never stop)
→ 5. T2.1–T2.2 → 6. T1.2, T3.5 → 7. T2.4, T4.x → 8. T5.x

Expected early money: Neon shop + tips + itch.io; mid term: portal revenue share and ads; long term: Steam release
and memberships.
