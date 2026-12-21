class_name LobbyScenery
extends Control
## The painted landscape behind the Courtyard (src/screens/peaks.js): the sky, the sun, the clouds, five ridges of
## mountains with their trees, the pagoda, the birds, the ledge the hero stands on, the grass and the blossoming
## branches, painted once into a panorama (the same fixed random numbers, so the same picture) and scaled to the
## screen, with its grain; the Courtyard's veil and the backing of the side bar and the title over it, and the
## falling petals drawn each frame (peaks.js leaves). Its colours and counts are data (data/view/lobby_scene.json
## "scenery", "veil", "backing", "petals"). Painted again only when the screen's shape changes. Takes no input.

const GRAIN_SHADER: String = """shader_type canvas_item;
uniform vec2 cells = vec2(1600.0, 900.0);
uniform float amount = 8.0;
void fragment() {
	vec2 p = floor(UV * cells);
	float n = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
	COLOR = vec4(texture(TEXTURE, UV).rgb + (n * 2.0 - 1.0) * amount / 255.0, 1.0);
}
"""

## The panorama: painted once into its own viewport.
var paint: SubViewport
var painter: Painter
var view: TextureRect
var veil: TextureRect
var petals: Petals
## Times painted (tests).
var painted: int = 0

static var _grain: Shader = null


func _init() -> void:
	name = "Scenery"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	var sc: Dictionary = LobbyScene.part("scenery")
	paint = SubViewport.new()
	paint.name = "Panorama"
	paint.disable_3d = true
	paint.transparent_bg = false
	paint.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(paint)
	painter = Painter.new()
	painter.sc = sc
	paint.add_child(painter)
	view = TextureRect.new()
	view.name = "View"
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	view.texture = paint.get_texture()
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.stretch_mode = TextureRect.STRETCH_SCALE
	view.set_anchors_preset(Control.PRESET_FULL_RECT)
	view.material = grain_material(LobbyScene.num(sc, "grain", 8.0))
	add_child(view)
	# style.css #hall[data-page=court]: clear to 55% of the height, then darker to the foot.
	var v: Array[Color] = LobbyScene.cols(LobbyScene.data(), "veil")
	veil = TextureRect.new()
	veil.name = "Veil"
	veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	veil.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	veil.stretch_mode = TextureRect.STRETCH_SCALE
	veil.set_anchors_preset(Control.PRESET_FULL_RECT)
	if v.size() == 3:
		var g: Gradient = Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.55, 1.0])
		g.colors = PackedColorArray(v)
		var t: GradientTexture2D = GradientTexture2D.new()
		t.gradient = g
		t.width = 4
		t.height = 128
		t.fill_from = Vector2(0.5, 0.0)
		t.fill_to = Vector2(0.5, 1.0)
		veil.texture = t
	add_child(veil)
	_build_backing(LobbyScene.part("backing"))
	petals = Petals.new()
	petals.setup(LobbyScene.part("petals"))
	add_child(petals)


## A dark backing behind the side bar and along the top (lobby_scene.json "backing"), so their labels and the title
## read against the bright sky; it fades out, so the painting shows through.
func _build_backing(d: Dictionary) -> void:
	var c: Color = LobbyScene.col(d, "color", Color("#0b1719"))
	var left: TextureRect = _shade_rect("Backing left", c, LobbyScene.num(d, "left_alpha", 0.72), LobbyScene.num(d, "left_hold", 0.55), true)
	left.anchor_bottom = 1.0
	left.offset_right = LobbyScene.num(d, "left", 150.0)
	add_child(left)
	var top: TextureRect = _shade_rect("Backing top", c, LobbyScene.num(d, "top_alpha", 0.6), 0.0, false)
	top.anchor_right = 1.0
	top.offset_bottom = LobbyScene.num(d, "top", 66.0)
	add_child(top)


