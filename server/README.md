# goriant-api

Login + game cloud saves for goriant.com. Hono + Better Auth + Postgres, running on **star**.

```
browser (goriant.com, *.goriant.com) → Cloudflare (HTTPS) → star nginx :80 api.goriant.com
  → systemd goriant-api (127.0.0.1:8795) → Postgres 18 db "goriant" (role goriant_api)
```

## Endpoints

| Method | Path | |
|---|---|---|
| `*` | `/api/auth/*` | Better Auth (sign-up/sign-in email, social, sign-out, get-session) |
| GET | `/api/config` | `{ providers, emailPassword, siwe }`: enabled social providers; `siwe` is `{ domain, chainId }` for wallet sign-in, or `null` when off |
| GET | `/api/saves` | list current user's saves |
| GET/PUT/DELETE | `/api/saves/:gameId` | one save; PUT body `{"data": <json>}`, max 256KB |
| PUT | `/api/scores/:gameId` | submit score `{"score": <int>}` (signed in); keeps the player's best |
| GET | `/api/leaderboard` | public; top 5 (`?limit=`, max 50) for every game with scores |
| GET | `/api/leaderboard/:gameId` | public; top 10 (`?limit=`, max 50) for one game |
| GET | `/api/comments?target=&limit=&cursor=` | public; top-level comments, newest first (max 50), returns `next_cursor` |
| GET | `/api/comments/:id/replies` | public; replies to one comment, oldest first (max 100) |
| POST | `/api/comments` | signed in; `{target, body, parent_id?}`; body 1–2000 chars plain text; 5 comments / 30s per user |
| PATCH | `/api/comments/:id` | signed in, owner only; `{body}`; sets `edited_at` |
| DELETE | `/api/comments/:id` | owner, or admin; removes the comment and its replies |
| POST | `/api/comments/:id/report` | signed in; `{reason?}`; 3 distinct reports auto-hide the comment |
| GET | `/api/admin/comments/reported` | admin; most-reported comments (incl. hidden) |
| PATCH | `/api/admin/comments/:id` | admin; `{status: "visible" \| "hidden"}` |
| GET | `/api/admin/me` | admin; `{admin: true, user: {id, name, email}}` |
| GET | `/api/admin/stats` | admin; site counters (users, plays, comments, likes, follows) + top games (7 days) |
| GET | `/api/admin/plays/daily?days=&game=` | admin; `{days, game, series: [{day, plays}]}` plays per day, oldest first, zero-filled (days 1-365, default 30) |
| GET | `/api/admin/announcements?limit=` | admin; devlog announcements, newest first (default 50, max 200) + `email_enabled` |
| POST | `/api/admin/announcements/:slug/resend` | admin; emails followers who were notified but not emailed yet (failed/partial send); never duplicates; `503` if email is not configured, `409` if sent before per-recipient tracking |
| GET | `/api/admin/actions?limit=` | admin; audit log of admin actions, newest first (default 50, max 200) |
| POST | `/api/admin/users/:id/ban` | admin; `{reason?}` (≤200 chars); bans the player (`user_bans`), deletes their sessions; banned players get `401` everywhere; admins and self can't be banned |
| POST | `/api/admin/users/:id/unban` | admin; lifts the ban (the player must sign in again) |
| GET | `/api/games/stats?ids=a,b` | public; `{ stats: { slug: { plays, plays_7d, likes, liked, hot } } }`, max 50 slugs; `hot = plays_7d + 3 × likes` |
| POST | `/api/games/:slug/play` | counts one play per visitor (user or salted IP+UA hash) per game per day; optional JSON `{source_post, lang, place}` (post read in the tab in the last 30 min; place `post_embed`/`play_page`/`portal`) → one `play.from_post` event per visitor, game and post per day |
| PUT/DELETE | `/api/games/:slug/like` | signed in; like / unlike a game |
| GET | `/api/users/:id` | public profile: name, avatar, stats, played games, best scores + rank, likes, recent comments, achievements (never email) |
| PATCH | `/api/users/me` | signed in; `{name}` 1–40 chars |
| GET | `/api/notifications` | signed in; latest (max 50) + `unread` count. Kinds: `reply`, `achievement`, `devlog` |
| POST | `/api/notifications/read` | signed in; `{ids: [...]}` or `{}` for all |
| GET | `/api/follows` | signed in; `{ follows: [{ topic, email, lang }], email_available }` |
| PUT/DELETE | `/api/follows/:topic` | signed in; topic `all` or `game:<slug>`; PUT body `{email?, lang?}` |
| GET/POST | `/api/follows/unsubscribe?u=&t=&s=` | HMAC-signed one-click email unsubscribe (link in every email) |
| POST | `/api/admin/devlogs/announce` | `Authorization: Bearer $ANNOUNCE_TOKEN` (or admin session); `{slug, game?, posts: {en?, vi?: {title, url, description?}}}`; once per slug → notifies followers of `all` + `game:<game>`, emails those with email on (each recorded in `devlog_emails`) |
| POST | `/api/auth/siwe/nonce` | Better Auth `siwe` plugin; body `{}` → `{ nonce }` (single use, 15 min). `404` unless `SIWE_ENABLED=1` |
| POST | `/api/auth/siwe/verify` | `{ message, signature }` → signs in as the wallet's account (creates one if new), sets the session cookie. Ignores any current session |
| GET | `/api/wallets/me` | signed in; `{ wallets: [{ address, chainId, primary }] }` (lowercase addresses) |
| POST | `/api/wallets/link` | signed in; `{ message, signature }` (nonce from `/api/auth/siwe/nonce`) → adds the wallet to the **current** account; `409 wallet_taken` if another account has it; `404` unless `SIWE_ENABLED=1` |
| DELETE | `/api/wallets/:address` | signed in; removes the wallet (all chains); `409 last_login_method` if it is a wallet-only account's last way to sign in |
| GET | `/api/posts/stats?ids=a,b` | public; `{ stats: { slug: { views, reactions: { fire, game, idea, heart }, mine: [kind] } } }`, max 50 slugs (blog post slug, shared by EN + VI) |
| GET | `/api/posts/popular?days=&limit=` | public; most viewed posts `{ days, posts: [{ slug, views }] }` (days 1–365, default 30; limit 1–20, default 5) |
| POST | `/api/posts/:slug/view` | counts one view per visitor (user or salted IP+UA hash) per post per day |
| PUT/DELETE | `/api/posts/:slug/reactions/:kind` | guest or signed in; kind `fire` \| `game` \| `idea` \| `heart`; returns the post's stats |
| POST | `/api/subscribe` | `{ email, lang?, website? }` (website = honeypot); email-only devlog subscription, sends a confirmation email (double opt-in); same answer for known addresses; 5 / hour per IP; `503` if email is off |
| GET | `/api/subscribe/confirm?i=&s=` | HMAC-signed link from the confirmation email → subscriber active |
| GET/POST | `/api/subscribe/unsubscribe?i=&s=` | HMAC-signed one-click unsubscribe for email-only subscribers |
| POST | `/api/track` | public; `{ ref?, url, lang? }` (JSON, may be `text/plain` for `sendBeacon`) → `204`; records one visit (landing) with source/medium/campaign from `utm_*`, ad click ids or the referrer host; same visitor + source + campaign within 30 min is merged; bots ignored; visits older than 1 year are deleted (1 min after start, then daily); `X-Counted: 1\|0` |
| GET | `/api/admin/traffic?days=&source=&medium=` | admin; traffic sources report: totals (+ previous period), daily series, top sources, mediums, campaigns, referrers, landing pages, countries, devices, langs, 50 latest visits (days 1–365, default 30) |
| GET | `/api/admin/brief` | `Authorization: Bearer $BRIEF_TOKEN` (or admin session); daily marketing brief numbers, aggregates only: visits/visitors/plays/signups/email subscribers for yesterday, 7 and 28 days (each vs the period before), top sources, landing pages and UTM campaigns (7 days), source → visitors who played (28 days), plays per game, outreach per campaign, nudges, push, lifecycle, blog post → players / new accounts (28 days) |
| GET | `/api/admin/x/connect`, `/api/admin/x/callback` | admin; "Connect X" (OAuth 2.0 + PKCE) → stores the X account's tokens in `x_account` → back to `/admin/devlogs/?x=connected` |
| GET | `/api/admin/x/status` | admin; `{configured, connected, account: {username, expires_at}, posts}` (never a token) |
| POST | `/api/admin/x/disconnect` | admin; forget the X tokens |
| POST | `/api/admin/x/post` | `Authorization: Bearer $ANNOUNCE_TOKEN` (or admin); `{key, text}` → `{key, id}`; one post per `key` (`{skipped: true}` after), `409` until X is connected, token refreshed and rotated under a row lock |
| POST | `/api/funnel/signup` | signed in; `{source_post, lang?}` → `204`; credits a new account (< 30 min old) to the blog post read before it, once (`signup.from_post` event) |
| GET | `/health` | |

