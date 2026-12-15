// ============================================================
// Snake 3D — game.js
// Smooth interpolation + Three.js best practices
// ============================================================

import * as THREE from 'three';

// ---- Constants ----
const GRID = 20;
const HALF = GRID / 2;
const TICK_MS = 150;        // ms between logic steps
const SCORE_PER_FOOD = 10;
const LERP_SPEED = 14;      // interpolation speed (higher = snappier)
const CAM_LERP = 4;         // camera smoothing speed
const CAM_ELEV = THREE.MathUtils.degToRad(62); // camera angle above the board (90 = straight down)

// ---- Mobile detection ----
const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || ('ontouchstart' in window);

// ---- DOM refs ----
const canvas = document.getElementById('gameCanvas');
const scoreEl = document.getElementById('scoreValue');
const bestEl = document.getElementById('bestValue');
const startOverlay = document.getElementById('startOverlay');
const startBtn = document.getElementById('startBtn');
const gameOverOverlay = document.getElementById('gameOverOverlay');
const finalScoreEl = document.getElementById('finalScore');
const bestLabelEl = document.getElementById('bestScoreLabel');
const restartBtn = document.getElementById('restartBtn');
const reviveBtn = document.getElementById('reviveBtn');

// Ads / portals (goriant-portal.js). On goriant.com with ads off every call is a no-op.
const portal = window.GoriantPortal;
portal?.init().then(() => portal.loadingDone());
let revivedThisRun = false;
let adBusy = false;
const pauseOverlay = document.getElementById('pauseOverlay');
const themeToggle = document.getElementById('themeToggle');
const dpad = document.getElementById('dpad');

// ---- Three.js Setup ----
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 120);

// ---- Reusable vectors (render-avoid-allocations) ----
const _targetPos = new THREE.Vector3();

// ---- Lighting ----
const ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
scene.add(ambientLight);

// Sky/ground light keeps the far side of the board as bright as the near side.
const hemiLight = new THREE.HemisphereLight(0xc9b6ff, 0x2a1840, 0.9);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(6, 18, 8);
dirLight.castShadow = false;
scene.add(dirLight);

