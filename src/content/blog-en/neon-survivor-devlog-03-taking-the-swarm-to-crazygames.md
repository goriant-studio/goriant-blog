---
title: "Neon Survivor Devlog #3: Taking the Swarm to CrazyGames 🎮"
description: "One game, two builds: SDK saves, the portal mute setting, a matching name, and covers and videos made in code. Neon Survivor is submitted to CrazyGames."
date: 2026-12-15
game: "Neon Survivor"
heroImage: "../../assets/images/neon-devlog03-hero-en.png"
tags: ["neon-survivor", "devlog", "crazygames", "web-portal", "game-dev"]
seoTitle: "Neon Survivor Devlog #3: Shipping to CrazyGames"
---

Neon Survivor already has a home at [neon.goriant.com](https://neon.goriant.com): 4-player co-op, leaderboards, accounts and a skin shop on Ronin. But a browser game lives or dies by **whether players can find it**, and most people who play web games have never heard of goriant.com.

They're on game portals like **CrazyGames**.

So this week we did one thing: **we took Neon Survivor to CrazyGames.** Today, December 15, 2026, the build is submitted and waiting for review. This post covers everything it took to reach the Submit button.

👉 **[Play the full game at neon.goriant.com](https://neon.goriant.com)** · Guide & co-op tips: **[Neon Survivor, a free co-op bullet heaven browser game](/en/games/neon-survivor/)**

## 🔀 One game, two builds

Portals have their own rules. CrazyGames doesn't allow outside links, third-party logins or ads from other networks. A Ronin wallet, a RON shop and Goriant accounts break all three.

Instead of forking the code, we build **the same source** into two games:

```bash
npm run build              # goriant.com: co-op, shop, accounts, web3
npm run build:crazygames   # CrazyGames: solo, self-contained, talks to the portal SDK
```

The second command runs `vite build --mode crazygames`. A small Vite plugin does three things:

- Defines `__GORIANT_PORTAL__`, so game code can ask `IS_PORTAL` instead of guessing.
- **Swaps out** the web-only modules (shop, profile, Ronin wallet, account sync, run reporting) for empty stubs. They aren't hidden; they're **not in the bundle at all**.
- Strips the `shop.*`, `profile.*` and `web3.*` strings from the language files, so not a single "Ronin" slips into the portal build.

You can see the result right on the menu:

![The Neon Survivor menu in both builds: on the left, goriant.com with Shop, leaderboard, invite and quick match; on the right, CrazyGames with the Neon Survivor name and a personal records panel saved on the device](../../assets/images/neon-devlog03-menus.png)

On the left is goriant.com: a Shop button, a global leaderboard, room invites and quick match. On the right is CrazyGames: cleaner, with personal records, and you still get a teammate thanks to the **AI wingman** that flies with you.

## 📋 The CrazyGames checklist

CrazyGames has a long list of requirements. We read all of it before touching a line of code. Here's what applied to Neon:

| Requirement | Neon at the start |
| --- | --- |
| SDK v3: report loading start, loading done, gameplay start | ✅ already there |
| Ads only through the SDK, at sensible moments | ✅ between runs, plus one rewarded revive |
| Initial download under 50 MB, playable in under 20 seconds | ✅ the game has no image or sound files |
| No outside links, no outside logins | ✅ thanks to the separate build |
| Progress saved through the CrazyGames SDK | ❌ saved to browser storage |
| Mute when the player mutes in CrazyGames settings | ❌ the game didn't know that setting existed |
| No custom fullscreen button | ❌ the HUD had a ⛶ button |
| In-game title matches the game page | ❌ the menu said NEON PROTOCOL: SWARM |

The biggest head start came from [devlog #1](/en/blog/neon-survivor-devlog-01-family-ai-zero-assets/): **Neon has zero asset files.** Graphics are drawn in code and sound is synthesized with Web Audio. The first load is about 0.4 MB.

That left four ❌. Let's go through them.

## 💾 Fix 1: Saves that follow the CrazyGames account

Neon saves the pilot profile (level, achievements, unlocked skins) to `localStorage`. On CrazyGames that isn't enough: players who sign in to CrazyGames expect their progress to **follow their account** to other devices.

The CrazyGames SDK has a **Data module** with the same API as `localStorage`: `getItem` and `setItem`. So we added a thin layer, `gameStorage`, in front of every read and write:

```js
function backend() {
  if (IS_PORTAL) {
    const portalStore = window.GoriantPortal?.storage; // CrazyGames sdk.data
    if (portalStore) return portalStore;
  }
  return window.localStorage; // goriant.com is unchanged
}
```

The trap is **timing**. The Data module only exists after the SDK finishes initializing, but the game reads the profile as soon as the module loads. Read too early and you read an empty store, and the player finds themselves back at level 1.

The fix: wait for the SDK before creating the game, then reload the profile from the right store:

```js
const portalProfileLoaded = IS_PORTAL
  ? portalReady().then(() => metaProgression.reload())
  : Promise.resolve();

Promise.all([waitForFonts(), portalProfileLoaded]).then(() => {
  const game = new Phaser.Game(config);
});
```

`portalReady()` gives up after 8 seconds. If the SDK never answers, the game still starts with browser storage instead of hanging on a black screen.

## 🔇 Fix 2: The CrazyGames mute button has to work

CrazyGames has its own mute button, outside the game. When a player presses it, the game must go quiet, even if sound is on in the game's own settings.

Neon already had a "silence switch" for while an ad plays. We added a second switch for the portal setting and combined them:

```js
_portalSilent() {
  return this.adMuted || this.portalMuted;
}
```

Every place that used to ask "is an ad playing?" now asks `_portalSilent()`. The player's in-game setting stays untouched, so when they unmute on CrazyGames, the game goes back to exactly what they chose before.

## 🖥️ Fixes 3 and 4: No fullscreen button, a matching name

**Fullscreen button:** CrazyGames has its own fullscreen button, so games can't add one. The HUD's ⛶ button is hidden in portal builds. One line.

**Game name:** the CrazyGames page is called *Neon Survivor*, but the menu said *NEON PROTOCOL: SWARM*. CrazyGames wants them to match. We renamed it **only in the CrazyGames build**: the menu and browser tab say NEON SURVIVOR, while goriant.com keeps the name its players know.

## 🐛 A bug that only showed up in play: "ROOM ... CONNECTING..."

Playing the CrazyGames build, we noticed a very lost line in the HUD corner: **"ROOM ... CONNECTING..."**. The portal build never opens a WebSocket, so that line would be "connecting" forever.

There was a smaller one too: the AI wingman spawns after the HUD is drawn, so the squad line miscounted as "1 DRONES".

Now portal builds show **"SOLO RUN • SQUAD: 2 DRONES"**, refreshed the moment the wingman joins. The "leave room" button became **"✕ QUIT RUN"**, because there's no room to leave.

![CrazyGames build gameplay: the Quit Run button in the top right, three upgrade cards at the bottom, the radar in the corner](../../assets/images/neon-devlog03-gameplay.png)

## 🎨 Covers and preview videos, also made in code

CrazyGames needs **3 covers** (landscape 1920×1080, portrait 800×1200, square 800×800) and **2 preview videos** (landscape and 2:3 portrait, 15 to 20 seconds, no sound, opening on the cover).

Neon has no asset files, so neither do its covers: one HTML page draws the neon-eye boss, the drone swarm and the NEON SURVIVOR title, and a headless browser captures it at all three sizes. To change the text or a color, edit the HTML and capture again.

The videos were more fun. We wrote a "camera" page:

1. It loads the game in an iframe and plays it with a key script: press Launch, weave with WASD, dash with Space, drop a bomb with T, pick upgrade cards.
2. It draws the game's frames onto a second canvas: the cover for the first 1.5 seconds, then gameplay. The portrait version crops the middle 2:3 of the landscape frame.
3. It records that canvas with `captureStream()` and `MediaRecorder` into an MP4.

Whenever the game changes, one command gives us new videos. We lowered the bitrate so each file is about 8 MB: light to upload, still sharp.

## ✅ Submitting: Upload, QA, Details, Submit

Submitting on CrazyGames takes 4 steps:

1. **Upload:** send the build's files. CrazyGames **doesn't accept zip files**, so portal builds are now flat, with no subfolders. Just 5 files in total.
2. **QA:** CrazyGames opens the game on its own preview page and measures everything.
3. **Details:** category, tags, description, controls, covers and videos.
4. **Submit:** accept the terms and press the button.

QA was the nervous part. Here's the result:

![CrazyGames preview check: 0.4 MB initial download, 9.3 second load, zero warnings, all 6 SDK signals detected](../../assets/images/neon-devlog03-qa-en.png)

**0.4 MB, 9.3 seconds, zero warnings.** CrazyGames detected every signal: loading start, loading done, gameplay start, mute support, and data reads and writes.

### Basic Launch first, Full Launch later

New games on CrazyGames start with a **Basic Launch**: the game is shown to a share of players to measure playtime and how many come back. If the numbers are good, the game is invited to **Full Launch**, which turns ads and revenue fully on.

Neon's build already has everything Full Launch needs: ads between runs, a rewarded revive, saves and mute support. When the invite comes, we upgrade instead of rewriting.

## 📚 What we learned

1. **One codebase, many builds.** A build flag and a few stub files cost far less than maintaining two branches. Every gameplay fix lands in both places for free.
2. **Initialization order is where things break.** Swapping the storage took a few lines. Reading the store before it existed was the real bug.
3. **Zero assets is a huge advantage.** 0.4 MB means the game starts almost instantly, even on a weak mobile connection.
4. **Play the real build, don't just read the code.** "CONNECTING..." never showed up while reading code. It showed up 10 seconds into a test run.
5. **Covers and videos made in code are free to redo.** When the game changes, rerun a command. No video editor needed.

## 🚀 What's next

- **Wait for CrazyGames' review.** We'll post the link on our fanpage as soon as it's live.
- **Watch the Basic Launch numbers**: how long players stay, and whether they come back the next day.
- **Poki and GameDistribution:** builds for both portals already have their own commands; they're next in line.

Meanwhile, the full game with 4-player co-op, leaderboards and Ronin badges is still at home:

👉 **[Play Neon Survivor at neon.goriant.com](https://neon.goriant.com)**. It runs in the browser on desktop and mobile, with nothing to install.

Want the overview? Visit the **[Neon Survivor game page](/en/games/neon-survivor/)**. Missed the earlier devlogs? Read **[Devlog #1: A Family, an AI, and Zero Game Assets](/en/blog/neon-survivor-devlog-01-family-ai-zero-assets/)** and **[Devlog #2: Taking the Swarm to Ronin](/en/blog/neon-survivor-devlog-02-taking-the-swarm-to-ronin/)**.

See you on CrazyGames! ⚡
