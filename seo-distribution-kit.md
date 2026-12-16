# Neon Survivor — Distribution kit (seo-task.md P4)

Everything here is ready to copy. Posting, uploading and creating accounts are done by hand by the owner: no script
posts anything. Every link carries UTM tags (README "UTM conventions", row "Posted by hand"), so `/admin/traffic`
shows which channel brought the visit.

Main link (the page we want to rank): `https://goriant.com/en/games/neon-survivor/` (VI: `/vi/games/neon-survivor/`).

---

## S4.1 Game portals

| Portal | Build | Status | Owner action |
|---|---|---|---|
| **CrazyGames** | `npm run build:crazygames` → upload the 5 files of `dist-crazygames/` (no zip) | Ready: build, covers, preview videos and listing text in `goriant-tasty-twin/neon-survivor/store/crazygames/` (`listing.md`) | Fill payout details (Developer Portal → Account → Billing), then *Submit a game* with `listing.md`. Start with Basic Launch |
| **GameDistribution** | `VITE_GD_GAME_ID=<id> npm run zip:gamedistribution` | Build mode exists; needs the game id GameDistribution gives after you create the game | Create the game in the GD dashboard, copy its id, build, upload the zip. Reuse the CrazyGames text and covers |
| **Poki** | `npm run zip:poki` | Build mode exists | Poki is by application: apply first, upload only once accepted |
| **Newgrounds** | — | **No build yet.** The web build talks to the co-op server and the portal builds call a portal SDK; Newgrounds needs a plain solo build (portal mode `none` with the stubs of the portal builds) | Task for the game repo before uploading |

After each listing goes live, add its URL to `stores` in `src/data/games.ts` (`crazygames`, `gamedistribution`, `poki`,
`newgrounds`): the game page shows the button and the URL goes into schema `sameAs` on its own.

Name everywhere: **Neon Survivor**.

## S4.2 itch.io page (https://mrkingdom75.itch.io/neon-survivor)

Edit → Edit game:

- **Title:** Neon Survivor
- **Short description / tagline:** Free co-op bullet heaven in your browser: link a laser tether with friends and shred the swarm.
- **Genre:** Action
- **Tags** (itch.io allows 10): `bullet-heaven`, `survivors-like`, `co-op`, `multiplayer`, `roguelite`, `cyberpunk`,
  `neon`, `top-down-shooter`, `browser`, `auto-shooter`
- **Multiplayer (Metadata → More details):** Server-based networked multiplayer; Co-op; Player count 1–4.
- **Average session:** A few minutes · **Inputs:** Keyboard, Touchscreen · **Languages:** English, Vietnamese.
- **Button / link** on the splash page: `https://goriant.com/en/games/neon-survivor/play/?utm_source=itch&utm_medium=social&utm_campaign=neon_survivor`
  (keeps the existing `utm_source=itch`; add the medium and campaign).
- **Description, first lines** (keep the rest):

  > **Neon Survivor** is a free online co-op bullet heaven you play in the browser. Survive endless cyber swarms solo
  > with an AI wingman, or team up in rooms of up to 4 players and link a **Laser Tether** that slices everything
  > between you. Mix Fire, Ice and Volt drones to trigger elemental reactions.
  >
  > ▶ Play free: goriant.com/en/games/neon-survivor · Guide & co-op tips on the same page.

## S4.3 Reddit

Before the first post: create the Reddit account, put its name in `reddit.account` in `src/data/channels.ts` (the
daily brief then reminds you whose turn it is), read each subreddit's rules (`rulesUrl`: none are checked yet), and
after posting set `lastPosted` on that subreddit.

Per-post drafts for every subreddit come from the existing tool:

```bash
node scripts/distribution-pack.mjs neon-survivor-elemental-reactions-guide   # → dist-pack/<slug>.md
```

`r/playmygame` is new in `channels.ts` (tags `co-op`, `bullet-heaven`), next to `r/WebGames`, `r/IndieDev`, `r/gamedev`.

Launch posts for the game itself (players, not developers). Attach the gameplay GIF
(`public/images/neon-survivor-gameplay.gif`) or the 18 s preview video (`store/crazygames/preview-landscape-1080p.mp4`).

