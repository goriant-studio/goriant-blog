// Snake 3D Starter: the game.
//
// Two clocks run side by side:
//   - LOGIC runs on a fixed tick (TICK_MS): the snake lives on integer grid cells, so collisions are exact.
//   - RENDER runs every frame: meshes slide toward their cell with frame-rate independent smoothing.
// Keeping them apart is what makes a grid game feel smooth without making the rules fuzzy.

import * as THREE from 'three';
import {
  GRID, TICK_MS, SPEEDUP_PER_FOOD, MIN_TICK_MS, SCORE_PER_FOOD, START_LENGTH,
  LERP_SPEED, CAM_LERP, BEST_KEY, THEMES,
} from './config.js';
import { setupInput, isTouchDevice } from './input.js';

const HALF = GRID / 2;
const Y = 0.45; // height of the snake and the food above the ground

// ---------------------------------------------------------------- DOM
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ui = {
  score: $('score'), best: $('best'), final: $('final'), bestLabel: $('bestLabel'),
  start: $('start'), pause: $('pause'), over: $('over'), theme: $('theme'),
};
const show = (el, on) => el.classList.toggle('show', on);

// ---------------------------------------------------------------- renderer, scene, camera
const mobile = isTouchDevice();
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile });
// Cap the pixel ratio: a 3x phone screen renders 9x the pixels for almost no visible gain.
renderer.setPixelRatio(Math.min(window.devicePixelRatio, mobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 60);
camera.position.set(0, 20, 18);

const ambient = new THREE.AmbientLight(0xffffff, 0.7);
const sun = new THREE.DirectionalLight(0xffffff, 0.9);
sun.position.set(8, 15, 10);
scene.add(ambient, sun);

// ---------------------------------------------------------------- board
const groundMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(GRID + 1, GRID + 1), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.1;
scene.add(ground);

const grid = new THREE.GridHelper(GRID, GRID);
scene.add(grid);

const wallMat = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.18, roughness: 0.3 });
const wallX = new THREE.BoxGeometry(GRID, 0.5, 0.1);
const wallZ = new THREE.BoxGeometry(0.1, 0.5, GRID);
for (const [geo, x, z] of [[wallX, 0, -HALF], [wallX, 0, HALF], [wallZ, -HALF, 0], [wallZ, HALF, 0]]) {
  const wall = new THREE.Mesh(geo, wallMat);
  wall.position.set(x, 0.25, z);
  scene.add(wall);
}

// ---------------------------------------------------------------- snake + food meshes
// One geometry and two materials for every segment: the GPU sees the same buffers again and again.
const segmentGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const headMat = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0.4 });
const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.3 });

const foodMat = new THREE.MeshStandardMaterial({ roughness: 0.2, emissiveIntensity: 0.5 });
const food = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 12), foodMat);
scene.add(food);

// Mesh pool: segments are hidden and reused instead of created/destroyed, so a long run allocates nothing.
const pool = [];
function takeMesh() {
  let mesh = pool.pop();
  if (!mesh) {
    mesh = new THREE.Mesh(segmentGeo, bodyMat);
    scene.add(mesh);
  }
  mesh.visible = true;
  mesh.scale.setScalar(1);
  return mesh;
}
function releaseMesh(mesh) {
  mesh.visible = false;
  pool.push(mesh);
}

/** Grid cell → world position (cell centres, board centred on the origin). */
const cellToWorld = (gx, gz) => ({ x: gx - HALF + 0.5, z: gz - HALF + 0.5 });

// ---------------------------------------------------------------- state
/** @type {{ x: number, z: number, mesh: THREE.Mesh, tx: number, tz: number }[]} head first */
let snake = [];
let dir = { x: 1, z: 0 };
/** Up to 2 buffered turns, so a quick "up then left" inside one tick is not lost. */
let queue = [];
const foodCell = { x: 0, z: 0 };
let score = 0;
let best = readBest();
let tickMs = TICK_MS;
let state = 'start'; // start | playing | paused | over
let lastTick = 0;

