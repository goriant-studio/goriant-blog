---
title: "Snake 3D Devlog #3: See the Whole Board, on Every Screen 🐍"
description: "The board was cut off on phones, the far side was pitch black and the food hid in the dark. A camera that frames itself, new lights, and a grid tinted twice."
date: 2026-12-15
game: "Snake3D"
heroImage: "../../assets/images/snake3d-devlog03-hero-en.png"
tags: ["snake", "threejs", "3d", "web-game", "devlog", "camera", "lighting"]
seoTitle: "Snake 3D Devlog #3: A Camera That Frames the Board"
series: "Snake 3D Devlog"
seriesOrder: 3
---

Some bugs never crash the game and never print a red line in the console, yet they make players quit after ten seconds: **they can't see what they're playing.**

Snake 3D had exactly that bug.

This morning I recorded a new gameplay GIF for the game page, right as Snake 3D got its own [itch.io page](https://mrkingdom75.itch.io/snake-3d). Watching it back, I winced: the top half of the board was lost in the dark, the purple food was nearly invisible, and on a phone you could barely see the board at all.

So the whole morning went into one goal: **players always see the whole board, on every screen.**

👉 **[Play the new Snake 3D](/en/games/snake-3d/play/)**

## 🔍 Before and after

Same run, same moves, different code:

![Snake 3D on desktop: the old build shows a dark, cropped board; the new one shows the whole board with neon walls](../../assets/images/snake3d-devlog03-desktop-en.png)

On a phone the difference is even bigger:

![Snake 3D on a phone: the old build shows a dark corner of the grid; the new one shows the whole board above the D-pad](../../assets/images/snake3d-devlog03-mobile-en.png)

The old build had three problems stacked on top of each other. One at a time.

## 📐 Problem 1: A camera placed by eye

The old camera sat at a fixed `(0, 20, 18)`, looking at the board. I picked that number by... checking it looked fine on my laptop.

The catch is that every screen has a different shape:

- **Landscape screens (laptop, PC):** height is the limit. The far edge gets pushed to the top, then swallowed by fog.
- **Portrait screens (phones):** width is the limit. At the old distance the camera only sees a strip down the middle; both sides are cut off.

One fixed position can never suit both.

### The fix: let the camera work out its own distance

The camera now always looks down at a fixed **62°**, and its distance is *computed* every time the window changes size:

```js
function fitCamera() {
  const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  const r = HALF + 0.8; // half the board plus a little for the walls

  // Seen at 62°, the board's depth shrinks to sin(62°)
  const byHeight = (r * Math.sin(CAM_ELEV) * 1.1) / Math.tan(vHalf) + r * Math.cos(CAM_ELEV);
  const byWidth  = (r * 1.04) / Math.tan(hHalf) + r * Math.cos(CAM_ELEV);

  camDist = Math.max(byHeight, byWidth);
}
```

The idea is simple: work out how far back you need to be to **fit the height**, how far to **fit the width**, and take the larger one. Landscape screens end up limited by height, phones by width. No device detection needed.

The `1.1` is there because the near edge of the board is closer to the camera, so it looks a bit bigger and needs extra room.

### One more detail for phones

On phones the D-pad takes up roughly the bottom quarter of the screen. A centered board would have its bottom edge under the buttons. So when the D-pad is showing in portrait, the camera aims a little lower and the board sits neatly **above** the buttons.

The camera still drifts a little toward the snake's head so it feels alive, but now by at most about 0.8 cells. Enough to feel the motion, never enough to hide a wall.

## 🌫️ Problem 2: Fog ate half the board

The old fog started at distance 15 and went solid at 35. That looked nice while the camera was close. Once the camera moved back to show the whole board, the top half of the board sat right inside the fog. That's why the far side was so dark.

The new rule: **fog may fade the background behind the board, never the play area.**

```js
scene.fog = new THREE.Fog(bg, camDist + HALF + 2, camDist + HALF + 30);
```

The fog starts just past the far edge, and since it's based on `camDist`, it moves along every time the camera recomputes its distance.

## 💡 Problem 3: Lighting, and a grid tinted twice

This is my favorite part, because it's a real bug and not just a tweak.

The floor grid uses Three.js's `GridHelper`. When switching between dark and light themes, the old code recolored it with `gridHelper.material.color.set(...)`.

Sounds reasonable. But `GridHelper` **already colors every vertex** when it's created. The material color is **multiplied** with the vertex color. Dark purple times dark purple is... almost black. The grid was darkened twice, so on screen it was nearly invisible.

The fix: build **two grids** up front, one for each theme, and only toggle `visible`. Nobody multiplies anything anymore.

```js
// One grid per theme: GridHelper colours are per-vertex,
// so tinting material.color would darken them twice.
const gridDark  = new THREE.GridHelper(GRID, GRID, 0x6a4a94, 0x6a4a94);
const gridLight = new THREE.GridHelper(GRID, GRID, 0xb9a4d6, 0xb9a4d6);
```

While I was at it, I redid the lighting:

- **Added a `HemisphereLight`** (light purple sky, deep purple ground). It lights evenly from above, so the far side is as bright as the near side.
- **Lowered the ambient light** from 0.7 to 0.45 so the snake's blocks get their depth back instead of looking flat.
- **Glowing walls:** opacity went from 0.18 to 0.55, plus a neon pink `emissive`. You always know where the edge is.
- **The food brings its own light:** it glows brighter and carries a small `PointLight` that casts a purple halo on the grid around it. One glance and you've found it.

## 📚 What I learned

1. **Don't place a camera by eye.** What looks fine on your screen is only right for that screen. Start from the FOV and aspect ratio and let the math do the rest.
2. **Recording gameplay is a brutally honest test.** I've played this game a lot and never noticed. It took a tiny GIF to see what a new player sees.
3. **Read how a helper works before you recolor it.** One harmless-looking `material.color.set()` hid the entire grid.

## 🎮 What else is new around Snake 3D

- **Snake 3D now has an [itch.io page](https://mrkingdom75.itch.io/snake-3d)**, so if itch is where you find indie games, you can find and save it there.
- **The [game page](/en/games/snake-3d/) has a real gameplay GIF**, recorded from the game itself rather than a mockup.
- The camera and lighting fix is live on the web. Just reload the game.

If you read [devlog #2 about sound](/en/blog/snake3d-devlog-02-adding-sound/), the game now has not only sound but also... a picture 😄

## 🕹️ Try it and tell me

Open Snake 3D on your phone, rotate it, resize your browser window however you like. The board should always fit on screen.

If something gets cut off or a corner is still dark, message me on the Goriant Gaming Facebook page with the device you're on. Bugs like this only show up when lots of different screens try the game.

👉 **[Play Snake 3D free in your browser](/en/games/snake-3d/play/)**

See you in the next devlog. And as always: don't bite your own tail! 🐍✨