Achievements are computed from plays, comments, likes and leaderboard ranks (`first_play`, `explorer`, `first_comment`,
`chatterbox`, `fan`, `on_the_board`, `top10:<game>`, `champion:<game>`), stored once in `user_achievements`, and announced
with a notification. Replies notify the parent comment's author.

### Devlog emails (optional)

In-app notifications work without any of this. For email, add to `/etc/goriant-api.env` and restart:

- `RESEND_API_KEY` — from resend.com, with goriant.com verified as a sending domain
- `EMAIL_FROM` — e.g. `Goriant <devlog@goriant.com>`
- `ANNOUNCE_TOKEN` — long random string; also set it as the `ANNOUNCE_TOKEN` repo secret so the site's
  deploy workflow (`scripts/publish-posts.mjs`) announces devlogs added in each push and scheduled posts on their date.

### X auto-post (`src/xpost.js`)

X apps created on or after 2026-12-01 only get OAuth 2.0: a 2-hour access token plus a refresh token that changes
on every refresh, so no fixed token can live in a CI secret. The API keeps them (table `x_account`) and refreshes
them itself; `scripts/publish-posts.mjs` asks it to post (`ANNOUNCE_TOKEN`).

1. developer console (console.x.com) → the app → User authentication settings: **Read and write**, type **Web app,
   automated app or bot**, callback `https://api.goriant.com/api/admin/x/callback`, website `https://goriant.com`.
