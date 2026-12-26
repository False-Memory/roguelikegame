class_name GameTheme
extends RefCounted
## The look of every menu and screen, in one place: data/view/theme.json (the palette, the fonts, the boxes and what
## each control type and variation uses) built once into one Godot Theme. install() merges it into Godot's default
## theme, so every Control made anywhere (the Sect Hall, the HUD, a screen added later, a node outside the tree in
## the tests) gets the look without code of its own; a control picks a variation by its theme_type_variation
## (PrimaryButton, TileButton, HeadingLabel, ...). The palette and the boxes are also there for code that draws
## (color(), box()). Built once: nothing here runs per frame. The JavaScript original is styles/style.css.

const PATH: String = "res://data/view/theme.json"
## The theme type that holds the boxes by name (box()).
const BOX_TYPE: String = "GameBox"

static var _theme: Theme = null
static var _data: Dictionary = {}
static var _read: bool = false
static var _palette: Dictionary = {}
static var _installed: bool = false
static var _rule: Texture2D = null
static var _backdrop: Texture2D = null


## The data as read, once (an empty Dictionary when the file is missing or broken: Godot's own look then, and the
## error is told once).
static func data() -> Dictionary:
	if not _read:
		_read = true
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(PATH))
		if p.ok and p.value is Dictionary:
			_data = p.value
		else:
			push_error("GameTheme: %s could not be read" % PATH)
	return _data


## A colour: a palette name, or #rrggbb / #rrggbbaa.
static func color(name: String) -> Color:
	if _palette.is_empty():
		_palette = _dict(data().get("palette", null))
	var v: String = str(_palette.get(name, name))
	return Color.html(v) if Color.html_is_valid(v) else Color.MAGENTA


## The built theme (made once).
static func theme() -> Theme:
	if _theme == null:
		_theme = _build()
	return _theme


## Puts the theme into Godot's default theme once, so every Control uses it.
static func install() -> void:
	if _installed:
		return
	_installed = true
	ThemeDB.get_default_theme().merge_with(theme())


## A box from the data's styles by name (shared: duplicate it before changing it).
static func box(name: String) -> StyleBox:
	return theme().get_stylebox(name, BOX_TYPE)


## The font a setting names ("heading", "body"): null for Godot's default font.
static func font(which: String) -> Font:
	var path: String = str(_dict(data().get("fonts", null)).get(which, ""))
	if path == "":
		return null
	var f: Font = load(path) as Font
	# What the font lacks (marks such as ■ or ★ in a serif cut) comes from the default font and the Noto Sans cut.
	if f != null and ThemeDB.fallback_font != null and not f.fallbacks.has(ThemeDB.fallback_font):
		var fb: Array[Font] = f.fallbacks.duplicate()
		fb.append(ThemeDB.fallback_font)
		f.fallbacks = fb
	# The Noto SC cuts draw curly quotes a full square wide (as Chinese punctuation), so "Scholar’s" showed a gap
	# after the mark: their proportional forms (OpenType pwid) are used instead.
	var ff: FontFile = f as FontFile
	if ff != null and ff.opentype_feature_overrides.is_empty():
		ff.opentype_feature_overrides = {TextServerManager.get_primary_interface().name_to_tag("pwid"): 1}
	return f


## The gold rule under a heading: a line that fades out at both ends.
static func rule_texture() -> Texture2D:
	if _rule == null:
		var r: Dictionary = _dict(data().get("rule", null))
		var c: Color = color(str(r.get("color", "gold")))
		var g: Gradient = Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 0.5, 1.0])
		g.colors = PackedColorArray([Color(c, 0.0), c, Color(c, 0.0)])
		var t: GradientTexture2D = GradientTexture2D.new()
		t.gradient = g
		t.width = 256
		t.height = 1
		_rule = t
	return _rule


## How thick the rule is drawn, in pixels (the data's rule.height, 1 when not given).
static func rule_height() -> float:
	var r: Dictionary = _dict(data().get("rule", null))
	return maxf(1.0, AccountNum.f(r.get("height", 1.0)))


## The menus' background: a soft glow in the middle fading to the edges.
static func backdrop_texture() -> Texture2D:
	if _backdrop == null:
		var b: Dictionary = _dict(data().get("backdrop", null))
		var g: Gradient = Gradient.new()
		g.offsets = PackedFloat32Array([0.0, 1.0])
		g.colors = PackedColorArray([color(str(b.get("centre", "panel"))), color(str(b.get("edge", "ink")))])
		var t: GradientTexture2D = GradientTexture2D.new()
		t.gradient = g
		t.fill = GradientTexture2D.FILL_RADIAL
		t.fill_from = Vector2(0.5, 0.3)
		t.fill_to = Vector2(1.1, 1.1)
		t.width = 256
		t.height = 144
		_backdrop = t
	return _backdrop