function readBest() {
  try {
    return Number(localStorage.getItem(BEST_KEY)) || 0;
  } catch {
    return 0; // private mode / storage blocked
  }
}
function writeBest(v) {
  try {
    localStorage.setItem(BEST_KEY, String(v));
  } catch {
    /* ignore */
  }
}

function reset() {
  snake.forEach((s) => releaseMesh(s.mesh));
  snake = [];
  const z = HALF;
  for (let i = START_LENGTH - 1; i >= 0; i--) {
    const x = HALF - START_LENGTH + i;
    const w = cellToWorld(x, z);
    const mesh = takeMesh();
    mesh.material = i === START_LENGTH - 1 ? headMat : bodyMat;
    mesh.position.set(w.x, Y, w.z);
    snake.push({ x, z, mesh, tx: w.x, tz: w.z });
  }
  dir = { x: 1, z: 0 };
  queue = [];
  score = 0;
  tickMs = TICK_MS;
  ui.score.textContent = '0';
  ui.best.textContent = String(best);
  placeFood();
}

/** Picks a random free cell. Returns false when the board is full (the player won). */
function placeFood() {
  const taken = new Set(snake.map((s) => s.z * GRID + s.x));
  const free = [];
  for (let i = 0; i < GRID * GRID; i++) if (!taken.has(i)) free.push(i);
  if (free.length === 0) return false;
  const cell = free[Math.floor(Math.random() * free.length)];
  foodCell.x = cell % GRID;
  foodCell.z = Math.floor(cell / GRID);
  const w = cellToWorld(foodCell.x, foodCell.z);
  food.position.set(w.x, Y, w.z);
  return true;
}

/** Queues a turn. Reversing into yourself is ignored, checked against the last queued direction. */
function turn(x, z) {
  const last = queue.at(-1) ?? dir;
  if ((last.x === -x && last.z === -z) || (last.x === x && last.z === z)) return;
  if (queue.length < 2) queue.push({ x, z });
}

// ---------------------------------------------------------------- logic tick
function step() {
  if (queue.length) dir = queue.shift();
  const head = snake[0];
  const nx = head.x + dir.x;
  const nz = head.z + dir.z;

  if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) return gameOver();
  const ate = nx === foodCell.x && nz === foodCell.z;
  // The tail moves away this tick unless we eat, so moving into the current tail cell is allowed.
  const body = ate ? snake : snake.slice(0, -1);
  if (body.some((s) => s.x === nx && s.z === nz)) return gameOver();

  // Only ONE mesh moves per tick: a new head that starts where the old head is and slides one cell.
  // The old head just changes material; body meshes never move. That is the whole trick.
  head.mesh.material = bodyMat;
  const mesh = takeMesh();
  mesh.material = headMat;
  mesh.position.set(head.mesh.position.x, Y, head.mesh.position.z);
  const w = cellToWorld(nx, nz);
  snake.unshift({ x: nx, z: nz, mesh, tx: w.x, tz: w.z });

  if (ate) {
    score += SCORE_PER_FOOD;
    ui.score.textContent = String(score);
    if (score > best) {
      best = score;
      ui.best.textContent = String(best);
      writeBest(best);
    }
    tickMs = Math.max(MIN_TICK_MS, tickMs - SPEEDUP_PER_FOOD);
    if (!placeFood()) return gameOver(true);
  } else {
    releaseMesh(snake.pop().mesh);
  }
}

// ---------------------------------------------------------------- game states
function startRun() {
  reset();
  show(ui.start, false);
  show(ui.over, false);
  show(ui.pause, false);
  state = 'playing';
  lastTick = performance.now();
}

function gameOver(won = false) {
  state = 'over';
  ui.final.textContent = String(score);
  ui.bestLabel.textContent = won ? `You filled the board! Best: ${best}` : `Best: ${best}`;
  show(ui.over, true);
}

