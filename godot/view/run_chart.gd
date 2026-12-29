class_name RunChart
extends Control
## The results' graph of a run (RunLog): damage a second over the run with the run's moments marked on it, and the
## health left under it on the same time line. Each has its own scale. Pointing at it shows the numbers of that
## moment. Drawn by hand from the theme's colours; redrawn only when the pointer moves.

const STRETCHES: int = 60
const LEFT: float = 44.0
const RIGHT: float = 8.0
const ICON: float = 22.0
## The heights: the marks' row, the damage plot, the gap with its caption, the health plot, the time line.
const TOP: float = 28.0
const DPS_H: float = 104.0
const GAP: float = 24.0
const HP_H: float = 40.0
const FOOT: float = 20.0

var log_data: RunLog
var rows: Array[Dictionary] = []
var peak: float = 0.0
## The big marks' pictures by their place in log_data.marks, held here (a drawing keeps no texture alive by itself).
var _pics: Dictionary = {}
var _top: float = 1.0
var _from: float = 0.0
var _to: float = 1.0
var _at: float = -1.0


static func make(l: RunLog) -> RunChart:
	var c: RunChart = RunChart.new()
	c.log_data = l
	c.rows = l.stretches(STRETCHES)
	for r: Dictionary in c.rows:
		c.peak = maxf(c.peak, AccountNum.f(r["dps"]))
	c._top = nice_top(c.peak)
	if not c.rows.is_empty():
		c._from = AccountNum.f(c.rows[0]["t0"])
		c._to = maxf(AccountNum.f(c.rows[c.rows.size() - 1]["t1"]), c._from + 0.001)
	for i: int in l.marks.size():
		var m: Dictionary = l.marks[i]
		if m["big"]:
			c._pics[i] = GlyphIcon.mark_picture(str(m["mark"])) if m.has("mark") else ItemIcons.catalog(str(m.get("id", "")))
	c.custom_minimum_size = Vector2(300.0, TOP + DPS_H + GAP + HP_H + FOOT)
	c.mouse_filter = Control.MOUSE_FILTER_PASS
	return c


## The next 1, 2, 2.5 or 5 times a power of ten at or above v.
static func nice_top(v: float) -> float:
	var p: float = 1.0
	while p * 10.0 < v:
		p *= 10.0
	for m: float in [1.0, 2.0, 2.5, 5.0]:
		if p * m >= v:
			return p * m
	return p * 10.0


func _gui_input(e: InputEvent) -> void:
	var m: InputEventMouse = e as InputEventMouse
	if m != null:
		_at = m.position.x
		queue_redraw()


func _notification(what: int) -> void:
	if what == NOTIFICATION_MOUSE_EXIT:
		_at = -1.0
		queue_redraw()


func _x(at: float) -> float:
	return LEFT + (size.x - LEFT - RIGHT) * (at - _from) / (_to - _from)


func _draw() -> void:
	if rows.is_empty():
		return
	var mute: Color = GameTheme.color("mute")
	var foot: float = TOP + DPS_H
	var end: float = size.x - RIGHT
	for g: float in [0.0, 0.5, 1.0]:
		var y: float = foot - DPS_H * g
		draw_line(Vector2(LEFT, y), Vector2(end, y), Color(GameTheme.color("gold"), 0.3 if g == 0.0 else 0.12), 1.0)
		_words(FightText.compact(_top * g), Vector2(LEFT - 6.0, y + 4.0), 11, mute, 1.0)
	var hp_foot: float = foot + GAP + HP_H
	_words("Health", Vector2(LEFT, hp_foot - HP_H - 5.0), 11, mute)
	draw_line(Vector2(LEFT, hp_foot), Vector2(end, hp_foot), Color(GameTheme.color("gold"), 0.3), 1.0)
	_words("100%", Vector2(LEFT - 6.0, hp_foot - HP_H + 8.0), 11, mute, 1.0)
	_area("dps", _top, foot, DPS_H, GameTheme.color("gold2"))
	_area("health", 1.0, hp_foot, HP_H, GameTheme.color("danger"))
	_words(FightHud.clock_text(_from), Vector2(LEFT, hp_foot + 15.0), 11, mute)
	_words(FightHud.clock_text((_from + _to) * 0.5), Vector2((LEFT + end) * 0.5, hp_foot + 15.0), 11, mute, 0.5)
	_words(FightHud.clock_text(_to), Vector2(end, hp_foot + 15.0), 11, mute, 1.0)
	_draw_marks(foot)
	if _at >= LEFT and _at <= end:
		_draw_pointer(foot, hp_foot)