2. Add `X_CLIENT_ID` and `X_CLIENT_SECRET` (OAuth 2.0 Client ID / Secret, shown once) to `/etc/goriant-api.env`,
   restart.
3. On `/admin/devlogs/` press **Kết nối X**, sign in to the X account to post from, allow. Done: new posts go to X
   after each deploy. If X ever says the refresh token is invalid, press **Kết nối lại**.

Posting costs X API credits (pay per use): the console's Credits page must have a balance.

### Daily marketing brief (`src/brief.js`)

`scripts/marketing-brief.mjs` (workflow `marketing-brief.yml`, 07:00 Vietnam time) reads `/api/admin/brief`, adds the
blog cadence from the frontmatter and fixed-rule alerts, and posts it to a private Discord channel. Set:

- `BRIEF_TOKEN` — long random string in `/etc/goriant-api.env` and the same value as the `BRIEF_TOKEN` repo secret
- `DISCORD_BRIEF_WEBHOOK` — repo secret, a webhook of a **private** channel (the brief has admin numbers)

Search Console and GA4 in the brief (optional, `scripts/google-data.mjs`; each part is skipped until set):

1. Google Cloud: create a service account (no roles needed), enable the **Google Search Console API** and the
   **Google Analytics Data API**, create a JSON key → repo secret `GOOGLE_SERVICE_ACCOUNT_JSON`.
2. Search Console → goriant.com → Settings → Users and permissions → add the service account email (Restricted).
   Repo variable `GSC_SITE` if the property is not the domain property `sc-domain:goriant.com` (e.g. `https://goriant.com/`).
3. GA4 → Admin → Property access management → add the same email as Viewer. Repo variable `GA4_PROPERTY_ID` = the
   numeric property id (Admin → Property details), not `G-NKK2J5VMHS`.

### Proactive marketing (`src/marketing.js`, `src/push.js`)

A worker (every 5 min, off with `MARKETING_WORKER=0`) runs the campaigns `overtaken`, `season_ending`,
`neon_shop_launch`, `devlog_played`, `supporter_expiring`, `winback`, `winback_final`, with a 10% holdout; report at `/admin/marketing`.
Browser notifications (Web Push) stay off until these are in `/etc/goriant-api.env` (then restart):

- `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` — once: `npx web-push generate-vapid-keys`. Keep the pair: a new pair
  breaks every existing subscription.
- `VAPID_SUBJECT` (optional) — `mailto:` address or `https://` URL push services can reach you at (default `https://goriant.com`).

Tuning (optional): `MARKETING_HOLDOUT` (0.1), `MARKETING_DAILY_HOURS` (20), `MARKETING_EMAILS_PER_WEEK` (2),
`OVERTAKEN_DELAY_MIN` (15), `SEASON_ENDING_DAYS` (3), `WINBACK_MIN_PLAY_DAYS` (5).
`NEON_SHOP_LIVE=1` sends the one-time `neon_shop_launch` message: set it when `shop.live` goes true in `src/data/games.ts`.

Comment `target` is any slug such as `blog/my-post` or `game:juice-fruit:devlog-3` (`[A-Za-z0-9_:./-]`, max 200).
Replies are one level deep. Admins are the accounts whose emails are in `COMMENT_ADMIN_EMAILS` (comma-separated, set in `/etc/goriant-api.env` on star; not in git) **and verified** (GitHub/Google sign-in marks it verified; email/password sign-up does not), or whose user ids are in `ADMIN_USER_IDS`.

