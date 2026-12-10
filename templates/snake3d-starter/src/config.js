// Everything you would want to tweak first lives here.

/** Board size in cells (GRID x GRID). */
export const GRID = 20;

/** Milliseconds between logic steps. Lower = faster snake. */
export const TICK_MS = 150;
/** Each food makes the game this much faster (ms), down to MIN_TICK_MS. Set to 0 to keep the speed fixed. */
export const SPEEDUP_PER_FOOD = 2;
export const MIN_TICK_MS = 70;

export const SCORE_PER_FOOD = 10;
export const START_LENGTH = 3;

/** How fast meshes slide toward their cell (higher = snappier). Frame-rate independent. */
export const LERP_SPEED = 14;
/** How fast the camera follows the head. */
export const CAM_LERP = 4;

/** localStorage key of the best score. Change it per game so two games don't share a best. */
export const BEST_KEY = 'snake3d_starter_best';

/** Scene colours per theme. UI colours are in style.css. */
export const THEMES = {
  dark: {
    background: 0x0e0818,
    ground: 0x1a1028,
    grid: 0x443355,
    wall: 0xff6ec7,
    head: 0xff6ec7,
    body: 0xc850a0,
    food: 0xa855f7,
    headGlow: 0.6,
    bodyGlow: 0.35,
    ambient: 0.7,
    sun: 0.9,
  },
  light: {
    background: 0xf0e8f5,
    ground: 0xe8ddf0,
    grid: 0xc8b8d8,
    wall: 0x9333ea,
    head: 0x9333ea,
    body: 0xb560e8,
    food: 0xec4899,
    headGlow: 0.3,
    bodyGlow: 0.2,
    ambient: 0.9,
    sun: 0.8,
  },
};
