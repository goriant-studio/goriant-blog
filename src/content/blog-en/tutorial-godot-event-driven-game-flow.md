---
title: "Tutorial: Event-Driven Game Flow in Godot 4 (Autoloads Instead of a BaseLevel)"
seoTitle: "Event-Driven Game Flow in Godot 4 with Autoloads"
description: "Replace BaseLevel inheritance with an Events bus and a GameFlow autoload in Godot 4: levels only spawn things, win/lose logic lives in one place, and adding a level needs zero wiring."
date: 2026-12-10
game: "Maze Escape"
tags: ["tutorial", "godot", "gdscript", "architecture", "maze"]
heroImage: "../../assets/images/maze-escape-devlog04.jpg"
product: "godot-maze-kit"
---

In [Devlog #04](/en/blog/maze-escape-devlog-04-event-driven-game-flow/), Level 1 of [Maze Escape](/en/games/maze-escape/) refused to show its WIN popup while Level 2 worked fine. The treasure emitted its signal. Nobody was listening.

The cause: Level 1 overrode `_ready()` and forgot `super._ready()`, so `BaseLevel._ready()` never connected the signal. No error, no warning.

I could have added the missing `super` call and moved on. Instead I deleted `BaseLevel`. This tutorial shows the setup that replaced it, which I now use in every level-based Godot game.

---

## 1. What was wrong with BaseLevel

The old design:

```gdscript
# base_level.gd
class_name BaseLevel
extends Node2D

func _ready() -> void:
	$Treasure.collected.connect(_on_win)
	$Player.died.connect(_on_lose)
	# + popup setup, level index, music…
```

Every level `extends BaseLevel`. It works, until:

- a level overrides `_ready()` and forgets `super._ready()` → **silently** no win/lose;
- a level has two treasures, or the treasure is spawned later → `$Treasure` is wrong or `null`;
- you want the same win logic in a boss arena that isn't a "level" → copy-paste.

The real problem: **game rules are tied to the scene tree and to `_ready()` order.** That is fragile.

---

## 2. The new shape

| Piece | Job | Knows about |
|---|---|---|
| `Events` (autoload) | Just signals: a bus | Nothing |
| Treasure, Enemy, Player… | **Emit** events | `Events` |
| `GameFlow` (autoload) | **Listens**, owns the state (playing/won/lost), loads levels | `Events` |
| `ResultPopup` (autoload scene) | Shows WIN / GAME OVER | `GameFlow` |
| Levels | **Only spawn things** | Nothing |

Nobody calls `super`. Levels contain no script that wires gameplay. Adding Level 20 means drawing Level 20.

---

## 3. The event bus

```gdscript
# res://autoload/events.gd → Project Settings → Globals → Autoload, name "Events"
extends Node

@warning_ignore("unused_signal")
signal treasure_collected
@warning_ignore("unused_signal")
signal player_died
```

That's the whole file. Signals declared here are emitted elsewhere, which is why the warning is silenced. Add a signal whenever something game-wide happens (`key_picked_up`, `checkpoint_reached`…).

The emitters don't know who listens:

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
# enemy.gd (the part that matters)
func _on_hitbox_body_entered(body: Node2D) -> void:
	if body.is_in_group("player"):
		Events.player_died.emit()
```

The treasure works in any level, in a boss room, in a test scene, wherever you drop it.

---

## 4. GameFlow: one place for the rules

```gdscript
# res://autoload/game_flow.gd → Autoload, name "GameFlow" (below Events in the list)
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

Three details that matter:

1. **The `state == State.PLAYING` guard.** The player can touch the treasure and an enemy in the same physics frame. Without the guard you get WIN and GAME OVER together. The first event wins; the rest are ignored.
2. **Autoload order.** `GameFlow._ready()` uses `Events`, so `Events` must be above `GameFlow` in the Autoload list.
3. **Autoloads survive scene changes.** `change_scene_to_file()` frees the level, but `Events`, `GameFlow` and the popup stay. Signals connected from a node that gets freed are disconnected by Godot automatically.

---

## 5. The popup listens to GameFlow, not to the level

Make the popup a scene (`CanvasLayer` → `Panel` with a `Label` and two buttons) and register **the scene** as an autoload named `ResultPopup`. It then exists in every level without being placed in any of them.

```gdscript
# result_popup.gd (root: CanvasLayer)
extends CanvasLayer

@onready var _title: Label = %Title
@onready var _next: Button = %NextButton
@onready var _retry: Button = %RetryButton


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS  # keeps working while the tree is paused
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

`process_mode = ALWAYS` is the classic trap here: `GameFlow` pauses the tree on win/lose, and without it the popup's buttons would be paused too.

---

## 6. What a level looks like now

```
Level3 (Node2D)          ← no script
 ├─ Maze (TileMapLayer)
 ├─ Player
 ├─ Treasure
 ├─ Enemy
 ├─ Enemy2
 └─ Fog (Sprite2D)
```

No script on the root, no `super`, no signal wiring. Add the scene path to `LEVELS` and you're done. (The fog is from the [fog of war tutorial](/en/blog/tutorial-godot-fog-of-war-tilemaplayer/).)

---

## 7. When NOT to use a global bus

An event bus is great for **game-wide** moments: win, lose, a key picked up, a boss killed. It is the wrong tool for local, high-frequency things: a button talking to the door next to it, or an enemy's health bar. Connect those directly. If every signal goes through `Events`, you lose the ability to see who talks to whom.

Rule of thumb: if the UI, the save system **and** the game flow might care, it's an event. If only the node next door cares, it's a direct signal.

---

Want to see it in a real game? [Play Maze Escape](/en/games/maze-escape/): its levels are built on this idea (in the game the manager is called `GameFlowManager`). Questions about your own project are welcome in the comments.

---

📚 More step-by-step guides from real games: **[Game dev tutorials: Godot 4, Three.js and multiplayer](/en/tutorials/)**
