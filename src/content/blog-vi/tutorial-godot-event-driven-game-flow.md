---
title: "Hướng dẫn: Game flow theo sự kiện trong Godot 4 (Autoload thay cho BaseLevel)"
seoTitle: "Game flow theo sự kiện trong Godot 4 với Autoload"
description: "Thay kế thừa BaseLevel bằng bus Events và autoload GameFlow trong Godot 4: level chỉ việc spawn đồ vật, luật thắng/thua nằm một chỗ, thêm level mới không phải nối dây gì."
date: 2026-12-10
game: "Maze Escape"
tags: ["tutorial", "godot", "gdscript", "architecture", "maze"]
heroImage: "../../assets/images/maze-escape-devlog04.jpg"
product: "godot-maze-kit"
---

Ở [Devlog #04](/vi/blog/maze-escape-devlog-04-event-driven-game-flow/), Level 1 của [Maze Escape](/vi/games/maze-escape/) nhất quyết không hiện popup WIN trong khi Level 2 chạy bình thường. Kho báu đã phát signal. Chỉ là không ai nghe.

Nguyên nhân: Level 1 override `_ready()` và quên `super._ready()`, nên `BaseLevel._ready()` không bao giờ nối signal. Không lỗi, không cảnh báo.

Mình đã có thể thêm dòng `super` còn thiếu rồi đi tiếp. Nhưng mình xóa luôn `BaseLevel`. Bài này giới thiệu cách tổ chức thay thế nó, thứ mình giờ dùng cho mọi game Godot chia theo level.

---

## 1. BaseLevel sai ở đâu

Thiết kế cũ:

```gdscript
# base_level.gd
class_name BaseLevel
extends Node2D

func _ready() -> void:
	$Treasure.collected.connect(_on_win)
	$Player.died.connect(_on_lose)
	# + dựng popup, số thứ tự level, nhạc…
```

Mọi level đều `extends BaseLevel`. Nó chạy được, cho tới khi:

- một level override `_ready()` và quên `super._ready()` → **lặng lẽ** không có thắng/thua;
- một level có hai kho báu, hoặc kho báu được spawn sau → `$Treasure` sai hoặc `null`;
- bạn muốn cùng luật thắng trong một phòng boss không phải "level" → copy-paste.

Vấn đề thật sự: **luật chơi bị buộc vào cây scene và thứ tự gọi `_ready()`.** Mong manh lắm.

---

## 2. Hình hài mới

| Thành phần | Việc | Biết tới |
|---|---|---|
| `Events` (autoload) | Chỉ chứa signal: một cái bus | Không ai |
| Kho báu, quái, người chơi… | **Phát** sự kiện | `Events` |
| `GameFlow` (autoload) | **Nghe**, giữ trạng thái (đang chơi/thắng/thua), tải level | `Events` |
| `ResultPopup` (scene autoload) | Hiện WIN / GAME OVER | `GameFlow` |
| Level | **Chỉ spawn đồ vật** | Không ai |

Không ai gọi `super`. Level không có script nào nối dây gameplay. Thêm Level 20 nghĩa là vẽ Level 20.

---

## 3. Bus sự kiện

```gdscript
# res://autoload/events.gd → Project Settings → Globals → Autoload, tên "Events"
extends Node

@warning_ignore("unused_signal")
signal treasure_collected
@warning_ignore("unused_signal")
signal player_died
```

Cả file chỉ có vậy. Signal khai báo ở đây được phát ở chỗ khác, nên cảnh báo được tắt đi. Thêm signal mỗi khi có chuyện gì ảnh hưởng cả game (`key_picked_up`, `checkpoint_reached`…).

Bên phát không cần biết ai nghe:

```gdscript
# treasure.gd
extends Area2D

func _ready() -> void:
	body_entered.connect(_on_body_entered)

func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player"):
		Events.treasure_collected.emit()
		queue_free()
```

```gdscript
# enemy.gd (phần quan trọng)
func _on_hitbox_body_entered(body: Node2D) -> void:
	if body.is_in_group("player"):
		Events.player_died.emit()
```

Kho báu chạy được ở mọi level, trong phòng boss, trong scene test, thả vào đâu cũng được.

---

## 4. GameFlow: luật chơi nằm một chỗ

```gdscript
# res://autoload/game_flow.gd → Autoload, tên "GameFlow" (đặt dưới Events trong danh sách)
extends Node

enum State { PLAYING, WON, LOST }

signal state_changed(state: State)

const LEVELS: Array[String] = [
	"res://levels/level_1.tscn",
	"res://levels/level_2.tscn",
	"res://levels/level_3.tscn",
]

var state := State.PLAYING
var level_index := 0


func _ready() -> void:
	Events.treasure_collected.connect(_on_treasure_collected)
	Events.player_died.connect(_on_player_died)


func _on_treasure_collected() -> void:
	if state == State.PLAYING:
		_set_state(State.WON)


func _on_player_died() -> void:
	if state == State.PLAYING:
		_set_state(State.LOST)


func _set_state(new_state: State) -> void:
	state = new_state
	get_tree().paused = new_state != State.PLAYING
	state_changed.emit(new_state)


func has_next_level() -> bool:
	return level_index + 1 < LEVELS.size()


func next_level() -> void:
	if has_next_level():
		load_level(level_index + 1)


func retry() -> void:
	load_level(level_index)


func load_level(index: int) -> void:
	level_index = index
	get_tree().paused = false
	get_tree().change_scene_to_file(LEVELS[index])
	_set_state(State.PLAYING)
```

Ba chi tiết quan trọng:

1. **Điều kiện `state == State.PLAYING`.** Người chơi có thể chạm kho báu và quái trong cùng một khung vật lý. Không có điều kiện này, bạn sẽ nhận cả WIN lẫn GAME OVER cùng lúc. Sự kiện đến trước thắng; phần còn lại bị bỏ qua.
2. **Thứ tự autoload.** `GameFlow._ready()` dùng `Events`, nên `Events` phải nằm trên `GameFlow` trong danh sách Autoload.
3. **Autoload sống sót qua việc đổi scene.** `change_scene_to_file()` giải phóng level, nhưng `Events`, `GameFlow` và popup vẫn còn. Signal nối từ một node bị giải phóng sẽ được Godot tự ngắt.

---

## 5. Popup nghe GameFlow, không nghe level

Làm popup thành một scene (`CanvasLayer` → `Panel` có một `Label` và hai nút) và đăng ký **chính scene đó** làm autoload tên `ResultPopup`. Khi đó nó có mặt ở mọi level mà không cần đặt vào level nào.

```gdscript
# result_popup.gd (gốc: CanvasLayer)
extends CanvasLayer

@onready var _title: Label = %Title
@onready var _next: Button = %NextButton
@onready var _retry: Button = %RetryButton


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS  # vẫn hoạt động khi cây scene bị pause
	hide()
	GameFlow.state_changed.connect(_on_state_changed)
	_next.pressed.connect(GameFlow.next_level)
	_retry.pressed.connect(GameFlow.retry)


func _on_state_changed(state: int) -> void:  # a GameFlow.State value
	visible = state != GameFlow.State.PLAYING
	match state:
		GameFlow.State.WON:
			_title.text = "YOU WIN!"
			_next.visible = GameFlow.has_next_level()
		GameFlow.State.LOST:
			_title.text = "GAME OVER"
			_next.visible = false
```

`process_mode = ALWAYS` là cái bẫy kinh điển ở đây: `GameFlow` pause cây scene khi thắng/thua, thiếu dòng này thì các nút của popup cũng bị pause theo.

---

## 6. Một level bây giờ trông thế nào

```
Level3 (Node2D)          ← không có script
 ├─ Maze (TileMapLayer)
 ├─ Player
 ├─ Treasure
 ├─ Enemy
 ├─ Enemy2
 └─ Fog (Sprite2D)
```

Không script ở gốc, không `super`, không nối signal. Thêm đường dẫn scene vào `LEVELS` là xong. (Lớp sương lấy từ [bài hướng dẫn fog of war](/vi/blog/tutorial-godot-fog-of-war-tilemaplayer/).)

---

## 7. Khi nào KHÔNG nên dùng bus toàn cục

Bus sự kiện rất hợp cho những khoảnh khắc **toàn game**: thắng, thua, nhặt chìa khóa, hạ boss. Nó là công cụ sai cho những thứ cục bộ, xảy ra liên tục: một nút bấm nói chuyện với cánh cửa ngay cạnh, hay thanh máu của một con quái. Hãy nối trực tiếp những thứ đó. Nếu mọi signal đều đi qua `Events`, bạn mất khả năng nhìn ra ai đang nói chuyện với ai.

Quy tắc dễ nhớ: nếu UI, hệ thống lưu game **và** game flow đều có thể quan tâm, đó là sự kiện. Nếu chỉ node bên cạnh quan tâm, đó là signal trực tiếp.

---

Muốn thấy nó trong một game thật? [Chơi Maze Escape](/vi/games/maze-escape/): các level của game được dựng trên ý tưởng này (trong game, bộ quản lý tên là `GameFlowManager`). Có câu hỏi về project của bạn, cứ để lại bình luận nhé.

---

📚 Thêm hướng dẫn từng bước từ game thật: **[Hướng dẫn làm game: Godot 4, Three.js và multiplayer](/vi/tutorials/)**
