class_name HeroPortrait
extends Control
## A hero's portrait (figures.js heroPortraits, the hall's court-pick, hero-card and hero-big pictures, the recruit
## dialog's and the HUD's): the picture the roster names under "portrait" (data/account/roster.json), cropped to fill
## the box as the page's object-fit: cover with the picture's top fifth kept (object-position 50% 20%), in a circle
## for the HUD. A locked hero is drawn grey and dark (the page's grayscale(1) brightness(.55)). When a hero names no
## picture, or the picture is missing, a plain card in the hero's colour with the name's first letter takes its place,
## so a new hero shows without art. Only drawn: it takes no mouse, so the button under it gets the press.

const _CIRCLE_POINTS: int = 48

static var _tex: Dictionary = {}
static var _grey: Dictionary = {}

var hero: int = 0:
	set(v):
		hero = v
		queue_redraw()
var locked: bool = false:
	set(v):
		locked = v
		queue_redraw()
var circle: bool = false:
	set(v):
		circle = v
		queue_redraw()
## The border's colour (none when its alpha is 0).
var border: Color = Color(0.0, 0.0, 0.0, 0.0):
	set(v):
		border = v
		queue_redraw()
## How far down the picture the crop sits (the page's object-position y: 0.2 for cards, 0.22 for the HUD).
var focus_y: float = 0.2


static func make(i: int, w: float, h: float) -> HeroPortrait:
	var p: HeroPortrait = HeroPortrait.new()
	p.hero = i
	p.custom_minimum_size = Vector2(w, h)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


## The path the roster gives for a hero ("" for none).
static func path(i: int) -> String:
	return str(TestAccount.hero(i).get("portrait", ""))


## The hero's picture, loaded once; null when the roster names none or the file is not there (the plain card then).
static func texture(i: int) -> Texture2D:
	return texture_at(path(i))


## The picture at a path, loaded once; null for "" or a file that is not there.
static func texture_at(p: String) -> Texture2D:
	if p == "":
		return null
	if not _tex.has(p):
		_tex[p] = load(p) as Texture2D if ResourceLoader.exists(p) else null
	return _tex[p]


## The locked look: the picture in grey at 55 % brightness, made once. Where the picture's pixels cannot be read
## (a renderer that keeps none), the picture itself is given back and drawn darkened instead.
static func grey_texture(i: int) -> Texture2D:
	var t: Texture2D = texture(i)
	if t == null:
		return null
	var p: String = path(i)
	if not _grey.has(p):
		var img: Image = t.get_image()
		if img == null or img.is_empty():
			_grey[p] = t
		else:
			img = img.duplicate() as Image
			if img.is_compressed():
				img.decompress()
			img.adjust_bcs(0.55, 1.0, 0.0)
			_grey[p] = ImageTexture.create_from_image(img)
	return _grey[p]


func _draw() -> void:
	var r: Rect2 = Rect2(Vector2.ZERO, size)
	if r.size.x <= 0.0 or r.size.y <= 0.0:
		return
	var t: Texture2D = grey_texture(hero) if locked else texture(hero)
	var shade: Color = Color(0.55, 0.55, 0.55) if locked and t == texture(hero) else Color.WHITE
	var hc: Color = TestAccount.hero_color(hero)
	if t == null:
		_plain(r, hc)
	else:
		var src: Rect2 = _cover(t.get_size(), r.size)
		if circle:
			var pts: PackedVector2Array = _ring(r)
			var uvs: PackedVector2Array = PackedVector2Array()
			var ts: Vector2 = t.get_size()
			for q: Vector2 in pts:
				var f: Vector2 = (q - r.position) / r.size
				uvs.append((src.position + f * src.size) / ts)
			draw_colored_polygon(pts, shade, uvs, t)
		else:
			draw_texture_rect_region(t, r, src, shade)
	if border.a > 0.0:
		if circle:
			var s: UiShapes = UiShapes.new()
			s.ring(r.get_center(), minf(r.size.x, r.size.y) * 0.5 - 1.0, 2.0, border)
			s.flush(self)
		else:
			draw_rect(r.grow(-1.0), border, false, 2.0)


## The part of the picture that fills the box: as much as fits at the box's shape, centred across and focus_y down.
func _cover(ts: Vector2, box: Vector2) -> Rect2:
	var k: float = maxf(box.x / ts.x, box.y / ts.y)
	var s: Vector2 = box / k
	return Rect2(Vector2((ts.x - s.x) * 0.5, (ts.y - s.y) * focus_y), s)


func _ring(r: Rect2) -> PackedVector2Array:
	var pts: PackedVector2Array = PackedVector2Array()
	var c: Vector2 = r.get_center()
	var rad: float = minf(r.size.x, r.size.y) * 0.5
	for k: int in _CIRCLE_POINTS:
		var a: float = TAU * float(k) / float(_CIRCLE_POINTS)
		pts.append(c + Vector2(cos(a), sin(a)) * rad)
	return pts


## No picture: the hero's colour, dim, with the first letter of the name.
func _plain(r: Rect2, hc: Color) -> void:
	var fill: Color = Color(hc.r * 0.25, hc.g * 0.25, hc.b * 0.25, 1.0)
	var ink: Color = Color(0.6, 0.6, 0.6) if locked else hc
	if circle:
		draw_circle(r.get_center(), minf(r.size.x, r.size.y) * 0.5, fill)
	else:
		draw_rect(r, fill)
	var f: Font = GameTheme.font("heading")
	if f == null:
		f = get_theme_default_font()
	var letter: String = TestAccount.hero_name(hero).left(1)
	var fs: int = maxi(8, int(minf(r.size.x, r.size.y) * 0.5))
	var ts: Vector2 = f.get_string_size(letter, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs)
	draw_string(f, Vector2(r.get_center().x - ts.x * 0.5, r.get_center().y + f.get_ascent(fs) * 0.5 - f.get_descent(fs) * 0.5),
			letter, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, ink)
