---
title: "Neon Survivor Devlog #4: Đã có kênh YouTube, và một trailer làm hoàn toàn bằng code 🎬"
description: "Neon Survivor đã lên YouTube với trailer 60 giây. Bot tự chơi, 4 trình duyệt ghi hình, nhạc synthwave viết bằng code: không camera, không phần mềm dựng phim."
date: 2026-12-16
game: "Neon Survivor"
heroImage: "../../assets/images/neon-devlog04-hero-vi.png"
tags: ["neon-survivor", "devlog", "youtube", "trailer", "game-dev"]
seoTitle: "Neon Survivor Devlog #4: Trailer trên YouTube"
---

Tin vui đầu tiên: **Neon Survivor đã có mặt trên YouTube!** 🎉

Từ hôm nay, trailer, clip gameplay, Shorts và các bản cập nhật của Neon sẽ được đăng lên YouTube. Video mở màn là trailer 60 giây, bạn xem ngay dưới đây:

<div style="position:relative;aspect-ratio:16/9;margin:1.5rem 0;border-radius:12px;overflow:hidden">
  <iframe src="https://www.youtube-nocookie.com/embed/tSVV6YcUsZY" title="Trailer Neon Survivor" style="position:absolute;inset:0;width:100%;height:100%;border:0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
</div>

