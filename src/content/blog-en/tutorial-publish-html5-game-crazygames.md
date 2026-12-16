---
title: "Tutorial: How to Publish an HTML5 Game on CrazyGames (SDK v3 Checklist)"
seoTitle: "How to Publish an HTML5 Game on CrazyGames"
description: "Ship a browser game to CrazyGames: SDK v3 loading and gameplay events, ads, saves with the Data module, the mute setting, a separate portal build, covers, videos and QA."
date: 2026-12-16
game: "Neon Survivor"
tags: ["tutorial", "publishing", "crazygames", "html5", "javascript"]
---

[Neon Survivor](/en/games/neon-survivor/) passed CrazyGames' automatic QA on the first try: **0.4 MB initial download, 9.3 second load, zero warnings**. The story of that week is in [Devlog #3](/en/blog/neon-survivor-devlog-03-taking-the-swarm-to-crazygames/). This post is the reusable part: the steps and the code, so you can ship your own HTML5 game the same way.

It works for any engine that exports to the web: Phaser, Three.js, PixiJS, Godot, Unity WebGL, or plain canvas.

## What CrazyGames checks

Read the full requirements on the CrazyGames developer portal before you start: they change over time. These are the ones that decided the work for Neon:

| Requirement | What it means in code |
| --- | --- |
| SDK v3 events | Report loading start, loading done, gameplay start and stop |
| Ads only through the SDK | Midgame ads at natural breaks, rewarded ads only when the player asks |
| Small and fast | Initial download under 50 MB, playable in under 20 seconds |
| No outside links or logins | No links to your site, no third-party accounts, no other ad networks |
| Progress saved through the SDK | Use the Data module instead of plain `localStorage` |
| Respect the portal's mute button | Go silent when the player mutes in CrazyGames settings |
| No custom fullscreen button | CrazyGames has its own |
| Name matches | The title in your menu matches the game's page name |

## Step 1: Make a separate portal build

Your own site probably has things a portal forbids: accounts, a shop, links to your Discord. Don't fork the game. Build the **same source** twice, with a flag.

With Vite, a mode does it:

```bash
npm run build                # your site
npm run build:crazygames     # vite build --mode crazygames
```

```js
// vite.config.js
export default defineConfig(({ mode }) => {
  const portal = mode === 'crazygames' ? 'crazygames' : 'none';
  return {
    define: { __GAME_PORTAL__: JSON.stringify(portal) },
    build: { outDir: portal === 'none' ? 'dist' : `dist-${portal}` },
  };
});
```

```js
// portal.js
export const IS_PORTAL = __GAME_PORTAL__ !== 'none';
```

Because `__GAME_PORTAL__` is a constant at build time, the bundler drops every `if (!IS_PORTAL) { … }` branch from the portal build. For whole modules (shop, wallet, account sync), point their imports at empty stub files in the portal build, so the code is not hidden but **absent**. Search the final bundle for your domain name and the names of your web-only features: nothing should come up.

One detail that bites late: **CrazyGames doesn't accept zip files**, and the upload works best with a flat folder. In Vite, `build.assetsDir: ''` puts every file next to `index.html`.

## Step 2: Load the SDK and report loading

Load SDK v3 from the CrazyGames CDN and initialize it before your game reads any saved data:

```js
function loadScript(src) {
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false); // an ad blocker must never break the game
    document.head.appendChild(s);
  });
}

let sdk = null;

export async function initCrazyGames() {
  if (!(await loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js'))) return;
  try {
    await window.CrazyGames.SDK.init();
    sdk = window.CrazyGames.SDK;
    sdk.game.loadingStart();
  } catch {
    sdk = null; // play on without the SDK rather than show a black screen
  }
}
```

Then report the three moments CrazyGames measures:

```js
export const loadingDone = () => sdk?.game.loadingStop();   // first menu is ready
export const gameplayStart = () => sdk?.game.gameplayStart(); // a run begins
export const gameplayStop = () => sdk?.game.gameplayStop();   // menu, pause, game over
```

Call `gameplayStart` / `gameplayStop` every time the player enters or leaves real play. Pauses and menus count as "stopped". Keep a flag so you never send the same state twice in a row.

## Step 3: Ads at the right moments

Ads go through `sdk.ad.requestAd`. Wrap it in a promise and mute your game while the ad plays:

```js
function requestAd(type) { // 'midgame' or 'rewarded'
  return new Promise((resolve) => {
    if (!sdk) return resolve(false);
    sdk.ad.requestAd(type, {
      adStarted: () => setAdMuted(true),
      adFinished: () => { setAdMuted(false); resolve(true); },
      adError: () => { setAdMuted(false); resolve(false); },
    });
  });
}
```

