---
title: "Devlog #01 – Juice Fruit: game lật hình luyện trí nhớ bằng Phaser 3"
seoTitle: "Juice Fruit Devlog #1: Game lật hình bằng Phaser 3"
description: "Juice Fruit devlog #1: game lật thẻ luyện trí nhớ làm bằng Phaser 3. Lưới 4×4, 8 cặp hình, đồng hồ ngắn dần qua từng màn và bộ thẻ cá từ màn 5."
date: 2025-12-15
updatedDate: 2026-12-16
game: "Juice Fruit"
tags: ["phaser", "memory-game", "devlog"]
heroImage: "../../assets/juice-fruit-game.jpg"
---

## 🍉 Một game nhỏ để chơi trong một phút

Không phải game nào cũng cần cốt truyện hay boss khổng lồ. Đôi khi chỉ cần một thứ chơi nhanh trong lúc chờ nồi cơm chín: lật hai thẻ, nhớ vị trí, ghép cặp.

Đó là **Juice Fruit**, game lật hình luyện trí nhớ chạy ngay trên trình duyệt.

## 🃏 Luật chơi

- Bàn chơi là lưới **4×4**: 16 thẻ úp, tức **8 cặp** hình giống nhau.
- Mỗi lượt lật 2 thẻ. Trùng nhau thì cặp đó mở luôn; khác nhau thì cả hai úp lại.
- Lật hết 8 cặp trước khi hết giờ là qua màn.

## ⏱️ Đồng hồ là thứ làm game "căng"

Một game lật hình không giới hạn thời gian thì ai cũng thắng. Nên mỗi màn có đồng hồ đếm ngược, và nó **ngắn dần**:

| Màn | Thời gian |
| --- | --- |
| 1 | 45 giây |
| 2 | 42 giây |
| 3 | 39 giây |
| … | bớt 3 giây mỗi màn |
| Thấp nhất | 15 giây |

Khi còn **10 giây cuối**, đồng hồ chuyển màu đỏ, có tiếng bíp cảnh báo và màn hình rung nhẹ. Chỉ vài hiệu ứng nhỏ nhưng tay người chơi bắt đầu run thật 😄

## 🐟 Trái cây rồi tới cá

Mỗi màn rút ngẫu nhiên 8 hình từ một bộ 20 hình, nên không màn nào giống màn nào. Từ **màn 5**, bộ trái cây đổi thành **bộ cá**: hình mới, khó nhớ hơn, đúng lúc đồng hồ cũng đã ngắn đi nhiều.

## 🛠️ Làm bằng gì?

- **Phaser 3** cho toàn bộ game: cảnh chơi, hiệu ứng lật thẻ, đếm giờ và âm thanh.
- Âm thanh riêng cho lúc chọn thẻ, ghép đúng cặp, cảnh báo hết giờ, kèm nhạc nền.
- Màn cao nhất bạn đạt được được gửi lên bảng xếp hạng nếu bạn đăng nhập Goriant.

Game chạy trên máy tính, máy tính bảng và điện thoại: chạm vào thẻ là lật.

## 🚀 Tiếp theo

- Thêm bộ thẻ mới sau trái cây và cá.
- Cân lại thời gian ở các màn cao, để 15 giây vẫn thắng được nếu đủ tập trung.

---

▶ **[Chơi Juice Fruit, game lật hình luyện trí nhớ miễn phí trên trình duyệt](/vi/games/juice-fruit/)** · Cả series: [devlog Juice Fruit](/vi/games/juice-fruit/devlog/)
