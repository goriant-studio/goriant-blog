---
title: "Neon Survivor Devlog #3: Đưa bầy Swarm lên CrazyGames 🎮"
description: "Một game, hai bản build: lưu tiến trình qua SDK, tôn trọng nút tắt tiếng, đổi tên, làm ảnh bìa và video bằng code. Neon Survivor đã nộp lên CrazyGames."
date: 2026-12-15
game: "Neon Survivor"
heroImage: "../../assets/images/neon-devlog03-hero-vi.png"
tags: ["neon-survivor", "devlog", "crazygames", "web-portal", "game-dev"]
seoTitle: "Neon Survivor Devlog #3: Đưa game lên CrazyGames"
---

Neon Survivor đã có nhà ở [neon.goriant.com](https://neon.goriant.com): co-op 4 người, bảng xếp hạng, đăng nhập, cửa hàng skin trên Ronin. Nhưng một game trình duyệt sống hay chết là nhờ **người chơi tìm thấy nó**, mà phần lớn người chơi game web chưa từng nghe tới goriant.com.

Họ ở trên các cổng game như **CrazyGames**.

Nên tuần này tụi mình làm một việc: **đưa Neon Survivor lên CrazyGames.** Hôm nay, 15/12/2026, bản build đã được nộp và đang chờ CrazyGames duyệt. Bài này kể lại mọi thứ phải làm để tới được nút Submit.

👉 **[Chơi bản đầy đủ tại neon.goriant.com](https://neon.goriant.com)** · Cách chơi & mẹo co-op: **[Neon Survivor, game bắn quái co-op online miễn phí](/vi/games/neon-survivor/)**

## 🔀 Một game, hai bản build

Cổng game có luật riêng. CrazyGames không cho game mở link ra ngoài, không cho đăng nhập bằng tài khoản bên thứ ba, không cho chạy quảng cáo của bên khác. Ví Ronin, cửa hàng RON và tài khoản Goriant đều phạm luật đó.

Thay vì rẽ nhánh code, tụi mình build **cùng một mã nguồn** thành hai bản:

```bash
npm run build              # bản goriant.com: co-op, shop, đăng nhập, web3
npm run build:crazygames   # bản CrazyGames: chơi đơn, tự chứa, gọi SDK của cổng
```

Lệnh thứ hai chạy `vite build --mode crazygames`. Một plugin Vite nhỏ làm ba việc:

- Định nghĩa hằng `__GORIANT_PORTAL__`, để code game hỏi `IS_PORTAL` thay vì đoán.
- **Thay hẳn** các module chỉ dành cho web (cửa hàng, hồ sơ, ví Ronin, đồng bộ tài khoản, báo cáo trận đấu) bằng file stub rỗng. Chúng không chỉ bị ẩn đi mà **không hề có mặt** trong bundle.
- Bỏ các dòng chữ `shop.*`, `profile.*`, `web3.*` khỏi file ngôn ngữ, để không một chữ "Ronin" nào lọt vào bản cổng game.

Kết quả nhìn thấy ngay ở menu:

![Menu Neon Survivor hai bản: bên trái bản goriant.com có Shop, bảng xếp hạng, mời bạn và ghép trận; bên phải bản CrazyGames có tên Neon Survivor và bảng thành tích lưu trên máy](../../assets/images/neon-devlog03-menus.png)

Bên trái là goriant.com: nút Shop, bảng xếp hạng toàn cầu, mời bạn vào phòng, ghép trận nhanh. Bên phải là CrazyGames: gọn hơn, có bảng thành tích cá nhân, và cánh đồng đội vẫn còn nhờ **AI wingman** bay cùng bạn.

## 📋 Danh sách kiểm tra của CrazyGames

CrazyGames có một danh sách yêu cầu khá dài. Tụi mình đọc hết trước khi sửa dòng code nào. Những mục đụng tới Neon:

| Yêu cầu | Neon lúc đầu |
| --- | --- |
| Dùng SDK v3: báo đang tải, tải xong, bắt đầu chơi | ✅ đã có từ trước |
| Quảng cáo chỉ qua SDK, đúng thời điểm | ✅ giữa hai trận, và một lần hồi sinh có thưởng |
| Tải lần đầu dưới 50 MB, vào được game dưới 20 giây | ✅ game không có file ảnh hay âm thanh nào |
| Không link ra ngoài, không đăng nhập bên ngoài | ✅ nhờ bản build riêng |
| Tiến trình lưu qua SDK của CrazyGames | ❌ đang lưu vào bộ nhớ trình duyệt |
| Tắt tiếng khi người chơi tắt trong cài đặt CrazyGames | ❌ game không biết cài đặt đó tồn tại |
| Không có nút fullscreen tự làm | ❌ HUD có nút ⛶ |
| Tên trong game trùng tên trên trang game | ❌ menu ghi NEON PROTOCOL: SWARM |

Điểm cộng lớn nhất là thứ có từ [devlog #1](/vi/blog/neon-survivor-devlog-01-family-ai-zero-assets/): **Neon không có một file asset nào.** Hình vẽ bằng code, âm thanh tổng hợp bằng Web Audio. Lần tải đầu chỉ khoảng 0,4 MB.

Còn bốn dấu ❌. Từng cái một nhé.

## 💾 Sửa 1: Lưu tiến trình theo tài khoản CrazyGames

Neon lưu hồ sơ phi công (cấp độ, thành tích, skin đã mở) vào `localStorage`. Trên CrazyGames, như thế là chưa đủ: người chơi đăng nhập CrazyGames mong tiến trình **đi theo tài khoản**, sang máy khác vẫn còn.

SDK của CrazyGames có **Data module** với API giống hệt `localStorage`: `getItem`, `setItem`. Nên tụi mình thêm một lớp mỏng, `gameStorage`, đứng trước mọi lần đọc ghi:

```js
function backend() {
  if (IS_PORTAL) {
    const portalStore = window.GoriantPortal?.storage; // sdk.data của CrazyGames
    if (portalStore) return portalStore;
  }
  return window.localStorage; // goriant.com vẫn như cũ
}
```

Cái bẫy nằm ở **thời điểm**. Data module chỉ có sau khi SDK khởi tạo xong, mà game lại đọc hồ sơ ngay lúc nạp module. Đọc sớm là đọc nhầm kho trống, và người chơi thấy mình về lại cấp 1.

Cách sửa: chờ SDK sẵn sàng rồi mới tạo game, và nạp lại hồ sơ từ đúng kho:

```js
const portalProfileLoaded = IS_PORTAL
  ? portalReady().then(() => metaProgression.reload())
  : Promise.resolve();

Promise.all([waitForFonts(), portalProfileLoaded]).then(() => {
  const game = new Phaser.Game(config);
});
```

`portalReady()` có hạn chờ 8 giây. Nếu SDK không trả lời, game vẫn chạy với bộ nhớ trình duyệt, chứ không treo ở màn đen.

## 🔇 Sửa 2: Nút tắt tiếng của CrazyGames phải có tác dụng

CrazyGames có nút tắt tiếng riêng, nằm ngoài game. Người chơi bấm nó thì game phải im, ngay cả khi trong game âm thanh đang bật.

Neon vốn đã có một "công tắc im lặng" cho lúc quảng cáo chạy. Tụi mình thêm công tắc thứ hai cho cài đặt của cổng game, rồi gộp lại:

```js
_portalSilent() {
  return this.adMuted || this.portalMuted;
}
```

Mọi chỗ trước đây hỏi "có đang chạy quảng cáo không" giờ hỏi `_portalSilent()`. Cài đặt của người chơi trong game giữ nguyên, nên khi họ bật tiếng lại trên CrazyGames, game trở về đúng lựa chọn cũ của họ.

## 🖥️ Sửa 3 và 4: Bỏ nút fullscreen, đổi tên game

**Nút fullscreen:** CrazyGames tự có nút toàn màn hình, nên cấm game làm nút riêng. Nút ⛶ trên HUD được ẩn trong bản cổng game, một dòng code.

**Tên game:** trang game trên CrazyGames tên là *Neon Survivor*, còn menu ghi *NEON PROTOCOL: SWARM*. CrazyGames muốn hai cái trùng nhau. Tụi mình chọn đổi **chỉ trong bản CrazyGames**: menu và tab trình duyệt ghi NEON SURVIVOR, còn goriant.com giữ cái tên cũ mà người chơi quen.

## 🐛 Bug lộ ra khi chơi thử: "ROOM ... CONNECTING..."

Chơi thử bản CrazyGames, tụi mình thấy góc HUD hiện một dòng rất lạc lõng: **"ROOM ... CONNECTING..."**. Bản cổng game không bao giờ mở WebSocket, nên dòng đó sẽ "đang kết nối" mãi mãi.

Thêm một lỗi nhỏ nữa: AI wingman xuất hiện sau khi HUD đã vẽ, nên dòng đội hình đếm sai thành "1 DRONES".

Giờ bản cổng game hiện **"SOLO RUN • SQUAD: 2 DRONES"**, cập nhật lại ngay khi wingman vào trận. Nút "rời phòng" cũng đổi thành **"✕ QUIT RUN"**, vì làm gì có phòng nào để rời.

![Gameplay bản CrazyGames: nút Quit Run ở góc phải, ba lá bài nâng cấp ở dưới, radar ở góc](../../assets/images/neon-devlog03-gameplay.png)

## 🎨 Ảnh bìa và video preview, cũng làm bằng code

CrazyGames cần **3 ảnh bìa** (ngang 1920×1080, dọc 800×1200, vuông 800×800) và **2 video preview** (ngang và dọc 2:3, 15 đến 20 giây, không tiếng, mở đầu bằng ảnh bìa).

Neon không có file asset, nên bộ ảnh bìa cũng vậy: một trang HTML vẽ Boss mắt neon, đàn drone và chữ NEON SURVIVOR, rồi trình duyệt chạy ngầm chụp lại ở đúng ba kích thước. Muốn sửa chữ hay đổi màu, chỉ cần sửa HTML và chụp lại.

Video thì thú vị hơn. Tụi mình viết một trang "máy quay":

1. Nhúng game vào một iframe và cho một kịch bản bấm phím tự chơi: bấm Launch, lượn bằng WASD, lướt bằng Space, thả bom bằng T, chọn bài nâng cấp.
2. Vẽ khung hình của game sang một canvas khác: 1,5 giây đầu là ảnh bìa, sau đó là gameplay. Bản dọc cắt lấy phần giữa 2:3 của khung hình ngang.
3. Ghi canvas đó bằng `captureStream()` và `MediaRecorder` thành file MP4.

Mỗi lần game thay đổi, chỉ cần chạy lại một lệnh là có video mới. Bitrate được hạ xuống để mỗi file chỉ khoảng 8 MB, upload nhẹ nhàng mà vẫn nét.

## ✅ Nộp bài: Upload, QA, Details, Submit

Quy trình nộp trên CrazyGames có 4 bước:

1. **Upload:** đẩy các file của bản build lên. CrazyGames **không nhận file zip**, nên bản cổng game giờ build phẳng, không có thư mục con. Tổng cộng chỉ 5 file.
2. **QA:** CrazyGames mở game trong trang preview của họ và tự đo mọi thứ.
3. **Details:** thể loại, tag, mô tả, cách điều khiển, ảnh bìa và video.
4. **Submit:** đồng ý điều khoản, rồi bấm nút.

Bước QA là bước hồi hộp nhất. Đây là kết quả:

![Kết quả kiểm tra trên CrazyGames: tải lần đầu 0,4 MB, tải trong 9,3 giây, không cảnh báo nào, nhận đủ 6 tín hiệu SDK](../../assets/images/neon-devlog03-qa-vi.png)

**0,4 MB, 9,3 giây, không cảnh báo nào.** CrazyGames nhận đủ các tín hiệu: bắt đầu tải, tải xong, bắt đầu chơi, hỗ trợ tắt tiếng, đọc và ghi dữ liệu.

### Basic Launch trước, Full Launch sau

Game mới trên CrazyGames bắt đầu bằng **Basic Launch**: game được thử với một phần người chơi để đo thời gian chơi và tỉ lệ quay lại. Số liệu tốt thì được mời lên **Full Launch**, lúc đó quảng cáo và doanh thu mới bật đầy đủ.

Bản build của Neon đã làm sẵn mọi thứ Full Launch cần: quảng cáo giữa trận, hồi sinh có thưởng, lưu tiến trình, tắt tiếng. Khi được mời, tụi mình chỉ cần nâng cấp chứ không phải viết lại.

## 📚 Tụi mình học được gì

1. **Một mã nguồn, nhiều bản build.** Một cờ build và vài file stub rẻ hơn rất nhiều so với duy trì hai nhánh code. Mỗi bản sửa lỗi gameplay tự có mặt ở cả hai nơi.
2. **Thời điểm khởi tạo là chỗ dễ sai nhất.** Đổi kho lưu trữ chỉ mất vài dòng. Đọc kho trước khi nó tồn tại mới là bug thật.
3. **Không có asset là một lợi thế rất lớn.** 0,4 MB nghĩa là game vào được gần như ngay lập tức, kể cả trên mạng điện thoại yếu.
4. **Hãy chơi bản build thật, đừng chỉ đọc code.** Dòng "CONNECTING..." không bao giờ lộ ra trong lúc đọc code. Nó lộ ra sau 10 giây chơi thử.
5. **Làm ảnh và video bằng code thì sửa lại không tốn gì.** Game đổi thì chạy lại lệnh, không phải mở phần mềm dựng phim.

## 🚀 Tiếp theo

- **Chờ CrazyGames duyệt.** Có link là tụi mình đăng lên fanpage ngay.
- **Theo dõi số liệu Basic Launch**: người chơi ở lại bao lâu, có quay lại ngày hôm sau không.
- **Poki và GameDistribution:** bản build cho hai cổng này đã có sẵn lệnh, chỉ chờ tới lượt.

Trong lúc chờ, bản đầy đủ với co-op 4 người, bảng xếp hạng và huy hiệu Ronin vẫn ở nhà:

👉 **[Chơi Neon Survivor tại neon.goriant.com](https://neon.goriant.com)**. Chạy trên trình duyệt cả máy tính lẫn điện thoại, không cần cài đặt.

Muốn xem tổng quan game? Ghé **[trang game Neon Survivor](/vi/games/neon-survivor/)**. Chưa đọc các devlog trước? Xem **[Devlog #1: Một gia đình, một AI và không một file asset nào](/vi/blog/neon-survivor-devlog-01-family-ai-zero-assets/)** và **[Devlog #2: Đưa bầy Swarm lên Ronin](/vi/blog/neon-survivor-devlog-02-taking-the-swarm-to-ronin/)**.

Hẹn gặp bạn trên CrazyGames! ⚡