// ---- Ground / Grid ----
const groundGeo = new THREE.PlaneGeometry(GRID + 1, GRID + 1);
const groundMat = new THREE.MeshStandardMaterial({ color: 0x241838, roughness: 0.85, metalness: 0.0 });
const ground = new THREE.Mesh(groundGeo, groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.set(0, -0.1, 0);
scene.add(ground);

// One grid per theme: GridHelper colours are per-vertex, so tinting material.color would darken them twice.
const gridDark = new THREE.GridHelper(GRID, GRID, 0x6a4a94, 0x6a4a94);
const gridLight = new THREE.GridHelper(GRID, GRID, 0xb9a4d6, 0xb9a4d6);
for (const g of [gridDark, gridLight]) {
  g.material.transparent = true;
  g.material.opacity = 0.75;
  scene.add(g);
}

// Border walls
const wallMat = new THREE.MeshStandardMaterial({ color: 0xff6ec7, emissive: 0xff6ec7, emissiveIntensity: 0.7, transparent: true, opacity: 0.55, roughness: 0.3 });
const wallGeo = new THREE.BoxGeometry(GRID + 0.16, 0.4, 0.16);
const wallGeoSide = new THREE.BoxGeometry(0.16, 0.4, GRID + 0.16);

[
  { geo: wallGeo, pos: [0, 0.2, -HALF] },
  { geo: wallGeo, pos: [0, 0.2, HALF] },
  { geo: wallGeoSide, pos: [-HALF, 0.2, 0] },
  { geo: wallGeoSide, pos: [HALF, 0.2, 0] },
].forEach(w => {
  const m = new THREE.Mesh(w.geo, wallMat);
  m.position.set(...w.pos);
  scene.add(m);
});

// ---- Snake geometry & material (reuse) ----
const snakeGeo = new THREE.BoxGeometry(0.85, 0.85, 0.85);
const snakeHeadMat = new THREE.MeshStandardMaterial({ color: 0xff6ec7, emissive: 0xff6ec7, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4 });
const snakeBodyMat = new THREE.MeshStandardMaterial({ color: 0xc850a0, emissive: 0xc850a0, emissiveIntensity: 0.35, roughness: 0.4, metalness: 0.3 });

// ---- Food ----
const foodGeo = new THREE.SphereGeometry(0.4, 8, 8);
const foodMat = new THREE.MeshStandardMaterial({ color: 0xc084fc, emissive: 0xa855f7, emissiveIntensity: 1.1, roughness: 0.2 });
const foodMesh = new THREE.Mesh(foodGeo, foodMat);
foodMesh.position.y = 0.45;
scene.add(foodMesh);
// A small glow on the grid around the food, so it is easy to spot.
const foodLight = new THREE.PointLight(0xc084fc, 6, 4.5, 1.6);
foodLight.position.y = 0.9;
foodMesh.add(foodLight);

// ---- Game State ----
// Each segment: { x, z, mesh, targetX, targetZ } — x/z are grid coords, target* are world coords
let snake = [];
let dir = { x: 1, z: 0 };
let nextDir = { x: 1, z: 0 };
let food = { x: 5, z: 0 };
let score = 0;
let bestScore = parseInt(localStorage.getItem('snake3d_best') || '0', 10);
let gameState = 'start'; // start | playing | paused | over
let lastTick = 0;
let snakePool = [];
let isDark = true;
let camDist = 30;   // set by fitCamera()
let camShiftZ = 0;  // set by fitCamera()

// ---- Helpers ----

function gridToWorld(gx, gz) {
  return { x: gx - HALF + 0.5, z: gz - HALF + 0.5 };
}

function getSegmentMesh(isHead) {
  let mesh;
  if (snakePool.length > 0) {
    mesh = snakePool.pop();
    mesh.visible = true;
  } else {
    mesh = new THREE.Mesh(snakeGeo, snakeBodyMat);
    scene.add(mesh);
  }
  mesh.material = isHead ? snakeHeadMat : snakeBodyMat;
  mesh.scale.setScalar(1);
  return mesh;
}

function returnSegmentMesh(mesh) {
  mesh.visible = false;
  snakePool.push(mesh);
}

function resetGame() {
  snake.forEach(s => returnSegmentMesh(s.mesh));
  snake = [];

  for (let i = 2; i >= 0; i--) {
    const mesh = getSegmentMesh(i === 2);
    const gx = HALF - 3 + i;
    const gz = HALF;
    const w = gridToWorld(gx, gz);
    mesh.position.set(w.x, 0.45, w.z);
    snake.push({ x: gx, z: gz, mesh, targetX: w.x, targetZ: w.z });
  }

  dir = { x: 1, z: 0 };
  nextDir = { x: 1, z: 0 };
  score = 0;
  scoreEl.textContent = '0';
  bestEl.textContent = bestScore.toString();
  lastTick = 0;
  placeFood();
}

function placeFood() {
  const occupied = new Set(snake.map(s => `${s.x},${s.z}`));
  let attempts = 0;
  do {
    food.x = Math.floor(Math.random() * GRID);
    food.z = Math.floor(Math.random() * GRID);
    attempts++;
  } while (occupied.has(`${food.x},${food.z}`) && attempts < 400);

  const w = gridToWorld(food.x, food.z);
  foodMesh.position.x = w.x;
  foodMesh.position.z = w.z;
}

/** Logic step — updates grid positions and target world coords */
function step() {
  dir = { ...nextDir };

  const head = snake[0];
  const nx = head.x + dir.x;
  const nz = head.z + dir.z;

  // Wall collision
  if (nx < 0 || nx >= GRID || nz < 0 || nz >= GRID) { gameOver(); return; }

  // Self collision
  for (let i = 0; i < snake.length; i++) {
    if (snake[i].x === nx && snake[i].z === nz) { gameOver(); return; }
  }

  const ate = (nx === food.x && nz === food.z);
  const w = gridToWorld(nx, nz);

  // New head — start at previous head position for smooth lerp
  const newMesh = getSegmentMesh(true);
  const prevW = gridToWorld(head.x, head.z);
  newMesh.position.set(prevW.x, 0.45, prevW.z);  // start from previous head pos

  // Previous head becomes body
  if (snake.length > 0) snake[0].mesh.material = snakeBodyMat;

  snake.unshift({ x: nx, z: nz, mesh: newMesh, targetX: w.x, targetZ: w.z });

  if (ate) {
    score += SCORE_PER_FOOD;
    scoreEl.textContent = score.toString();
    if (score > bestScore) {
      bestScore = score;
      bestEl.textContent = bestScore.toString();
      localStorage.setItem('snake3d_best', bestScore.toString());
      window.GoriantCloud?.save('Snake3D', { best: bestScore }).catch(() => {});
    }
    placeFood();
  } else {
    const tail = snake.pop();
    returnSegmentMesh(tail.mesh);
  }
}

function gameOver() {
  gameState = 'over';
  portal?.gameplayStop();
  // Every finished run counts for this month's season board; the server keeps the all-time best too.
  if (score > 0) window.GoriantCloud?.submitScore('Snake3D', score).catch(() => {});
  finalScoreEl.textContent = score.toString();
  bestLabelEl.textContent = `Best: ${bestScore}`;
  // One optional rewarded "continue" per run, only when an ad can be shown.
  reviveBtn.hidden = !(portal?.hasRewarded && !revivedThisRun && score > 0);
  reviveBtn.disabled = false;
  gameOverOverlay.style.display = 'flex';
}

function beginRun() {
  startOverlay.style.display = 'none';
  gameOverOverlay.style.display = 'none';
  pauseOverlay.style.display = 'none';
  gameState = 'playing';
  portal?.gameplayStart();
}

async function startGame() {
  if (adBusy) return;
  // Game over → new run is a natural break: portals may show an ad here (never mid-run).
  if (gameState === 'over' && portal) {
    adBusy = true;
    await portal.midgameAd();
    adBusy = false;
  }
  resetGame();
  revivedThisRun = false;
  beginRun();
}

async function revive() {
  if (adBusy || revivedThisRun || gameState !== 'over') return;
  adBusy = true;
  reviveBtn.disabled = true;
  const rewarded = await portal.rewardedAd();
  adBusy = false;
  if (!rewarded) return; // skipped or no ad: button stays greyed out
  revivedThisRun = true;
  const kept = score;
  resetGame(); // fresh snake in the middle, same score
  score = kept;
  scoreEl.textContent = score.toString();
  beginRun();
}

function togglePause() {
  if (gameState === 'playing') {
    gameState = 'paused';
    pauseOverlay.style.display = 'flex';
    portal?.gameplayStop();
  } else if (gameState === 'paused') {
    gameState = 'playing';
    pauseOverlay.style.display = 'none';
    portal?.gameplayStart();
  }
}

// ---- Theme ----
function setTheme(dark) {
  isDark = dark;
  const root = document.documentElement;
  if (dark) {
    root.classList.add('dark');
    root.classList.remove('light');
    themeToggle.textContent = '🌙';
    scene.background = new THREE.Color(0x0e0818);
    groundMat.color.set(0x241838);
    gridDark.visible = true;
    gridLight.visible = false;
    wallMat.color.set(0xff6ec7);
    wallMat.emissive.set(0xff6ec7);
    snakeHeadMat.color.set(0xff6ec7);
    snakeHeadMat.emissive.set(0xff6ec7);
    snakeHeadMat.emissiveIntensity = 0.6;
    snakeBodyMat.color.set(0xc850a0);
    snakeBodyMat.emissive.set(0xc850a0);
    snakeBodyMat.emissiveIntensity = 0.35;
    ambientLight.intensity = 0.45;
    hemiLight.intensity = 0.9;
    dirLight.intensity = 1.0;
    hemiLight.groundColor.set(0x2a1840);
    foodLight.intensity = 6;
  } else {
    root.classList.remove('dark');
    root.classList.add('light');
    themeToggle.textContent = '☀️';
    scene.background = new THREE.Color(0xf0e8f5);
    groundMat.color.set(0xf7f2fc);
    gridDark.visible = false;
    gridLight.visible = true;
    wallMat.color.set(0x9333ea);
    wallMat.emissive.set(0x9333ea);
    snakeHeadMat.color.set(0x9333ea);
    snakeHeadMat.emissive.set(0x9333ea);
    snakeHeadMat.emissiveIntensity = 0.3;
    snakeBodyMat.color.set(0xb560e8);
    snakeBodyMat.emissive.set(0xb560e8);
    snakeBodyMat.emissiveIntensity = 0.2;
    ambientLight.intensity = 0.9;
    hemiLight.intensity = 0.7;
    hemiLight.groundColor.set(0xe6dcf2);
    dirLight.intensity = 0.8;
    foodLight.intensity = 2;
  }
  updateFog();
}

// Fog only past the board: it fades the background, never the play area.
function updateFog() {
  if (!scene.background) return;
  scene.fog = new THREE.Fog(scene.background.getHex(), camDist + HALF + 2, camDist + HALF + 30);
}

setTheme(true);
themeToggle.addEventListener('click', () => setTheme(!isDark));

// ---- Controls ----
function setDir(x, z) {
  if (dir.x === -x && dir.z === -z) return;
  if (nextDir.x === x && nextDir.z === z) return;
  nextDir = { x, z };
}

document.addEventListener('keydown', (e) => {
  switch (e.code) {
    case 'ArrowUp': case 'KeyW': setDir(0, -1); e.preventDefault(); break;
    case 'ArrowDown': case 'KeyS': setDir(0, 1); e.preventDefault(); break;
    case 'ArrowLeft': case 'KeyA': setDir(-1, 0); e.preventDefault(); break;
    case 'ArrowRight': case 'KeyD': setDir(1, 0); e.preventDefault(); break;
    case 'Space':
      e.preventDefault();
      if (gameState === 'playing' || gameState === 'paused') togglePause();
      break;
    case 'KeyR':
      if (gameState === 'over') startGame();
      break;
  }
});

// Mobile D-Pad
if (isMobile) dpad.classList.remove('hidden');

dpad.querySelectorAll('.dpad-btn').forEach(btn => {
  const handler = (e) => {
    e.preventDefault();
    const d = btn.dataset.dir;
    if (d === 'up') setDir(0, -1);
    if (d === 'down') setDir(0, 1);
    if (d === 'left') setDir(-1, 0);
    if (d === 'right') setDir(1, 0);
  };
  btn.addEventListener('touchstart', handler, { passive: false });
  btn.addEventListener('mousedown', handler);
});

// Swipe
let touchStartX = 0, touchStartY = 0;
canvas.addEventListener('touchstart', (e) => {
  if (gameState === 'paused') { togglePause(); return; }
  touchStartX = e.touches[0].clientX;
  touchStartY = e.touches[0].clientY;
}, { passive: true });

canvas.addEventListener('touchend', (e) => {
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 30) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    setDir(dx > 0 ? 1 : -1, 0);
  } else {
    setDir(0, dy > 0 ? 1 : -1);
  }
}, { passive: true });