function togglePause() {
  if (state === 'playing') state = 'paused';
  else if (state === 'paused') {
    state = 'playing';
    lastTick = performance.now(); // don't fire a burst of ticks after a long pause
  }
  show(ui.pause, state === 'paused');
}

// ---------------------------------------------------------------- theme
let dark = true;
function applyTheme() {
  const t = dark ? THEMES.dark : THEMES.light;
  document.documentElement.classList.toggle('light', !dark);
  ui.theme.textContent = dark ? '🌙' : '☀️';
  scene.background = new THREE.Color(t.background);
  scene.fog = new THREE.Fog(t.background, 15, 35);
  groundMat.color.set(t.ground);
  grid.material.color.set(t.grid);
  wallMat.color.set(t.wall);
  headMat.color.set(t.head);
  headMat.emissive.set(t.head);
  headMat.emissiveIntensity = t.headGlow;
  bodyMat.color.set(t.body);
  bodyMat.emissive.set(t.body);
  bodyMat.emissiveIntensity = t.bodyGlow;
  foodMat.color.set(t.food);
  foodMat.emissive.set(t.food);
  ambient.intensity = t.ambient;
  sun.intensity = t.sun;
}
ui.theme.addEventListener('click', () => {
  dark = !dark;
  applyTheme();
});
applyTheme();

// ---------------------------------------------------------------- input
setupInput({
  canvas,
  dpad: $('dpad'),
  onDirection: (x, z) => state === 'playing' && turn(x, z),
  onAction: (a) => {
    if (a === 'pause' || (a === 'tap' && state === 'paused')) togglePause();
    else if (a === 'restart' && state === 'over') startRun();
  },
});
$('startBtn').addEventListener('click', startRun);
$('restartBtn').addEventListener('click', startRun);
ui.pause.addEventListener('click', togglePause);

// ---------------------------------------------------------------- resize
let resizeTimer;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }, 100);
});

// ---------------------------------------------------------------- frame loop
const clock = new THREE.Clock();
// Reused every frame (no allocations in the loop).
const camGoal = new THREE.Vector3();
const lookGoal = new THREE.Vector3();
const look = new THREE.Vector3(0, 0, 0);

/** Exponential smoothing factor: the same feel at 30, 60 or 144 fps. */
const smooth = (speed, dt) => 1 - Math.exp(-speed * dt);

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1); // clamp after a tab switch
  const t = clock.elapsedTime;

  if (state === 'playing') {
    const now = performance.now();
    if (now - lastTick >= tickMs) {
      lastTick = now;
      step();
    }
  }

  const k = smooth(LERP_SPEED, dt);
  for (let i = 0; i < snake.length; i++) {
    const s = snake[i];
    s.mesh.position.x += (s.tx - s.mesh.position.x) * k;
    s.mesh.position.z += (s.tz - s.mesh.position.z) * k;
    // Body tapers toward the tail; the head pulses.
    s.mesh.scale.setScalar(i === 0
      ? (state === 'playing' ? 1 + Math.sin(t * 6) * 0.05 : 1)
      : 0.95 - (i / snake.length) * 0.15);
  }

  food.position.y = Y + Math.sin(t * 3) * 0.1;
  food.rotation.y = t * 2;

  // Camera drifts a little toward the head: enough to feel alive, never enough to lose the board.
  const head = snake[0]?.mesh.position;
  if (head && state === 'playing') {
    camGoal.set(head.x * 0.15, 20, 18 + head.z * 0.1);
    lookGoal.set(head.x * 0.2, 0, head.z * 0.2);
  } else {
    camGoal.set(0, 20, 18);
    lookGoal.set(0, 0, 0);
  }
  const c = smooth(CAM_LERP, dt);
  camera.position.lerp(camGoal, c);
  look.lerp(lookGoal, c);
  camera.lookAt(look);

  renderer.render(scene, camera);
});

reset();
