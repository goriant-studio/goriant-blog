---
title: "Hướng dẫn: Làm co-op cho game trình duyệt với gói WebSocket nhị phân 10 byte"
seoTitle: "Co-op cho game trình duyệt bằng WebSocket nhị phân"
description: "Chế độ co-op của Neon Survivor hoạt động thế nào: server relay có phòng, gói nhị phân 10 byte với DataView, gửi delta, team XP do server quyết định và chuyển host. JavaScript thuần và Node."
date: 2026-12-10
game: "Neon Survivor"
tags: ["tutorial", "multiplayer", "websocket", "javascript", "nodejs", "phaser"]
product: "coop-relay-starter"
---

[Neon Survivor](/vi/games/neon-survivor/) có chế độ co-op: tối đa 4 người một phòng, mỗi người chạy game Phaser trong trình duyệt của mình, cùng đánh một bầy quái. Bài này giải thích phần mạng đứng sau nó, với số liệu thật, để bạn làm được điều tương tự cho game của mình.

Không framework, không dịch vụ game server nào: một WebSocket, một `DataView`, và vài trăm dòng Node.

---

## 1. Chọn mô hình trước: relay, không phải mô phỏng

Có hai cách làm multiplayer:

| | **Server quyết định tất cả** | **Relay (chuyển tiếp)** |
|---|---|---|
| Ai chạy game | Server mô phỏng mọi thứ | Mỗi client tự mô phỏng nhân vật của mình |
| Server làm gì | Vật lý, trúng đòn, quái | Chuyển tiếp trạng thái, giữ vài giá trị chung |
| Gian lận | Khó | Dễ (client tự khai mình đang ở đâu) |
| Công sức | Nhiều | Ít |
| Hợp với | Game đối kháng | **Co-op** |

Trong co-op, kẻ gian lận chỉ gian lận chính bạn bè của mình, nên relay là một đánh đổi hợp lý: server nhỏ, rẻ, và bạn ra mắt được game.

Relay vẫn **giữ quyền** với những gì mọi người phải thống nhất. Trong Neon Survivor đó là team XP và level: nếu mỗi client tự đếm, hai người sẽ lên cấp ở hai thời điểm khác nhau và thấy hai bộ lựa chọn nâng cấp khác nhau.

---

## 2. Vì sao dùng nhị phân: 150 byte → 10 byte

Phiên bản đầu gửi JSON:

```json
{"type":"player_update","x":812,"y":440,"aimAngle":1.5707,"hp":87,"maxHp":120,"downed":false,"classId":"cryo"}
```

Khoảng 110–150 byte, 25 lần mỗi giây, mỗi người chơi, rồi nhân lên gửi cho mọi người khác trong phòng. Chạy được, nhưng phần lớn số byte đó là tên khóa không bao giờ đổi.

Cùng thông tin đó, tự đóng gói:

| Byte | Trường | Kiểu | Ghi chú |
|---|---|---|---|
| 0 | OpCode `0x01` | u8 | Loại gói tin |
| 1–2 | x | u16 | 0–65535 px, dư cho bản đồ |
| 3–4 | y | u16 | |
| 5–6 | góc ngắm | i16 | radian × 1000 (±32.767 thừa sức chứa ±π) |
| 7 | hp | u8 | 0–255 |
| 8 | hp tối đa | u8 | |
| 9 | cờ | u8 | bit 0 = gục, bit 1–2 = lớp nhân vật (pyro/cryo/volt) |

**10 byte.** Mã hóa chỉ là vài lệnh ghi `DataView`:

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

Giải mã là phần ngược lại. Hai quy tắc giúp bạn khỏi mất hàng giờ debug:

1. **Chặn giá trị trước khi ghi.** `setUint8(300)` lặng lẽ lưu thành 44. Nhân vật 300 HP sẽ hiện 44.
2. **Dùng chung một file codec cho cả hai phía.** Trong Neon Survivor, `BinaryCodec.js` được import bởi cả game trên trình duyệt *và* server Node. Không có bản sao thứ hai để lệch nhau.

Không phải thứ gì cũng cần nhị phân. Sự kiện hiếm (chào mừng, có người vào, có người rời, host mới, bắt đầu wave) vẫn là JSON: dễ đọc trong DevTools và chẳng tốn bao nhiêu vì chúng hiếm. Client phân biệt bằng kiểu dữ liệu: `event.data instanceof ArrayBuffer` là nhị phân, `string` là JSON.

