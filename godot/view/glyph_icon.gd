class_name GlyphIcon
extends Control
## A glyph in a ring, the browser game's mark for an art, a boon, a gift, a page or a stage (style.css .glyph,
## hall.js artGlyph, hud.js hudGlyph): the glyph in the serif font and its colour, on a dark disc that glows in the
## colour, with a ring at 65 %. awake adds a gold ring (.awake); fused a gold ring, a dark gap and a ring in the
## colour (.fused, a union); locked is grey (.locked). As a tile (style.css .tile, hall.js hallTileHtml: an item) it
## is a rounded square with a 2 px border in the colour, the tier at the bottom left, the plus at the top right, 锁
## when the item is locked and a NEW tag when it is new.
## The glyph and colour always come from data (arts.json, events.json, ascent.json, account.json's slots, the view's
## icons.json); a def with none gets the browser game's default, a gold star (its ✦, drawn ★ here). Only drawn: it
## takes no mouse.

const ICONS: String = "res://data/view/icons.json"
const _N: int = 48
const INK: Color = Color(0.047058824, 0.105882354, 0.11764706)

static var _icons: Dictionary = {}

var picture: Texture2D:
	set(v):
		picture = v
		queue_redraw()

var glyph: String = "":
	set(v):
		glyph = v
		queue_redraw()
var color: Color = Color.WHITE:
	set(v):
		color = v
		queue_redraw()
## "", "awake", "fused" or "locked".
var look: String = "":
	set(v):
		look = v
		queue_redraw()
## Drawn as an item tile (a rounded square).
var tile: bool = false
## A tile's corner marks: the tier ("T3"), the plus ("+2"), whether it is locked (锁) and new (NEW).
var tier: String = ""
var plus: String = ""
var item_locked: bool = false
var fresh: bool = false
## The glyph's size against the icon's: 24 / 44 for a ring as the page sets it, 26 / 58 for a tile.
var text_scale: float = 0.545


## The view's own icon data (data/view/icons.json): the rail's page glyphs, the stages' looks, the cards that have no
## glyph of their own, and the default.
static func icons() -> Dictionary:
	if _icons.is_empty():
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(ICONS))
		if p.ok and p.value is Dictionary:
			_icons = p.value
	return _icons


## The default glyph and colour (hud.js hudGlyph: ✦ in gold).
static func fallback() -> Dictionary:
	var f: Variant = icons().get("fallback", null)
	return f if f is Dictionary else {"glyph": "★", "color": "#deb978"}


## An icon of size px for def (anything with "glyph" and "color"; either missing takes the default).
static func make(def: Dictionary, px: float, look_name: String = "") -> GlyphIcon:
	var g: GlyphIcon = GlyphIcon.new()
	var fb: Dictionary = fallback()
	g.glyph = str(def.get("glyph", "")) if str(def.get("glyph", "")) != "" else str(fb.get("glyph", "★"))
	g.color = parse_color(def.get("color", null), parse_color(fb.get("color", null), Color.WHITE))
	g.look = look_name
	g.picture = ItemIcons.catalog(str(def.get("id", "")))
	g.custom_minimum_size = Vector2(px, px)
	g.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return g


## One of the view's own marks (icons.json "marks": what the HUD and the results count), as an icon of size px.
static func mark(name: String, px: float) -> GlyphIcon:
	var g: GlyphIcon = make(mark_def(name), px)
	g.picture = mark_picture(name)
	return g


static func mark_def(name: String) -> Dictionary:
	var all: Variant = icons().get("marks", null)
	var d: Variant = (all as Dictionary).get(name, null) if all is Dictionary else null
	return d if d is Dictionary else {}


## A mark's painting: the art's (id) or the piece of gear's (gear) that the data names.
static func mark_picture(name: String) -> Texture2D:
	var d: Dictionary = mark_def(name)
	return ItemIcons.gear_named(str(d["gear"])) if d.has("gear") else ItemIcons.catalog(str(d.get("id", "")))


## A square painting cropped to a disc, drawn on any control from its _draw. The caller keeps tex (a
## drawing does not: a picture nothing holds shows as white).
static func draw_disc(on: Control, c: Vector2, rad: float, tex: Texture2D, tint: Color) -> void:
	var points: PackedVector2Array = PackedVector2Array()
	var uv: PackedVector2Array = PackedVector2Array()
	for i: int in _N:
		var unit: Vector2 = Vector2.from_angle(TAU * i / _N)
		points.append(c + unit * rad)
		uv.append(Vector2.ONE * 0.5 + unit * 0.5)
	on.draw_colored_polygon(points, tint, uv, tex)


## An item tile (hall.js hallTileHtml) of size px: the slot's glyph in the rarity's colour.
static func make_tile(slot_glyph: String, rarity_color: Color, px: float) -> GlyphIcon:
	var g: GlyphIcon = make({"glyph": slot_glyph if slot_glyph != "" else "?", "color": rarity_color}, px)
	g.tile = true
	g.text_scale = 0.46
	return g