👉 **[Xem trên YouTube](https://www.youtube.com/watch?v=tSVV6YcUsZY)** · **[Đăng ký kênh](https://www.youtube.com/@lucasaivibecoding)** · **[Chơi miễn phí tại neon.goriant.com](https://neon.goriant.com)**

Tin vui thứ hai mới là chuyện đáng kể: **trailer này không có một cảnh nào được quay tay, và không qua phần mềm dựng phim nào.** Người chơi là bot, máy quay là trình duyệt chạy ngầm, nhạc được viết bằng code từng mẫu âm thanh một, còn khâu dựng là một script. Bài này kể lại cách tụi mình làm.

## 🤔 Vì sao lại là YouTube?

Ở [Devlog #3](/vi/blog/neon-survivor-devlog-03-taking-the-swarm-to-crazygames/), tụi mình đưa Neon lên CrazyGames vì một lý do: **người chơi phải tìm thấy game trước đã.** YouTube cũng vậy, chỉ khác ở chỗ người ta không đọc mô tả, người ta **xem**.

Một game bắn quái co-op rất khó tả bằng chữ. "Lại gần đồng đội để nối tia laser" nghe khá khô. Còn nhìn thấy bốn chiếc drone kéo một tấm lưới xanh neon cắt ngang bầy quái thì hiểu ngay trong một giây.

Trailer cũng được nhúng trên **[trang game Neon Survivor](/vi/games/neon-survivor/)**, để ai ghé trang cũng xem được trước khi bấm chơi.

## 🎮 Diễn viên chính: một con bot

Muốn quay gameplay đẹp thì phải có người chơi giỏi, chơi đi chơi lại cùng một cảnh. Tụi mình không có thời gian ngồi chơi 50 lần, nên giao việc đó cho **bot**.

Neon vốn có sẵn một bot tự chơi (`DevAutoplay`) để đo cân bằng game: nó chơi trọn 10 màn chiến dịch nhanh hơn thời gian thật rồi báo lại mỗi màn mất bao lâu, bị hạ mấy lần. Nó biết né quái, đạn và vùng đỏ của boss, nhặt ngọc kinh nghiệm, lướt khi bị áp sát và dùng tuyệt kỹ khi quái đông.

Để quay phim, tụi mình cho bot chơi **đúng tốc độ thật** và thêm vài thứ:

- **Bất tử** cho người chơi đang được quay, để một cú va chạm xui xẻo không làm hỏng cảnh quay.
- **Tự chọn thẻ nâng cấp**, để trận đấu không dừng lại chờ ai bấm.
- **Ẩn HUD** và **zoom camera thêm 12%**, để khung hình chỉ còn hành động.
- **Nhảy thẳng tới màn chơi cần quay** bằng công cụ dev: màn 5 cho bầy quái đông, màn 9 cho vũ khí đã tiến hóa, gọi boss ra ngay lập tức.

## 📹 Máy quay: 4 trình duyệt chạy ngầm

Mỗi cảnh quay là một script Node mở Microsoft Edge ở chế độ không giao diện (headless). Phần hay nhất là **cảnh co-op**: script mở **4 trình duyệt cùng lúc, vào chung một phòng thật**, mỗi trình duyệt có một bot điều khiển. Đó là co-op thật qua server thật, không phải ghép hình.

Có một mẹo nhỏ: nếu cả 4 cùng vào từ đầu thì màn 1 vắng quái, nhìn rất chán. Nên chủ phòng nhảy trước tới màn sau trong lúc còn một mình, rồi 3 người kia mới vào trận đang diễn ra.

Ghi hình thì dùng đúng kỹ thuật ở Devlog #3: `canvas.captureStream(30)` cộng `MediaRecorder`, ghi thẳng canvas của game ra file WebM 30 khung hình mỗi giây:

```js
const stream = canvas.captureStream(30);
const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 16_000_000 });
```

Tổng cộng có 7 cảnh: bầy quái đầu game, trận lớn cuối chiến dịch, hai boss, hai cảnh co-op 4 người và màn cuối. Mỗi cảnh chỉ là một dòng cấu hình:

```js
boss: { players: ['cryo'], wingman: true, seconds: 16, setup: `dev.preset(6); dev.boss('overlord');` },
```

Muốn quay lại cảnh nào thì chạy lại một lệnh.

## 🎵 Nhạc: synthwave viết bằng code

Ở [Devlog #1](/vi/blog/neon-survivor-devlog-01-family-ai-zero-assets/), tụi mình kể Neon **không có một file asset nào**, âm thanh cũng được tổng hợp bằng code. Trailer giữ đúng tinh thần đó.

Nhạc nền là một script khoảng 130 dòng, tính từng mẫu âm thanh rồi ghi ra file WAV. Không sample, không thư viện nhạc, nên cũng **không lo bản quyền**:

- **120 BPM**, vòng hợp âm Am → F → C → G quen thuộc của synthwave.
- 4 giây đầu chỉ có pad và tiếng riser dâng lên, tới giây thứ 4 thì **drop** đúng lúc màn tiêu đề biến mất.
- Tiếng arp (rải hợp âm) vào từ giây 12. Từ giây 42 nhạc dày hơn cho đoạn cắt nhanh, rồi lắng lại ở màn kết.
- Pad và bass "nhún" theo mỗi nhịp trống (sidechain), cái cảm giác "thở" đặc trưng của nhạc điện tử.

Vì nhạc được viết theo đúng mốc thời gian của trailer, mọi cú cắt cảnh đều rơi đúng nhịp mà không cần căn tay.

## ✂️ Dựng phim: một script ffmpeg

Khâu dựng là một danh sách cảnh: lấy clip nào, từ giây thứ mấy, dài bao lâu, chữ gì. Script đọc danh sách, cắt clip bằng ffmpeg, thêm chữ có hiệu ứng phát sáng, ghép với nhạc và xuất ra MP4 1080p:

```js
// [clip, từ giây, dài bao lâu, dòng nhỏ, dòng lớn]
['coop2', 10.0, 6, 'CO-OP', 'UP TO 4 PLAYERS PER ROOM'],
['boss', 4.0, 5, 'BOSS FIGHTS', 'TAKE DOWN COLOSSAL BOSSES'],
```

![Bốn khung hình trong trailer Neon Survivor: bầy quái, co-op 4 người, đánh boss và tia Laser Tether nối cả đội](../../assets/images/neon-devlog04-trailer-frames.jpg)

Cấu trúc 60 giây:

1. **0–4 giây:** tên game trên nền tối, nhạc dâng lên.
2. **4–42 giây:** 8 cảnh, mỗi cảnh một điểm nổi bật: bầy quái, co-op, Laser Tether, phản ứng nguyên tố, nâng cấp, boss, mời bạn bằng link, các chế độ chơi.
3. **42–52 giây:** cắt nhanh mỗi cảnh 1 giây, kết bằng "PC hay điện thoại, không tải, không đăng ký".
4. **52–60 giây:** màn kết với tên game và địa chỉ goriant.com.

## 🐛 Những cảnh hỏng

Không phải lần quay nào cũng ổn:

- **Cảnh đầu tiên tối om.** Màn 4 có hiệu ứng "vùng tối", bot chơi rất hay nhưng khán giả chẳng thấy gì. Chuyển sang màn 5 là xong.
- **Co-op ở màn 1 thì vắng tanh.** Bốn drone đi dạo giữa vài con quái lẻ tẻ. Đó là lý do có mẹo "chủ phòng đi trước" ở trên.
- **Boss Omega lôi bot vào góc** sau khoảng 5 giây, nên trailer chỉ dùng 4 giây đầu của cảnh đó.
- **Một dấu phẩy thiếu** trong file cấu hình làm mấy lần quay chạy nền âm thầm thất bại. Bài học quen thuộc: đừng giấu log lỗi.

## 📌 Rút ra được gì

1. **Một con bot đo cân bằng cũng là một diễn viên tốt.** Công cụ viết để kiểm thử thường dùng lại được cho marketing.
2. **Co-op thật thì quay bằng nhiều trình duyệt thật.** Khán giả nhận ra ngay khi bốn người chơi di chuyển giống người thật.
3. **Không có asset thì cũng không có rắc rối bản quyền.** Nhạc tự viết bằng code thì đăng ở đâu cũng được.
4. **Trailer làm bằng code thì làm lại không tốn gì.** Game thêm boss mới, chỉ cần thêm một dòng cảnh và chạy lại.

## 🚀 Tiếp theo trên kênh

- **Shorts dọc 15–25 giây:** Laser Tether, phản ứng Lửa + Băng + Điện, boss khổng lồ.
- **Một video chơi trọn một lượt**, từ màn 1 tới boss cuối.
- **Clip cập nhật** mỗi khi Neon có tính năng mới.

Nếu thấy hay, bạn **[đăng ký kênh](https://www.youtube.com/@lucasaivibecoding)** và để lại bình luận dưới trailer nha. Bạn muốn xem cảnh nào tiếp theo? Tụi mình đọc hết.

Còn nếu xem trailer xong muốn vào chơi luôn:

👉 **[Chơi Neon Survivor miễn phí tại neon.goriant.com](https://neon.goriant.com)**. Chạy trên trình duyệt cả máy tính lẫn điện thoại, không cần cài đặt. Rủ bạn bè lập đội 4 người bằng một đường link.

Muốn biết cách chơi, mẹo co-op và phản ứng nguyên tố? Ghé **[trang game Neon Survivor](/vi/games/neon-survivor/)**.

Hẹn gặp bạn trên YouTube! ⚡
