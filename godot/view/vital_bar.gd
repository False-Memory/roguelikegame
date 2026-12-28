class_name VitalBar
extends Control
## A framed bar in the menus' look, for the fight's health, qi, the master's health and every progress shown on the
## results: a dark trough with the theme's fine gold border, a rounded fill lit along its top, and (health) a pale
## trail that shows what a blow just took. The colours are the theme's boxes ("bar_hp", "bar_xp", "bar_gold",
## "bar_master"). Redrawn only when something it shows changed.

## How fast the trail follows the fill, in shares of the bar a second.
const TRAIL_SPEED: float = 0.45
const INSET: float = 2.0

var share: float = 0.0
## The trail behind the fill (its share); never below the fill.
var trail: float = 0.0
## Quarter marks over the fill, and a red pulse on the frame under this share (0: none).
var quarters: bool = false
var warn_under: float = 0.0
var label: Label = null

var _fill: StyleBoxFlat
var _back: StyleBoxFlat
## The trail's box and the pulsing frame, made with the bar (never while drawing).
var _ghost: StyleBoxFlat
var _ring: StyleBoxFlat
var _pulse: float = 0.0


static func make(style: String, w: float, h: float, words: bool = false) -> VitalBar:
	var b: VitalBar = VitalBar.new()
	b.custom_minimum_size = Vector2(w, h)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b._fill = GameTheme.box(style).duplicate() as StyleBoxFlat
	b._back = GameTheme.box("bar_back").duplicate() as StyleBoxFlat
	b._back.border_color = Color(GameTheme.color("gold"), 0.6)
	var r: int = int(minf(h * 0.5, 6.0))
	b._back.set_corner_radius_all(r)
	b._fill.set_corner_radius_all(maxi(0, r - 2))
	b._ghost = b._fill.duplicate() as StyleBoxFlat
	b._ghost.bg_color = Color(GameTheme.color("text"), 0.75)
	b._ring = b._back.duplicate() as StyleBoxFlat
	b._ring.draw_center = false
	b._ring.set_border_width_all(2)
	if words:
		b.label = Label.new()
		b.label.set_anchors_preset(Control.PRESET_FULL_RECT)
		b.label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		b.label.add_theme_font_size_override("font_size", 14)
		b.label.add_theme_color_override("font_outline_color", Color(0.0, 0.0, 0.0, 0.75))
		b.label.add_theme_constant_override("outline_size", 4)
		b.label.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.add_child(b.label)
	return b


## The bar's share now; dt moves the trail and the low pulse (0: they hold still, as in a pause).
func set_share(v: float, dt: float = 0.0) -> void:
	var to: float = clampf(v, 0.0, 1.0)
	var t: float = maxf(to, trail - TRAIL_SPEED * dt)
	var low: bool = warn_under > 0.0 and to < warn_under
	if low:
		_pulse += dt
	elif _pulse != 0.0:
		_pulse = 0.0
		queue_redraw()
	if to != share or t != trail or (low and dt > 0.0):
		share = to
		trail = t
		queue_redraw()


## Shows v at once, with no trail left from before (a new fight, another master).
func restart(v: float) -> void:
	var to: float = clampf(v, 0.0, 1.0)
	if to == share and trail == share:
		return
	share = to
	trail = to
	queue_redraw()


func _draw() -> void:
	if size.x <= 0.0:
		return
	var low: float = 0.0
	if warn_under > 0.0 and share < warn_under:
		low = 0.5 + 0.5 * sin(_pulse * 7.0)
	draw_style_box(_back, Rect2(Vector2.ZERO, size))
	var inner: Rect2 = Rect2(Vector2.ZERO, size).grow(-INSET)
	if trail > share:
		_part(inner, trail, _ghost, false)
	_part(inner, share, _fill, true)
	if quarters:
		for i: int in range(1, 4):
			var x: float = inner.position.x + inner.size.x * float(i) / 4.0
			draw_line(Vector2(x, inner.position.y), Vector2(x, inner.end.y), Color(0.0, 0.0, 0.0, 0.45), 1.0)
	if low > 0.0:
		_ring.border_color = Color(GameTheme.color("danger"), low)
		draw_style_box(_ring, Rect2(Vector2.ZERO, size))


func _part(inner: Rect2, part: float, box: StyleBoxFlat, lit: bool) -> void:
	var w: float = inner.size.x * part
	if w < 1.0:
		return
	draw_style_box(box, Rect2(inner.position, Vector2(w, inner.size.y)))
	if lit and w > 6.0:
		# Light along the top, shade along the foot, and a bright end where the fill stops.
		var h: float = inner.size.y
		draw_rect(Rect2(inner.position + Vector2(2.0, 1.0), Vector2(w - 4.0, h * 0.35)), Color(1.0, 1.0, 1.0, 0.2))
		draw_rect(Rect2(inner.position + Vector2(2.0, h * 0.72), Vector2(w - 4.0, h * 0.28 - 1.0)), Color(0.0, 0.0, 0.0, 0.18))
		if part < 1.0:
			draw_rect(Rect2(inner.position + Vector2(w - 2.0, 1.0), Vector2(2.0, h - 2.0)), Color(1.0, 1.0, 1.0, 0.55))