```js
ws.binaryType = 'arraybuffer';   // nếu không, gói nhị phân sẽ đến dưới dạng Blob
ws.onmessage = (e) => {
  if (e.data instanceof ArrayBuffer) return handle(decodeBinaryPacket(e.data));
  handle(JSON.parse(e.data));
};
```

---

## 3. Gửi ít hơn: giới hạn nhịp + delta + nhịp tim

Ngay cả 10 byte cũng là thừa nếu gửi mỗi khung hình cho một người đang đứng yên. Client gửi trạng thái:

- **tối đa mỗi 40 ms** (25 lần/giây; người chơi khác được làm mượt trên màn hình, gửi nhiều hơn là phí),
- **chỉ khi có gì đó thay đổi** (vị trí, HP, gục, lớp nhân vật),
- **nhưng ít nhất mỗi 600 ms** dù không đổi, như nhịp tim, để người vừa vào phòng thấy được mọi người.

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

Ngân sách cho một người đang di chuyển: 25 × 10 byte = **250 B/s gửi lên**. Phòng đủ 4 người, mỗi client nhận 3 × 25 × 11 byte ≈ **825 B/s**. Khung WebSocket thêm vài byte mỗi tin (2 byte header từ server, 6 byte kèm mask từ client), vẫn kém xa một luồng JSON.

Trong bản dev, mình hiện `ping`, bytes/giây và số lần "delta bỏ qua" ngay trên HUD. Con số trên màn hình bắt được những lần hụt hiệu năng mà bạn sẽ không bao giờ cảm thấy khi chạy localhost.

---

## 4. Server relay