## A rect shaded from c at alpha (held to hold of its size) to clear, across (across) or down.
static func _shade_rect(n: String, c: Color, alpha: float, hold: float, across: bool) -> TextureRect:
	var g: Gradient = Gradient.new()
	g.offsets = PackedFloat32Array([0.0, clampf(hold, 0.0, 0.99), 1.0])
	g.colors = PackedColorArray([Color(c, alpha), Color(c, alpha), Color(c, 0.0)])
	var t: GradientTexture2D = GradientTexture2D.new()
	t.gradient = g
	t.width = 128 if across else 4
	t.height = 4 if across else 128
	t.fill_from = Vector2(0.0, 0.5) if across else Vector2(0.5, 0.0)
	t.fill_to = Vector2(1.0, 0.5) if across else Vector2(0.5, 1.0)
	var r: TextureRect = TextureRect.new()
	r.name = n
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.texture = t
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_SCALE
	return r


## The grain over the panorama (peaks.js: each pixel lighter or darker by up to amount of 255).
static func grain_material(amount: float) -> ShaderMaterial:
	if _grain == null:
		_grain = Shader.new()
		_grain.code = GRAIN_SHADER
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _grain
	m.set_shader_parameter("amount", amount)
	return m


func _notification(what: int) -> void:
	if what == NOTIFICATION_RESIZED or what == NOTIFICATION_VISIBILITY_CHANGED or what == NOTIFICATION_ENTER_TREE:
		_fit()


## Paints the panorama again when the screen's shape has changed (peaks.js vista: W-H).
func _fit() -> void:
	if size.x < 1.0 or size.y < 1.0:
		return
	var w: int = int(LobbyScene.num(painter.sc, "width", 1600.0))
	var shape: Vector2i = Vector2i(w, maxi(1, roundi(w * size.y / size.x)))
	if shape == paint.size and painted > 0:
		return
	paint.size = shape
	painter.w = float(shape.x)
	painter.h = float(shape.y)
	painter.queue_redraw()
	paint.render_target_update_mode = SubViewport.UPDATE_ONCE
	(view.material as ShaderMaterial).set_shader_parameter("cells", Vector2(shape))
	painted += 1


func _process(_delta: float) -> void:
	if is_visible_in_tree():
		petals.queue_redraw()


## peaks.js leaves: the petals falling over the landscape, drawn each frame.
class Petals:
	extends Control
	var count: int = 58
	var colors: Array[Color] = []
	var _shape: PackedVector2Array = PackedVector2Array()

	func setup(d: Dictionary) -> void:
		name = "Petals"
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_preset(Control.PRESET_FULL_RECT)
		count = int(LobbyScene.num(d, "count", 58.0))
		colors = LobbyScene.cols(d, "colors")
		if colors.is_empty():
			colors.append(Color.WHITE)
		for k: int in 10:
			var a: float = TAU * k / 10.0
			_shape.append(Vector2(cos(a), sin(a)))

	func _draw() -> void:
		var t: float = Time.get_ticks_msec() / 1000.0
		var w: float = maxf(1.0, size.x)
		var h: float = maxf(1.0, size.y)
		var pts: PackedVector2Array = PackedVector2Array()
		pts.resize(_shape.size())
		for i: int in count:
			var at: Vector2 = Vector2(fposmod(i * 317 + t * 33.0 + sin(t + i) * 22.0, w),
					fposmod(i * 139 + t * (24 + i % 25), h))
			var turn: Transform2D = Transform2D(t * 1.5 + i, at)
			var rx: float = 2.0 + sin(t + i)
			for k: int in _shape.size():
				pts[k] = turn * Vector2(_shape[k].x * rx, _shape[k].y * 7.0)
			draw_colored_polygon(pts, colors[i % colors.size()])


