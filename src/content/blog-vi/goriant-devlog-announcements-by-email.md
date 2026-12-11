---
title: "Goriant Devlog: Bài mới giờ về thẳng hộp thư của bạn"
description: "Cách goriant.com báo cho bạn khi có devlog mới: một lần git push, một thông báo trong app và một email từ devlog@goriant.com."
date: 2026-12-11
tags: ["goriant", "devlog", "email", "notifications", "behind-the-scenes"]
seoTitle: "Goriant Devlog: Nhận bài mới qua email"
embed: false
---

Chào anh em! 👋

Nếu bạn đang đọc bài này trong hộp thư, nghĩa là hệ thống chạy rồi. Còn nếu đang đọc trên goriant.com thì nó cũng chạy, chỉ là kém kịch tính hơn chút. 😄

Trước giờ muốn biết có devlog mới thì bạn phải tự quay lại web xem. Từ hôm nay thì khác: **mỗi devlog mới sẽ được báo cho người theo dõi, cả trong app lẫn qua email.**

---

### 🔔 Nó hoạt động thế nào

Viết devlog ở đây chỉ là thêm một file Markdown rồi push lên GitHub. Thông báo đi kèm luôn lần push đó:

1. **Mình push bài mới.** Site deploy lên GitHub Pages như bình thường.
2. **Một script nhỏ xem có gì thay đổi.** Nó chỉ lấy những bài *mới thêm* trong lần push này (không tính bài sửa), không phải bản nháp, và có ngày đăng trong vòng 14 ngày. Bản tiếng Anh và tiếng Việt của cùng một bài được gom lại, nên bạn không bao giờ nhận cùng một tin hai lần.
3. **API thông báo.** `api.goriant.com` tạo thông báo trong app cho mọi người đang theo dõi game đó (hoặc theo dõi tất cả), rồi gửi email.
4. **Email được gửi** từ `devlog@goriant.com`, bằng ngôn ngữ của bạn nếu bài có bản cho ngôn ngữ đó.

Mỗi bài chỉ được thông báo đúng một lần. Nếu gửi bị lỗi giữa chừng, mình bấm **Resend** trong trang admin và chỉ những ai chưa nhận mới được gửi lại.

---

### 📬 Ai nhận email

- **Người chơi đã đăng nhập** theo dõi một game, hoặc theo dõi toàn bộ Goriant, và bật email.
- **Người đăng ký chỉ bằng email**: không cần tài khoản, chỉ cần địa chỉ email và một cú click xác nhận.
- **Không gửi** cho tài khoản chỉ đăng nhập bằng ví: họ không có hộp thư thật, nên chỉ nhận thông báo trong app.

Email nào cũng có link **hủy đăng ký một click**. Một click là xong, không có mê cung "bạn có chắc không?".

---

### 🛠️ Hậu trường

Cho ai tò mò:

- **Gửi mail:** dùng [Resend](https://resend.com), goriant.com đã được xác thực (SPF + DKIM) để thư không rơi vào spam.
- **Trả lời:** bấm reply là thư về thẳng hộp thư thật của mình. Mình có đọc đấy.
- **Không gắn pixel theo dõi:** tính năng đếm lượt mở và lượt click của Resend đều tắt. Email chỉ gồm tiêu đề, mô tả ngắn và đường link tới bài.

---

### 🙌 Thử ngay

Muốn nhận devlog tiếp theo trong hộp thư? Bấm **Theo dõi** trên trang game bạn thích (hoặc theo dõi cả Goriant ở trang blog), hoặc để lại email ở ô đăng ký cuối mỗi bài viết.

Và nếu email này đã tới được bạn: thành công rồi. Cảm ơn bạn đã làm "chuột bạch" số 1. 🧪

Hẹn gặp lại ở devlog sau!
