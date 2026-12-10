# Snake 3D Starter (Three.js) · v{{VERSION}}

A small, complete 3D Snake game you can read in one sitting and turn into your own game.
It is the game from [goriant.com](https://goriant.com/en/games/snake-3d), cleaned up and commented.

The tutorial that explains how it works, step by step:
https://goriant.com/en/blog/tutorial-snake-3d-threejs

## Run it

No build step, no npm. Any static server works, for example:

```bash
npx serve .
# or
python -m http.server 8080
```

Then open http://localhost:8080 (opening `index.html` straight from disk does not work: browsers block ES modules on `file://`).

## Files

| File | What it does |
|---|---|
| `index.html` | Canvas, HUD, overlays, D-pad, and the import map that loads three.js |
| `style.css` | UI styles and the light/dark UI colours |
| `src/config.js` | Every number worth tweaking: grid size, speed, speed-up, smoothing, scene colours |
| `src/input.js` | Keyboard, swipe and D-pad, all calling the same `onDirection` |
| `src/game.js` | Scene, snake logic (fixed tick), rendering (every frame), game states |

## How it works (short version)

- **Two clocks.** The logic runs every `TICK_MS` on integer grid cells, so collisions are exact. Rendering runs every frame and slides meshes toward their cell.
- **One mesh moves per tick.** A new head mesh appears where the old head is and slides one cell forward; the old head becomes body; the tail mesh goes back to the pool. Body meshes never move.
- **Frame-rate independent smoothing.** `1 - Math.exp(-speed * dt)` gives the same feel at 30, 60 or 144 fps.
- **No allocations while playing.** One geometry, two materials, a mesh pool and reused vectors.
- **Input queue.** Up to two turns are buffered, so a fast "up, left" inside one tick still works, and a turn back into yourself is ignored.

## Make it yours: 6 ideas

1. **Obstacles:** add a `Set` of blocked cells, check it in `step()` next to the wall test, and skip those cells in `placeFood()`.
2. **Wrap-around walls:** replace the wall game-over with `nx = (nx + GRID) % GRID` (same for `nz`) and remove the wall meshes.
3. **Power-ups:** a second food type that slows `tickMs` for 5 seconds, or makes the snake pass through itself.
4. **Levels:** when the score hits a target, call `reset()` with a new `GRID`, colour theme and obstacle set.
5. **Juice:** a short scale "pop" on the food when eaten, a camera shake on game over, sound with the Web Audio API.
6. **Two players:** a second snake on WASD with its own queue; the logic tick already runs on cells, so adding it is mostly copying `step()`.

## Shipping to game portals

Some portals refuse CDN requests. Download `three.module.js` (same version as in `index.html`), put it next to `index.html` and change the import map to `"three": "./three.module.js"`.

## License

See `LICENSE.txt`. In short: use it in as many of your own games as you like, commercial ones included; do not resell or share the source itself as a template.

Questions or bugs: comment under the tutorial, or message the Goriant Facebook page.
