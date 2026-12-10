// Tiny co-op demo on a 2D canvas. Replace this file with your game (Phaser, Pixi, three.js…):
// the only contract with the network is net.sendState() every frame and the events below.
import { Net } from './net.js';

const COLORS = ['#ff2a6d', '#00f3ff', '#b537f2', '#ffd166', '#06d6a0', '#f78c6b', '#8ecae6', '#ffffff'];
const SPEED = 220; // px/s
/** Remote players are drawn this far behind real time, sliding between the last two updates. */
const SMOOTH = 12;

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const $status = document.getElementById('status');
const $stats = document.getElementById('stats');

const net = new Net();
const me = { x: 400, y: 300, aim: 0, downed: false };
/** slot → { x, y, tx, ty, aim, color, id } (x/y drawn, tx/ty last received) */
const others = new Map();
const bullets = [];
let team = { score: 0, level: 1 };

// ---------------------------------------------------------------- network events
net.on('welcome', (m) => {
  $status.textContent = `room ${m.roomCode} · you are ${m.you.id}${m.you.isHost ? ' (host)' : ''}`;
  others.clear();
  for (const p of m.players) if (p.slot !== m.you.slot) others.set(p.slot, { ...p, tx: p.x, ty: p.y });
  team = { score: m.teamScore, level: m.teamLevel };
});
net.on('player_joined', ({ player: p }) => others.set(p.slot, { ...p, tx: p.x, ty: p.y }));
net.on('player_left', (m) => {
  others.delete(m.slot);
  if (m.newHostId && m.newHostId === net.me?.id) $status.textContent += ' · you are now host';
});
net.on('player_moved', (p) => {
  const o = others.get(p.slot) ?? { x: p.x, y: p.y };
  Object.assign(o, { tx: p.x, ty: p.y, aim: p.aim, color: p.color, downed: p.downed });
  others.set(p.slot, o);
});
net.on('shoot', (s) => bullets.push({ x: s.x, y: s.y, vx: Math.cos(s.aim) * 600, vy: Math.sin(s.aim) * 600, life: 1, slot: s.slot }));
net.on('score_sync', (s) => (team = { score: s.teamScore, level: s.teamLevel }));
net.on('disconnected', ({ reason }) => ($status.textContent = reason === 'room_full' ? 'room is full' : 'disconnected'));

document.getElementById('join').onclick = () => net.connect(document.getElementById('room').value || 'LOBBY');
net.connect('LOBBY');

// ---------------------------------------------------------------- input
const keys = new Set();
addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault();
    net.addScore(10);
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));

const toCanvas = (e) => {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
};
canvas.addEventListener('pointermove', (e) => {
  const p = toCanvas(e);
  me.aim = Math.atan2(p.y - me.y, p.x - me.x);
});
canvas.addEventListener('pointerdown', (e) => {
  const p = toCanvas(e);
  me.aim = Math.atan2(p.y - me.y, p.x - me.x);
  // Shooting is predicted locally (instant feedback), then told to the others.
  bullets.push({ x: me.x, y: me.y, vx: Math.cos(me.aim) * 600, vy: Math.sin(me.aim) * 600, life: 1, slot: net.me?.slot });
  net.shoot(me.x, me.y, me.aim);
});

// ---------------------------------------------------------------- loop
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;

  const dx = (keys.has('KeyD') || keys.has('ArrowRight')) - (keys.has('KeyA') || keys.has('ArrowLeft'));
  const dy = (keys.has('KeyS') || keys.has('ArrowDown')) - (keys.has('KeyW') || keys.has('ArrowUp'));
  const len = Math.hypot(dx, dy) || 1;
  me.x = Math.max(12, Math.min(canvas.width - 12, me.x + (dx / len) * SPEED * dt));
  me.y = Math.max(12, Math.min(canvas.height - 12, me.y + (dy / len) * SPEED * dt));
  net.sendState(me, now);

  const k = 1 - Math.exp(-SMOOTH * dt);
  for (const o of others.values()) {
    o.x += (o.tx - o.x) * k;
    o.y += (o.ty - o.y) * k;
  }
  for (const b of bullets) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
  }
  for (let i = bullets.length - 1; i >= 0; i--) if (bullets[i].life <= 0) bullets.splice(i, 1);

  draw();
  requestAnimationFrame(frame);
}

function drawPlayer(p, color, label) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(p.x, p.y, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x, p.y);
  ctx.lineTo(p.x + Math.cos(p.aim) * 22, p.y + Math.sin(p.aim) * 22);
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.fillText(label, p.x - 14, p.y - 18);
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.font = '12px system-ui';
  for (const b of bullets) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(b.x - 2, b.y - 2, 4, 4);
  }
  for (const o of others.values()) drawPlayer(o, COLORS[o.color ?? 0], o.id ?? '');
  drawPlayer(me, COLORS[net.me?.color ?? 0], 'you');

  ctx.fillStyle = '#e8e8f0';
  ctx.font = 'bold 16px system-ui';
  ctx.fillText(`TEAM ${team.score} · LV ${team.level} · players ${others.size + (net.connected ? 1 : 0)}`, 12, 24);
  $stats.textContent = `ping ${net.stats.pingMs}ms · up ${net.stats.upBps} B/s · down ${net.stats.downBps} B/s · skipped ${net.stats.skipped}`;
}

requestAnimationFrame(frame);
