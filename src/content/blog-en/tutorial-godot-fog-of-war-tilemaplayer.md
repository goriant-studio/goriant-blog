---
title: "Tutorial: Fog of War in Godot 4 with TileMapLayer (One Sprite, One Image)"
seoTitle: "Fog of War in Godot 4 with TileMapLayer"
description: "A complete fog of war for Godot 4: one Sprite2D in world space, a low-resolution Image sized from your TileMapLayer, soft circular reveal, and updates only when the player changes tile."
date: 2026-12-10
game: "Maze Escape"
tags: ["tutorial", "godot", "gdscript", "fog-of-war", "maze"]
heroImage: "../../assets/images/maze-escape-devlog07.png"
product: "godot-maze-kit"
---

In [Devlog #07](/en/blog/maze-escape-devlog-07-fog-of-war/) I spent a whole evening fixing the wrong things in [Maze Escape](/en/games/maze-escape/)'s fog of war. This is the tutorial I wish I'd had: the complete, working version, with the two traps marked.

You get a fog that:

- covers exactly the maze, sized from your `TileMapLayer` (no magic numbers),
- reveals a soft circle around the player and **remembers** where they've been,
- costs almost nothing: it updates only when the player enters a new tile.

Written for **Godot 4.3+** (`TileMapLayer`, `Image.create_empty`).

---

## 1. The scene: fog lives in the world, not in the UI

```
Level (Node2D)
 ├─ Maze (TileMapLayer)
 ├─ Player (CharacterBody2D)
 ├─ Fog (Sprite2D)        ← fog_of_war.gd
 └─ Camera2D
```

**Trap #1:** don't put the fog under a `CanvasLayer`. A `CanvasLayer` draws in screen space: the fog stays glued to the camera while the maze scrolls under it, and every reveal lands in the wrong place. Fog of war belongs to the map, so it is a sibling of the map.

---

## 2. The idea: one low-resolution image, scaled up

The fog is a single `Image` where each pixel is black with some alpha (opaque = hidden, transparent = revealed). We don't need one fog pixel per screen pixel: **4 fog pixels per tile** is plenty, because the sprite is drawn with linear filtering and the edges blur nicely.

A 40×30 tile maze with 16 px tiles is 640×480 px in the world, but its fog image is only 160×120 = 19,200 pixels.

The sprite is then scaled so the image covers the maze exactly:

```
sprite scale = tile_size / pixels_per_tile      # 16 / 4 = 4
```

And because `centered = false` and the sprite is scaled, `to_local(world_position)` gives you **image pixel coordinates** directly. No extra math.

---

## 3. The full script

```gdscript
# fog_of_war.gd: attach to a Sprite2D that is a sibling of the TileMapLayer.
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
	z_index = 10  # above the maze and the player

	_tilemap = get_node_or_null(tilemap_path) as TileMapLayer
	_player = get_node_or_null(player_path) as Node2D
	if _tilemap == null or _player == null:
		push_error("Fog: tilemap_path must point to a TileMapLayer and player_path to a Node2D.")
		set_process(false)
		return
	if not _init_from_tilemap():
		set_process(false)
		return
	_reveal_at(_player.global_position)


func _init_from_tilemap() -> bool:
	var used: Rect2i = _tilemap.get_used_rect()
	if used.size == Vector2i.ZERO:
		push_error("Fog: the TileMapLayer has no tiles.")
		return false

	var tile_size := Vector2(_tilemap.tile_set.tile_size)
	_image = Image.create_empty(
		used.size.x * pixels_per_tile, used.size.y * pixels_per_tile, false, Image.FORMAT_RGBA8)
	_image.fill(fog_color)
	_texture = ImageTexture.create_from_image(_image)
	texture = _texture

	# Scale the small image up to the maze size, then put its top-left on the first used tile.
	scale = tile_size / float(pixels_per_tile)
	var top_left := _tilemap.map_to_local(used.position) - tile_size * 0.5
	global_position = _tilemap.to_global(top_left)

	if debug_print:
		print("Fog OK | used=", used, " tile=", tile_size, " image=", _image.get_size(), " pos=", global_position)
	return true


func _process(_delta: float) -> void:
	# Only redraw when the player enters a new tile: a few times per second at most.
	var cell := _tilemap.local_to_map(_tilemap.to_local(_player.global_position))
	if cell != _last_cell:
		_last_cell = cell
		_reveal_at(_player.global_position)


func _reveal_at(world_pos: Vector2) -> void:
	var center := to_local(world_pos)  # already in image pixels (see section 2)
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
			# Fully clear in the inner 60%, soft fade at the edge.
			var a := fog_color.a * clampf((d - r * 0.6) / (r * 0.4), 0.0, 1.0)
			if a < _image.get_pixel(x, y).a:  # never re-cover what was already revealed
				_image.set_pixel(x, y, Color(fog_color, a))
				changed = true

	if changed:
		_texture.update(_image)
```

In the Inspector, set **Tilemap Path** to `../Maze` and **Player Path** to `../Player`.

---

## 4. Trap #2: `TileMap` vs `TileMapLayer`

My first version checked `if node is TileMap`. Since Godot 4.3, maps are made with `TileMapLayer` (`TileMap` is deprecated), so the check was **always false**, and the script silently fell back to a hard-coded 2048×2048 fog at `(0, 0)`. It "worked", just in the wrong place.

Two habits came out of that:

1. **Cast to the node type you really use** (`as TileMapLayer`) and fail loudly with `push_error` when it is `null`.
2. **No silent fallbacks.** A fallback that keeps the game running hides the bug until much later. If the fog can't find its map, it should say so on the first frame.

When something looks off, print the **inputs**, not the math: `print(global_position, " ", _image.get_size())` showed me `(0, 0)` and `2048×2048` in one line.

---

## 5. Why it's cheap

- **Update on tile change only.** A player crosses maybe 5–8 tiles per second. That's 5–8 small loops per second, not 60.
- **Small loop.** Radius 3 tiles × 4 px = 12 px, so the loop visits about 25 × 25 = 625 pixels.
- **One texture upload.** `ImageTexture.update()` re-uploads an image of the same size and format, without creating a new texture.

If you need a much bigger map or radius, raise `pixels_per_tile` only as far as it still looks good, or move the reveal into a shader that reads a small "explored" texture.

---

## 6. Ideas to extend it

- **Explored vs visible:** keep the explored area at 50% fog, and fully clear only the area around the player right now. Use two images, or the red channel for "explored" and alpha for "visible now".
- **Save exploration:** `_image.save_png("user://fog_level_3.png")` when leaving the level, `Image.load_from_file()` when coming back.
- **Line of sight:** reveal only the tiles you can see. Cast a few rays against the walls with `PhysicsDirectSpaceState2D.intersect_ray` and reveal along each ray.
- **Torches:** call `_reveal_at()` once for each light source when the level loads.

You can [play Maze Escape](/en/games/maze-escape/) to see the fog in action, and read how the game flow behind its win/lose screens works in [the event-driven game flow tutorial](/en/blog/tutorial-godot-event-driven-game-flow/).

---

📚 More step-by-step guides from real games: **[Game dev tutorials: Godot 4, Three.js and multiplayer](/en/tutorials/)**
