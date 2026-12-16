---
title: "🧱 Devlog #06 — Mất 2 ngày vì va chạm trong Godot 4.5 🤡💥"
description: "Hai ngày vật lộn với va chạm trong Godot 4.5: hướng dẫn thực tế về hitbox và hurtbox, collision_layer và collision_mask, tín hiệu Area2D và vật lý CharacterBody2D."
date: 2025-12-26
updatedDate: 2026-12-16
game: "Maze Escape"
tags: ["tutorial", "godot", "maze", "collision"]
heroImage: "../../assets/images/maze-escape-devlog06.png"
seoTitle: "Va chạm Godot 4: hitbox, hurtbox, layer và mask"
series: "Maze Escape Devlog"
seriesOrder: 6
---

Con bug này trông rất đơn giản: **người chơi đi vào kẻ địch, không có chuyện gì xảy ra** 😐

Vậy mà mình mất **trọn 2 ngày**, chỉ vì chưa thật sự hiểu:

- 🎭 **Hitbox và Hurtbox**
- 🧱 **collision_layer và collision_mask**
- 🧩 **Tín hiệu của Area2D và vật lý của CharacterBody2D**

…phối hợp với nhau như thế nào.

Nếu bạn đang kẹt ở tình huống *"chúng chồng lên nhau mà không có tín hiệu / không mất máu / đi xuyên qua nhau"*, bài này dành cho bạn ✅

---

## 🧠 0) Trước hết: bạn đang chờ loại "va chạm" nào? 🤔

Godot có **hai thế giới va chạm khác nhau**:

### 🧱 A) Chặn vật lý (di chuyển rắn)

✅ Dùng khi bạn muốn **chặn lại / trượt theo / đụng tường**

- `CharacterBody2D` + `CollisionShape2D`
- Dùng `collision_layer` + `collision_mask`

### ⚔️ B) Phát hiện / gây sát thương (tín hiệu)

✅ Dùng khi bạn muốn **đánh trúng, bị thương, nhặt đồ, kích hoạt**

- `Area2D` + `CollisionShape2D`
- Dùng tín hiệu: `area_entered`, `body_entered`

Nếu bạn chờ một tín hiệu nhưng chỉ dựng va chạm cho CharacterBody… bạn sẽ ngồi nhìn màn hình hàng giờ mà không có gì xảy ra 😭

---

## ✅ 1) Quy tắc DUY NHẤT cần nhớ (khắc vào đầu) 🔥

Hai thứ chỉ phát hiện được nhau khi:

- 🟦 **MASK của A chứa LAYER của B**

Hết.

> Không khớp = Godot bỏ qua một cách hoàn hảo.
>
> Không phải bug. Chỉ là cấu hình. 😅

---

## 🧩 2) Đừng đặt layer "tuỳ hứng" nữa (bảng layer nên dùng) 📌

Đây là cách bố trí gọn gàng giúp đầu óc bạn tỉnh táo:

| Layer | Tên | Dùng cho |
| --- | --- | --- |
| 1 | 🧱 WORLD | tường / va chạm của tilemap |
| 2 | 🧍 PLAYER_BODY | CharacterBody2D của người chơi |
| 3 | 👾 ENEMY_BODY | CharacterBody2D của kẻ địch |
| 4 | ⚔️ PLAYER_HITBOX | Area2D đòn đánh của người chơi |
| 5 | 💢 ENEMY_HURTBOX | Area2D nhận đòn của kẻ địch |
| 6 | ⚔️ ENEMY_HITBOX | Area2D đòn đánh của kẻ địch |
| 7 | 💢 PLAYER_HURTBOX | Area2D nhận đòn của người chơi |
| 8 | 💎 PICKUP | Area2D kho báu / vật phẩm |

💡 "Phép màu" nằm ở việc tách riêng:

- **Body** = di chuyển và tường
- **Hitbox/Hurtbox** = logic sát thương

---

## 🧱 3) Cách dựng chạy được (thiết lập thật) ✅

### 🧍 Người chơi

- **Body (CharacterBody2D)**
    - layer: `PLAYER_BODY`
    - mask: `WORLD` (thêm `ENEMY_BODY` nếu muốn bị kẻ địch chặn lại)
- **Hurtbox (Area2D)** 💢
    - layer: `PLAYER_HURTBOX`
    - mask: `ENEMY_HITBOX`

### 👾 Kẻ địch

