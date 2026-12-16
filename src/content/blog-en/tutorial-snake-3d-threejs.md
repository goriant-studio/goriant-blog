---
title: "Tutorial: Build Snake in 3D with Three.js (Smooth Movement on a Grid)"
seoTitle: "Snake 3D in Three.js: Step-by-Step Tutorial"
description: "Build a 3D Snake game in Three.js with no build step: fixed-tick grid logic, frame-rate independent smoothing, mesh pooling, input buffering and a following camera."
date: 2026-12-10
game: "Snake3D"
tags: ["tutorial", "threejs", "javascript", "snake", "web-game"]
product: "snake3d-starter"
---

[Snake 3D](/en/games/snake-3d/) is the smallest game on Goriant, and the one I get the most "how did you do that?" questions about. Not because it is complicated, but because it **feels** smooth while the rules stay on a strict grid.

This tutorial rebuilds it from zero with plain JavaScript and [Three.js](https://threejs.org/). No bundler, no npm: one HTML file and a few ES modules. By the end you will have:

- a snake that lives on integer grid cells (exact collisions),
- meshes that glide between cells at any frame rate,
- zero allocations while playing,
- input that never "eats" a fast double turn,
- a camera that follows the head without making you dizzy.

---

## 1. The idea that makes it work: two clocks

A grid game has two jobs that want different timing:

| Job | When | Works with |
|---|---|---|
| **Logic**: move, eat, collide | Every `TICK_MS` (150 ms) | Integers: cell `(x, z)` |
| **Rendering**: where meshes are drawn | Every frame (60–144 fps) | Floats: world position |

Most "my snake is choppy" problems come from mixing them: either the snake jumps a whole cell every tick (choppy), or the logic uses floats (fuzzy collisions, the snake clips corners).

Keep them separate. The logic only writes a **target** world position. The renderer slides each mesh toward its target.

---

## 2. Setup: Three.js from a CDN with an import map

```html
<script type="importmap">
  { "imports": { "three": "https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js" } }
</script>
<canvas id="game"></canvas>
<script type="module" src="src/game.js"></script>
```

Serve the folder with any static server (`npx serve .`). Opening the file from disk won't work: browsers block ES modules on `file://`.

The renderer, with one setting that matters a lot on phones:

```js
import * as THREE from 'three';

const mobile = 'ontouchstart' in window;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile });
// A 3x phone screen renders 9x the pixels for almost no visible gain: cap it.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 60);
```

A tight `far` plane (60) plus `scene.fog` also hides the board edge nicely and keeps depth precision good.

---

## 3. Grid cells → world positions

The board is `GRID × GRID` cells, centred on the origin. One helper converts a cell to the centre of that cell in world space:

```js
const GRID = 20;
const HALF = GRID / 2;
const cellToWorld = (gx, gz) => ({ x: gx - HALF + 0.5, z: gz - HALF + 0.5 });
```

Each snake segment stores both worlds:

```js
// head first
snake = [{ x: 10, z: 10, mesh, tx: 0.5, tz: 0.5 }, /* … */];
// x, z   = cell (logic)
// tx, tz = target world position (render)
```

---

## 4. One geometry, two materials, a mesh pool

Every segment uses the **same** `BoxGeometry`. The head and the body share two materials. Creating a new geometry or material per segment would upload new buffers to the GPU for every food you eat.

Segments are never destroyed either. They go back to a pool:

```js
const segmentGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const headMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 });
const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });

const pool = [];
function takeMesh() {
  let mesh = pool.pop();
  if (!mesh) {
    mesh = new THREE.Mesh(segmentGeo, bodyMat);
    scene.add(mesh);
  }
  mesh.visible = true;
  return mesh;
}
function releaseMesh(mesh) {
  mesh.visible = false;
  pool.push(mesh);
}
```

After the first few seconds of a run, the game allocates nothing: no garbage collector pauses in the middle of a turn.

---

## 5. The logic tick: only one mesh moves

This is the trick I like most. When the snake moves one cell, you might think every segment must slide one cell forward. It doesn't have to:

- a **new head** mesh appears at the old head's position and slides one cell forward;
- the **old head** just switches to the body material;
- the **tail** mesh goes back to the pool (unless we ate).

Body meshes never move. One mesh animates per tick, and the snake still looks like it glides.

```js
function step() {
  if (queue.length) dir = queue.shift();
  const head = snake[0];
  const nx = head.x + dir.x;
  const nz = head.z + dir.z;

  if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) return gameOver();
  const ate = nx === food.x && nz === food.z;
  // The tail leaves this tick unless we eat, so moving into the tail's cell is legal.
  const body = ate ? snake : snake.slice(0, -1);
  if (body.some((s) => s.x === nx && s.z === nz)) return gameOver();

  head.mesh.material = bodyMat;
  const mesh = takeMesh();
  mesh.material = headMat;
  mesh.position.copy(head.mesh.position);       // start where the old head is
  const w = cellToWorld(nx, nz);
  snake.unshift({ x: nx, z: nz, mesh, tx: w.x, tz: w.z });

  if (ate) {
    score += 10;
    placeFood();
  } else {
    releaseMesh(snake.pop().mesh);
  }
}
```

Note the tail rule: chasing your own tail is legal in classic Snake, because the tail moves out of the cell in the same tick. Many clones get this wrong and kill the player unfairly.

---

## 6. Rendering: smoothing that doesn't depend on FPS

The usual `position += (target - position) * 0.2` runs **faster** on a 144 Hz screen than on a 60 Hz one, because it runs more often. Use the time step instead:

```js
const smooth = (speed, dt) => 1 - Math.exp(-speed * dt);

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1);   // clamp after a tab switch
  if (state === 'playing' && performance.now() - lastTick >= tickMs) {
    lastTick = performance.now();
    step();
  }

  const k = smooth(14, dt);
  for (const s of snake) {
    s.mesh.position.x += (s.tx - s.mesh.position.x) * k;
    s.mesh.position.z += (s.tz - s.mesh.position.z) * k;
  }
  renderer.render(scene, camera);
});
```

`1 - exp(-speed · dt)` closes the same fraction of the gap per second whatever the frame rate. Speed 14 means the head covers ~90% of a cell in about 160 ms, just over one tick at 150 ms, so it never visibly stops.

Two cheap touches that add a lot: the body tapers toward the tail (`scale = 0.95 - i / length * 0.15`) and the head pulses with a sine.

---

## 7. Input: buffer two turns, check against the last one

Classic bug: the snake goes right, you press **up** then **left** quickly. Both presses land inside one 150 ms tick. If you store only one "next direction", the second press either overwrites the first (you turn left into your own body: game over) or is dropped.

Keep a tiny queue, and check reversals against the **last queued** direction, not the current one:

```js
function turn(x, z) {
  const last = queue.at(-1) ?? dir;
  if ((last.x === -x && last.z === -z) || (last.x === x && last.z === z)) return;
  if (queue.length < 2) queue.push({ x, z });
}
```

`step()` takes one turn from the queue per tick. Keyboard, swipe and on-screen D-pad all just call `turn()`.

---

## 8. Food on a free cell, always

Retrying random cells until one is free gets slow (and can loop forever) when the snake fills the board. Build the list of free cells instead; if it is empty, the player won:

```js
function placeFood() {
  const taken = new Set(snake.map((s) => s.z * GRID + s.x));
  const free = [];
  for (let i = 0; i < GRID * GRID; i++) if (!taken.has(i)) free.push(i);
  if (!free.length) return false;
  const cell = free[Math.floor(Math.random() * free.length)];
  food.x = cell % GRID;
  food.z = Math.floor(cell / GRID);
  return true;
}
```

400 cells is nothing for a 150 ms tick.

---

## 9. A camera that follows a little

A camera locked to the head makes people sick on a grid game. A fixed camera feels dead. In between: drift **a fraction** toward the head, with the same exponential smoothing.

```js
camGoal.set(head.x * 0.15, 20, 18 + head.z * 0.1);
lookGoal.set(head.x * 0.2, 0, head.z * 0.2);
const c = smooth(4, dt);
camera.position.lerp(camGoal, c);
look.lerp(lookGoal, c);
camera.lookAt(look);
```

`camGoal`, `lookGoal` and `look` are created once, outside the loop. `new THREE.Vector3()` inside `setAnimationLoop` is 60+ small allocations a second for no reason.

---

## 10. Where to go from here

- **Speed-up:** take 2 ms off `tickMs` per food, down to 70 ms.
- **Wrap-around walls:** `nx = (nx + GRID) % GRID` instead of game over.
- **Obstacles:** a `Set` of blocked cells, checked in `step()` and skipped in `placeFood()`.
- **Portals:** some game portals refuse CDN requests: download `three.module.js` and point the import map at the local file.

You can [play the real game here](/en/games/snake-3d/play/) and read how it started in [Devlog #01](/en/blog/snake3d-devlog-01-the-classic-snake-goes-3d/).

If you want the full project in one go (config file, touch controls, light/dark theme, pause and game-over screens, and a README with more ideas), the **Snake 3D Starter** is below. Questions are welcome in the comments either way.

---

📚 More step-by-step guides from real games: **[Game dev tutorials: Godot 4, Three.js and multiplayer](/en/tutorials/)**