// Buttons
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);
reviveBtn.addEventListener('click', revive);
pauseOverlay.addEventListener('click', () => { if (gameState === 'paused') togglePause(); });

// ---- Camera ----
// The camera sits at CAM_ELEV above the board, far enough that the whole board (plus the walls) fits
// the screen in both directions: wide screens are limited by height, phones by width.
const camLookAt = new THREE.Vector3();
const camLook = new THREE.Vector3();
const camTarget = new THREE.Vector3();

function fitCamera() {
  const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  const r = HALF + 0.8;
  // Seen from CAM_ELEV the board's depth shrinks to sin(elev); the near edge is closer, so it needs a bit more.
  const byHeight = (r * Math.sin(CAM_ELEV) * 1.1) / Math.tan(vHalf) + r * Math.cos(CAM_ELEV);
  const byWidth = (r * 1.04) / Math.tan(hHalf) + r * Math.cos(CAM_ELEV);
  camDist = Math.max(byHeight, byWidth);
  // On phones the D-pad covers the bottom of the screen: aim lower so the board sits above it.
  camShiftZ = !dpad.classList.contains('hidden') && camera.aspect < 1 ? r * 0.55 : 0;
  updateFog();
}

function cameraFor(x, z, out) {
  return out.set(x, camDist * Math.sin(CAM_ELEV), z + camShiftZ + camDist * Math.cos(CAM_ELEV));
}

