class_name LobbyScenery
extends Control
## The picture behind the Courtyard (src/screens/peaks.js vista): the sect hall over a dark fill, fitted to the screen
## (covering it on a wide screen; a band at the top, fading into the fill, on a narrow one); the Courtyard's veil and
## the backing of the side bar and the title over it, and the falling petals drawn each frame (peaks.js leaves). Where
## the picture sits, its colours and counts are data (data/view/lobby_scene.json "scenery", "veil", "backing",
## "petals"). Takes no input.

const GRAIN_SHADER: String = """shader_type canvas_item;
uniform vec2 cells = vec2(1600.0, 900.0);
uniform float amount = 8.0;
void fragment() {
	vec2 p = floor(UV * cells);
	float n = fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
	COLOR = vec4(texture(TEXTURE, UV).rgb + (n * 2.0 - 1.0) * amount / 255.0, 1.0);
}
"""

## The picture, fitted to the screen.
var view: Vista
var veil: TextureRect
var petals: Petals

static var _grain: Shader = null


func _init() -> void:
	name = "Scenery"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_preset(Control.PRESET_FULL_RECT)
	view = Vista.new()
	view.setup(LobbyScene.part("scenery"))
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


## A grain over a picture (each pixel lighter or darker by up to amount of 255); the hero's box uses it.
static func grain_material(amount: float) -> ShaderMaterial:
	if _grain == null:
		_grain = Shader.new()
		_grain.code = GRAIN_SHADER
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _grain
	m.set_shader_parameter("amount", amount)
	return m


func _process(_delta: float) -> void:
	if is_visible_in_tree():
		petals.queue_redraw()


## peaks.js leaves: the petals falling over the landscape, drawn each frame.
class Petals:
	extends Control
	var count: int = 58
	var colors: Array[Color] = []
	var _shape: PackedVector2Array = PackedVector2Array()
	var _all: UiShapes = UiShapes.new()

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
			_all.convex(pts, colors[i % colors.size()])
		_all.flush(self)


## peaks.js vista: the sect hall picture over the dark fill. Drawn again when the screen changes size.
class Vista:
	extends Control
	var picture: Texture2D = null
	var fill: Color = Color("#0b1719")
	var sc: Dictionary = {}

	func setup(d: Dictionary) -> void:
		name = "View"
		sc = d
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_preset(Control.PRESET_FULL_RECT)
		fill = LobbyScene.col(d, "fill", Color("#0b1719"))
		var p: String = str(d.get("picture", ""))
		if p != "" and ResourceLoader.exists(p):
			picture = load(p) as Texture2D

	func _notification(what: int) -> void:
		if what == NOTIFICATION_RESIZED:
			queue_redraw()

	## Whether a screen this wide takes the narrow band (peaks.js: 760 pixels or fewer).
	func narrow(w: float) -> bool:
		return w <= LobbyScene.num(sc, "narrow", 760.0)

	## Where the picture is drawn on a screen of size s (peaks.js vista), for a picture of this aspect (width / height).
	func place(s: Vector2, aspect: float) -> Rect2:
		if narrow(s.x):
			var band: float = s.y * LobbyScene.num(sc, "band", 0.38)
			var bw: float = maxf(s.x, band * aspect)
			var bh: float = bw / aspect
			return Rect2(minf(0.0, s.x * 0.5 - bw * LobbyScene.num(sc, "band_x", 0.26)),
					(band - bh) * LobbyScene.num(sc, "band_y", 0.8), bw, bh)
		var w: float = maxf(s.x, s.y * aspect)
		var h: float = w / aspect
		var at: Vector2 = LobbyScene.vec2(sc, "at", Vector2(0.27, 0.81))
		return Rect2((s.x - w) * at.x, (s.y - h) * at.y, w, h)

	func _draw() -> void:
		draw_rect(Rect2(Vector2.ZERO, size), fill)
		if picture == null or picture.get_height() < 1:
			return
		draw_texture_rect(picture, place(size, float(picture.get_width()) / float(picture.get_height())), false)
		if not narrow(size.x):
			return
		# The band fades into the fill from band_fade of the height to its foot, and the fill holds below it.
		var top: float = size.y * LobbyScene.num(sc, "band_fade", 0.3)
		var foot: float = size.y * LobbyScene.num(sc, "band", 0.38)
		var clear: Color = Color(fill, 0.0)
		draw_polygon(PackedVector2Array([Vector2(0, top), Vector2(size.x, top), Vector2(size.x, foot), Vector2(0, foot)]),
				PackedColorArray([clear, clear, fill, fill]))
		draw_rect(Rect2(0.0, foot, size.x, maxf(0.0, size.y - foot)), fill)
