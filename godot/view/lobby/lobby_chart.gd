class_name LobbyChart
extends RefCounted
## The Meridians page (hall.js hallTree, hallNodeDetail, hallTreeBuy, hallRespec): the chart drawn as a graph (a
## button per point at its place, lines for its links), the chosen point's branch, kind, effect, cost and Open
## button, the Jade available and invested, the branches, the total bonuses, and the reset with its refund. The chart
## zooms and pans as hall.js's does (hallZoom, hallPan, hallFocusBranch): the + − and Fit buttons, the mouse wheel,
## a drag (a press that moves 7 pixels or more pans and picks no point), two fingers (pinch), the arrow keys and + / −
## on the page, and a branch chip to centre on that branch. A point is drawn in its branch's colour once opened and in
## a greyed, darker shade of it before; a point that can be bought now has a ring of its colour pulsing out of it
## (style.css .tn-pulse, hallPulse), and a second click (or tap) on it soon after the first buys it.

const SIZE: float = 560.0
const PAD: float = 40.0
## The chart's window: as wide as the chart (SIZE and PAD each side) and VIEW_H tall, so that the page fits a
## 1280x720 window without scrolling; the whole chart shows at FIT zoom (the window's height over the chart's).
const VIEW_H: float = 540.0
const KINDS: Dictionary = {"root": "Origin", "minor": "Minor point", "major": "Major point", "keystone": "Keystone"}
## hallZoom's limits and step, hallFocusBranch's zoom, the arrow keys' pan in pixels, and the drag's threshold.
const K_MIN: float = 0.8
const K_MAX: float = 6.0
const STEP: float = 1.35
const FOCUS_K: float = 1.9
const KEY_PAN: float = 60.0
const DRAG: float = 7.0
## A second click on the same point within this many milliseconds buys it (a double click, or a double tap).
const DOUBLE_MS: int = 500
## The points' sizes in chart pixels at zoom 1 and their glyphs' type size: minor, major, and the origin and keystones.
const SIDE_MINOR: float = 20.0
const SIDE_MAJOR: float = 26.0
const SIDE_BIG: float = 36.0
## A point not yet opened (and its links): its branch's colour with this much of its saturation and brightness.
const DIM_SAT: float = 0.35
const DIM_VAL: float = 0.55
## The point's box in each of the button's states, and an opened point's edge and glyph (style.css .tree-node.owned).
const NODE_STATES: Array[String] = ["normal", "hover", "pressed", "hover_pressed", "disabled"]
const OWNED_EDGE: Color = Color("#fff6dc")
const OWNED_GLYPH: Color = Color("#0b1719")
## hallPulse: 1.7 s, from scale .8 at opacity .95 to scale 1.45 at opacity 0, around a circle 6 past the point.
const PULSE_S: float = 1.7
const PULSE_GAP: float = 6.0
const PULSE_W: float = 2.5