fitCamera();
camLook.set(0, 0, camShiftZ);
cameraFor(0, 0, camera.position);
camera.lookAt(camLook);

// ---- Resize ----
let resizeTimeout;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimeout);
  resizeTimeout = setTimeout(() => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    fitCamera();
    renderer.setSize(window.innerWidth, window.innerHeight);
  }, 100);
});

// ---- Animation Loop — smooth interpolation ----
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  const elapsed = clock.getElapsedTime();

  // Smooth lerp factor (frame-rate independent)
  const lerpFactor = 1 - Math.exp(-LERP_SPEED * dt);

  // --- Smooth snake segment interpolation ---
  for (let i = 0; i < snake.length; i++) {
    const seg = snake[i];
    const mesh = seg.mesh;

    // Lerp X and Z toward target
    mesh.position.x += (seg.targetX - mesh.position.x) * lerpFactor;
    mesh.position.z += (seg.targetZ - mesh.position.z) * lerpFactor;

    // Body segments get progressively smaller toward the tail
    if (i > 0) {
      const tailScale = 0.95 - (i / snake.length) * 0.15;
      mesh.scale.setScalar(tailScale);
    }
  }

  // Head pulse
  if (snake.length > 0 && gameState === 'playing') {
    const pulse = 1 + Math.sin(elapsed * 6) * 0.05;
    snake[0].mesh.scale.setScalar(pulse);
  }

  // Food bobbing
  foodMesh.position.y = 0.45 + Math.sin(elapsed * 3) * 0.1;
  foodMesh.rotation.y = elapsed * 2;

  // Smooth camera: drifts a little toward the snake head (±0.8 units), never far enough to hide an edge
  if (snake.length > 0 && gameState === 'playing') {
    const headWorld = snake[0].mesh.position;
    camLookAt.set(headWorld.x * 0.08, 0, camShiftZ + headWorld.z * 0.08);
  } else {
    camLookAt.set(0, 0, camShiftZ);
  }
  const camLerp = 1 - Math.exp(-CAM_LERP * dt);
  camLook.lerp(camLookAt, camLerp);
  cameraFor(camLook.x, camLook.z - camShiftZ, camTarget);
  camera.position.lerp(camTarget, camLerp);
  camera.lookAt(camLook);

  // Game tick
  if (gameState === 'playing') {
    const now = performance.now();
    if (now - lastTick > TICK_MS) {
      step();
      lastTick = now;
    }
  }

  renderer.render(scene, camera);
});

// ---- Init ----
bestEl.textContent = bestScore.toString();

// Cloud save: when signed in on goriant.com, keep the higher of local vs cloud best score.
window.GoriantCloud?.load('Snake3D').then((cloud) => {
  const cloudBest = Number(cloud?.best) || 0;
  if (cloudBest > bestScore) {
    bestScore = cloudBest;
    bestEl.textContent = bestScore.toString();
    localStorage.setItem('snake3d_best', bestScore.toString());
  } else if (bestScore > cloudBest) {
    window.GoriantCloud.save('Snake3D', { best: bestScore }).catch(() => {});
  }
  if (bestScore > 0) window.GoriantCloud.submitScore('Snake3D', bestScore, { sync: true }).catch(() => {});
}).catch(() => {});
