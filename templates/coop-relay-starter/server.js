// Co-op relay server: rooms over WebSocket, binary packets, a little server-owned state.
//
//   npm install && npm start      → http://localhost:8787 (open it in two tabs)
//
// The server is a RELAY, not a simulation: each client simulates its own player and sends its state;
// the server stamps it with a slot id and forwards it. It only OWNS state that must agree for everybody
// (here: team score and level), so two clients can never disagree about it.
//
// Env: PORT (8787), MAX_PLAYERS_PER_ROOM (4).

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer } from 'ws';
import { OP, decodePacket, encodePlayerMoved, encodeScoreSync } from './shared/codec.js';

const PORT = Number(process.env.PORT) || 8787;
const MAX_PLAYERS = Math.max(1, Math.min(16, Number(process.env.MAX_PLAYERS_PER_ROOM) || 4));
const MAX_PAYLOAD = 4 * 1024; // our biggest packet is a few hundred bytes of JSON
const ROOT = resolve(import.meta.dirname);

// ---------------------------------------------------------------- static files (client/ and shared/)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };

const server = createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  const path = url.pathname === '/' ? '/client/index.html' : url.pathname;
  const file = normalize(join(ROOT, path));
  const allowed = [join(ROOT, 'client'), join(ROOT, 'shared')].some((dir) => file.startsWith(dir + sep));
  if (!allowed) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});

// ---------------------------------------------------------------- rooms
/**
 * @typedef {{ id: string, slot: number, color: number, isHost: boolean,
 *             x: number, y: number, aim: number, downed: boolean }} Player
 * @typedef {{ code: string, players: Map<import('ws').WebSocket, Player>, nextSlot: number,
 *             teamScore: number, teamLevel: number }} Room
 */
/** @type {Map<string, Room>} */
const rooms = new Map();

const send = (ws, data) => {
  if (ws.readyState === ws.OPEN) ws.send(data);
};
const broadcast = (room, data, except = null) => {
  for (const ws of room.players.keys()) if (ws !== except) send(ws, data);
};
const broadcastJson = (room, obj, except = null) => broadcast(room, JSON.stringify(obj), except);
const playerList = (room) => [...room.players.values()];

function join_(ws, code) {
  let room = rooms.get(code);
  if (!room) {
    room = { code, players: new Map(), nextSlot: 0, teamScore: 0, teamLevel: 1 };
    rooms.set(code, room);
  }
  if (room.players.size >= MAX_PLAYERS) {
    ws.close(4001, 'room_full');
    return null;
  }
  // Slots are 1..250 so they fit in one byte; ids are for JSON messages and logs.
  const slot = (room.nextSlot++ % 250) + 1;
  const used = new Set(playerList(room).map((p) => p.color));
  const color = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => !used.has(c)) ?? 0;
  const me = {
    id: Math.random().toString(36).slice(2, 8).toUpperCase(),
    slot, color, isHost: room.players.size === 0,
    x: 400, y: 300, aim: 0, downed: false,
  };
  room.players.set(ws, me);

  send(ws, JSON.stringify({ type: 'welcome', you: me, roomCode: code, players: playerList(room), teamScore: room.teamScore, teamLevel: room.teamLevel }));
  broadcastJson(room, { type: 'player_joined', player: me }, ws);
  return room;
}

function leave(room, ws) {
  const gone = room.players.get(ws);
  if (!gone) return;
  room.players.delete(ws);
  if (room.players.size === 0) {
    rooms.delete(room.code);
    return;
  }
  // Host migration: the oldest remaining player becomes host (Map keeps insertion order).
  let newHostId = null;
  if (gone.isHost) {
    const next = room.players.values().next().value;
    next.isHost = true;
    newHostId = next.id;
  }
  broadcastJson(room, { type: 'player_left', id: gone.id, slot: gone.slot, newHostId });
}

function onBinary(room, ws, me, buf) {
  const op = buf.byteLength ? new DataView(buf).getUint8(0) : -1;

  // Ping: echo the packet untouched, the client measures the round trip.
  if (op === OP.PING_PONG) return send(ws, buf);

  const p = decodePacket(buf);
  if (!p) return; // unknown op or wrong size: drop it, never crash on client input

  switch (p.type) {
    case 'player_update':
      Object.assign(me, { x: p.x, y: p.y, aim: p.aim, downed: p.downed });
      // Re-encode with the sender's slot. Clients never choose their own slot.
      broadcast(room, encodePlayerMoved(me.slot, me), ws);
      break;
    case 'shoot':
      // Cosmetic event: forward as-is, but force the slot byte to the real sender.
      new DataView(buf).setUint8(1, me.slot);
      broadcast(room, buf, ws);
      break;
    case 'score_add':
      // Server-owned state: apply, then tell EVERYONE (the sender too) the result.
      room.teamScore += Math.min(p.amount, 100); // clamp: one packet can't add more than this
      while (room.teamScore >= room.teamLevel * 100) room.teamLevel++;
      broadcast(room, encodeScoreSync(room.teamScore, room.teamLevel));
      break;
    default:
      break; // server → client packets coming from a client are ignored
  }
}

// ---------------------------------------------------------------- WebSocket
const wss = new WebSocketServer({ noServer: true, maxPayload: MAX_PAYLOAD });

server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (url.pathname !== '/ws') {
    socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
    socket.destroy();
    return;
  }
  const code = (url.searchParams.get('room') || 'LOBBY').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'LOBBY';
  wss.handleUpgrade(req, socket, head, (ws) => {
    const room = join_(ws, code);
    if (!room) return;
    ws.isAlive = true;
    ws.on('pong', () => (ws.isAlive = true));
    ws.on('message', (data, isBinary) => {
      const me = room.players.get(ws);
      if (!me) return;
      if (isBinary) {
        // ws gives a Node Buffer; copy out an exact ArrayBuffer for DataView.
        const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        onBinary(room, ws, me, buf);
      }
      // Text messages from clients are ignored in this starter. Add chat / ready-checks here.
    });
    ws.on('close', () => leave(room, ws));
    ws.on('error', () => {});
  });
});

// Heartbeat: a phone that loses signal never sends "close". Ping every 15 s, drop who didn't answer.
const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 15_000);
wss.on('close', () => clearInterval(heartbeat));

server.listen(PORT, () => console.log(`co-op relay on http://localhost:${PORT} (max ${MAX_PLAYERS} per room)`));