## The chart's window: clips the chart and turns the wheel and drags into zoom and pan.
class Stage:
	extends Control
	var lobby: Lobby
	## The chart itself (lines and points), scaled and moved by the view.
	var view: Control
	## The rings around the points that can be bought now.
	var pulse: Control
	## Pixels moved since the last press; a release at 7 or more picks no point.
	var moved: float = 0.0
	var _down: bool = false
	## The fingers on the chart: index to place on the stage (hall.js hallPinch's pointers).
	var _touches: Dictionary = {}

	func _init() -> void:
		# A finger dragged here pans the chart; it does not scroll the page (TouchInput.list_under).
		add_to_group("touch_drags")

	func _input(event: InputEvent) -> void:
		# Hidden, or under a dialog (which keeps its own wheel and clicks) or the "turn your phone sideways" screen:
		# the chart takes nothing, and the fingers it held are let go (their releases may not come here).
		if not is_visible_in_tree() or _blocked():
			_down = false
			_touches.clear()
			return
		var st: InputEventScreenTouch = event as InputEventScreenTouch
		var sd: InputEventScreenDrag = event as InputEventScreenDrag
		if st != null or sd != null:
			var p: Vector2 = st.position if st != null else sd.position
			handle_touch(event, get_global_transform().affine_inverse() * p, _over(p))
			return
		if event is InputEventKey:
			moved = 0.0
			return
		var mb: InputEventMouseButton = event as InputEventMouseButton
		if mb != null and not mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT:
			_down = false
			return
		if (mb != null and not _over(mb.position)) or (mb == null and not _down):
			return
		if mb != null and handle(mb, get_global_transform().affine_inverse() * mb.position):
			get_viewport().set_input_as_handled()
		var mm: InputEventMouseMotion = event as InputEventMouseMotion
		if mm != null:
			handle(mm, Vector2.ZERO)

	## Whether a screen point is on the part of the chart the page shows (inside the page's scrolled view too).
	func _over(p: Vector2) -> bool:
		return get_global_rect().has_point(p) and (lobby.scroll == null or lobby.scroll.get_global_rect().has_point(p))

	## Whether something is over the chart: a dialog, or the "turn your phone sideways" screen.
	func _blocked() -> bool:
		return lobby.dialog_open() or lobby.covered

	## One mouse event; at is its place on the stage. True when the wheel was used. Nothing while _blocked.
	func handle(event: InputEvent, at: Vector2) -> bool:
		if _blocked():
			_down = false
			return false
		var mb: InputEventMouseButton = event as InputEventMouseButton
		if mb != null:
			if not mb.pressed:
				_down = false
				return false
			if mb.button_index == MOUSE_BUTTON_WHEEL_UP or mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
				# A browser's wheel notch is a deltaY of about 100: hallWheel's exp(-deltaY * .0016).
				LobbyChart.zoom_at(lobby, exp((1.0 if mb.button_index == MOUSE_BUTTON_WHEEL_UP else -1.0) * 100.0 * 0.0016), at)
				return true
			if mb.button_index == MOUSE_BUTTON_LEFT:
				_down = true
				moved = 0.0
			return false
		var mm: InputEventMouseMotion = event as InputEventMouseMotion
		# A browser hands a finger's moves on twice: as Godot's emulated mouse and as a mouse of its own (measured:
		# device 32). Only the emulated one pans while a finger is on the chart.
		if mm != null and _down and not (mm.device != InputEvent.DEVICE_ID_EMULATION and not _touches.is_empty()):
			moved += absf(mm.relative.x) + absf(mm.relative.y)
			# Two fingers pinch (handle_touch); the first one's mouse does not pan as well.
			if moved >= DRAG and _touches.size() < 2:
				LobbyChart.pan(lobby, mm.relative)
		return false

	## One touch event; at is its place on the stage, over whether it is on the shown chart. hall.js hallPinch: with
	## two fingers down the chart zooms by how far apart they move, about their midpoint, and pans with the midpoint;
	## a second finger means no point is picked (moved). One finger pans through the mouse Godot makes from it.
	## Fingers are kept by index, each added when it presses and removed when it lets go: a phone may give a new
	## finger the index of one that let go while another is still down (Android takes the lowest free one).
	func handle_touch(event: InputEvent, at: Vector2, over: bool = true) -> void:
		if _blocked():
			_touches.clear()
			return
		var st: InputEventScreenTouch = event as InputEventScreenTouch
		if st != null:
			if not st.pressed:
				_touches.erase(st.index)
				return
			if over or not _touches.is_empty():
				_touches[st.index] = at
			if _touches.size() > 1:
				moved = 99.0
			return
		var sd: InputEventScreenDrag = event as InputEventScreenDrag
		if sd == null or not _touches.has(sd.index):
			return
		if _touches.size() < 2:
			_touches[sd.index] = at
			return
		var other: int = -1
		for id: int in _touches:
			if id != sd.index and other < 0:
				other = id
		var o: Vector2 = _touches[other]
		var was: Vector2 = _touches[sd.index]
		var d0: float = was.distance_to(o)
		var d1: float = at.distance_to(o)
		var m0: Vector2 = (was + o) / 2.0
		var m1: Vector2 = (at + o) / 2.0
		_touches[sd.index] = at
		moved = 99.0
		if d0 > 0.0 and d1 > 0.0:
			LobbyChart.zoom_at(lobby, d1 / d0, m1)
		LobbyChart.pan(lobby, m1 - m0)


