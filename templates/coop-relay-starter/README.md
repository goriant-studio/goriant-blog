# Browser Co-op Starter (binary WebSocket) · v{{VERSION}}

The netcode pattern behind the co-op mode of [Neon Survivor](https://goriant.com/en/games/neon-survivor),
cut down to a starter you can run in one minute and build your own co-op game on.

Tutorial that explains every decision: https://goriant.com/en/blog/tutorial-browser-coop-binary-websocket

## Run it

```bash
npm install
npm start            # http://localhost:8787
```

Open the page in **two tabs** (or two devices on your network) and move with WASD. Click to shoot,
press Space to add team score. The bar at the top shows ping, bytes per second and how many updates
delta sending skipped.

Needs Node 20.11+. One dependency: [`ws`](https://github.com/websockets/ws).

## Files

| File | What it does |
|---|---|
| `shared/codec.js` | The protocol: OpCodes, packet sizes, encode/decode. Imported by **both** server and client |
| `server.js` | HTTP (serves `client/` and `shared/`) + WebSocket rooms, relay, server-owned team score, heartbeat, host migration |
| `client/net.js` | `Net`: connect, throttled + delta `sendState()`, ping, byte counters, events |
| `client/main.js` | The demo game. Replace it with yours |

## The model in 5 lines

1. Each client **simulates its own player** and sends its state 25 times a second, and only when it changed (plus a heartbeat every 600 ms).
2. The server **relays**: it stamps each update with the sender's slot (1 byte) and forwards it. It never trusts a slot a client claims.
3. Cosmetic events (shots) are **forwarded as-is** after fixing the slot byte.
4. State that must agree for everybody (team score, level) is **owned by the server**: clients ask (`SCORE_ADD`), the server decides and broadcasts the result (`SCORE_SYNC`) to everyone, including the sender.
5. Rare room events (welcome, joined, left, new host) are **JSON text**; everything frequent is **binary**.

This is enough for co-op (players on the same side). For competitive games where cheating matters, the
server has to simulate the game itself: see "Going further" in the tutorial.

## Add a packet

1. Pick the next OpCode in `shared/codec.js`, add a row to the table at the top (with its exact size).
2. Write `encodeX` / add a `case` to `decodePacket`, and its size to `SIZE`.
3. In `server.js` → `onBinary`: forward it, or update room state and broadcast.
4. In `client/net.js`: a method that sends it; in your game: `net.on('x', …)`.

## Deploy

Run `npm start` behind nginx (or Caddy) with HTTPS. The WebSocket path is `/ws`; nginx needs the upgrade headers:

```nginx
location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 120s;
}
```

`PORT` and `MAX_PLAYERS_PER_ROOM` are read from the environment. Rooms live in memory: one Node process
handles many rooms; if you ever need several processes, route each room code to one process.

## License

See `LICENSE.txt`. Use it in your own games, commercial ones included; do not resell or share the source itself.