Server là Node với thư viện [`ws`](https://github.com/websockets/ws). Một phòng là một `Map` từ socket tới thông tin người chơi, được tạo khi người đầu tiên vào và xóa khi người cuối cùng rời:

```js
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname !== '/ws') return socket.destroy();
  const roomCode = (url.searchParams.get('room') || 'NEON').toUpperCase().slice(0, 8);
  wss.handleUpgrade(req, socket, head, (ws) => attachPlayer(ws, roomCode));
});
```

`attachPlayer` từ chối phòng đã đầy (`ws.close(4001, 'room_full')`, mặc định 4 người), cấp cho người chơi một **slot** (1–250, vừa một byte), cho người đầu tiên làm host, và gửi một tin JSON `welcome` kèm trạng thái phòng.

Sau đó mỗi gói nhị phân được xử lý theo byte đầu tiên:

```js
function handleBinary(room, ws, sender, buf) {
  const op = new DataView(buf).getUint8(0);

  if (op === OP.PING_PONG) return sendTo(ws, buf);      // dội lại: client tự đo thời gian khứ hồi

  const p = decodeBinaryPacket(buf);
  if (!p) return;                                        // lạ hoặc sai kích thước: bỏ, không bao giờ crash

  switch (op) {
    case OP.PLAYER_UPDATE:
      Object.assign(sender, p);                          // nhớ trạng thái mới nhất
      broadcast(room, encodePlayerMoved(sender.slotId, sender), ws);
      break;

    case OP.WEAPON_FIRE:
    case OP.SYNERGY_EXPLOSION:
    case OP.EMOJI_PING:
      broadcast(room, buf, ws);                          // hiệu ứng: chuyển nguyên các byte
      break;

    case OP.ADD_XP: {                                    // trạng thái chung: server quyết định
      const rs = room.roomState;
      rs.teamXp += p.amount;
      while (rs.teamXp >= rs.xpToNext) {
        rs.teamXp -= rs.xpToNext;
        rs.teamLevel += 1;
        rs.xpToNext = Math.floor(rs.xpToNext * 1.28 + 35);
      }
      broadcast(room, encodeXpSync(rs), null);           // null: người gửi cũng nhận
      break;
    }
  }
}
```

Ba loại gói, ba cách xử lý:

1. **Trạng thái** (`PLAYER_UPDATE`, nhận 10 byte): server mã hóa lại thành `PLAYER_MOVED` (11 byte) kèm slot của người gửi. Client không bao giờ tự chọn slot, nên không ai điều khiển được nhân vật của người khác.
2. **Sự kiện hiệu ứng** (bắn, nổ, emoji): chuyển tiếp nguyên từng byte. Mất một gói cũng chẳng làm hỏng game của ai.
3. **Trạng thái chung** (`ADD_XP`): áp dụng trên server, rồi gửi **kết quả** cho tất cả, kể cả người gửi. Client không tự lên cấp khi giết quái; nó lên cấp khi server bảo vậy.

---

## 5. Khi có người rời: chuyển host và socket chết

Một số việc trong lượt co-op cần một người quyết định: ai bắt đầu wave tiếp theo, ai chọn bản đồ. Đó là **host**, đơn giản là người đầu tiên trong phòng.

Khi host rời đi, người kế tiếp trong `Map` (thứ tự thêm vào = thứ tự vào phòng) trở thành host, và mọi người được báo:

```js
if (leaving.isHost && room.players.size > 0) {
  const next = room.players.values().next().value;
  next.isHost = true;
  newHostId = next.id;
}
broadcastJson(room, { type: 'player_left', id: leaving.id, slotId: leaving.slotId, newHostId });
```

Client kiểm tra `newHostId === myId` và nhận quyền host.

Điện thoại là vấn đề còn lại: điện thoại mất sóng không bao giờ gửi tin "close", nên người chơi đó sẽ kẹt trong phòng mãi. Nhịp tim giải quyết chuyện này: định kỳ ping mọi socket, và ngắt socket nào không trả lời lần ping trước.

```js
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    ws.ping();
  }
}, 30_000);
// và trong attachPlayer: ws.on('pong', () => (ws.isAlive = true));
```

---

## 6. Hosting: từ Cloudflare Worker sang một server Node nhỏ

Relay ban đầu chạy trên Cloudflare Worker (code phòng vẫn còn ghi "giữ nguyên logic của `worker/index.js`"). Bây giờ **cùng logic đó** chạy trong một tiến trình Node trên một VPS nhỏ: nginx chuyển `neon.goriant.com` vào nó, kể cả nâng cấp WebSocket, và [Cloudflare](https://www.cloudflare.com/) đứng trước lo DNS và HTTPS. Cùng tiến trình đó cũng phục vụ file game và API bảng xếp hạng.

Vì relay không mô phỏng game, một tiến trình rẻ tiền gánh được nhiều phòng. Nếu một ngày nào đó không đủ, các phòng độc lập với nhau: định tuyến mỗi mã phòng về một tiến trình là mở rộng được theo chiều ngang.

nginx cần header nâng cấp, nếu không bắt tay WebSocket sẽ thất bại:

```nginx
location / {
    proxy_pass http://127.0.0.1:8790;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
}
```

Một cái bẫy với môi trường dev: `npm run dev` của Neon Survivor chạy một plugin Vite viết lại logic phòng để dev. Sửa một gói tin trong codec và server mà quên plugin, game sẽ chạy ở dev và hỏng ở prod (hoặc ngược lại). Codec thì dùng chung; còn **logic phòng** phải tự giữ đồng bộ bằng tay, nên mình có hẳn một checklist cho việc đó.

---

## 7. Đi xa hơn

- **Nội suy:** vẽ người chơi khác lùi lại vài chục ms và trượt giữa hai cập nhật cuối; với 25 cập nhật/giây, cách này giấu gần hết hiện tượng giật.
- **Dự đoán phía client cho phát bắn của mình:** tạo viên đạn ngay lập tức, gửi sự kiện sau. Chờ server thì bắn sẽ có cảm giác trễ.
- **Chế độ đối kháng:** relay không đủ khi người chơi là đối thủ. Lúc đó server phải tự mô phỏng di chuyển và trúng đòn, client chỉ gửi thao tác.

Bạn có thể [chơi co-op Neon Survivor ở đây](/vi/games/neon-survivor/) (gửi link mời phòng cho một người bạn) và đọc chuyện game được làm thế nào ở [Devlog #1](/vi/blog/neon-survivor-devlog-01-family-ai-zero-assets/).

**Browser Co-op Starter** bên dưới là kiến trúc này rút gọn thành thứ bạn chạy được trong một phút: server relay, codec dùng chung, lớp `Net` phía client có gửi delta và thống kê, cùng một demo canvas nhỏ để bạn thay bằng game của mình.

---

📚 Thêm hướng dẫn từng bước từ game thật: **[Hướng dẫn làm game: Godot 4, Three.js và multiplayer](/vi/tutorials/)**