## The links between the points, drawn under the buttons.
class Lines:
	extends Control
	var segs: PackedVector2Array = PackedVector2Array()
	var colors: PackedColorArray = PackedColorArray()

	func _draw() -> void:
		for k: int in colors.size():
			draw_line(segs[k * 2], segs[k * 2 + 1], colors[k], 2.0)


## The rings pulsing out of the points that can be bought now, drawn each frame while the chart is shown.
class Pulse:
	extends Control
	## Each ring's centre and radius (x, y, r) and colour.
	var rings: PackedVector3Array = PackedVector3Array()
	var colors: PackedColorArray = PackedColorArray()

	func _process(_delta: float) -> void:
		if not rings.is_empty() and is_visible_in_tree():
			queue_redraw()

	func _draw() -> void:
		var t: float = fposmod(Time.get_ticks_msec() / 1000.0, PULSE_S) / PULSE_S
		var e: float = LobbyChart.ease_out(t)
		var k: float = lerpf(0.8, 1.45, e)
		var a: float = lerpf(0.95, 0.0, e)
		for i: int in rings.size():
			var r: Vector3 = rings[i]
			draw_arc(Vector2(r.x, r.y), r.z * k, 0.0, TAU, 40, Color(colors[i], colors[i].a * a), PULSE_W, true)


## CSS ease-out (cubic-bezier(0, 0, .58, 1)) at t in 0..1.
static func ease_out(t: float) -> float:
	# Solve x(u) = t for the curve's parameter u (x(u) = 3(1-u)^2 u * 0 + 3(1-u) u^2 * .58 + u^3), then give y(u).
	var u: float = t
	for i: int in 8:
		var x: float = 3.0 * (1.0 - u) * u * u * 0.58 + u * u * u
		var dx: float = 6.0 * u * (1.0 - u) * 0.58 - 3.0 * u * u * 0.58 + 3.0 * u * u
		if absf(dx) < 0.000001:
			break
		u = clampf(u - (x - t) / dx, 0.0, 1.0)
	return 3.0 * (1.0 - u) * (1.0 - u) * u + 3.0 * (1.0 - u) * u * u + u * u * u


## A point's boxes (normal, hover, pressed, hover_pressed, disabled) in colour c: filled with it once opened (with a
## light edge), edged with its greyed shade before; hovered or chosen, edged brighter.
static func _node_boxes(c: Color, owned: bool) -> Array:
	var out: Array = []
	for k: int in NODE_STATES.size():
		var bx: StyleBoxFlat = (GameTheme.box("node_on" if NODE_STATES[k].contains("pressed") else "node") as StyleBoxFlat).duplicate() as StyleBoxFlat
		var lit: bool = NODE_STATES[k].contains("hover") or NODE_STATES[k].contains("pressed")
		if owned:
			bx.bg_color = c
			bx.border_color = OWNED_EDGE if not lit else Color.WHITE
		else:
			bx.bg_color = dim(c).darkened(0.55)
			bx.border_color = dim(c) if not lit else c
		bx.set_border_width_all(3 if NODE_STATES[k].contains("pressed") else 2)
		out.append(bx)
	return out


## A branch colour greyed and darkened: a point or link not yet opened.
static func dim(c: Color) -> Color:
	return Color.from_hsv(c.h, c.s * DIM_SAT, c.v * DIM_VAL, c.a)


## Whether the point can be bought now: linked to an opened one, and the Jade is there.
## own: the owned set when the caller has built it (MeridianChart.owned_set), else it is built here.
static func buyable(acc: Dictionary, id: String, own: Dictionary = {}) -> bool:
	return MeridianChart.state_in(own if not own.is_empty() else MeridianChart.owned_set(acc), id) == "open" \
			and AccountNum.f(acc.get("jade", 0.0)) >= AccountContent.num(MeridianChart.node(id), "cost")


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _branch(n: Dictionary) -> Dictionary:
	var b: int = int(AccountContent.num(n, "branch"))
	if b >= 0 and b < _c().chart_branches.size():
		return _c().chart_branches[b]
	return {"name": "Origin", "glyph": "元", "color": "#deb978"}