- **Body (CharacterBody2D)**
    - layer: `ENEMY_BODY`
    - mask: `WORLD`
- **Hurtbox (Area2D)** 💢
    - layer: `ENEMY_HURTBOX`
    - mask: `PLAYER_HITBOX`

### ⚔️ Hitbox đòn đánh của người chơi (Area2D)

- layer: `PLAYER_HITBOX`
- mask: `ENEMY_HURTBOX`
- chỉ bật trong những khung hình đang ra đòn ⏱️

---

## 🧪 4) Checklist "chồng lên nhau mà không có gì xảy ra" ✅✅✅

Khi thấy hai thứ chồng lên nhau mà không có tín hiệu, hãy chạy danh sách này như một con robot 🤖

### ✅ 4.1 Kiểm tra loại node (lỗi cực kỳ hay gặp)

- chờ `area_entered`? → bạn cần `Area2D`
- muốn bị chặn vật lý? → bạn cần va chạm vật lý của body

### ✅ 4.2 Có shape chưa?

- `Area2D` phải có node con `CollisionShape2D`
- shape không được để trống
- không bị tắt (disabled)

### ✅ 4.3 Tín hiệu có khớp với thứ cần phát hiện?

- Hitbox ↔ Hurtbox: dùng `area_entered(area)`
- Kho báu ↔ body người chơi: dùng `body_entered(body)`

Nối nhầm tín hiệu thì… nó sẽ không bao giờ chạy 💀

### ✅ 4.4 Layer/mask có khớp thật không?

- `mask` của bên phát hiện phải chứa `layer` của mục tiêu

---

## 🧯 5) Mẹo debug đã cứu mình (chuyện thật) 🔍

### 👁️ Bật hiển thị va chạm

- **Debug → Visible Collision Shapes**

Nếu không thấy shape nào… đừng hoảng vội 😅 (xem cái bẫy tỉ lệ bên dưới)

---

### 🖨️ In layer/mask lúc chạy

Gắn đoạn này vào `Area2D` hitbox/hurtbox của bạn:

```
func _ready():
	print("✅ ", name, " layer=", collision_layer, " mask=", collision_mask)

```

Thấy `mask=0` hoặc sai bit → bạn đã tìm ra thủ phạm 🎯

---

### 🧟 Cái bẫy tỉ lệ (scale) (mình mất HÀNG GIỜ ở đây) 🤡

Mình đã nghĩ:

> "Chắc texture nhỏ quá, shape debug biến mất rồi?"

Thực tế:

- node cha có scale kỳ quặc 😵‍💫
- shape va chạm bé tí / khó nhìn
- mình tưởng chúng không tồn tại

✅ Cách xử lý khi debug:

- đặt `scale = Vector2.ONE`
- tạm thời phóng to shape

```
var shape := RectangleShape2D.new()
shape.size = Vector2(Globals.tile_size * 1.1, Globals.tile_size * 1.1)
$CollisionShape2D.shape = shape

```

Sau đó, các shape "thần kỳ" hiện lại 👻➡️✅

---

## 💥 6) Tóm tắt sai lầm 2 ngày của mình 🧠

Các node trông đúng hết trong scene…

nhưng **mask của chúng không chứa nhau**.

Nên Godot làm đúng y như mình cấu hình:

✅ bỏ qua va chạm

✅ bỏ qua tín hiệu

✅ để người chơi đi xuyên qua kẻ địch

Không phải bug. Là lỗ hổng kiến thức. 😅

---

## 🧭 7) Nguyên tắc (để bạn không phải đau như mình) 🧱⚔️

- 🧱 Tách **vật lý** (Body) khỏi **sát thương** (Area2D)
- 🧩 Định nghĩa bảng layer một lần, đừng tự do sáng tác
- 🎯 Luôn quyết định layer và mask cùng lúc
- 🔍 Khi va chạm hỏng, kiểm tra **mask trước**, chưa vội xem code
- 👁️ Debug bằng hiển thị va chạm + in ra lúc chạy

---

▶ **[Chơi Maze Escape, game mê cung miễn phí trên trình duyệt](/vi/games/maze-escape/)** · Cả series: [devlog Maze Escape](/vi/games/maze-escape/devlog/)

📚 Thêm hướng dẫn từng bước từ game thật: **[Hướng dẫn làm game: Godot 4, Three.js và multiplayer](/vi/tutorials/)**
