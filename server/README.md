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
| GET | `/api/config` | enabled social providers |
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
| POST | `/api/games/:slug/play` | counts one play per visitor (user or salted IP+UA hash) per game per day |
| PUT/DELETE | `/api/games/:slug/like` | signed in; like / unlike a game |
| GET | `/api/users/:id` | public profile: name, avatar, stats, played games, best scores + rank, likes, recent comments, achievements (never email) |
| PATCH | `/api/users/me` | signed in; `{name}` 1–40 chars |
| GET | `/api/notifications` | signed in; latest (max 50) + `unread` count. Kinds: `reply`, `achievement`, `devlog` |
| POST | `/api/notifications/read` | signed in; `{ids: [...]}` or `{}` for all |
| GET | `/api/follows` | signed in; `{ follows: [{ topic, email, lang }], email_available }` |
| PUT/DELETE | `/api/follows/:topic` | signed in; topic `all` or `game:<slug>`; PUT body `{email?, lang?}` |
| GET/POST | `/api/follows/unsubscribe?u=&t=&s=` | HMAC-signed one-click email unsubscribe (link in every email) |
| POST | `/api/admin/devlogs/announce` | `Authorization: Bearer $ANNOUNCE_TOKEN` (or admin session); `{slug, game?, posts: {en?, vi?: {title, url, description?}}}`; once per slug → notifies followers of `all` + `game:<game>`, emails those with email on (each recorded in `devlog_emails`) |
| GET | `/health` | |

Achievements are computed from plays, comments, likes and leaderboard ranks (`first_play`, `explorer`, `first_comment`,
`chatterbox`, `fan`, `on_the_board`, `top10:<game>`, `champion:<game>`), stored once in `user_achievements`, and announced
with a notification. Replies notify the parent comment's author.

### Devlog emails (optional)

In-app notifications work without any of this. For email, add to `/etc/goriant-api.env` and restart:

- `RESEND_API_KEY` — from resend.com, with goriant.com verified as a sending domain
- `EMAIL_FROM` — e.g. `Goriant <devlog@goriant.com>`
- `ANNOUNCE_TOKEN` — long random string; also set it as the `ANNOUNCE_TOKEN` repo secret so the site's
  deploy workflow (`scripts/announce-devlogs.mjs`) announces devlogs added in each push.

Comment `target` is any slug such as `blog/my-post` or `game:juice-fruit:devlog-3` (`[A-Za-z0-9_:./-]`, max 200).
Replies are one level deep. Admins are the accounts whose emails are in `COMMENT_ADMIN_EMAILS` (comma-separated, set in `/etc/goriant-api.env` on star; not in git).

Frontend helper: `public/js/goriant-cloud.js` (`window.GoriantCloud`).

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