### r/WebGames

**Title:** Neon Survivor — free co-op bullet heaven in the browser, link a laser tether with up to 3 friends

> Neon Survivor is a survivors-like that runs in any browser, desktop or phone, nothing to install. Your drone fires on
> its own; you dodge, pick upgrade cards and evolve weapons. In co-op (up to 4 per room, invite link or quick match) a
> laser tether links teammates and cuts every enemy between you, and Fire/Ice/Volt drones trigger elemental reactions.
> Solo works too, with an AI wingman.
>
> Play: https://goriant.com/en/games/neon-survivor/?utm_source=reddit&utm_medium=social&utm_campaign=neon_survivor&utm_content=WebGames
>
> Free, no ads in the goriant.com version. Feedback on difficulty and controls very welcome.

(Check that "no ads" is still true before posting: in-game ads on goriant.com are off today, `adsense.inGame`.)

### r/playmygame

**Title:** [Web] Neon Survivor — a co-op survivors-like you can play with friends in the browser

> Hi! I made Neon Survivor, a bullet heaven where co-op is the point: up to 4 players per room, and staying close to a
> teammate links your drones with a laser that slices the swarm. Three drone classes (Fire, Ice, Volt) combine into
> reactions, weapons evolve at max level, 10-level campaign plus Endless and a Daily Challenge.
>
> Browser, desktop or phone, free: https://goriant.com/en/games/neon-survivor/?utm_source=reddit&utm_medium=social&utm_campaign=neon_survivor&utm_content=playmygame
>
> What I'd love feedback on: is the first minute clear, and does co-op feel worth inviting a friend for?

## S4.4 YouTube trailer

**Done 2026-12-16:** 60 s trailer at https://www.youtube.com/watch?v=tSVV6YcUsZY (channel
https://www.youtube.com/@lucasaivibecoding), embedded on the game page via `trailer` in `src/data/games.ts`, announced
in Neon Survivor Devlog #4. Made by `goriant-tasty-twin/neon-survivor/store/trailer/` (record-clip.mjs, music.mjs,
build-trailer.mjs). The text below is what was used.

- **Title:** Neon Survivor
- **Short description / tagline:** Free co-op bullet heaven in your browser: link a laser tether with friends and shred the swarm.
- **Genre:** Action
- **Tags** (itch.io allows 10): `bullet-heaven`, `survivors-like`, `co-op`, `multiplayer`, `roguelite`, `cyberpunk`,
  `neon`, `top-down-shooter`, `browser`, `auto-shooter`
- **Multiplayer (Metadata → More details):** Server-based networked multiplayer; Co-op; Player count 1–4.
- **Average session:** A few minutes · **Inputs:** Keyboard, Touchscreen · **Languages:** English, Vietnamese.
- **Button / link** on the splash page: `https://goriant.com/en/games/neon-survivor/play/?utm_source=itch&utm_medium=social&utm_campaign=neon_survivor`
  (keeps the existing `utm_source=itch`; add the medium and campaign).
- **Description, first lines** (keep the rest):

  > **Neon Survivor** is a free online co-op bullet heaven you play in the browser. Survive endless cyber swarms solo
  > with an AI wingman, or team up in rooms of up to 4 players and link a **Laser Tether** that slices everything
  > between you. Mix Fire, Ice and Volt drones to trigger elemental reactions.
  >
  > ▶ Play free: goriant.com/en/games/neon-survivor · Guide & co-op tips on the same page.

## S4.3 Reddit

Before the first post: create the Reddit account, put its name in `reddit.account` in `src/data/channels.ts` (the
daily brief then reminds you whose turn it is), read each subreddit's rules (`rulesUrl`: none are checked yet), and
after posting set `lastPosted` on that subreddit.

Per-post drafts for every subreddit come from the existing tool:

```bash
node scripts/distribution-pack.mjs neon-survivor-elemental-reactions-guide   # → dist-pack/<slug>.md
```

