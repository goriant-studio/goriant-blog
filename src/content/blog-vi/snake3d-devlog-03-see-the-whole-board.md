---
title: "Snake 3D Devlog #3: Thấy trọn bàn chơi, trên mọi màn hình 🐍"
description: "Bàn chơi bị cắt trên điện thoại, góc xa tối om, mồi lẫn vào bóng tối. Một camera tự canh khung, ánh sáng mới và một bug lưới bị tô màu hai lần."
date: 2026-12-15
game: "Snake3D"
heroImage: "../../assets/images/snake3d-devlog03-hero-vi.png"
tags: ["snake", "threejs", "3d", "web-game", "devlog", "camera", "lighting"]
seoTitle: "Snake 3D Devlog #3: Camera tự canh khung bàn chơi"
series: "Snake 3D Devlog"
seriesOrder: 3
---

Có một kiểu bug không làm game crash, không hiện dòng đỏ nào trong console, nhưng làm người chơi bỏ game sau 10 giây: **họ không nhìn thấy mình đang chơi cái gì.**

Snake 3D dính đúng bug đó.

Sáng nay mình quay GIF gameplay mới cho trang game, đúng lúc Snake 3D vừa có [trang itch.io](https://mrkingdom75.itch.io/snake-3d). Xem lại đoạn GIF, mình hơi giật mình: nửa trên bàn chơi chìm trong bóng tối, viên mồi tím gần như tàng hình, và trên điện thoại thì... gần như không thấy bàn chơi đâu.

Thế là cả buổi sáng dành cho một việc: **làm sao để người chơi luôn thấy trọn bàn chơi, trên mọi màn hình.**

👉 **[Chơi bản mới của Snake 3D](/vi/games/snake-3d/play/)**

## 🔍 Trước và sau

Ảnh chụp cùng một ván, cùng một nước đi, chỉ khác bản code:

![So sánh Snake 3D trên máy tính: bản cũ bàn chơi tối và bị cắt, bản mới thấy trọn bàn chơi với viền neon](../../assets/images/snake3d-devlog03-desktop-vi.png)

Trên điện thoại, chênh lệch còn rõ hơn nữa:

![So sánh Snake 3D trên điện thoại: bản cũ chỉ thấy một góc lưới tối, bản mới thấy cả bàn chơi nằm gọn phía trên nút điều khiển](../../assets/images/snake3d-devlog03-mobile-vi.png)

Bản cũ có ba vấn đề chồng lên nhau. Từng cái một nhé.

## 📐 Vấn đề 1: Camera đặt "bằng mắt"

Camera cũ được đặt cứng ở vị trí `(0, 20, 18)`, nhìn về phía bàn chơi. Con số đó mình chọn bằng cách... nhìn trên màn hình laptop của mình thấy ổn là chốt.

Rắc rối là mỗi màn hình có một tỉ lệ khác nhau:

- **Màn hình ngang (laptop, PC):** chiều cao là giới hạn. Mép xa của bàn bị đẩy ra rìa trên, rồi bị sương mù nuốt mất.
- **Màn hình dọc (điện thoại):** chiều ngang là giới hạn. Camera ở khoảng cách cũ chỉ đủ thấy một dải giữa bàn, hai bên bị cắt cụt.

Một vị trí cố định không bao giờ hợp được cả hai.

### Cách sửa: để camera tự tính khoảng cách

Giờ camera luôn nhìn xuống bàn ở một góc cố định **62°**, và khoảng cách thì được *tính* lại mỗi lần đổi kích thước cửa sổ:

```js
function fitCamera() {
  const vHalf = THREE.MathUtils.degToRad(camera.fov) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  const r = HALF + 0.8; // nửa bàn chơi + một chút cho tường

  // Nhìn nghiêng 62°, chiều sâu của bàn co lại còn sin(62°)
  const byHeight = (r * Math.sin(CAM_ELEV) * 1.1) / Math.tan(vHalf) + r * Math.cos(CAM_ELEV);
  const byWidth  = (r * 1.04) / Math.tan(hHalf) + r * Math.cos(CAM_ELEV);

  camDist = Math.max(byHeight, byWidth);
}
```

Ý tưởng rất đơn giản: tính xem cần lùi bao xa để **vừa chiều cao**, bao xa để **vừa chiều ngang**, rồi lấy con số lớn hơn. Màn hình ngang sẽ bị chiều cao "quyết định", điện thoại sẽ bị chiều ngang "quyết định". Không cần phân biệt thiết bị gì cả.

Hệ số `1.1` là vì cạnh gần của bàn ở gần camera hơn nên trông to hơn một chút, cần chừa thêm chỗ.

### Thêm một chi tiết nhỏ cho điện thoại

Trên điện thoại, cụm nút D-pad chiếm khoảng 1/4 dưới màn hình. Bàn chơi mà nằm chính giữa thì mép dưới sẽ bị nút che. Nên khi D-pad hiện và màn hình đang dọc, camera nhắm lệch xuống một chút để bàn chơi nằm gọn **phía trên** cụm nút.

Camera vẫn hơi "trôi" theo đầu rắn cho có cảm giác chuyển động, nhưng giờ chỉ trôi tối đa khoảng 0.8 ô. Đủ để thấy sống động, không bao giờ đủ để giấu mất một mép tường.

## 🌫️ Vấn đề 2: Sương mù ăn mất nửa bàn chơi

Bản cũ có sương mù bắt đầu từ khoảng cách 15 và đặc hẳn ở 35. Lúc camera còn gần thì đẹp. Khi camera lùi ra xa để thấy trọn bàn, nửa trên của bàn nằm gọn trong vùng sương. Đó là lý do góc xa tối om.

Nguyên tắc mới: **sương mù chỉ được làm mờ phần nền phía sau, không bao giờ được chạm vào vùng chơi.**

```js
scene.fog = new THREE.Fog(bg, camDist + HALF + 2, camDist + HALF + 30);
```

Sương bắt đầu ngay sau mép xa của bàn, và vì nó dựa vào `camDist` nên tự dịch theo mỗi lần camera tính lại khoảng cách.

## 💡 Vấn đề 3: Ánh sáng, và một bug tô màu hai lần

Đây là phần mình thích nhất, vì nó là bug thật sự chứ không chỉ là chỉnh thông số.

Lưới trên sàn dùng `GridHelper` của Three.js. Khi đổi giao diện sáng/tối, code cũ đổi màu lưới bằng `gridHelper.material.color.set(...)`.

Nghe thì hợp lý. Nhưng `GridHelper` **đã tô màu cho từng đỉnh** (vertex color) ngay lúc tạo. Màu của material sẽ được **nhân** thêm vào màu đỉnh. Màu tím tối nhân với màu tím tối ra... gần như màu đen. Lưới bị tối đi hai lần, nên trên màn hình gần như vô hình.

Cách sửa: tạo sẵn **hai lưới**, một cho giao diện tối, một cho giao diện sáng, và chỉ bật/tắt `visible`. Không ai nhân màu với ai nữa.

```js
// Mỗi giao diện một lưới: màu GridHelper nằm ở từng đỉnh,
// nên đổi material.color sẽ làm tối lưới hai lần.
const gridDark  = new THREE.GridHelper(GRID, GRID, 0x6a4a94, 0x6a4a94);
const gridLight = new THREE.GridHelper(GRID, GRID, 0xb9a4d6, 0xb9a4d6);
```

Cùng lúc đó, mình làm lại ánh sáng:

- **Thêm `HemisphereLight`** (trời tím nhạt, đất tím đậm). Ánh sáng loại này phủ đều từ trên xuống, nên góc xa sáng ngang góc gần.
- **Giảm ánh sáng môi trường** từ 0.7 xuống 0.45 để khối rắn có lại độ sâu, không bị phẳng lì.
- **Tường tự phát sáng:** độ trong suốt từ 0.18 lên 0.55, thêm `emissive` màu hồng neon. Giờ bạn luôn biết mép bàn ở đâu.
- **Mồi có đèn riêng:** viên mồi phát sáng mạnh hơn và mang theo một `PointLight` nhỏ, hắt một quầng tím lên mặt lưới xung quanh. Liếc mắt là thấy.

## 📚 Mình học được gì

1. **Đừng chọn vị trí camera bằng mắt.** Thứ nhìn ổn trên màn hình của mình chỉ đúng với đúng màn hình đó. Tính từ FOV và tỉ lệ khung hình, để toán lo phần còn lại.
2. **Quay video gameplay là một bài test rất thật.** Mình đã chơi game này rất nhiều lần mà không để ý. Phải nhìn nó qua một đoạn GIF nhỏ mới thấy cái người chơi mới thấy.
3. **Đọc kỹ cách một helper hoạt động trước khi đổi màu nó.** Một dòng `material.color.set()` tưởng vô hại đã giấu cả cái lưới.

## 🎮 Có gì mới quanh Snake 3D

- **Snake 3D đã có [trang itch.io](https://mrkingdom75.itch.io/snake-3d)**, ai quen chơi game indie ở itch có thể tìm và lưu game ở đó.
- **[Trang game](/vi/games/snake-3d/) có GIF gameplay thật**, quay từ chính game chứ không phải ảnh minh hoạ.
- Bản sửa camera và ánh sáng đã lên web. Mở lại game là thấy ngay.

Nếu bạn đọc [devlog #2 về âm thanh](/vi/blog/snake3d-devlog-02-adding-sound/), thì giờ game không chỉ có tiếng mà còn có cả... hình 😄

## 🕹️ Thử ngay và kể cho mình nghe

Mở Snake 3D trên điện thoại, xoay ngang, xoay dọc, kéo cửa sổ trình duyệt to nhỏ tuỳ ý. Bàn chơi phải luôn nằm gọn trong màn hình.

Nếu thấy chỗ nào bị cắt, hay góc nào vẫn còn tối, nhắn cho mình trên fanpage Goriant Gaming kèm tên máy bạn đang dùng nhé. Bug kiểu này chỉ lộ ra khi có nhiều màn hình khác nhau cùng thử.

👉 **[Chơi Snake 3D miễn phí ngay trên trình duyệt](/vi/games/snake-3d/play/)**

Hẹn gặp lại ở devlog sau. Và như mọi khi: đừng cắn vào đuôi mình! 🐍✨
