---
title: "Neon Survivor Devlog #5: Short đầu tiên, đánh boss trong 18 giây 👑"
description: "YouTube Short đầu tiên của Neon Survivor: trận đánh boss cắt từ cảnh quay trailer bằng một script, kèm Thưởng Đội mới cho ai rủ bạn chơi co-op."
date: 2026-12-17
game: "Neon Survivor"
tags: ["neon-survivor", "devlog", "youtube", "shorts", "boss", "game-dev"]
seoTitle: "Neon Survivor Devlog #5: Short đầu tiên, đánh boss"
---

Ở [Devlog #4](/vi/blog/neon-survivor-devlog-04-youtube-channel-trailer/), tụi mình hứa sẽ làm video dọc ngắn. Video đầu tiên đã lên: **một trận đánh boss trong 18 giây.** 👑

<div style="position:relative;aspect-ratio:9/16;max-width:340px;margin:1.5rem auto;border-radius:12px;overflow:hidden">
  <iframe src="https://www.youtube-nocookie.com/embed/CXAh-ZdVj6M" title="Neon Survivor: Đánh boss" style="position:absolute;inset:0;width:100%;height:100%;border:0" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
</div>

👉 **[Xem trên YouTube](https://www.youtube.com/shorts/CXAh-ZdVj6M)** · **[Đăng ký kênh](https://www.youtube.com/@goriantgaming)** · **[Chơi miễn phí tại neon.goriant.com](https://neon.goriant.com)**

Bài này kể cách một trailer 16:9 thành Short dọc mà không cần phần mềm dựng phim, bạn đang thực sự thấy gì trong 18 giây đó, và một tính năng co-op mới vừa lên hôm nay.

## 🎬 Short gồm 4 cảnh

Mỗi cảnh một dòng chữ, viết để đọc trong chưa tới một giây:

1. **"THIS BOSS IS BIGGER THAN YOU."** Boss Overlord Mainframe chiếm gần hết khung hình.
2. **"DON'T GET SURROUNDED."** Boss ở màn 9 xuất hiện cùng cả một bầy quái.
3. **"SLIP THROUGH THE CHAOS."** Hyper Dash lách một đường xuyên qua làn đạn.
4. **"HOW LONG CAN YOU SURVIVE?"** Chế độ Vô Tận, nơi bầy quái không bao giờ dừng.

Sau đó là 2 giây màn kết: **PLAY FREE IN YOUR BROWSER · goriant.com**.

## 👑 Làm quen với Overlord Mainframe

Con boss đỏ to ở cảnh đầu là **Chúa Tể Overlord Mainframe**: 4.200 máu và ba giai đoạn, càng mất máu càng khó:

- **Thống Trị (100% máu):** bắn chùm 5 viên hình quạt và đặt 3 vùng nguy hiểm dưới đất. Bạn đủ thời gian đọc từng đòn.
- **Phán Xử (dưới 66%):** vòng đạn 20 viên, 4 vùng nguy hiểm, chùm quạt rộng hơn, cứ 3 giây ra đòn một lần.
- **Tối Hậu (dưới 33%):** chạy nhanh hơn 25% và ra đòn mỗi 2,4 giây: gọi 4 quái lao, chùm quạt 9 viên, vòng đạn 24 viên và 5 vùng nguy hiểm.

Mọi đòn lớn đều có **thời gian gồng** từ 0,65 đến 1 giây, nên không bao giờ thấy bị chơi xấu. Thấy cảnh báo là di chuyển. Khi chơi co-op, tia Laser Tether giữa các đồng đội vẫn tiếp tục cắt bầy quái lao do boss gọi ra trong lúc bạn né đạn.

## 📱 Từ 16:9 sang 9:16 bằng một script

Toàn bộ cảnh quay lấy từ các clip đã ghi cho trailer ở Devlog #4: bot tự chơi theo thời gian thực, trình duyệt chạy ngầm ghi lại canvas. Vấn đề là các clip đó nằm ngang (16:10), còn Short thì đứng (1080×1920).

Cắt phần giữa của clip ngang thì mất gần hết hành động. Ép cả clip vào khung đứng thì dư hai dải đen thật to. Nên `build-shorts.mjs` xếp ba lớp:

- **Nền:** chính clip đó, phóng to phủ kín khung rồi làm mờ, để không có dải đen.
- **Giữa:** một khung gameplay **tỉ lệ 4:5** nét căng, đủ to để xem trên điện thoại.
- **Dải trên cùng:** chữ. Phần dưới của Short bị tiêu đề và các nút của YouTube che, chữ đặt ở đó sẽ bị khuất.

Camera đi theo người chơi, nhưng boss hay nằm lệch sang một bên. Vì vậy mỗi cảnh có một **tâm cắt**: 0 là mép trái clip, 1 là mép phải:

```js
// [clip, giây bắt đầu, độ dài (giây), dòng nhỏ, dòng 1, dòng 2, tâm cắt]
['boss', 5.0, 3.5, 'BOSS FIGHT', 'THIS BOSS IS', 'BIGGER THAN YOU', 0.78],
['boss2', 0.0, 4, 'BOSS + SWARM', 'DON’T GET', 'SURROUNDED', 0.25],
```

Ở cảnh đầu, Overlord nằm bên phải khung hình nên tâm cắt dời sang 0.78. Không có con số này thì boss bị cắt mất một nửa.

Nhạc vẫn là bản synthwave viết bằng code của trailer. Short cho nhạc chạy từ **1 giây trước đoạn drop**, để nhịp trống đập đúng lúc dòng chữ đầu tiên hiện ra.

Cũng script này đã dựng thêm hai Short sắp đăng: **Laser Tether** và **phản ứng nguyên tố** (Lửa + Băng + Điện).

## 👥 Mới hôm nay: Thưởng Đội

Trong lúc làm Short, tụi mình cũng ra một tính năng nhỏ cho co-op: **mỗi người bạn thêm vào phòng cộng +10% điểm đội, tối đa +30% khi đủ đội 4 người.**

- Chỉ tính người chơi thật, AI Wingman không tính.
- Thưởng cộng vào **điểm**, không cộng EXP. Bốn người đã dọn quái nhanh hơn rồi, cộng thêm EXP sẽ làm game quá dễ.
- Server tính phần thưởng, nên không giả được từ trình duyệt.
- HUD hiện rõ, ví dụ `PHÒNG #ABCDE • ĐỘI 3 • +20% ĐIỂM`.

Muốn leo cao trên bảng xếp hạng thì rủ bạn bè vào chơi. Bấm **Rủ bạn** ở menu để copy link phòng.

## 📌 Bài học rút ra

1. **Quay một lần, đăng nhiều lần.** Một bộ clip trailer thành một trailer 60 giây và 3 Short.
2. **Thiết kế cho màn hình điện thoại.** Chữ để trên cùng, mỗi cảnh một ý, đọc trong một giây.
3. **Cắt theo hành động, không cắt chính giữa.** Mỗi cảnh một con số là giữ được boss trong khung.

## 🚀 Sắp tới

- **Short về Laser Tether và phản ứng nguyên tố.**
- **Một trận chơi trọn vẹn** từ màn 1 tới boss cuối.
- Bình luận cho tụi mình biết bạn muốn xem boss nào tiếp theo. Tụi mình đọc hết.

👉 **[Chơi Neon Survivor miễn phí tại neon.goriant.com](https://neon.goriant.com)**. Chạy ngay trên trình duyệt máy tính và điện thoại, không cần cài. Rủ thêm tối đa 3 người bạn để nhận Thưởng Đội.

Cách điều khiển, mẹo co-op và phản ứng nguyên tố có trên **[trang game Neon Survivor](/vi/games/neon-survivor/)**.

Hẹn gặp bạn trên YouTube! ⚡