func _area(key: String, top: float, foot: float, h: float, c: Color) -> void:
	var line: PackedVector2Array = PackedVector2Array()
	for r: Dictionary in rows:
		var y: float = foot - h * clampf(AccountNum.f(r[key]) / top, 0.0, 1.0)
		if line.is_empty():
			line.append(Vector2(_x(AccountNum.f(r["t0"])), y))
		line.append(Vector2(_x((AccountNum.f(r["t0"]) + AccountNum.f(r["t1"])) * 0.5), y))
	line.append(Vector2(_x(_to), line[line.size() - 1].y))
	var none: PackedVector2Array = PackedVector2Array()
	for i: int in line.size() - 1:
		var a: Vector2 = line[i]
		var b: Vector2 = line[i + 1]
		var ca: Color = Color(c, 0.06 + 0.4 * (foot - a.y) / h)
		var cb: Color = Color(c, 0.06 + 0.4 * (foot - b.y) / h)
		var low: Color = Color(c, 0.04)
		draw_primitive(PackedVector2Array([a, b, Vector2(b.x, foot)]), PackedColorArray([ca, cb, low]), none)
		draw_primitive(PackedVector2Array([a, Vector2(b.x, foot), Vector2(a.x, foot)]), PackedColorArray([ca, low, low]), none)
	draw_polyline(line, c, 2.0, true)


## The run's moments: a line down the plot, and an icon over it where there is room for one.
func _draw_marks(foot: float) -> void:
	var used: float = -INF
	for i: int in log_data.marks.size():
		var m: Dictionary = log_data.marks[i]
		var x: float = clampf(_x(AccountNum.f(m["t"])), LEFT, size.x - RIGHT)
		var big: bool = m["big"]
		draw_line(Vector2(x, TOP - 2.0), Vector2(x, foot), Color(GameTheme.color("text"), 0.28 if big else 0.12), 1.0)
		if not big:
			draw_circle(Vector2(x, foot), 3.0, GameTheme.color("mute"))
		elif x - used >= ICON + 2.0:
			used = x
			var c: Vector2 = Vector2(clampf(x, LEFT + ICON * 0.5, size.x - ICON * 0.5), TOP - 4.0 - ICON * 0.5)
			var pic: Texture2D = _pics.get(i, null)
			draw_circle(c, ICON * 0.5, GlyphIcon.INK)
			if pic != null:
				GlyphIcon.draw_disc(self, c, ICON * 0.5 - 1.0, pic, Color.WHITE)
			draw_arc(c, ICON * 0.5, 0.0, TAU, 32, GameTheme.color("gold2"), 1.5, true)


func _draw_pointer(foot: float, hp_foot: float) -> void:
	var at: float = _from + (_to - _from) * (_at - LEFT) / (size.x - LEFT - RIGHT)
	var row: Dictionary = rows[rows.size() - 1]
	for r: Dictionary in rows:
		if at <= AccountNum.f(r["t1"]):
			row = r
			break
	var lines: PackedStringArray = PackedStringArray(["%s  ·  %s a second  ·  health %s" % [FightHud.clock_text(at),
			FightText.compact(AccountNum.f(row["dps"])), FightText.pct(AccountNum.f(row["health"]))]])
	for m: Dictionary in log_data.marks:
		if absf(_x(AccountNum.f(m["t"])) - _at) <= 8.0 and lines.size() < 4:
			lines.append("%s  %s" % [FightHud.clock_text(AccountNum.f(m["t"])), m["name"]])
	draw_line(Vector2(_at, TOP), Vector2(_at, hp_foot), GameTheme.color("text"), 1.0)
	var f: Font = get_theme_default_font()
	var w: float = 0.0
	for l: String in lines:
		w = maxf(w, f.get_string_size(l, HORIZONTAL_ALIGNMENT_LEFT, -1.0, 13).x)
	var box: Rect2 = Rect2(clampf(_at + 10.0, LEFT, maxf(LEFT, size.x - w - 20.0)), foot - DPS_H + 4.0, w + 16.0, 18.0 * lines.size() + 8.0)
	draw_style_box(GameTheme.box("tooltip"), box)
	for i: int in lines.size():
		_words(lines[i], box.position + Vector2(8.0, 17.0 + 18.0 * i), 13, GameTheme.color("text"))


## Text with its baseline at p; back: how much of its width stands left of p (0, 0.5 or 1).
func _words(text: String, p: Vector2, px: int, c: Color, back: float = 0.0) -> void:
	var f: Font = get_theme_default_font()
	var w: float = f.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, px).x
	draw_string(f, Vector2(p.x - w * back, p.y), text, HORIZONTAL_ALIGNMENT_LEFT, -1.0, px, c)
