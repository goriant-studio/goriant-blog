import { writeFileSync } from 'node:fs';
const G = [
  '..##########..',
  '.############.',
  '#############.',
  '#####.........',
  '####..........',
  '####..........',
  '####...######.',
  '####....#####.',
  '####.....####.',
  '#####....####.',
  '#####....####.',
  '.############.',
  '..###########.',
  '...#########..'
];
const on = (x, y) => G[y]?.[x] === '#';
const S = 800, C = 30; // canvas, cell
const gw = 14 * C, gh = 14 * C;
const ox = (S - gw) / 2 - 10, oy = (S - gh) / 2 - 14;
const cells = []; G.forEach((r, y) => [...r].forEach((c, x) => c === '#' && cells.push([x, y])));
const rects = (dx, dy, fill, extra = '') => cells.map(([x, y]) => `<rect x="${ox + x * C + dx}" y="${oy + y * C + dy}" width="${C + 0.6}" height="${C + 0.6}" fill="${fill}" ${extra}/>`).join('');
// 3D extrusion towards bottom-right
const DEPTH = 9, STEP = 2.4;
let ext = '';
for (let k = DEPTH; k >= 1; k--) ext += rects(k * STEP, k * STEP, k > DEPTH - 2 ? '#3a1405' : '#8a3a08');
// Bevel highlights / shades on the face
let bevel = '';
const hl = C * 0.2;
cells.forEach(([x, y]) => {
  const X = ox + x * C, Y = oy + y * C;
  if (!on(x, y - 1)) bevel += `<rect x="${X}" y="${Y}" width="${C + 0.6}" height="${hl}" fill="#fff4c2" opacity=".85"/>`;
  if (!on(x - 1, y)) bevel += `<rect x="${X}" y="${Y}" width="${hl}" height="${C + 0.6}" fill="#ffe08a" opacity=".7"/>`;
  if (!on(x, y + 1)) bevel += `<rect x="${X}" y="${Y + C - hl}" width="${C + 0.6}" height="${hl}" fill="#b4470a" opacity=".75"/>`;
  if (!on(x + 1, y)) bevel += `<rect x="${X + C - hl}" y="${Y}" width="${hl}" height="${C + 0.6}" fill="#c24f0b" opacity=".6"/>`;
});
// pixel sparkles (plus shapes)
const spark = (x, y, s, col, op = 1) => `<g fill="${col}" opacity="${op}" filter="url(#soft)"><rect x="${x - s / 2}" y="${y - s * 1.5}" width="${s}" height="${s * 3}"/><rect x="${x - s * 1.5}" y="${y - s / 2}" width="${s * 3}" height="${s}"/></g>`;
// dotted pixel ring
let ring = '';
const R = 352;
for (let i = 0; i < 72; i++) {
  const a = (i / 72) * Math.PI * 2, x = S / 2 + Math.cos(a) * R, y = S / 2 + Math.sin(a) * R;
  const col = i % 3 === 0 ? '#ffb020' : '#ff7a18';
  ring += `<rect x="${x - 5}" y="${y - 5}" width="10" height="10" fill="${col}" opacity="${0.35 + 0.65 * Math.abs(Math.sin(a * 1.5 + 0.6))}" transform="rotate(${(a * 180) / Math.PI} ${x} ${y})"/>`;
}
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
<defs>
  <radialGradient id="bg" cx="50%" cy="42%" r="65%"><stop offset="0" stop-color="#2b2560"/><stop offset=".55" stop-color="#151236"/><stop offset="1" stop-color="#08061a"/></radialGradient>
  <radialGradient id="warm" cx="50%" cy="100%" r="60%"><stop offset="0" stop-color="#ff7a18" stop-opacity=".55"/><stop offset="1" stop-color="#ff7a18" stop-opacity="0"/></radialGradient>
  <radialGradient id="cool" cx="15%" cy="10%" r="55%"><stop offset="0" stop-color="#3b82f6" stop-opacity=".45"/><stop offset="1" stop-color="#3b82f6" stop-opacity="0"/></radialGradient>
  <linearGradient id="face" gradientUnits="userSpaceOnUse" x1="0" y1="${oy}" x2="0" y2="${oy + gh}"><stop offset="0" stop-color="#ffd84d"/><stop offset=".45" stop-color="#ffa424"/><stop offset="1" stop-color="#f2650c"/></linearGradient>
  <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#8b9cff" stroke-opacity=".09" stroke-width="2"/></pattern>
  <radialGradient id="gridfade" cx="50%" cy="50%" r="50%"><stop offset=".2" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
  <mask id="gm"><rect width="${S}" height="${S}" fill="url(#gridfade)"/></mask>
  <filter id="outline" x="-20%" y="-20%" width="140%" height="140%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="9" result="d"/>
    <feFlood flood-color="#120a24"/><feComposite in2="d" operator="in" result="o"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="16" result="d2"/>
    <feGaussianBlur in="d2" stdDeviation="26" result="b"/>
    <feFlood flood-color="#ff8a1c" flood-opacity=".75"/><feComposite in2="b" operator="in" result="glow"/>
    <feMerge><feMergeNode in="glow"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="soft"><feGaussianBlur stdDeviation="1.2"/></filter>
  <filter id="ringglow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="${S}" height="${S}" fill="url(#bg)"/>
<rect width="${S}" height="${S}" fill="url(#cool)"/>
<rect width="${S}" height="${S}" fill="url(#warm)"/>
<rect width="${S}" height="${S}" fill="url(#grid)" mask="url(#gm)"/>
<g filter="url(#ringglow)">${ring}</g>
${spark(150, 190, 10, '#ffd84d')}${spark(655, 165, 8, '#67e8f9', .9)}${spark(670, 610, 11, '#ffd84d', .95)}${spark(128, 600, 7, '#a78bfa', .9)}${spark(600, 300, 5, '#fff', .8)}${spark(205, 470, 5, '#67e8f9', .7)}
<g filter="url(#outline)">${ext}${rects(0, 0, 'url(#face)')}${bevel}</g>
</svg>`;
writeFileSync('avatar2.svg', svg);
writeFileSync('avatar2.html', `<!DOCTYPE html><html><body style="margin:0;width:${S}px;height:${S}px;overflow:hidden">${svg}</body></html>`);
