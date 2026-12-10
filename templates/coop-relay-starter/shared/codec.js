// Binary packet codec, shared by the browser and the Node server (same file, imported by both).
//
// Byte 0 of every binary packet is the OpCode. Sizes are fixed, so decoding is a few DataView reads.
// DataView is big-endian by default; both sides use the default, so they always agree.
//
// | Op   | Name           | Direction        | Bytes | Layout after the op byte                         |
// |------|----------------|------------------|-------|--------------------------------------------------|
// | 0x01 | PLAYER_UPDATE  | client → server  | 8     | x u16, y u16, aim i16 (rad*1000), flags u8       |
// | 0x02 | PLAYER_MOVED   | server → clients | 9     | slot u8, then the same 7 bytes as PLAYER_UPDATE  |
// | 0x03 | SHOOT          | both (relayed)   | 8     | slot u8, x u16, y u16, aim i16                   |
// | 0x04 | SCORE_ADD      | client → server  | 3     | amount u16                                       |
// | 0x05 | SCORE_SYNC     | server → clients | 7     | teamScore u32, teamLevel u16                     |
// | 0x06 | PING_PONG      | both (echoed)    | 5     | timestamp u32 (ms, wraps)                        |
//
// To add a packet: pick a new op, add a row above, write encodeX/decodeX, add a case to decodePacket,
// and handle it in server.js (relay as-is, or update room state and broadcast).
// JSON text messages (welcome, player_joined, player_left) are for rare room events only.

export const OP = {
  PLAYER_UPDATE: 0x01,
  PLAYER_MOVED: 0x02,
  SHOOT: 0x03,
  SCORE_ADD: 0x04,
  SCORE_SYNC: 0x05,
  PING_PONG: 0x06,
};

const SIZE = { 0x01: 8, 0x02: 9, 0x03: 8, 0x04: 3, 0x05: 7, 0x06: 5 };

const u16 = (v) => Math.max(0, Math.min(65535, Math.round(v)));
const i16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));

/** flags bit 0 = downed, bits 1-3 = colour index (0-7). */
const packFlags = (s) => (s.downed ? 1 : 0) | ((s.color & 0x07) << 1);
const unpackFlags = (f) => ({ downed: (f & 1) === 1, color: (f >> 1) & 0x07 });

// ---------------------------------------------------------------- PLAYER_UPDATE / PLAYER_MOVED
export function encodePlayerUpdate(s) {
  const view = new DataView(new ArrayBuffer(8));
  view.setUint8(0, OP.PLAYER_UPDATE);
  view.setUint16(1, u16(s.x));
  view.setUint16(3, u16(s.y));
  view.setInt16(5, i16((s.aim || 0) * 1000));
  view.setUint8(7, packFlags(s));
  return view.buffer;
}

function readPlayer(view, at) {
  return {
    x: view.getUint16(at),
    y: view.getUint16(at + 2),
    aim: view.getInt16(at + 4) / 1000,
    ...unpackFlags(view.getUint8(at + 6)),
  };
}

/** Server side: re-stamp a client's update with its slot so receivers know who moved. */
export function encodePlayerMoved(slot, s) {
  const view = new DataView(new ArrayBuffer(9));
  view.setUint8(0, OP.PLAYER_MOVED);
  view.setUint8(1, slot);
  view.setUint16(2, u16(s.x));
  view.setUint16(4, u16(s.y));
  view.setInt16(6, i16((s.aim || 0) * 1000));
  view.setUint8(8, packFlags(s));
  return view.buffer;
}

// ---------------------------------------------------------------- SHOOT
export function encodeShoot(slot, x, y, aim) {
  const view = new DataView(new ArrayBuffer(8));
  view.setUint8(0, OP.SHOOT);
  view.setUint8(1, slot);
  view.setUint16(2, u16(x));
  view.setUint16(4, u16(y));
  view.setInt16(6, i16(aim * 1000));
  return view.buffer;
}

// ---------------------------------------------------------------- SCORE
export function encodeScoreAdd(amount) {
  const view = new DataView(new ArrayBuffer(3));
  view.setUint8(0, OP.SCORE_ADD);
  view.setUint16(1, u16(amount));
  return view.buffer;
}

export function encodeScoreSync(teamScore, teamLevel) {
  const view = new DataView(new ArrayBuffer(7));
  view.setUint8(0, OP.SCORE_SYNC);
  view.setUint32(1, teamScore >>> 0);
  view.setUint16(5, u16(teamLevel));
  return view.buffer;
}

// ---------------------------------------------------------------- PING
export function encodePing(timestamp) {
  const view = new DataView(new ArrayBuffer(5));
  view.setUint8(0, OP.PING_PONG);
  view.setUint32(1, timestamp >>> 0);
  return view.buffer;
}

// ---------------------------------------------------------------- decode any packet
/** Returns a plain object with a `type`, or null for unknown / wrong-size packets (never throws). */
export function decodePacket(buffer) {
  if (!buffer || buffer.byteLength < 1) return null;
  const view = new DataView(buffer);
  const op = view.getUint8(0);
  if (SIZE[op] !== buffer.byteLength) return null;
  switch (op) {
    case OP.PLAYER_UPDATE:
      return { type: 'player_update', ...readPlayer(view, 1) };
    case OP.PLAYER_MOVED:
      return { type: 'player_moved', slot: view.getUint8(1), ...readPlayer(view, 2) };
    case OP.SHOOT:
      return { type: 'shoot', slot: view.getUint8(1), x: view.getUint16(2), y: view.getUint16(4), aim: view.getInt16(6) / 1000 };
    case OP.SCORE_ADD:
      return { type: 'score_add', amount: view.getUint16(1) };
    case OP.SCORE_SYNC:
      return { type: 'score_sync', teamScore: view.getUint32(1), teamLevel: view.getUint16(5) };
    case OP.PING_PONG:
      return { type: 'ping_pong', timestamp: view.getUint32(1) };
    default:
      return null;
  }
}