## Paints the panorama (peaks.js mountains), once per shape, as triangles in the order the browser game paints.
class Painter:
	extends Node2D
	var sc: Dictionary = {}
	var w: float = 1600.0
	var h: float = 900.0
	var _seed: int = 791
	var _pts: PackedVector2Array = PackedVector2Array()
	var _cols: PackedColorArray = PackedColorArray()
	var _idx: PackedInt32Array = PackedInt32Array()

	func _rand() -> float:
		_seed = _seed * 16807 % 2147483647
		return _seed / 2147483647.0

	## A filled shape of one colour (canvas fill: closed, non-zero; these shapes do not cross themselves).
	func shape(c: Color, a: PackedVector2Array) -> void:
		var tri: PackedInt32Array = Geometry2D.triangulate_polygon(a)
		if tri.is_empty():
			# A shape too thin to cut into triangles: a fan from its first corner.
			for i: int in range(1, a.size() - 1):
				tri.append_array([0, i, i + 1])
		var o: int = _pts.size()
		_pts.append_array(a)
		for i: int in a.size():
			_cols.append(c)
		for i: int in tri:
			_idx.append(o + i)

	## A quad with a colour at each corner (the gradients: the colour runs straight along y, so it is exact).
	func quad(a: Vector2, b: Vector2, c: Vector2, d: Vector2, ca: Color, cb: Color, cc: Color, cd: Color) -> void:
		var o: int = _pts.size()
		_pts.append_array([a, b, c, d])
		_cols.append_array([ca, cb, cc, cd])
		_idx.append_array([o, o + 1, o + 2, o, o + 2, o + 3])

	func _col(key: String, fallback: Color) -> Color:
		return LobbyScene.col(sc, key, fallback)

	static func _fade(y: float, a: float, b: float, top: Color, bottom: Color) -> Color:
		return top.lerp(bottom, clampf((y - a) / (b - a), 0.0, 1.0)) if b != a else top

	func _draw() -> void:
		_pts.clear()
		_cols.clear()
		_idx.clear()
		_seed = int(LobbyScene.num(sc, "seed", 791.0))
		var y0: float = h * LobbyScene.num(sc, "ground", 0.81)
		var x0: float = LobbyScene.num(sc, "ledge_x", 432.0)
		var sky: Array[Color] = LobbyScene.cols(sc, "sky")
		if sky.size() < 2:
			sky = [Color("#abb9ad"), Color("#ffe4b4")]
		quad(Vector2(0, 0), Vector2(w, 0), Vector2(w, y0), Vector2(0, y0), sky[0], sky[0], sky[1], sky[1])
		quad(Vector2(0, y0), Vector2(w, y0), Vector2(w, h), Vector2(0, h), sky[1], sky[1], sky[1], sky[1])
		# The sun, its colour running down it.
		var sun: Array[Color] = LobbyScene.cols(sc, "sun")
		if sun.size() < 2:
			sun = [Color("#ca4229"), Color("#eb9861")]
		var sx: float = x0 + 145.0
		var sy: float = y0 * 0.38
		var r: float = minf(194.0, y0 * 0.29)
		var o: int = _pts.size()
		_pts.append(Vector2(sx, sy))
		_cols.append(sun[0].lerp(sun[1], 0.5))
		for k: int in 65:
			var p: Vector2 = Vector2(sx, sy) + Vector2.from_angle(TAU * k / 64.0) * r
			_pts.append(p)
			_cols.append(_fade(p.y, sy - r, sy + r, sun[0], sun[1]))
			if k > 0:
				_idx.append_array([o, o + k, o + k + 1])
		var cloud: Color = _col("cloud", Color("#fff2cc4a"))
		for j: int in int(LobbyScene.num(sc, "clouds", 70.0)):
			var x: float = _rand() * w
			var y: float = _rand() * y0 * 0.72
			shape(cloud, [Vector2(x - 350, y), Vector2(x + 80, y - 5), Vector2(x + 240, y), Vector2(x + 70, y + 4)])
		var ridges: Array[Color] = LobbyScene.cols(sc, "ridges")
		var fade_to: Color = _col("ridge_fade", Color("#e5dfc4"))
		var fade_last: Color = _col("ridge_fade_last", Color("#0c252b"))
		var streak: Color = _col("streak", Color("#112c310e"))
		var trees_from: int = int(LobbyScene.num(sc, "trees_from", 2.0))
		var chance: float = LobbyScene.num(sc, "tree_chance", 0.45)
		for j: int in ridges.size():
			var base: float = y0 * (0.39 + 0.17 * j)
			var noise: float = 0.0
			var k: Color = ridges[j]
			var line: PackedVector2Array = PackedVector2Array()
			# The ridge's own shapes (its trees) are painted before it, as in the browser game.
			var x: int = 0
			while x <= int(w):
				noise = noise * 0.96 + _rand() * 14.0 - 7.0
				var y: float = base + noise + y0 * (0.11 * sin(x / 117.0 + j * 2) + 0.05 * cos(x / 41.0 + j) + 0.08 * sin(x / 237.0))
				if j == 3 and x < 355:
					y -= y0 * 0.22 * (1.0 - x / 355.0)
				line.append(Vector2(x, y))
				if j >= trees_from and _rand() < chance:
					_tree(x, y + 6.0, 12.0 + _rand() * j * 15.0, k)
				x += 3
			line.append(Vector2(w, line[line.size() - 1].y))
			_ridge(line, base - y0 * 0.17, base + y0 * 0.21, k, fade_last if j == ridges.size() - 1 else fade_to)
			for i: int in line.size() - 1:
				var p: Vector2 = line[i]
				shape(streak, [p, Vector2(p.x - 40.0, p.y + _rand() * 170.0), Vector2(p.x + 8.0, p.y + 3.0)])
		_pagoda(y0)
		var bird: Color = _col("bird", Color("#172f32"))
		for j: int in int(LobbyScene.num(sc, "birds", 13.0)):
			var x: float = 620.0 + _rand() * 330.0
			var y: float = 45.0 + _rand() * y0 * 0.29
			var s: float = 4.0 + _rand() * 10.0
			shape(bird, [Vector2(x - s, y - 6), Vector2(x, y), Vector2(x + s, y - 6), Vector2(x, y + 3)])
		shape(_col("ledge", Color("#10272d")), [Vector2(0, y0 + 45), Vector2(x0 - 220, y0 + 4), Vector2(x0 + 190, y0 - 5),
				Vector2(x0 + 270, y0 + 32), Vector2(x0 + 202, y0 + 72), Vector2(x0 + 330, h), Vector2(0, h)])
		var grass: Color = _col("grass_color", Color("#d3c79222"))
		for j: int in int(LobbyScene.num(sc, "grass", 420.0)):
			var x: float = _rand() * (x0 + 210.0)
			var y: float = y0 + _rand() * 118.0
			shape(grass, [Vector2(x, y), Vector2(x + _rand() * 70.0, y + 4), Vector2(x + 7, y + 6)])
		_twig(-30, 32, 0.06, 147, 21)
		_twig(-26, 130, -0.31, 105, 14)
		_twig(w + 28, 90, 3.3, 220, 27)
		RenderingServer.canvas_item_add_triangle_array(get_canvas_item(), _idx, _pts, _cols)
		_pts.clear()
		_cols.clear()
		_idx.clear()

	## A ridge filled down to the foot, its colour fading from k (from top) to bottom (at end) and flat after.
	func _ridge(line: PackedVector2Array, top: float, end: float, k: Color, bottom: Color) -> void:
		for i: int in line.size() - 1:
			var a: Vector2 = line[i]
			var b: Vector2 = line[i + 1]
			var a1: float = maxf(a.y, top)
			var b1: float = maxf(b.y, top)
			var a2: float = maxf(a.y, end)
			var b2: float = maxf(b.y, end)
			var ca: Color = _fade(a.y, top, end, k, bottom)
			var cb: Color = _fade(b.y, top, end, k, bottom)
			var ca1: Color = _fade(a1, top, end, k, bottom)
			var cb1: Color = _fade(b1, top, end, k, bottom)
			if a1 > a.y or b1 > b.y:
				quad(a, b, Vector2(b.x, b1), Vector2(a.x, a1), ca, cb, cb1, ca1)
			quad(Vector2(a.x, a1), Vector2(b.x, b1), Vector2(b.x, b2), Vector2(a.x, a2), ca1, cb1, bottom, bottom)
			quad(Vector2(a.x, a2), Vector2(b.x, b2), Vector2(b.x, h), Vector2(a.x, h), bottom, bottom, bottom, bottom)

	func _tree(x: float, y: float, s: float, k: Color) -> void:
		shape(k, [Vector2(x - 2, y), Vector2(x, y - s), Vector2(x + 3, y)])
		for j: int in 7:
			var b: float = s * (0.07 + j * 0.03)
			var v: float = y - s + j * s * 0.12
			shape(k, [Vector2(x, v - s * 0.14), Vector2(x - b, v + s * 0.14), Vector2(x, v + s * 0.09), Vector2(x + b, v + s * 0.18)])

	func _pagoda(y0: float) -> void:
		var dark: Color = _col("pagoda", Color("#172f32"))
		var lamp: Color = _col("lamps", Color("#f8b563"))
		var to: Transform2D = Transform2D(0.0, Vector2(0.85, 0.85), 0.0, Vector2(155.0, y0 * 0.68))
		shape(dark, to * PackedVector2Array([Vector2(-6, 0), Vector2(0, -335), Vector2(6, 0)]))
		for i: int in 5:
			var y: float = -i * 49.0
			var b: float = 65.0 - i * 7.0
			shape(dark, to * _rect(-b, y - 48.0, b * 2.0, 53.0))
			shape(dark, to * PackedVector2Array([Vector2(-b * 1.65, y - 63), Vector2(-b, y - 57), Vector2(0, y - 91),
					Vector2(b, y - 57), Vector2(b * 1.65, y - 63), Vector2(b, y - 40), Vector2(-b, y - 40)]))
			for j: int in range(-2, 3):
				shape(lamp, to * _rect(j * b * 0.34 - 3.0, y - 31.0, 6.0, 14.0))

	static func _rect(x: float, y: float, rw: float, rh: float) -> PackedVector2Array:
		return PackedVector2Array([Vector2(x, y), Vector2(x + rw, y), Vector2(x + rw, y + rh), Vector2(x, y + rh)])

	func _twig(x: float, y: float, a: float, length: float, t: float) -> void:
		var to: Vector2 = Vector2(x + cos(a) * length, y + sin(a) * length)
		shape(_col("twig", Color("#15292b")), [Vector2(x, y - t), Vector2(x, y + t), Vector2(to.x, to.y + t * 0.6), Vector2(to.x, to.y - t * 0.6)])
		if t > 2.0:
			_twig(to.x, to.y, a + _rand() * 0.65 - 0.35, length * 0.78, t * 0.64)
			_twig(to.x, to.y, a + _rand() * 1.9 - 1.0, length * 0.66, t * 0.59)
			return
		var bl: Array[Color] = LobbyScene.cols(sc, "blossoms")
		if bl.is_empty():
			bl = [Color("#a13824")]
		for i: int in int(LobbyScene.num(sc, "blossoms_per_tip", 24.0)):
			var u: float = to.x + (_rand() - 0.5) * 105.0
			var v: float = to.y + _rand() * 42.0
			shape(bl[i % bl.size()], [Vector2(u, v), Vector2(u - 11, v - 10), Vector2(u, v - 6), Vector2(u + 4, v - 17),
					Vector2(u + 7, v - 5), Vector2(u + 17, v - 9), Vector2(u + 10, v + 3)])