Where Neon shows them:

- **Midgame:** when the player starts a new run after a game over. Never in the middle of a fight.
- **Rewarded:** one optional revive per run, on the game over screen. The reward is given only when the promise resolves `true`.

Always treat a failed ad as "no ad": resolve, unmute, carry on.

## Step 4: Saves that follow the player's account

Players signed in to CrazyGames expect progress to follow them to other devices. The SDK's **Data module** has the same shape as `localStorage` (`getItem`, `setItem`, `removeItem`), so a thin wrapper is enough:

```js
function store() {
  return (IS_PORTAL && sdk?.data) || window.localStorage;
}

export const gameStorage = {
  get: (key) => store().getItem(key),
  set: (key, value) => store().setItem(key, value),
};
```

The trap is **timing**. `sdk.data` exists only after `init()` finishes. If your game reads the save the moment its module loads, it reads an empty store and the player is back at level 1. Wait for the SDK, with a timeout, before you create the game:

```js
const ready = IS_PORTAL ? initCrazyGames() : Promise.resolve();
const timeout = new Promise((r) => setTimeout(r, 8000));

Promise.race([ready, timeout]).then(() => {
  loadProfile();          // now reads from the right store
  startGame();
});
```

If the SDK never answers, the game still starts after 8 seconds with browser storage.

## Step 5: Obey the CrazyGames mute button

CrazyGames has a mute button outside your game. Read the setting after `init()` and listen for changes:

```js
function applyPortalMute(settings) {
  setPortalMuted(!!settings?.muteAudio);
}

applyPortalMute(sdk.game.settings);
sdk.game.addSettingsChangeListener((settings) => applyPortalMute(settings));
```

Keep it **separate** from the player's own in-game volume. Neon has two switches, one for "an ad is playing" and one for "the portal says mute", and the game is silent when either is on:

```js
isSilent() {
  return this.adMuted || this.portalMuted;
}
```

That way, when the player unmutes on CrazyGames, your game returns to exactly the volume they chose before.

## Step 6: Small fixes that fail review

- **Hide your fullscreen button** in the portal build. One `if (IS_PORTAL)`.
- **Match the name**: the title in your menu and the browser tab must be the name on the CrazyGames page.
- **Remove every outside link**: credits pointing to your site, "join our Discord", share buttons.
- **Hide online-only features** that can't work on the portal. Neon's portal build showed "ROOM ... CONNECTING..." forever, because it never opens a WebSocket. Play the real portal build for a few minutes; reading the code won't show you these.

## Step 7: Covers and preview videos

CrazyGames asks for:

- **3 covers:** landscape 1920×1080, portrait 800×1200, square 800×800.
- **2 preview videos:** landscape and 2:3 portrait, 15 to 20 seconds, no sound, starting on the cover.

You can make all of them in code, which makes them free to redo whenever the game changes. Neon's covers are one HTML page captured at three sizes by a headless browser. The videos come from a "camera" page that loads the game in an iframe, plays it with a scripted list of key presses, draws the frames to a canvas (cover first, then gameplay; the portrait version crops the middle 2:3), and records that canvas with `canvas.captureStream()` and `MediaRecorder`.

## Step 8: Upload, QA, details, submit

1. **Upload** the files of the portal build (no zip).
2. **QA:** CrazyGames opens the game on a preview page and measures download size, load time and SDK signals. Fix every warning before you go on.
3. **Details:** category, tags, description, controls, covers and videos.
4. **Submit.**

New games start with a **Basic Launch**: CrazyGames shows the game to a share of players and measures playtime and retention. Good numbers lead to an invite to **Full Launch**. If your build already handles ads, saves and mute properly, the upgrade is a button, not a rewrite.

## Checklist

- [ ] Portal build from the same source, no outside links, flat folder, no zip
- [ ] `loadingStart` → `loadingStop` → `gameplayStart` / `gameplayStop` reported
- [ ] Midgame ads only at natural breaks, rewarded ads only on request, game muted during ads
- [ ] Saves through `sdk.data`, read only after `init()` (with a timeout)
- [ ] `muteAudio` setting applied at start and on change
- [ ] No fullscreen button, in-game name matches the page
- [ ] Initial download well under 50 MB, playable in under 20 seconds
- [ ] 3 covers + 2 videos
- [ ] QA page shows zero warnings

## Try it yourself

Want to see the result? **[Play Neon Survivor](/en/games/neon-survivor/)**, free in your browser. The same build approach also produces Poki and GameDistribution versions; only the SDK calls in the wrapper change.

More guides like this are on the **[tutorials page](/en/tutorials/)**.
