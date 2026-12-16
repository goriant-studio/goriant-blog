---
title: "Tutorial: Co-op for a Browser Game with 10-Byte Binary WebSocket Packets"
seoTitle: "Browser Game Co-op with Binary WebSockets"
description: "How Neon Survivor's co-op works: a relay server with rooms, 10-byte binary packets with DataView, delta sending, server-owned team XP and host migration. Plain JavaScript and Node."
date: 2026-12-10
game: "Neon Survivor"
tags: ["tutorial", "multiplayer", "websocket", "javascript", "nodejs", "phaser"]
product: "coop-relay-starter"
---

[Neon Survivor](/en/games/neon-survivor/) has a co-op mode: up to 4 players in a room, each running a Phaser game in their browser, fighting the same swarm. This post explains the netcode behind it, with the real numbers, so you can build the same thing for your game.

No framework, no game-server product: a WebSocket, a `DataView`, and a few hundred lines of Node.

---

## 1. Pick the model first: relay, not simulation

There are two ways to do multiplayer:

| | **Authoritative server** | **Relay** |
|---|---|---|
| Who runs the game | The server simulates everything | Each client simulates its own player |
| Server does | Physics, hits, enemies | Forwards state, owns a few shared values |
| Cheating | Hard | Easy (the client says where it is) |
| Cost to build | High | Low |
| Good for | Competitive games | **Co-op** |

In co-op, a cheater only cheats their own friends, so the relay model is a fair trade: the server stays tiny and cheap, and you can ship.

The relay still **owns** anything all players must agree on. In Neon Survivor that is the team XP and level: if each client counted its own, two players would level up at different moments and see different upgrade choices.

---

## 2. Why binary: 150 bytes → 10 bytes

The first version sent JSON:

```json
{"type":"player_update","x":812,"y":440,"aimAngle":1.5707,"hp":87,"maxHp":120,"downed":false,"classId":"cryo"}
```

That is around 110–150 bytes, 25 times a second, per player, then fanned out to every other player in the room. It works, but most of those bytes are key names that never change.

The same information packed by hand:

| Byte | Field | Type | Note |
|---|---|---|---|
| 0 | OpCode `0x01` | u8 | What kind of packet this is |
| 1–2 | x | u16 | 0–65535 px, plenty for the arena |
| 3–4 | y | u16 | |
| 5–6 | aim angle | i16 | radians × 1000 (±32.767 covers ±π easily) |
| 7 | hp | u8 | 0–255 |
| 8 | max hp | u8 | |
| 9 | flags | u8 | bit 0 = downed, bits 1–2 = class (pyro/cryo/volt) |

**10 bytes.** Encoding is a few `DataView` writes:

```js
export function encodePlayerUpdate(state) {
  const view = new DataView(new ArrayBuffer(10));
  const classIdx = Math.max(0, CLASS_LIST.indexOf(state.classId));
  const flags = (state.downed ? 1 : 0) | ((classIdx & 0x03) << 1);

  view.setUint8(0, OP.PLAYER_UPDATE);
  view.setUint16(1, clamp(Math.round(state.x), 0, 65535));
  view.setUint16(3, clamp(Math.round(state.y), 0, 65535));
  view.setInt16(5, Math.round((state.aimAngle || 0) * 1000));
  view.setUint8(7, clamp(Math.round(state.hp), 0, 255));
  view.setUint8(8, clamp(Math.round(state.maxHp), 1, 255));
  view.setUint8(9, flags);
  return view.buffer;
}
```

Decoding is the mirror image. Two rules that save hours of debugging:

1. **Clamp before you write.** `setUint8(300)` silently stores 44. A player with 300 HP would show 44.
2. **Use the same codec file on both sides.** In Neon Survivor, `BinaryCodec.js` is imported by the browser game *and* the Node server. There is no second copy to drift.

Not everything needs to be binary. Rare events (welcome, player joined, player left, new host, wave started) stay JSON text: they are easy to read in DevTools and cost nothing because they are rare. The client tells them apart by type: `event.data instanceof ArrayBuffer` is binary, a `string` is JSON.

```js
ws.binaryType = 'arraybuffer';   // otherwise binary frames arrive as Blob
ws.onmessage = (e) => {
  if (e.data instanceof ArrayBuffer) return handle(decodeBinaryPacket(e.data));
  handle(JSON.parse(e.data));
};
```

---

## 3. Send less: throttle + delta + heartbeat

Even 10 bytes is too much if you send it every frame for a player who is standing still. The client sends its state:

- **at most every 40 ms** (25 updates/s; remote players are smoothed on screen, so more is wasted),
- **only when something changed** (position, HP, downed, class),
- **but at least every 600 ms** anyway, as a heartbeat, so a player who just joined sees everyone.

```js
sendPlayerState(state, now) {
  if (now - this.lastSendTime < 40) return;
  const prev = this.lastSentState;
  if (prev && prev.x === state.x && prev.y === state.y && prev.hp === state.hp
      && prev.downed === state.downed && prev.classId === state.classId
      && now - this.lastSendTime < 600) {
    this.stats.deltaSkipped++;
    return;
  }
  this.lastSendTime = now;
  this.lastSentState = { ...state };
  this.sendBinary(encodePlayerUpdate(state));
}
```

The budget for a moving player: 25 × 10 bytes = **250 B/s up**. In a full room of 4, each client receives 3 × 25 × 11 bytes ≈ **825 B/s down**. WebSocket framing adds a few bytes per message (2 bytes of header from the server, 6 with the mask from the client), still far below one JSON update stream.