`r/playmygame` is new in `channels.ts` (tags `co-op`, `bullet-heaven`), next to `r/WebGames`, `r/IndieDev`, `r/gamedev`.

Launch posts for the game itself (players, not developers). Attach the gameplay GIF
(`public/images/neon-survivor-gameplay.gif`) or the 18 s preview video (`store/crazygames/preview-landscape-1080p.mp4`).

### r/WebGames

**Title:** Neon Survivor — free co-op bullet heaven in the browser, link a laser tether with up to 3 friends

> Neon Survivor is a survivors-like that runs in any browser, desktop or phone, nothing to install. Your drone fires on
> its own; you dodge, pick upgrade cards and evolve weapons. In co-op (up to 4 per room, invite link or quick match) a
> laser tether links teammates and cuts every enemy between you, and Fire/Ice/Volt drones trigger elemental reactions.
> Solo works too, with an AI wingman.
>
> Play: https://goriant.com/en/games/neon-survivor/?utm_source=reddit&utm_medium=social&utm_campaign=neon_survivor&utm_content=WebGames
>
> Free, no ads in the goriant.com version. Feedback on difficulty and controls very welcome.

(Check that "no ads" is still true before posting: in-game ads on goriant.com are off today, `adsense.inGame`.)

### r/playmygame

**Title:** [Web] Neon Survivor — a co-op survivors-like you can play with friends in the browser

> Hi! I made Neon Survivor, a bullet heaven where co-op is the point: up to 4 players per room, and staying close to a
> teammate links your drones with a laser that slices the swarm. Three drone classes (Fire, Ice, Volt) combine into
> reactions, weapons evolve at max level, 10-level campaign plus Endless and a Daily Challenge.
>
> Browser, desktop or phone, free: https://goriant.com/en/games/neon-survivor/?utm_source=reddit&utm_medium=social&utm_campaign=neon_survivor&utm_content=playmygame
>
> What I'd love feedback on: is the first minute clear, and does co-op feel worth inviting a friend for?

## S4.4 YouTube trailer

A first trailer already exists: `goriant-tasty-twin/neon-survivor/store/crazygames/preview-landscape-1080p.mp4`
(18.5 s, 1080p, no sound). Upload it as is, or record a longer one with `record.mjs`.

- **Title:** Neon Survivor — Free Co-op Bullet Heaven Browser Game (Trailer)
- **Description:**

  > Neon Survivor is a free online co-op bullet heaven you play in your browser. Survive endless cyber swarms solo
  > with an AI wingman, or team up with up to 4 players and link a laser tether that slices the swarm.
  >
  > ▶ Play free: https://goriant.com/en/games/neon-survivor/?utm_source=youtube&utm_medium=video&utm_campaign=neon_survivor
  > 📖 Guide (controls, co-op, reactions, bosses): same link
  >
  > #NeonSurvivor #BulletHeaven #BrowserGame

- **Tags:** neon survivor, bullet heaven, survivors like, co-op browser game, free browser game, roguelite, indie game
- **Portrait video** (`preview-portrait-1080p.mp4`) can go up as a Short with the same title and link.

The game page then embeds the video (youtube-nocookie) and sends it as schema `trailer` (`VideoObject`), which can
put the page in Google's video results.

## S4.5 Vietnamese groups (Facebook groups, Voz)

Link: `https://goriant.com/vi/games/neon-survivor/?utm_source=facebook&utm_medium=social&utm_campaign=neon_survivor&utm_content=group`
(for Voz: `utm_source=voz&utm_medium=social`). Read each group's rules first; many only allow self-promotion on given days.

> Mình làm một game bắn quái co-op chơi ngay trên trình duyệt, tên **Neon Survivor** 🎮
>
> Drone tự bắn, bạn chỉ việc né bầy quái và chọn thẻ nâng cấp. Điểm hay nhất là chơi chung: tối đa 4 người một phòng,
> đứng gần nhau thì tia laser nối các drone lại và cắt mọi con quái nằm giữa. Ba lớp Lửa, Băng, Điện kết hợp ra phản
> ứng nguyên tố. Chơi một mình thì có AI wingman đi cùng.
>
> Miễn phí, không cần tải, chơi được cả trên điện thoại (xoay ngang):
> 👉 [link ở trên]
>
> Mọi người chơi thử rồi góp ý giúp mình nhé, nhất là độ khó và cách điều khiển trên điện thoại 🙏