static func parse_color(v: Variant, fb: Color) -> Color:
	if v is Color:
		return v
	var s: String = str(v) if v != null else ""
	return Color.html(s) if s != "" and Color.html_is_valid(s) else fb


func _draw() -> void:
	var r: Rect2 = Rect2(Vector2.ZERO, size)
	var side: float = minf(r.size.x, r.size.y)
	if side <= 0.0:
		return
	var c: Vector2 = r.get_center()
	var off: bool = look == "locked"
	var ink: Color = Color(1.0, 1.0, 1.0, 0.19) if off else color
	if tile:
		_tile(r, c, side)
	else:
		var rad: float = side * 0.5
		var s: UiShapes = UiShapes.new()
		if look == "fused":
			s.disc(c, rad + 8.0, Color(color, 0.12))
			s.ring(c, rad + 4.5, 1.0, color)
			s.disc(c, rad + 4.0, INK)
			s.ring(c, rad + 1.0, 2.0, GameTheme.color("gold2"))
		elif look == "awake":
			s.disc(c, rad + 3.0, Color(GameTheme.color("gold2"), 0.25))
			s.ring(c, rad + 1.0, 2.0, GameTheme.color("gold2"))
		s.disc(c, rad, INK)
		var painted: bool = picture != null and not off
		if not off:
			# The page's radial gradient: the colour at 30 % near the top, fading into the ink.
			var hi: Vector2 = c + Vector2(0.0, -rad * 0.15)
			for k: int in 4:
				var f: float = 1.0 - float(k) / 4.0
				s.disc(hi, rad * (0.35 + 0.55 * f), Color(color, 0.08))
		if painted:
			s.flush(self)
			# Crop the square painting to the existing ring, preserving its state and rarity marks.
			draw_disc(self, c, rad - 0.5, picture, Color.WHITE)
		s.ring(c, rad - 0.5, 1.0, Color(1.0, 1.0, 1.0, 0.13) if off else Color(color, 0.65))
		s.flush(self)
	if picture == null or off:
		_text(glyph, c, side * text_scale, ink, true)


func _tile(r: Rect2, c: Vector2, side: float) -> void:
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = INK
	sb.set_corner_radius_all(6)
	sb.set_border_width_all(2)
	sb.border_color = color
	sb.anti_aliasing = true
	draw_style_box(sb, r)
	var hi: Vector2 = c + Vector2(0.0, -side * 0.08)
	var s: UiShapes = UiShapes.new()
	for k: int in 4:
		var f: float = 1.0 - float(k) / 4.0
		s.disc(hi, side * (0.18 + 0.24 * f), Color(color, 0.09))
	s.flush(self)
	if picture != null:
		draw_texture_rect(picture, Rect2(c - Vector2.ONE * side * 0.5, Vector2.ONE * side).grow(-3.0), false)
	var small: int = maxi(8, int(side * 0.18))
	if tier != "":
		_corner(tier, Vector2(r.position.x + 4.0, r.end.y - 3.0), small, Color(1.0, 1.0, 1.0, 0.82), false)
	if plus != "":
		_corner(plus, Vector2(r.end.x - 4.0, r.position.y + 3.0 + float(small)), small, Color.WHITE, true)
	if item_locked:
		_corner("锁", Vector2(r.end.x - 4.0, r.end.y - 3.0), small, GameTheme.color("gold2"), true)
	if fresh:
		var f: Font = get_theme_default_font()
		var fs: int = maxi(7, int(side * 0.14))
		var w: float = f.get_string_size("NEW", HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x + 8.0
		var box: Rect2 = Rect2(Vector2(c.x - w * 0.5, r.position.y - fs * 0.6), Vector2(w, float(fs) * 1.5))
		draw_rect(box, GameTheme.color("jade"))
		draw_string(f, Vector2(box.position.x + 4.0, box.position.y + f.get_ascent(fs) + 1.0), "NEW", HORIZONTAL_ALIGNMENT_LEFT,
				-1.0, fs, INK)


func _corner(t: String, at: Vector2, fs: int, ink: Color, right: bool) -> void:
	var f: Font = get_theme_default_font()
	var w: float = f.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x
	var p: Vector2 = Vector2(at.x - w if right else at.x, at.y - f.get_descent(fs))
	draw_string_outline(f, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, 3, Color(0.0, 0.0, 0.0, 0.8))
	draw_string(f, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, ink)


## The glyph centred on c in the heading (serif) font, a soft glow of its colour behind it.
func _text(t: String, c: Vector2, px: float, ink: Color, glow: bool) -> void:
	var s: String = GameFont.shown(t)
	if s == "":
		return
	var f: Font = GameTheme.font("heading")
	if f == null:
		f = get_theme_default_font()
	var fs: int = maxi(6, int(px))
	var w: float = f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs).x
	var p: Vector2 = Vector2(c.x - w * 0.5, c.y + (f.get_ascent(fs) - f.get_descent(fs)) * 0.5)
	if glow and look != "locked":
		draw_string_outline(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, maxi(2, int(fs / 6.0)), Color(ink, 0.25))
	draw_string(f, p, s, HORIZONTAL_ALIGNMENT_LEFT, -1.0, fs, ink)
