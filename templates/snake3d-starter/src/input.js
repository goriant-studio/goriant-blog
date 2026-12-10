// Keyboard, swipe and on-screen D-pad. All three end in the same two callbacks,
// so the game never cares where a direction came from.

const KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const DPAD = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Swipes shorter than this (px) are taps. */
const SWIPE_MIN = 30;

export const isTouchDevice = () =>
  'ontouchstart' in window || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

/**
 * @param {object} o
 * @param {HTMLCanvasElement} o.canvas
 * @param {HTMLElement} o.dpad
 * @param {(x: number, z: number) => void} o.onDirection
 * @param {(action: 'pause' | 'restart' | 'tap') => void} o.onAction
 */
export function setupInput({ canvas, dpad, onDirection, onAction }) {
  document.addEventListener('keydown', (e) => {
    const d = KEYS[e.code];
    if (d) {
      e.preventDefault();
      onDirection(d[0], d[1]);
    } else if (e.code === 'Space') {
      e.preventDefault();
      onAction('pause');
    } else if (e.code === 'KeyR') {
      onAction('restart');
    }
  });

  if (isTouchDevice()) dpad.classList.add('show');
  dpad.querySelectorAll('button').forEach((btn) => {
    const press = (e) => {
      e.preventDefault();
      const d = DPAD[btn.dataset.dir];
      onDirection(d[0], d[1]);
    };
    btn.addEventListener('touchstart', press, { passive: false });
    btn.addEventListener('mousedown', press);
  });

  let sx = 0;
  let sy = 0;
  canvas.addEventListener('touchstart', (e) => {
    sx = e.touches[0].clientX;
    sy = e.touches[0].clientY;
  }, { passive: true });
  canvas.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    const dx = t.clientX - sx;
    const dy = t.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) {
      onAction('tap');
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) onDirection(dx > 0 ? 1 : -1, 0);
    else onDirection(0, dy > 0 ? 1 : -1);
  }, { passive: true });
}