Attach the gameplay GIF. Facebook groups show the og:image (`neon-survivor-og.jpg`) when there is no attachment.

### Voz (voz.vn) — researched 2026-12-15

**Posted 2026-12-15** (short version, prefix *khoe*, gameplay GIF attached), waiting for moderator approval:
https://voz.vn/t/web-mobile-em-tu-lam-game-ban-quai-co-op-choi-ngay-tren-trinh-duyet-neon-survivor.1309648/

**Where:** *Phần mềm & Games → PC Gaming* (`voz.vn/f/pc-gaming.11/`), thread prefix **khoe**. That is where self-made
games go: "Một Kiếp Tu Tiên" (a browser mini-game, same prefix) got ~4K views and 37 replies, and players posted
screenshots of their runs. Backup box: *Lập trình / CNTT* (prefix *khoe*), but its readers are developers, so write
about how it was built there, not a game pitch.

**Rules that matter** (`voz.vn/help/terms/`, v1.1 from 05/10/2026):

- Posting needs an account verified by SMS OTP. Posts by new accounts, or ones that look like spam, can be held for
  review or moved to another box.
- No spam; you answer for the links you post. One thread for the game, then updates in the same thread (the Tu Tiên
  author edited post #1 with "BIG UPDATE" and kept replying). Do not open a new thread per update or post the link in
  other threads.
- Link shorteners that hide the destination can be shown as plain text: post the full goriant.com link.
- Links in posts are `rel="nofollow ugc"`: no SEO link juice. What Voz brings is players, feedback, and people who may
  link to the game elsewhere.

**What works there** (from the Tu Tiên thread): casual "các bác" tone, the author plays along in the replies, a hook that
invites people to post screenshots (best ending, top leaderboard), and updates built from requests in the thread.

**Link:** `https://goriant.com/vi/games/neon-survivor/?utm_source=voz&utm_medium=social&utm_campaign=neon_survivor&utm_content=pc-gaming`

**Title:** `[Web/Mobile] Em tự làm game bắn quái co-op chơi ngay trên trình duyệt - Neon Survivor (4 người, laser nối drone)`

> Chào các bác,
>
> Em làm một game bullet heaven (kiểu survivors-like) chơi thẳng trên trình duyệt, PC hay điện thoại đều được (điện
> thoại thì xoay ngang), không cần tải, không cần đăng ký.
>
> Cách chơi đơn giản: drone tự bắn, mình chỉ việc né bầy quái, lên cấp thì chọn thẻ nâng cấp, vũ khí max cấp thì tiến hóa.
>
> Mấy cái em tâm đắc nhất:
>
> - **Co-op tối đa 4 người một phòng**: gửi link mời hoặc ghép trận nhanh. Đứng gần nhau thì tia **Laser Tether** nối
>   drone các bác lại, con quái nào nằm giữa là bị cắt.
> - **3 lớp drone Lửa / Băng / Điện**: kết hợp ra phản ứng nguyên tố, combo đúng thì sát thương nhân hơn 2 lần.
> - Campaign 10 màn, có boss, thêm chế độ Endless và Daily Challenge mỗi ngày.
> - Chơi một mình thì có AI wingman đi cùng.
>
> Link chơi: [link ở trên]
> (Trang đó có luôn hướng dẫn: điều khiển, cách chơi co-op, bảng phản ứng nguyên tố, boss.)
>
> Bác nào sống sót được lâu nhất ở Endless thì chụp màn hình quăng vào đây cho anh em chiêm ngưỡng nhé. Em cần góp ý
> nhất về độ khó và cách điều khiển trên điện thoại, góp ý gì em sửa luôn rồi update ngay trong thớt này.

Attach the gameplay GIF (Voz shows images inline; upload it, do not hotlink). After posting: reply in the thread for the
first few days, and put each update in post #1 plus one reply.