static func _build() -> Theme:
	var d: Dictionary = data()
	var t: Theme = Theme.new()
	var size: int = int(AccountNum.f(d.get("font_size", 16.0)))
	t.default_font_size = size
	var body: Font = font("body")
	if body != null:
		t.default_font = body
	var styles: Dictionary = _dict(d.get("styles", null))
	var made: Dictionary = {}
	for name: Variant in styles:
		var sb: StyleBoxFlat = _style(styles, str(name), 0)
		made[name] = sb
		t.set_stylebox(str(name), BOX_TYPE, sb)
	var types: Dictionary = _dict(d.get("types", null))
	for tn: Variant in types:
		var type_name: String = str(tn)
		var spec: Dictionary = _dict(types[tn])
		var base: String = str(spec.get("base", ""))
		if base != "":
			t.set_type_variation(type_name, base)
		var sbs: Dictionary = _dict(spec.get("styles", null))
		for item: Variant in sbs:
			var sb: Variant = made.get(str(sbs[item]), null)
			if sb is StyleBox:
				t.set_stylebox(str(item), type_name, sb as StyleBox)
			else:
				push_error("GameTheme: %s uses an unknown style %s" % [type_name, sbs[item]])
		var cs: Dictionary = _dict(spec.get("colors", null))
		for item: Variant in cs:
			t.set_color(str(item), type_name, color(str(cs[item])))
		var ks: Dictionary = _dict(spec.get("constants", null))
		for item: Variant in ks:
			t.set_constant(str(item), type_name, int(AccountNum.f(ks[item])))
		var f: Font = font(str(spec.get("font", "")))
		if spec.has("spacing"):
			var fv: FontVariation = FontVariation.new()
			fv.base_font = f if f != null else ThemeDB.fallback_font
			fv.spacing_glyph = _i(spec["spacing"])
			f = fv
		if f != null:
			t.set_font("font", type_name, f)
		if spec.has("font_size"):
			t.set_font_size("font_size", type_name, int(AccountNum.f(spec["font_size"])))
	return t


## One style of the data as a StyleBoxFlat, starting from the style it is "like".
static func _style(styles: Dictionary, name: String, depth: int) -> StyleBoxFlat:
	var s: Dictionary = _dict(styles.get(name, null))
	var sb: StyleBoxFlat
	var like: String = str(s.get("like", ""))
	if like != "" and depth < 8:
		sb = _style(styles, like, depth + 1)
	else:
		sb = StyleBoxFlat.new()
		sb.bg_color = Color(0.0, 0.0, 0.0, 0.0)
		sb.anti_aliasing = true
	if s.has("bg"):
		sb.bg_color = color(str(s["bg"]))
	if s.has("center"):
		sb.draw_center = s["center"] == true
	if s.has("border"):
		sb.border_color = color(str(s["border"]))
	if s.has("width"):
		sb.set_border_width_all(_i(s["width"]))
	if s.has("sides"):
		var sd: Array[float] = _four(s["sides"])
		sb.border_width_left = int(sd[0])
		sb.border_width_top = int(sd[1])
		sb.border_width_right = int(sd[2])
		sb.border_width_bottom = int(sd[3])
	if s.has("radius"):
		sb.set_corner_radius_all(_i(s["radius"]))
	if s.has("pad"):
		var p: Array[float] = _four(s["pad"])
		sb.content_margin_left = p[0]
		sb.content_margin_top = p[1]
		sb.content_margin_right = p[2]
		sb.content_margin_bottom = p[3]
	if s.has("shadow"):
		sb.shadow_color = color(str(s["shadow"]))
	if s.has("shadow_size"):
		sb.shadow_size = _i(s["shadow_size"])
	if s.has("shadow_offset"):
		var o: Array[float] = _four(s["shadow_offset"])
		sb.shadow_offset = Vector2(o[0], o[1])
	if s.has("expand"):
		sb.set_expand_margin_all(AccountNum.f(s["expand"]))
	return sb


static func _i(v: Variant) -> int:
	return int(AccountNum.f(v))


## v when it is a Dictionary, else an empty one (a broken entry in the data falls back to Godot's look).
static func _dict(v: Variant) -> Dictionary:
	return v if v is Dictionary else {}


## Four numbers [left, top, right, bottom] from v, so a short or broken list in the data does not stop the build:
## one number is all four; [x, y] is left-right and top-bottom (for a shadow offset, x and y); [a, b, c] is top,
## left-right, bottom as in CSS; values that are not numbers are 0.
static func _four(v: Variant) -> Array[float]:
	var a: Array[float] = []
	if v is Array:
		for x: Variant in v:
			a.append(AccountNum.f(x) if (x is float or x is int) else 0.0)
	elif v is float or v is int:
		a.append(AccountNum.f(v))
	match a.size():
		0:
			return [0.0, 0.0, 0.0, 0.0]
		1:
			return [a[0], a[0], a[0], a[0]]
		2:
			return [a[0], a[1], a[0], a[1]]
		3:
			return [a[1], a[0], a[1], a[2]]
	return [a[0], a[1], a[2], a[3]]
