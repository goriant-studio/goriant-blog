---
title: "Hướng dẫn: Đưa game HTML5 lên CrazyGames (checklist SDK v3)"
seoTitle: "Cách đưa game HTML5 lên CrazyGames từng bước"
description: "Phát hành game trình duyệt lên CrazyGames: sự kiện loading và gameplay của SDK v3, quảng cáo, lưu dữ liệu bằng module Data, nút tắt tiếng, bản build riêng, ảnh bìa, video và QA."
date: 2026-12-16
game: "Neon Survivor"
tags: ["tutorial", "publishing", "crazygames", "html5", "javascript"]
---

[Neon Survivor](/vi/games/neon-survivor/) qua vòng QA tự động của CrazyGames ngay lần đầu: **tải ban đầu 0,4 MB, load 9,3 giây, không một cảnh báo**. Câu chuyện của tuần đó nằm ở [Devlog #3](/vi/blog/neon-survivor-devlog-03-taking-the-swarm-to-crazygames/). Bài này là phần dùng lại được: các bước và đoạn code, để bạn đưa game HTML5 của mình lên theo cùng cách.

Cách làm áp dụng cho mọi engine xuất ra web: Phaser, Three.js, PixiJS, Godot, Unity WebGL hay canvas thuần.

## CrazyGames kiểm tra những gì

Hãy đọc đầy đủ yêu cầu trên trang dành cho nhà phát triển của CrazyGames trước khi bắt đầu, vì chúng thay đổi theo thời gian. Đây là những yêu cầu quyết định khối lượng việc với Neon:

| Yêu cầu | Nghĩa là gì trong code |
| --- | --- |
| Sự kiện SDK v3 | Báo bắt đầu tải, tải xong, bắt đầu và dừng gameplay |
| Quảng cáo chỉ qua SDK | Midgame ở điểm nghỉ tự nhiên, quảng cáo có thưởng chỉ khi người chơi chọn |
| Nhẹ và nhanh | Tải ban đầu dưới 50 MB, chơi được trong dưới 20 giây |
| Không link, không đăng nhập ngoài | Không link về web của bạn, không tài khoản bên thứ ba, không mạng quảng cáo khác |
| Lưu tiến trình qua SDK | Dùng module Data thay cho `localStorage` thuần |
| Tôn trọng nút tắt tiếng của cổng | Im lặng khi người chơi tắt tiếng trong cài đặt CrazyGames |
| Không tự làm nút toàn màn hình | CrazyGames đã có nút riêng |
| Tên khớp nhau | Tên trong menu game trùng tên trang game |

## Bước 1: Tách bản build cho cổng game

Web của bạn có thể có những thứ cổng game cấm: tài khoản, cửa hàng, link Discord. Đừng tách nhánh code. Build **cùng một mã nguồn** hai lần, bằng một cờ.

Với Vite, dùng mode là đủ:

```bash
npm run build                # bản cho web của bạn
npm run build:crazygames     # vite build --mode crazygames
```

```js
// vite.config.js
export default defineConfig(({ mode }) => {
  const portal = mode === 'crazygames' ? 'crazygames' : 'none';
  return {
    define: { __GAME_PORTAL__: JSON.stringify(portal) },
    build: { outDir: portal === 'none' ? 'dist' : `dist-${portal}` },
  };
});
```

```js
// portal.js
export const IS_PORTAL = __GAME_PORTAL__ !== 'none';
```

Vì `__GAME_PORTAL__` là hằng số lúc build, bundler sẽ bỏ hẳn mọi nhánh `if (!IS_PORTAL) { … }` khỏi bản cổng game. Với cả một module (cửa hàng, ví, đồng bộ tài khoản), hãy trỏ import của chúng tới file rỗng trong bản cổng game, để code không chỉ bị ẩn mà **không có mặt**. Tìm tên miền của bạn và tên các tính năng chỉ có trên web trong bundle cuối: không được ra kết quả nào.

Một chi tiết dễ vấp lúc cuối: **CrazyGames không nhận file zip**, và upload chạy ổn nhất với thư mục phẳng. Trong Vite, `build.assetsDir: ''` đặt mọi file cạnh `index.html`.

## Bước 2: Nạp SDK và báo trạng thái tải

Nạp SDK v3 từ CDN của CrazyGames và khởi tạo trước khi game đọc dữ liệu đã lưu:

```js
function loadScript(src) {
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false); // trình chặn quảng cáo không bao giờ được làm hỏng game
    document.head.appendChild(s);
  });
}

let sdk = null;

export async function initCrazyGames() {
  if (!(await loadScript('https://sdk.crazygames.com/crazygames-sdk-v3.js'))) return;
  try {
    await window.CrazyGames.SDK.init();
    sdk = window.CrazyGames.SDK;
    sdk.game.loadingStart();
  } catch {
    sdk = null; // chơi tiếp không có SDK còn hơn màn hình đen
  }
}
```

Sau đó báo ba thời điểm CrazyGames đo:

```js
export const loadingDone = () => sdk?.game.loadingStop();     // menu đầu tiên đã sẵn sàng
export const gameplayStart = () => sdk?.game.gameplayStart(); // bắt đầu một lượt chơi
export const gameplayStop = () => sdk?.game.gameplayStop();   // menu, tạm dừng, thua
```

Gọi `gameplayStart` / `gameplayStop` mỗi lần người chơi vào hoặc rời phần chơi thật. Tạm dừng và menu đều tính là "dừng". Giữ một cờ để không bao giờ gửi cùng một trạng thái hai lần liên tiếp.

## Bước 3: Quảng cáo đúng lúc

Quảng cáo đi qua `sdk.ad.requestAd`. Bọc nó trong một promise và tắt tiếng game khi quảng cáo chạy:

```js
function requestAd(type) { // 'midgame' hoặc 'rewarded'
  return new Promise((resolve) => {
    if (!sdk) return resolve(false);
    sdk.ad.requestAd(type, {
      adStarted: () => setAdMuted(true),
      adFinished: () => { setAdMuted(false); resolve(true); },
      adError: () => { setAdMuted(false); resolve(false); },
    });
  });
}
```

Neon hiện quảng cáo ở đâu:

- **Midgame:** khi người chơi bắt đầu lượt mới sau khi thua. Không bao giờ giữa trận.
- **Có thưởng:** một lần hồi sinh tuỳ chọn mỗi lượt, ở màn hình thua. Phần thưởng chỉ được trao khi promise trả về `true`.

Luôn coi quảng cáo lỗi là "không có quảng cáo": resolve, bật lại tiếng, chơi tiếp.

## Bước 4: Lưu tiến trình theo tài khoản người chơi

Người chơi đăng nhập CrazyGames mong tiến trình đi theo họ sang thiết bị khác. **Module Data** của SDK có cùng dạng với `localStorage` (`getItem`, `setItem`, `removeItem`), nên một lớp bọc mỏng là đủ:

```js
function store() {
  return (IS_PORTAL && sdk?.data) || window.localStorage;
}

export const gameStorage = {
  get: (key) => store().getItem(key),
  set: (key, value) => store().setItem(key, value),
};
```

Cái bẫy là **thời điểm**. `sdk.data` chỉ có sau khi `init()` xong. Nếu game đọc dữ liệu ngay khi module được nạp, nó đọc một kho rỗng và người chơi quay về cấp 1. Hãy chờ SDK, có giới hạn thời gian, rồi mới tạo game:

```js
const ready = IS_PORTAL ? initCrazyGames() : Promise.resolve();
const timeout = new Promise((r) => setTimeout(r, 8000));

Promise.race([ready, timeout]).then(() => {
  loadProfile();          // giờ đọc từ đúng kho
  startGame();
});
```

Nếu SDK không bao giờ trả lời, sau 8 giây game vẫn chạy với bộ nhớ trình duyệt.

## Bước 5: Nghe lời nút tắt tiếng của CrazyGames

CrazyGames có nút tắt tiếng nằm ngoài game. Đọc cài đặt sau `init()` và lắng nghe khi nó thay đổi:

```js
function applyPortalMute(settings) {
  setPortalMuted(!!settings?.muteAudio);
}

applyPortalMute(sdk.game.settings);
sdk.game.addSettingsChangeListener((settings) => applyPortalMute(settings));
```

Giữ nó **tách riêng** với âm lượng người chơi chỉnh trong game. Neon có hai công tắc, một cho "quảng cáo đang chạy" và một cho "cổng game bảo tắt tiếng", và game im lặng khi một trong hai bật:

```js
isSilent() {
  return this.adMuted || this.portalMuted;
}
```

Nhờ vậy, khi người chơi bật lại tiếng trên CrazyGames, game trở về đúng mức âm lượng họ đã chọn trước đó.

## Bước 6: Những lỗi nhỏ làm trượt vòng duyệt

- **Ẩn nút toàn màn hình** trong bản cổng game. Một dòng `if (IS_PORTAL)`.
- **Khớp tên**: tên trong menu và tab trình duyệt phải trùng tên trên trang CrazyGames.
- **Gỡ mọi link ra ngoài**: phần credits trỏ về web của bạn, "vào Discord", nút chia sẻ.
- **Ẩn tính năng chỉ chạy online** mà cổng game không dùng được. Bản cổng game của Neon từng hiện "ROOM ... CONNECTING..." mãi mãi, vì nó không bao giờ mở WebSocket. Hãy chơi thật bản build cổng game vài phút; đọc code sẽ không thấy những lỗi này.

## Bước 7: Ảnh bìa và video giới thiệu

CrazyGames cần:

- **3 ảnh bìa:** ngang 1920×1080, dọc 800×1200, vuông 800×800.
- **2 video:** ngang và dọc tỉ lệ 2:3, dài 15 đến 20 giây, không tiếng, mở đầu bằng ảnh bìa.

Bạn có thể làm tất cả bằng code, nên game đổi lúc nào cũng làm lại miễn phí. Ảnh bìa của Neon là một trang HTML được trình duyệt không giao diện (headless) chụp ở ba kích thước. Video đến từ một trang "máy quay": nạp game trong iframe, chơi bằng một kịch bản phím bấm, vẽ khung hình lên canvas (ảnh bìa trước, rồi gameplay; bản dọc cắt phần giữa tỉ lệ 2:3), và ghi canvas đó bằng `canvas.captureStream()` cùng `MediaRecorder`.

## Bước 8: Upload, QA, thông tin, gửi duyệt

1. **Upload** các file của bản cổng game (không zip).
2. **QA:** CrazyGames mở game trên trang xem thử và đo dung lượng tải, thời gian load, tín hiệu SDK. Sửa hết cảnh báo rồi mới đi tiếp.
3. **Thông tin:** thể loại, tag, mô tả, cách điều khiển, ảnh bìa và video.
4. **Gửi duyệt (Submit).**

Game mới bắt đầu bằng **Basic Launch**: CrazyGames cho một phần người chơi thấy game và đo thời gian chơi, tỉ lệ quay lại. Số liệu tốt thì được mời lên **Full Launch**. Nếu bản build đã xử lý đúng quảng cáo, lưu dữ liệu và tắt tiếng, việc nâng cấp chỉ là bấm nút, không phải viết lại.

## Checklist

- [ ] Bản cổng game build từ cùng mã nguồn, không link ra ngoài, thư mục phẳng, không zip
- [ ] Đã báo `loadingStart` → `loadingStop` → `gameplayStart` / `gameplayStop`
- [ ] Midgame chỉ ở điểm nghỉ, quảng cáo có thưởng chỉ khi người chơi chọn, game tắt tiếng khi có quảng cáo
- [ ] Lưu qua `sdk.data`, chỉ đọc sau khi `init()` xong (có giới hạn thời gian)
- [ ] Áp dụng `muteAudio` lúc khởi động và khi thay đổi
- [ ] Không có nút toàn màn hình, tên trong game khớp tên trang
- [ ] Tải ban đầu dưới 50 MB nhiều, chơi được trong dưới 20 giây
- [ ] 3 ảnh bìa + 2 video
- [ ] Trang QA không có cảnh báo nào

## Tự xem kết quả

Muốn xem thành quả? **[Chơi Neon Survivor](/vi/games/neon-survivor/)** miễn phí trên trình duyệt. Cùng cách build này cũng ra được bản cho Poki và GameDistribution; chỉ có các lệnh gọi SDK trong lớp bọc là thay đổi.

Các bài hướng dẫn khác nằm ở **[trang hướng dẫn](/vi/tutorials/)**.
