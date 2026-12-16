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
// Pixel G with a 3D extrusion, bevelled face, dark outline and orange glow (same look as the avatar)
const gSvg = (C) => {
  const on = (x, y) => G[y]?.[x] === '#';
  const cells = []; G.forEach((r, y) => [...r].forEach((c, x) => c === '#' && cells.push([x, y])));
  const pad = C * 1.6, w = 14 * C + pad * 2, h = 14 * C + pad * 2, ox = pad, oy = pad;
  const rects = (dx, dy, fill) => cells.map(([x, y]) => `<rect x="${ox + x * C + dx}" y="${oy + y * C + dy}" width="${C + 0.6}" height="${C + 0.6}" fill="${fill}"/>`).join('');
  const DEPTH = 9, STEP = C * 0.08;
  let ext = ''; for (let k = DEPTH; k >= 1; k--) ext += rects(k * STEP, k * STEP, k > DEPTH - 2 ? '#3a1405' : '#8a3a08');
  const hl = C * 0.2; let bevel = '';
  cells.forEach(([x, y]) => {
    const X = ox + x * C, Y = oy + y * C;
    if (!on(x, y - 1)) bevel += `<rect x="${X}" y="${Y}" width="${C + 0.6}" height="${hl}" fill="#fff4c2" opacity=".85"/>`;
    if (!on(x - 1, y)) bevel += `<rect x="${X}" y="${Y}" width="${hl}" height="${C + 0.6}" fill="#ffe08a" opacity=".7"/>`;
    if (!on(x, y + 1)) bevel += `<rect x="${X}" y="${Y + C - hl}" width="${C + 0.6}" height="${hl}" fill="#b4470a" opacity=".75"/>`;
    if (!on(x + 1, y)) bevel += `<rect x="${X + C - hl}" y="${Y}" width="${hl}" height="${C + 0.6}" fill="#c24f0b" opacity=".6"/>`;
  });
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="overflow:visible"><defs>
  <linearGradient id="face" gradientUnits="userSpaceOnUse" x1="0" y1="${oy}" x2="0" y2="${oy + 14 * C}"><stop offset="0" stop-color="#ffd84d"/><stop offset=".45" stop-color="#ffa424"/><stop offset="1" stop-color="#f2650c"/></linearGradient>
  <filter id="outline" x="-30%" y="-30%" width="160%" height="160%">
    <feMorphology in="SourceAlpha" operator="dilate" radius="${C * 0.3}" result="d"/>
    <feFlood flood-color="#120a24"/><feComposite in2="d" operator="in" result="o"/>
    <feMorphology in="SourceAlpha" operator="dilate" radius="${C * 0.53}" result="d2"/>
    <feGaussianBlur in="d2" stdDeviation="${C * 0.87}" result="b"/>
    <feFlood flood-color="#ff8a1c" flood-opacity=".7"/><feComposite in2="b" operator="in" result="glow"/>
    <feMerge><feMergeNode in="glow"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter></defs><g filter="url(#outline)">${ext}${rects(0, 0, 'url(#face)')}${bevel}</g></svg>`;
};
// Deterministic scattered pixels for decoration
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const pixels = (n, W, H, avoid) => {
  let s = '';
  for (let i = 0; i < n; i++) {
    const x = rnd() * W, y = rnd() * H;
    if (avoid && x > avoid[0] && x < avoid[2] && y > avoid[1] && y < avoid[3]) continue;
    const sz = [8, 12, 16, 24][Math.floor(rnd() * 4)];
    const col = ['#f28c1c', '#fbbf24', '#3b82f6', '#22d3ee', '#a855f7'][Math.floor(rnd() * 5)];
    const op = (0.25 + rnd() * 0.6).toFixed(2);
    s += `<div style="position:absolute;left:${x | 0}px;top:${y | 0}px;width:${sz}px;height:${sz}px;background:${col};opacity:${op};box-shadow:0 0 ${sz}px ${col}"></div>`;
  }
  return s;
};
const head = `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500;600;800;900&display=block" rel="stylesheet">
<style>*{margin:0;box-sizing:border-box}body{overflow:hidden;font-family:Poppins,sans-serif;color:#fff;position:relative}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(148,163,184,.07) 2px,transparent 2px),linear-gradient(90deg,rgba(148,163,184,.07) 2px,transparent 2px)}
</style></head><body>`;

// --- Banner 2560x1440. Safe area for every device: 1546x423 centred (x 507-2053, y 508-931).
const BW = 2560, BH = 1440;
const banner = head.replace('<body>', `<body style="width:${BW}px;height:${BH}px;background:radial-gradient(ellipse at 30% 50%,#1e3a8a 0%,transparent 45%),radial-gradient(ellipse at 75% 55%,rgba(234,115,12,.35) 0%,transparent 40%),linear-gradient(180deg,#0b1120,#111827 50%,#0b1120)">`) + `
<div class="grid" style="background-size:64px 64px;mask-image:radial-gradient(ellipse at center,#000 30%,transparent 80%)"></div>
<div style="position:absolute;left:0;right:0;bottom:0;height:520px;background-image:linear-gradient(rgba(242,140,28,.35) 2px,transparent 2px),linear-gradient(90deg,rgba(242,140,28,.35) 2px,transparent 2px);background-size:120px 60px;transform:perspective(500px) rotateX(62deg);transform-origin:bottom;mask-image:linear-gradient(0deg,#000,transparent 85%)"></div>
${pixels(150, BW, BH, [470, 470, 2090, 970])}
<div style="position:absolute;left:560px;top:528px;width:1440px;height:383px;display:flex;align-items:center;gap:72px">
  <div style="flex:none;width:340px;height:340px;border-radius:44px;background:radial-gradient(circle at 50% 42%,#2b2560,#151236 60%,#0b0920);box-shadow:0 0 0 3px rgba(242,140,28,.55),0 30px 80px rgba(0,0,0,.6),0 0 110px rgba(242,140,28,.3);display:flex;align-items:center;justify-content:center;overflow:visible">${gSvg(16)}</div>
  <div>
    <div style="font-weight:600;font-size:30px;letter-spacing:12px;color:#60a5fa">INDIE GAME STUDIO</div>
    <div style="font-weight:900;font-size:124px;line-height:.98;letter-spacing:3px;margin-top:4px">GORIANT<br><span style="background:linear-gradient(90deg,#fde047,#f59e0b,#ea580c);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 0 24px rgba(245,158,11,.45))">GAMING</span></div>
    <div style="font-weight:500;font-size:32px;color:#cbd5e1;margin-top:18px">Free browser games &nbsp;·&nbsp; Co-op &nbsp;·&nbsp; Devlogs &nbsp;&nbsp;<span style="color:#fbbf24;font-weight:600">▶ goriant.com</span></div>
  </div>
</div>
</body></html>`;
writeFileSync('banner.html', banner);

// --- Avatar 800x800 (shown as a circle)
const AW = 800;
const avatar = head.replace('<body>', `<body style="width:${AW}px;height:${AW}px;background:radial-gradient(circle at 50% 45%,#24324f 0%,#131c2e 55%,#0b1120 100%)">`) + `
<div class="grid" style="background-size:40px 40px;mask-image:radial-gradient(circle,#000 20%,transparent 70%)"></div>
<div style="position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 0 18px rgba(242,140,28,.0)"></div>
<div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)">${gSvg(31)}</div>
</body></html>`;

