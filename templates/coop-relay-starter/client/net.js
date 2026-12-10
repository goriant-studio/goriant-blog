// Client side of the relay: connect to a room, send binary packets, emit decoded events.
import { decodePacket, encodePing, encodePlayerUpdate, encodeScoreAdd, encodeShoot } from '../shared/codec.js';

/** Send our state at most every SEND_MS… */
const SEND_MS = 40; // 25 updates/s
/** …and even when nothing changed, at least every HEARTBEAT_MS so late joiners see us. */
const HEARTBEAT_MS = 600;

export class Net {
  constructor() {
    this.ws = null;
    this.connected = false;
    this.me = null; // { id, slot, color, isHost }
    this.handlers = new Map();
    this.lastSend = 0;
    this.lastSent = null;
    this.stats = { pingMs: 0, upBps: 0, downBps: 0, skipped: 0 };
    this._up = 0;
    this._down = 0;
    this._statsAt = performance.now();
  }

  on(type, fn) {
    this.handlers.set(type, fn);
  }

  emit(type, data) {
    this.handlers.get(type)?.(data);
  }

  connect(room) {
    this.disconnect();
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.ws = new WebSocket(`${proto}//${location.host}/ws?room=${encodeURIComponent(room)}`);
    this.ws.binaryType = 'arraybuffer'; // binary frames arrive as ArrayBuffer, ready for DataView

    this.ws.onopen = () => {
      this.connected = true;
      this.ping();
    };
    this.ws.onclose = (e) => {
      this.connected = false;
      this.emit('disconnected', { reason: e.reason });
    };
    this.ws.onmessage = (e) => {
      if (e.data instanceof ArrayBuffer) {
        this._down += e.data.byteLength;
        const p = decodePacket(e.data);
        if (!p) return;
        if (p.type === 'ping_pong') {
          this.stats.pingMs = Math.max(1, ((performance.now() >>> 0) - p.timestamp) >>> 0);
          return;
        }
        this.emit(p.type, p);
        return;
      }
      this._down += e.data.length;
      let msg;
      try {
        msg = JSON.parse(e.data);
      } catch {
        return;
      }
      if (msg.type === 'welcome') this.me = msg.you;
      if (msg.type === 'player_left' && msg.newHostId && msg.newHostId === this.me?.id) this.me.isHost = true;
      this.emit(msg.type, msg);
    };
  }

  disconnect() {
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
    this.ws = null;
    this.connected = false;
  }

  sendBinary(buf) {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.ws.send(buf);
    this._up += buf.byteLength;
  }

  /** Call every frame. Throttled to SEND_MS, and skipped while nothing changed (delta sending). */
  sendState(state, now = performance.now()) {
    this._tickStats(now);
    if (now - this.lastSend < SEND_MS) return;
    const prev = this.lastSent;
    const same = prev
      && Math.round(prev.x) === Math.round(state.x)
      && Math.round(prev.y) === Math.round(state.y)
      && Math.round(prev.aim * 1000) === Math.round(state.aim * 1000)
      && prev.downed === state.downed;
    if (same && now - this.lastSend < HEARTBEAT_MS) {
      this.stats.skipped++;
      return;
    }
    this.lastSend = now;
    this.lastSent = { ...state };
    this.sendBinary(encodePlayerUpdate({ ...state, color: this.me?.color ?? 0 }));
  }

  shoot(x, y, aim) {
    this.sendBinary(encodeShoot(this.me?.slot ?? 0, x, y, aim));
  }

  addScore(amount) {
    this.sendBinary(encodeScoreAdd(amount));
  }

  ping() {
    this.sendBinary(encodePing(performance.now() >>> 0));
  }

  _tickStats(now) {
    if (now - this._statsAt < 1000) return;
    this.stats.upBps = this._up;
    this.stats.downBps = this._down;
    this._up = 0;
    this._down = 0;
    this._statsAt = now;
    this.ping();
  }
}