## The chart's frame in tree units: the points' bounding box.
static func _box() -> Rect2:
	var lo: Vector2 = Vector2(INF, INF)
	var hi: Vector2 = Vector2(-INF, -INF)
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var p: Vector2 = Vector2(AccountContent.num(n, "x"), AccountContent.num(n, "y"))
		lo = lo.min(p)
		hi = hi.max(p)
	return Rect2(lo, hi - lo)


static func _at(n: Dictionary, box: Rect2) -> Vector2:
	var k: float = SIZE / maxf(box.size.x, box.size.y)
	return Vector2(PAD + (AccountContent.num(n, "x") - box.position.x) * k, PAD + (AccountContent.num(n, "y") - box.position.y) * k)


static func build(l: Lobby, body: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	l.page_head(body, "The Meridian Chart", "Meridians")
	if acc.is_empty():
		l.para(body, "No account is open.")
		return
	var cols: HBoxContainer = l.row(body, 14)
	var left: VBoxContainer = VBoxContainer.new()
	cols.add_child(left)
	_graph(l, left)
	# The zoom buttons in the chart's top left corner, over it.
	var zoom_row: HBoxContainer = l.row(l.chart_stage)
	zoom_row.position = Vector2(8.0, 8.0)
	# How to move about it is told in the side panel (_side), not over the chart.
	l.button(zoom_row, "+", func() -> void: zoom(l, STEP)).tooltip_text = "Zoom in (or scroll, or pinch)"
	l.button(zoom_row, "−", func() -> void: zoom(l, 1.0 / STEP)).tooltip_text = "Zoom out"
	l.button(zoom_row, "Fit", func() -> void: fit(l)).tooltip_text = "Show the whole chart"
	# The side panel as tall as the chart, scrolled on its own (a full chart's totals are a long list).
	var side: ScrollContainer = ScrollContainer.new()
	side.name = "ChartSide"
	side.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	side.custom_minimum_size = Vector2(0.0, VIEW_H)
	cols.add_child(side)
	_side(l, l.panel(side))


## The view's centre in chart pixels (as hallTreeView: x, y) and zoom (z); z 0 means not set yet: the whole chart.
static func _view(l: Lobby) -> Vector3:
	if l.chart_view.z <= 0.0:
		var c: Vector2 = _centre()
		l.chart_view = Vector3(c.x, c.y, fit_k())
	return l.chart_view


## The chart's window size.
static func view_size() -> Vector2:
	return Vector2(SIZE + PAD * 2.0, VIEW_H)


## The zoom that shows the whole chart in its window (1 when the window is as tall as the chart).
static func fit_k() -> float:
	var v: Vector2 = view_size()
	return minf(1.0, minf(v.x, v.y) / (SIZE + PAD * 2.0))


## The window's middle, where the view's centre is drawn.
static func _middle() -> Vector2:
	return view_size() / 2.0


## The chart's centre in chart pixels, which zoom 1 shows in the middle of the window.
static func _centre() -> Vector2:
	var box: Rect2 = _box()
	var k: float = SIZE / maxf(box.size.x, box.size.y)
	return Vector2(PAD, PAD) + box.size * k / 2.0


## hallTreeClamp: the centre stays on the chart.
static func _clamp(v: Vector3) -> Vector3:
	var box: Rect2 = _box()
	var k: float = SIZE / maxf(box.size.x, box.size.y)
	var hi: Vector2 = Vector2(PAD, PAD) + box.size * k
	return Vector3(clampf(v.x, PAD, hi.x), clampf(v.y, PAD, hi.y), v.z)


static func _apply(l: Lobby) -> void:
	var st: Stage = l.chart_stage as Stage
	if st == null or not is_instance_valid(st):
		return
	var v: Vector3 = _view(l)
	st.view.scale = Vector2(v.z, v.z)
	st.view.position = _middle() - Vector2(v.x, v.y) * v.z


## hallZoom without a point: zooms by f about the window's centre.
static func zoom(l: Lobby, f: float) -> void:
	zoom_at(l, f, _middle())


## hallZoom: zooms by f keeping the chart point under s (a place on the window) where it is.
static func zoom_at(l: Lobby, f: float, s: Vector2) -> void:
	var v: Vector3 = _view(l)
	var k: float = clampf(v.z * f, minf(K_MIN, fit_k()), K_MAX)
	if k == v.z:
		return
	var c: Vector2 = _middle()
	var p: Vector2 = Vector2(v.x, v.y) + (s - c) / v.z
	var to: Vector2 = p - (s - c) / k
	l.chart_view = _clamp(Vector3(to.x, to.y, k))
	_apply(l)


## hallPan: moves the chart by d window pixels.
static func pan(l: Lobby, d: Vector2) -> void:
	var v: Vector3 = _view(l)
	l.chart_view = _clamp(Vector3(v.x - d.x / v.z, v.y - d.y / v.z, v.z))
	_apply(l)


## The Fit button: the whole chart again.
static func fit(l: Lobby) -> void:
	l.chart_view = Vector3.ZERO
	_apply(l)


## hallFocusBranch: centres the chart on branch b and zooms in on it.
static func focus(l: Lobby, b: int) -> void:
	var box: Rect2 = _box()
	var sum: Vector2 = Vector2.ZERO
	var count: int = 0
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		if int(AccountContent.num(n, "branch")) == b and str(n.get("kind", "")) != "root":
			sum += _at(n, box)
			count += 1
	if count == 0:
		return
	var at: Vector2 = sum / float(count)
	l.chart_view = Vector3(at.x, at.y, FOCUS_K)
	_apply(l)


## The page's keys (hallKey on the chart): the arrows pan, + and = zoom in, − zooms out. True when used.
static func key(l: Lobby, code: Key) -> bool:
	match code:
		KEY_LEFT:
			pan(l, Vector2(KEY_PAN, 0.0))
		KEY_RIGHT:
			pan(l, Vector2(-KEY_PAN, 0.0))
		KEY_UP:
			pan(l, Vector2(0.0, KEY_PAN))
		KEY_DOWN:
			pan(l, Vector2(0.0, -KEY_PAN))
		KEY_EQUAL, KEY_PLUS, KEY_KP_ADD:
			zoom(l, STEP)
		KEY_MINUS, KEY_KP_SUBTRACT:
			zoom(l, 1.0 / STEP)
		_:
			return false
	return true


static func _graph(l: Lobby, parent: Control) -> void:
	var acc: Dictionary = l.account
	var box: Rect2 = _box()
	var win: Stage = Stage.new()
	win.lobby = l
	win.clip_contents = true
	win.custom_minimum_size = view_size()
	parent.add_child(win)
	var stage: Control = Control.new()
	stage.size = Vector2(SIZE + PAD * 2.0, SIZE + PAD * 2.0)
	stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	win.add_child(stage)
	win.view = stage
	l.chart_stage = win
	var lines: Lines = Lines.new()
	lines.size = stage.size
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(lines)
	var pulse: Pulse = Pulse.new()
	pulse.size = stage.size
	pulse.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(pulse)
	win.pulse = pulse
	# The owned set is built once for the whole chart (each point's state and whether it can be bought read it).
	var own: Dictionary = MeridianChart.owned_set(acc)
	var states: Dictionary = {}
	for id: Variant in _c().chart_nodes:
		states[id] = MeridianChart.state_in(own, str(id))
	# The points' boxes, one set per colour and state, shared by the points that have them.
	var boxes: Dictionary = {}
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var a: Vector2 = _at(n, box)
		for o: Variant in n.get("links", []):
			if str(o) < str(id) and _c().chart_nodes.has(o):
				var on: bool = states[id] == "owned" and states[o] == "owned"
				# A link within a branch in its colour; one from the origin or across two branches in the far one's.
				var m: Dictionary = _c().chart_nodes[o]
				var c: Color = branch_color(n if str(n.get("kind", "")) != "root" else m)
				lines.segs.append(a)
				lines.segs.append(_at(m, box))
				lines.colors.append(c if on else dim(c))
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var sid: String = str(id)
		var st: String = states[id]
		var br: Dictionary = _branch(n)
		var kind: String = str(n.get("kind", ""))
		var side: float = SIDE_BIG if kind in ["root", "keystone"] else SIDE_MAJOR if kind == "major" else SIDE_MINOR
		var b: Button = l.button(stage, str(br.get("glyph", "·")), _pick.bind(l, win, sid))
		b.theme_type_variation = "ChartNode"
		b.add_theme_font_size_override("font_size", roundi(side * 0.5))
		b.custom_minimum_size = Vector2(side, side)
		b.size = Vector2(side, side)
		b.position = _at(n, box) - Vector2(side, side) / 2.0
		b.tooltip_text = "%s · %s" % [n.get("name", ""), n.get("desc", "")]
		b.toggle_mode = true
		b.set_pressed_no_signal(l.node_id == sid)
		b.set_meta("chart_id", sid)
		var c: Color = branch_color(n)
		var key: String = "%s %s" % [c.to_html(), st == "owned"]
		if not boxes.has(key):
			boxes[key] = _node_boxes(c, st == "owned")
		var look: Array = boxes[key]
		for k: int in NODE_STATES.size():
			b.add_theme_stylebox_override(NODE_STATES[k], look[k] as StyleBox)
		if st == "owned":
			# style.css .tree-node.owned: filled with the branch's colour, the glyph dark on it.
			l.tint(b, OWNED_GLYPH)
		else:
			l.tint(b, dim(c))
			# style.css .tree-node.locked: opacity .7.
			if st == "locked":
				b.modulate = Color(1.0, 1.0, 1.0, 0.7)
		if buyable(acc, sid, own):
			pulse.rings.append(Vector3(b.position.x + side / 2.0, b.position.y + side / 2.0, side / 2.0 + PULSE_GAP))
			pulse.colors.append(c)
	_apply(l)


## A point's branch colour (the origin's gold for the origin).
static func branch_color(n: Dictionary) -> Color:
	return Color.html(str(_branch(n).get("color", "#deb978")))


static func _side(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var spent: float = MeridianChart.spent(acc)
	l.label(col, "Jade available ◆ %s   ·   Invested ◆ %s" % [LobbyText.num(AccountNum.f(acc.get("jade", 0.0))), LobbyText.num(spent)], 16)
	var n: Dictionary = MeridianChart.node(l.node_id) if l.node_id != "" else {}
	if n.is_empty():
		l.para(col, "Select a point on the chart. Points linked to an opened point can be bought with Jade; every bonus applies to all wanderers.", 14, Lobby.DIM)
		l.para(col, "Opened points shine in their branch's colour; the rest are greyed. A pulsing ring marks a point you can open now: double-click (or double-tap) it to open it. Drag the chart to pan it; scroll or pinch to zoom.", 13, Lobby.DIM)
	else:
		_detail(l, col, n)
	l.label(col, "Branches", 17, Lobby.GOLD)
	var chips: HFlowContainer = HFlowContainer.new()
	col.add_child(chips)
	for b: int in _c().chart_branches.size():
		var br: Dictionary = _c().chart_branches[b]
		var chip: Button = l.button(chips, "%s %s" % [br.get("glyph", ""), br.get("name", "")], focus.bind(l, b))
		chip.theme_type_variation = "ChipButton"
		l.tint(chip, Color.html(str(br.get("color", "#deb978"))))
	var owned: int = MeridianChart.owned_set(acc).size()
	l.label(col, "Total bonuses · %d / %d opened" % [owned - 1, _c().chart_nodes.size() - 1], 17, Lobby.GOLD)
	var lines: PackedStringArray = LobbyText.stat_lines(MeridianChart.totals(acc))
	l.para(col, "\n".join(lines) if not lines.is_empty() else "No meridians opened yet.", 14, Lobby.DIM if lines.is_empty() else Color(0.9, 0.9, 0.88))
	l.role(l.button(col, "Reset the chart  (full refund · ◆ %s)" % LobbyText.num(spent), func() -> void: respec_dialog(l), true, spent == 0.0), "danger")


## hall.js hallNodeDetail.
static func _detail(l: Lobby, col: VBoxContainer, n: Dictionary) -> void:
	var acc: Dictionary = l.account
	var br: Dictionary = _branch(n)
	var id: String = str(n["id"])
	var st: String = MeridianChart.state(acc, id)
	var cost: float = AccountContent.num(n, "cost")
	var jade: float = AccountNum.f(acc.get("jade", 0.0))
	l.label(col, "%s %s · %s" % [br.get("glyph", ""), br.get("name", ""), KINDS.get(str(n.get("kind", "")), str(n.get("kind", "")))], 14, Lobby.DIM)
	l.label(col, str(n.get("name", "")), 22, Color.html(str(br.get("color", "#deb978"))))
	l.para(col, str(n.get("desc", "")), 15)
	var stats: PackedStringArray = LobbyText.stat_lines(AccountNum.meta_obj(n.get("stats", null)))
	if not stats.is_empty():
		l.para(col, "\n".join(stats), 15)
	if st == "owned":
		l.label(col, "✓ Opened", 16, Lobby.GOOD)
	elif st == "locked":
		l.button(col, "Sealed  (open a linked point first · ◆ %s)" % LobbyText.num(cost), func() -> void: buy(l, id), true, true)
	elif jade < cost:
		l.button(col, "Need ◆ %s more  (costs ◆ %s)" % [LobbyText.num(cost - jade), LobbyText.num(cost)], func() -> void: buy(l, id), true, true)
	else:
		l.role(l.button(col, "Open for ◆ " + LobbyText.num(cost), func() -> void: buy(l, id)), "primary")


## A point's button: picks it unless the press was a drag; a second click soon after on the same point buys it.
## Godot's input events carry no time, and a click is handled only after the frame before it is drawn: so the
## double click's window starts when the first click's redraw is done, and a slow redraw does not use it up.
static func _pick(l: Lobby, win: Stage, id: String) -> void:
	if win.moved < DRAG:
		tap(l, id, Time.get_ticks_msec())
		if l.chart_tap_ms >= 0:
			l.chart_tap_ms = Time.get_ticks_msec()


## A click (or tap) on point id at ms milliseconds: chooses it, and buys it when it was clicked last, less than
## DOUBLE_MS before, and can be bought (the Open button's action). A click on a point that cannot be bought only
## chooses it.
static func tap(l: Lobby, id: String, ms: int) -> void:
	var again: bool = l.chart_tap_id == id and l.chart_tap_ms >= 0 and ms - l.chart_tap_ms <= DOUBLE_MS
	l.chart_tap_id = id
	l.chart_tap_ms = ms
	if again and l.node_id == id and buyable(l.account, id):
		l.chart_tap_id = ""
		l.chart_tap_ms = -1
		buy(l, id)
		return
	select(l, id)


static func select(l: Lobby, id: String) -> void:
	l.node_id = id
	l.refresh()


## hall.js hallTreeBuy.
static func buy(l: Lobby, id: String) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_buy(a, c, id))
	var n: Dictionary = MeridianChart.node(id)
	l.say("buy" if r.ok else "error")
	if not r.ok:
		l.flash("Cannot open %s: %s" % [n.get("name", id), "not enough Jade" if MeridianChart.state(l.account, id) == "open"
				else "it is not linked to an opened point" if MeridianChart.state(l.account, id) == "locked" else "already opened"])
		return
	l.flash(str(n.get("name", id)) + " opened")


## hall.js hallRespec.
static func respec_dialog(l: Lobby) -> void:
	var spent: float = MeridianChart.spent(l.account)
	if spent == 0.0:
		return
	l.open_dialog("Reset the chart", "Close every meridian?",
			"All points except the origin close, and every piece of Jade invested returns to you. You can reopen them at any time.\n\n◆ %s refunded" % LobbyText.num(spent),
			[["Reset and refund ◆ " + LobbyText.num(spent), func() -> void: respec(l), "danger"], ["Keep my meridians", null, "ghost"]])


static func respec(l: Lobby) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_respec(a, c))
	if not r.ok:
		l.flash("Nothing to refund")
		return
	l.node_id = ""
	l.refresh()
	l.flash(LobbyText.num(AccountNum.f(r.value)) + " Jade refunded")