I show `ping`, bytes/s and "delta skipped" on the HUD in dev builds. Numbers on screen catch regressions that you would never feel on localhost.

---

## 4. The relay server

The server is Node with the [`ws`](https://github.com/websockets/ws) package. A room is a `Map` from socket to player info, created on the first join and deleted when the last player leaves:

```js
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/ws') return socket.destroy();
  const roomCode = (url.searchParams.get('room') || 'NEON').toUpperCase().slice(0, 8);
  wss.handleUpgrade(req, socket, head, (ws) => attachPlayer(ws, roomCode));
});
```

`attachPlayer` refuses a full room (`ws.close(4001, 'room_full')`, 4 players by default), gives the player a **slot** (1–250, so it fits in one byte), makes the first player host, and sends a JSON `welcome` with the room state.

Then each binary packet is handled by its first byte:

```js
function handleBinary(room, ws, sender, buf) {
  const op = new DataView(buf).getUint8(0);

  if (op === OP.PING_PONG) return sendTo(ws, buf);      // echo: client measures the round trip

  const p = decodeBinaryPacket(buf);
  if (!p) return;                                        // unknown or malformed: drop, never crash

  switch (op) {
    case OP.PLAYER_UPDATE:
      Object.assign(sender, p);                          // remember the latest state
      broadcast(room, encodePlayerMoved(sender.slotId, sender), ws);
      break;

    case OP.WEAPON_FIRE:
    case OP.SYNERGY_EXPLOSION:
    case OP.EMOJI_PING:
      broadcast(room, buf, ws);                          // cosmetic: forward the bytes untouched
      break;

    case OP.ADD_XP: {                                    // shared state: the server decides
      const rs = room.roomState;
      rs.teamXp += p.amount;
      while (rs.teamXp >= rs.xpToNext) {
        rs.teamXp -= rs.xpToNext;
        rs.teamLevel += 1;
        rs.xpToNext = Math.floor(rs.xpToNext * 1.28 + 35);
      }
      broadcast(room, encodeXpSync(rs), null);           // null: the sender gets it too
      break;
    }
  }
}
```

Three kinds of packets, three behaviours:

1. **State** (`PLAYER_UPDATE`, 10 bytes in): the server re-encodes it as `PLAYER_MOVED` (11 bytes) with the sender's slot. Clients never pick their own slot, so nobody can move someone else's character.
2. **Cosmetic events** (shots, explosions, emoji pings): forwarded byte for byte. If one is lost, nobody's game breaks.
3. **Shared state** (`ADD_XP`): applied on the server, and the **result** is sent to everyone, the sender included. Clients don't level up when they kill something; they level up when the server says so.

---

## 5. When players leave: host migration and dead sockets

Some things in a co-op run need one decider: who starts the next wave, who picks the map. That is the **host**, simply the first player in the room.

When the host leaves, the next player in the `Map` (insertion order = join order) becomes host, and everyone gets told:

```js
if (leaving.isHost && room.players.size > 0) {
  const next = room.players.values().next().value;
  next.isHost = true;
  newHostId = next.id;
}
broadcastJson(room, { type: 'player_left', id: leaving.id, slotId: leaving.slotId, newHostId });
```

The client checks `newHostId === myId` and takes over.

Phones are the other problem: a phone that loses signal never sends a "close" frame, so its player would stay in the room forever. A heartbeat fixes it: ping every socket on a timer, and terminate any socket that didn't answer the previous ping.

```js
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);
// and in attachPlayer: ws.on('pong', () => (ws.isAlive = true));
```

---

## 6. Hosting: from a Cloudflare Worker to a small Node server

The relay first ran as a Cloudflare Worker (the room code still says "same logic as `worker/index.js`"). Today the **same logic** runs in one Node process on a small VPS: nginx proxies `neon.goriant.com` to it, WebSocket upgrades included, and [Cloudflare](https://www.cloudflare.com/) sits in front for DNS and HTTPS. The same process also serves the game files and the leaderboard API.

Because the relay holds no game simulation, one cheap process handles many rooms. If you ever outgrow it, rooms are independent: route each room code to one process and you scale sideways.

nginx needs the upgrade headers, or the WebSocket handshake fails:

```nginx
location / {
    proxy_pass http://127.0.0.1:8790;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
```

One trap with a local dev setup: Neon Survivor's `npm run dev` runs a Vite plugin that re-implements the room logic for development. Change a packet in the codec and the server but forget the plugin, and it works in dev and breaks in prod (or the reverse). The codec is shared; the **room logic** must be kept in sync by hand, so I keep a checklist for it.

---

## 7. Going further

- **Interpolation:** draw remote players a few dozen ms in the past and slide between their last two updates; with 25 updates/s that hides almost all jitter.
- **Client-side prediction for your own shots:** spawn your bullet immediately, send the event after. Waiting for the server makes shooting feel laggy.
- **Competitive modes:** the relay model is not enough when players are enemies. The server then has to simulate movement and hits itself, and clients only send input.

You can [play Neon Survivor co-op here](/en/games/neon-survivor/) (share the room invite with a friend) and read how the game was made in [Devlog #1](/en/blog/neon-survivor-devlog-01-family-ai-zero-assets/).

The **Browser Co-op Starter** below is this architecture cut down to something you can run in a minute: the relay server, the shared codec, a client `Net` class with delta sending and stats, and a small canvas demo to replace with your own game.

---

📚 More step-by-step guides from real games: **[Game dev tutorials: Godot 4, Three.js and multiplayer](/en/tutorials/)**
