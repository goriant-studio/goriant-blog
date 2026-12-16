---
title: "Hướng dẫn: Fog of War trong Godot 4 với TileMapLayer (một Sprite, một Image)"
seoTitle: "Làm Fog of War trong Godot 4 với TileMapLayer"
description: "Fog of war hoàn chỉnh cho Godot 4: một Sprite2D trong không gian thế giới, một Image độ phân giải thấp lấy kích thước từ TileMapLayer, vùng mở tròn viền mềm, và chỉ cập nhật khi người chơi sang ô mới."
date: 2026-12-10
game: "Maze Escape"
tags: ["tutorial", "godot", "gdscript", "fog-of-war", "maze"]
heroImage: "../../assets/images/maze-escape-devlog07.png"
product: "godot-maze-kit"
---

Ở [Devlog #07](/vi/blog/maze-escape-devlog-07-fog-of-war/), mình mất trọn một buổi tối để sửa sai chỗ trong phần fog of war của [Maze Escape](/vi/games/maze-escape/). Đây là bài hướng dẫn mà lúc đó mình ước gì có: phiên bản hoàn chỉnh, chạy được, có đánh dấu hai cái bẫy.

Bạn sẽ có một lớp sương mù:

- phủ đúng mê cung, kích thước lấy từ `TileMapLayer` (không có số ma thuật),
- mở một vòng tròn viền mềm quanh người chơi và **nhớ** những chỗ đã đi qua,
- gần như không tốn gì: chỉ cập nhật khi người chơi bước sang ô mới.

Viết cho **Godot 4.3+** (`TileMapLayer`, `Image.create_empty`).

---

## 1. Cây scene: sương nằm trong thế giới, không nằm trong UI

```
Level (Node2D)
 ├─ Maze (TileMapLayer)
 ├─ Player (CharacterBody2D)
 ├─ Fog (Sprite2D)        ← fog_of_war.gd
 └─ Camera2D
```

**Bẫy #1:** đừng đặt sương dưới `CanvasLayer`. `CanvasLayer` vẽ theo không gian màn hình: sương dính chặt vào camera trong khi mê cung trượt bên dưới, và mọi lần mở sương đều rơi sai chỗ. Fog of war thuộc về bản đồ, nên nó là anh em cùng cấp với bản đồ.

---

## 2. Ý tưởng: một ảnh độ phân giải thấp, phóng to lên

Sương là một `Image` duy nhất, mỗi pixel màu đen với một độ trong suốt (đục = bị che, trong = đã mở). Không cần một pixel sương cho mỗi pixel màn hình: **4 pixel sương cho mỗi ô** là đủ, vì sprite được vẽ với lọc tuyến tính nên viền tự mờ đẹp.

Mê cung 40×30 ô, mỗi ô 16 px, rộng 640×480 px trong thế giới, nhưng ảnh sương chỉ 160×120 = 19.200 pixel.

Sau đó sprite được phóng to để ảnh phủ vừa khít mê cung:

```
scale của sprite = tile_size / pixels_per_tile      # 16 / 4 = 4
```

Và vì `centered = false` và sprite đã được scale, `to_local(vị_trí_thế_giới)` trả về **ngay tọa độ pixel trong ảnh**. Không cần tính thêm gì.

---

## 3. Script đầy đủ

```gdscript
# fog_of_war.gd: gắn vào một Sprite2D cùng cấp với TileMapLayer.
extends Sprite2D

@export var tilemap_path: NodePath
@export var player_path: NodePath
@export var reveal_radius_tiles := 3.0
@export var pixels_per_tile := 4
@export var fog_color := Color(0, 0, 0, 0.95)
@export var debug_print := false

var _tilemap: TileMapLayer
var _player: Node2D
var _image: Image
var _texture: ImageTexture
var _last_cell := Vector2i(-999999, -999999)


func _ready() -> void:
	centered = false
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	z_index = 10  # nằm trên mê cung và người chơi

	_tilemap = get_node_or_null(tilemap_path) as TileMapLayer
	_player = get_node_or_null(player_path) as Node2D
	if _tilemap == null or _player == null:
		push_error("Fog: tilemap_path phải trỏ tới TileMapLayer và player_path tới một Node2D.")
		set_process(false)
		return
	if not _init_from_tilemap():
		set_process(false)
		return
	_reveal_at(_player.global_position)


func _init_from_tilemap() -> bool:
	var used: Rect2i = _tilemap.get_used_rect()
	if used.size == Vector2i.ZERO:
		push_error("Fog: TileMapLayer chưa có ô nào.")
		return false

	var tile_size := Vector2(_tilemap.tile_set.tile_size)
	_image = Image.create_empty(
		used.size.x * pixels_per_tile, used.size.y * pixels_per_tile, false, Image.FORMAT_RGBA8)
	_image.fill(fog_color)
	_texture = ImageTexture.create_from_image(_image)
	texture = _texture

	# Phóng ảnh nhỏ lên bằng kích thước mê cung, rồi đặt góc trên trái vào ô đầu tiên.
	scale = tile_size / float(pixels_per_tile)
	var top_left := _tilemap.map_to_local(used.position) - tile_size * 0.5
	global_position = _tilemap.to_global(top_left)

	if debug_print:
		print("Fog OK | used=", used, " tile=", tile_size, " image=", _image.get_size(), " pos=", global_position)
	return true


func _process(_delta: float) -> void:
	# Chỉ vẽ lại khi người chơi sang ô mới: nhiều lắm vài lần mỗi giây.
	var cell := _tilemap.local_to_map(_tilemap.to_local(_player.global_position))
	if cell != _last_cell:
		_last_cell = cell
		_reveal_at(_player.global_position)


func _reveal_at(world_pos: Vector2) -> void:
	var center := to_local(world_pos)  # đã là pixel trong ảnh (xem mục 2)
	var r := reveal_radius_tiles * pixels_per_tile
	var ri := ceili(r)
	var cx := int(center.x)
	var cy := int(center.y)
	var changed := false

	for y in range(maxi(0, cy - ri), mini(_image.get_height(), cy + ri + 1)):
		for x in range(maxi(0, cx - ri), mini(_image.get_width(), cx + ri + 1)):
			var d := Vector2(x - cx, y - cy).length()
			if d > r:
				continue
			# Trong 60% bán kính thì mở hẳn, ngoài đó mờ dần.
			var a := fog_color.a * clampf((d - r * 0.6) / (r * 0.4), 0.0, 1.0)
			if a < _image.get_pixel(x, y).a:  # không bao giờ che lại chỗ đã mở
				_image.set_pixel(x, y, Color(fog_color, a))
				changed = true

	if changed:
		_texture.update(_image)
```

Trong Inspector, đặt **Tilemap Path** là `../Maze` và **Player Path** là `../Player`.

---

## 4. Bẫy #2: `TileMap` và `TileMapLayer`

Phiên bản đầu của mình kiểm tra `if node is TileMap`. Từ Godot 4.3, bản đồ được làm bằng `TileMapLayer` (`TileMap` đã bị đánh dấu lỗi thời), nên điều kiện đó **luôn sai**, và script lặng lẽ dùng phương án dự phòng: một lớp sương 2048×2048 cứng ngắc ở `(0, 0)`. Nó vẫn "chạy", chỉ là sai chỗ.

Từ đó mình có hai thói quen:

1. **Ép kiểu về đúng loại node bạn thật sự dùng** (`as TileMapLayer`) và báo lỗi thật to bằng `push_error` khi nó là `null`.
2. **Không có phương án dự phòng im lặng.** Một phương án dự phòng giữ cho game chạy sẽ giấu lỗi tới tận rất lâu sau. Nếu sương không tìm thấy bản đồ, nó phải nói ngay ở khung hình đầu tiên.

Khi thấy có gì đó sai sai, hãy in **đầu vào**, đừng in phép tính: `print(global_position, " ", _image.get_size())` cho mình thấy `(0, 0)` và `2048×2048` chỉ trong một dòng.

---

## 5. Vì sao nó rẻ

- **Chỉ cập nhật khi đổi ô.** Người chơi đi qua chừng 5–8 ô mỗi giây. Vậy là 5–8 vòng lặp nhỏ mỗi giây, không phải 60.
- **Vòng lặp nhỏ.** Bán kính 3 ô × 4 px = 12 px, vòng lặp đi qua khoảng 25 × 25 = 625 pixel.
- **Một lần đẩy texture.** `ImageTexture.update()` đẩy lại ảnh cùng kích thước và định dạng, không tạo texture mới.

Nếu bản đồ hay bán kính lớn hơn nhiều, chỉ tăng `pixels_per_tile` tới mức vừa đủ đẹp, hoặc chuyển phần mở sương vào shader đọc một texture "đã khám phá" nhỏ.

---

## 6. Gợi ý mở rộng

- **Đã khám phá và đang thấy:** giữ vùng đã đi qua ở mức 50% sương, chỉ mở hẳn vùng quanh người chơi lúc này. Dùng hai ảnh, hoặc kênh đỏ cho "đã khám phá" và alpha cho "đang thấy".
- **Lưu vùng đã khám phá:** `_image.save_png("user://fog_level_3.png")` khi rời level, `Image.load_from_file()` khi quay lại.
- **Tầm nhìn bị tường chắn:** chỉ mở những ô nhìn thấy được. Bắn vài tia vào tường bằng `PhysicsDirectSpaceState2D.intersect_ray` và mở dọc theo mỗi tia.
- **Đuốc:** gọi `_reveal_at()` một lần cho mỗi nguồn sáng khi level được tải.

Bạn có thể [chơi Maze Escape](/vi/games/maze-escape/) để thấy sương hoạt động, và đọc cách game flow đứng sau màn thắng/thua vận hành trong [bài hướng dẫn game flow theo sự kiện](/vi/blog/tutorial-godot-event-driven-game-flow/).

---

📚 Thêm hướng dẫn từng bước từ game thật: **[Hướng dẫn làm game: Godot 4, Three.js và multiplayer](/vi/tutorials/)**