Frontend helper: `public/js/goriant-cloud.js` (`window.GoriantCloud`).

## Sign in with Ronin (wallet)

Better Auth `siwe` plugin (EIP-4361) with Ronin signature checks in `src/ronin.js`, plus `src/wallets.js`.

- Env (`/etc/goriant-api.env`): `SIWE_ENABLED=1` turns it on (default off; the plugin's `"walletAddress"` table is
  created by `migrate` either way). `RONIN_NETWORK=saigon|mainnet` (chain id `202601` / `2020`), `RONIN_RPC_URL` to
  override the RPC (star is blocked by Cloudflare on the public Saigon RPC: use `https://ronin-saigon.drpc.org`).
  Switch `RONIN_NETWORK` together with neon-survivor's, signatures are chain-bound.
- Every page signs a message whose domain is `goriant.com` (the plugin accepts exactly one domain), and whose chain id
  must equal `RONIN_NETWORK`'s (the plugin itself accepts any chain id; `verifyMessage` in `auth.js` checks it).
- Plain wallets are verified offline; anything else (contract wallets such as some Ronin Waypoint accounts) via the RPC.
- New wallet accounts are named `0x12ab…cd34` and get a placeholder email `<address>@wallet.goriant.com`. They never
  get email: `hasRealEmail()` hides email follows for them and devlog sends skip that domain.
- `/api/auth/siwe/verify` always signs in as the wallet's account. To put a wallet on an existing email/GitHub/Google
  account, the signed-in user calls `POST /api/wallets/link`; later wallet sign-ins then land on that account.
- Turn it off fast: `SIWE_ENABLED=0` and `systemctl restart goriant-api`. Existing wallet sessions stay valid until
  they expire or are deleted.
- Test: `API_URL=... node test/wallets.mjs` against an API started with `SIWE_ENABLED=1`.

## Admin page

- URL: `https://goriant.com/admin` (static pages; `noindex`, excluded from the sitemap).
- Access: the signed-in account's email must be in `COMMENT_ADMIN_EMAILS`. Every `/api/admin/*` route checks this on the
  server; the page only hides its content until `/api/admin/me` succeeds.
- Devlogs page: create an announcement by hand (pick a blog post to prefill) and resend its emails.
- Every admin write (comment hide/show, comment delete, score delete, devlog announce/resend) is recorded in the `admin_actions` table
  (`admin_id`, `action`, `target`, `data`) and is shown on the Audit log page.

## On the server

- Code: `/opt/goriant-api` (user `goriantapi`)
- Secrets: `/etc/goriant-api.env` (DATABASE_URL, BETTER_AUTH_SECRET, OAuth keys) — not in git
- Logs: `journalctl -u goriant-api -f`

## Deploy

```sh
bash server/deploy/deploy.sh   # uploads, npm ci, migrate, installs systemd + nginx conf, restarts
```

### CI/CD (GitHub Actions)

`.github/workflows/server.yml` runs on pushes/PRs touching `server/**`:

1. **test** — `npm ci`, syntax check, migrate twice against a Postgres 18 service, boot the API and smoke-test
   health, auth, saves, scores and leaderboard.
2. **deploy** (master only, after test passes) — runs `server/deploy/deploy.sh` over SSH, then checks
   `https://api.goriant.com/health`.

Secrets (repo → Settings → Secrets → Actions): `STAR_SSH_KEY` (dedicated ed25519 private key),
`STAR_HOST`, `STAR_KNOWN_HOSTS` (pinned host key). Create them once with:

```sh
bash server/deploy/setup-ci.sh   # needs working `ssh star` + `gh auth login`
```

The deploy job uses the `production-api` environment — add required reviewers there if you want a manual approval gate.

## Enable GitHub / Google login

1. GitHub: Settings → Developer settings → OAuth Apps → callback `https://api.goriant.com/api/auth/callback/github`
2. Google: Cloud Console → Credentials → OAuth client (Web) → redirect `https://api.goriant.com/api/auth/callback/google`
3. Put `GITHUB_CLIENT_ID/SECRET`, `GOOGLE_CLIENT_ID/SECRET` in `/etc/goriant-api.env`, then `systemctl restart goriant-api`.
   The buttons appear automatically.

## Local dev

The production API only accepts `https://*.goriant.com` origins. To work on the site locally, run the API locally
(`server/.env` with a local DATABASE_URL, `BETTER_AUTH_URL=http://localhost:8795`, no COOKIE_DOMAIN), `npm run migrate && npm run dev`,
and set `window.GORIANT_API_URL = 'http://localhost:8795'` before `goriant-cloud.js` loads.
