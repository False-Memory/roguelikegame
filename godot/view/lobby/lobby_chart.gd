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
## Minor points are plain circles, major points carry their branch's character, keystones are larger, with the
## character in a double ring; the origin is drawn as before.
## The page has two tabs beside its title: the Meridian Chart (the base chart) and Prestige (the owner, 21 December
## 2026: "You may create a separate page just to show the prestiges"). The Prestige tab (LobbyPrestige, its side
## panel) shows one branch's layer under way (ChartPrestige), a small tree of its own, drawn larger, picked and bought
## the same way; the base chart's side panel lists every branch's layers (or what opens them), each a chip to that
## branch on the Prestige tab, and its total bonuses count every layer.
## Zoomed out, a point is never drawn smaller than MIN_PX on the screen, nor a line thinner than MIN_LINE_PX, so that
## the whole base chart at Fit stays readable; the zoom buttons sit on a dark plate, so no line runs under them.

## The room around the points, in pixels at zoom 1.
const PAD: float = 40.0
## The chart's window: VIEW_W wide and VIEW_H tall, so that the page fits a 1280x720 window without scrolling. The
## base chart is drawn one pixel a chart unit at zoom 1 and shows whole at fit_k (the window over the chart); a
## prestige layer, a small tree, is drawn larger, so that it fills the window at zoom 1.
const VIEW_W: float = 640.0
const VIEW_H: float = 540.0
const KINDS: Dictionary = {"root": "Origin", "minor": "Minor point", "major": "Major point", "keystone": "Keystone"}
## hallZoom's limits and step, hallFocusBranch's zoom, the arrow keys' pan in pixels, and the drag's threshold.
const K_MIN: float = 0.2
const K_MAX: float = 3.0
const STEP: float = 1.35
const FOCUS_K: float = 1.0
const KEY_PAN: float = 60.0
const DRAG: float = 7.0
## A second click on the same point within this many milliseconds buys it (a double click, or a double tap).
const DOUBLE_MS: int = 500
## The points' sizes in chart pixels at zoom 1: minor, major, the origin, and keystones (with a second ring
## RING_GAP outside them).
const SIDE_MINOR: float = 22.0
const SIDE_MAJOR: float = 32.0
const SIDE_BIG: float = 40.0
const SIDE_KEY: float = 44.0
const RING_GAP: float = 6.0
const LINE_W: float = 3.0
## The base chart's hexagon: the origin's gold, faint.
const FRAME_COLOR: Color = Color(0.871, 0.725, 0.471, 0.22)
## A prestige layer's points are drawn this much larger (the layer is small and has the window to itself).
const LAYER_SIDE_K: float = 1.4
## The least size of a point on the screen, by kind, whatever the zoom; and of a line's width.
const MIN_PX: Dictionary = {"root": 14.0, "minor": 10.0, "major": 13.0, "keystone": 16.0}
const MIN_LINE_PX: float = 1.5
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
	## The links (Lines).
	var lines: Control
	## Every point's button, its centre on the chart, its size at zoom 1, its least size on the screen, and its size
	## as drawn now (LobbyChart._apply: at least the least size at the zoom shown).
	var buttons: Array[Button] = []
	var points: Dictionary[String, Button] = {}
	var detail: VBoxContainer
	var sidebar: ScrollContainer
	var centres: PackedVector2Array = PackedVector2Array()
	var sides: PackedFloat32Array = PackedFloat32Array()
	var mins: PackedFloat32Array = PackedFloat32Array()
	var shown: PackedFloat32Array = PackedFloat32Array()
	## Peak distance from the press. Small finger jitters must not add up to a drag.
	var _offset: Vector2 = Vector2.ZERO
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
			LobbyChart._cancel_tap(lobby)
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
		if mb != null and mb.pressed and lobby.chart_tap_ms >= 0:
			var target: Button = points.get(lobby.chart_tap_id) as Button
			if mb.button_index != MOUSE_BUTTON_LEFT or target == null or not _over(mb.position) or not target.get_global_rect().has_point(mb.position):
				LobbyChart._cancel_tap(lobby)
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
				_offset = Vector2.ZERO
				moved = 0.0
			return false
		var mm: InputEventMouseMotion = event as InputEventMouseMotion
		# A browser hands a finger's moves on twice: as Godot's emulated mouse and as a mouse of its own (measured:
		# device 32). Only the emulated one pans while a finger is on the chart.
		if mm != null and _down and not (mm.device != InputEvent.DEVICE_ID_EMULATION and not _touches.is_empty()):
			_offset += mm.relative
			moved = maxf(moved, _offset.length())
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
				LobbyChart._cancel_tap(lobby)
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


## The links between the points, drawn under the buttons, and the keystones' outer rings.
class Lines:
	extends Control
	var stage: Stage
	var segs: PackedVector2Array = PackedVector2Array()
	var colors: PackedColorArray = PackedColorArray()
	## The lines' width (LobbyChart._apply: at least MIN_LINE_PX on the screen).
	var width: float = LobbyChart.LINE_W
	## Each outer ring's point (its index in the stage's lists) and gap outside it, and colour.
	var rings: PackedVector2Array = PackedVector2Array()
	var ring_colors: PackedColorArray = PackedColorArray()
	## The hexagon the base chart lies in (its corners, the first again at the end), drawn faintly; empty on a layer.
	var frame: PackedVector2Array = PackedVector2Array()

	func _draw() -> void:
		if not frame.is_empty():
			draw_polyline(frame, LobbyChart.FRAME_COLOR, width, true)
		for k: int in colors.size():
			draw_line(segs[k * 2], segs[k * 2 + 1], colors[k], width, true)
		for i: int in rings.size():
			var k: int = int(rings[i].x)
			var r: float = stage.shown[k] / 2.0 + rings[i].y * stage.shown[k] / maxf(1.0, stage.sides[k])
			draw_arc(stage.centres[k], r, 0.0, TAU, 48, ring_colors[i], width * 0.85, true)


## The rings pulsing out of the points that can be bought now, drawn each frame while the chart is shown.
class Pulse:
	extends Control
	var stage: Stage
	## Each ring's point (its index in the stage's lists) and gap outside it, and colour.
	var rings: PackedVector2Array = PackedVector2Array()
	var colors: PackedColorArray = PackedColorArray()

	func _process(_delta: float) -> void:
		if not rings.is_empty() and is_visible_in_tree():
			queue_redraw()

	func _draw() -> void:
		# A steady outline distinguishes the inspected point even when no purchase is available.
		var selected: Button = stage.points.get(stage.lobby.node_id) as Button
		if selected != null:
			var zoom: float = maxf(0.01, stage.view.scale.x)
			var centre: Vector2 = selected.position + selected.pivot_offset
			var radius: float = selected.size.x * selected.scale.x / 2.0 + 4.0 / zoom
			draw_arc(centre, radius, 0.0, TAU, 48, OWNED_EDGE, 2.0 / zoom, true)
		var t: float = fposmod(Time.get_ticks_msec() / 1000.0, PULSE_S) / PULSE_S
		var e: float = LobbyChart.ease_out(t)
		var k: float = lerpf(0.8, 1.45, e)
		var a: float = lerpf(0.95, 0.0, e)
		var w: float = PULSE_W * maxf(1.0, LobbyChart.MIN_LINE_PX / maxf(0.01, stage.view.scale.x) / LobbyChart.LINE_W)
		for i: int in rings.size():
			var at: int = int(rings[i].x)
			var r: float = stage.shown[at] / 2.0 + rings[i].y * stage.shown[at] / maxf(1.0, stage.sides[at])
			draw_arc(stage.centres[at], r * k, 0.0, TAU, 40, Color(colors[i], colors[i].a * a), w, true)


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
## light edge), edged with its greyed shade before; hovered or chosen, edged brighter. Every point but the origin is
## round (however large it is drawn); a minor point not yet opened is an empty circle.
static func _node_boxes(c: Color, owned: bool, kind: String, side: float) -> Array:
	var out: Array = []
	for k: int in NODE_STATES.size():
		var bx: StyleBoxFlat = (GameTheme.box("node_on" if NODE_STATES[k].contains("pressed") else "node") as StyleBoxFlat).duplicate() as StyleBoxFlat
		var lit: bool = NODE_STATES[k].contains("hover") or NODE_STATES[k].contains("pressed")
		if owned:
			bx.bg_color = c
			bx.border_color = OWNED_EDGE if not lit else Color.WHITE
		else:
			bx.bg_color = dim(c).darkened(0.8 if kind == "minor" else 0.55)
			bx.border_color = dim(c) if not lit else c
		bx.set_border_width_all(3 if NODE_STATES[k].contains("pressed") else 2)
		if kind != "root":
			# Larger than any point: the box rounds its corners to half its size, a circle at every size drawn.
			bx.set_corner_radius_all(maxi(ceili(side / 2.0), 512))
		out.append(bx)
	return out


## A point's size across at zoom 1.
static func side_of(kind: String) -> float:
	match kind:
		"root":
			return SIDE_BIG
		"keystone":
			return SIDE_KEY
		"major":
			return SIDE_MAJOR
	return SIDE_MINOR


## A point's size across at zoom 1 on the chart shown: a prestige layer's are drawn larger.
static func side_in(l: Lobby, kind: String) -> float:
	return side_of(kind) * (LAYER_SIDE_K if l != null and l.chart_layer != "" else 1.0)


## The words on a point: none on a minor point, its branch's character on the rest.
static func glyph_of(kind: String, br: Dictionary) -> String:
	return "" if kind == "minor" else str(br.get("glyph", "·"))


## A branch colour greyed and darkened: a point or link not yet opened.
static func dim(c: Color) -> Color:
	return Color.from_hsv(c.h, c.s * DIM_SAT, c.v * DIM_VAL, c.a)


## Whether the point can be bought now: linked to an opened one, and the Jade is there.
## own: the owned set when the caller has built it (MeridianChart.owned_set), else it is built here.
static func buyable(acc: Dictionary, id: String, own: Dictionary = {}) -> bool:
	return MeridianChart.state_in(own if not own.is_empty() else MeridianChart.owned_set(acc), id) == "open" \
			and AccountNum.f(acc.get("jade", 0.0)) >= AccountContent.num(MeridianChart.node(id), "cost")


## Whether point pid of branch bid's layer under way can be bought now: open, and the Jade is there.
static func prestige_buyable(acc: Dictionary, bid: String, pid: String) -> bool:
	return ChartPrestige.state(acc, bid, pid) == "open" \
			and AccountNum.f(acc.get("jade", 0.0)) >= ChartPrestige.cost(bid, ChartPrestige.layer(acc, bid), pid)


## Whether any point of the base chart can be bought now (the page's badge and its chart tab).
static func any_buyable(acc: Dictionary) -> bool:
	var own: Dictionary = MeridianChart.owned_set(acc)
	for id: Variant in _c().chart_nodes:
		if buyable(acc, str(id), own):
			return true
	return false


## Whether any point of any branch's layer under way can be bought now (the page's badge and its Prestige tab).
static func any_prestige_buyable(acc: Dictionary) -> bool:
	for bid: String in ChartPrestige.ids():
		if not ChartPrestige.base_done(acc, bid):
			continue
		for p: Variant in ChartPrestige.points(bid):
			if prestige_buyable(acc, bid, str((p as Dictionary)["id"])):
				return true
	return false


## Whether point id of the chart shown can be bought now.
static func _can_buy(l: Lobby, id: String) -> bool:
	if l.chart_layer == "":
		return buyable(l.account, id)
	return prestige_buyable(l.account, l.chart_layer, id)


static func _c() -> AccountContent:
	return AccountContent.shared()


## The points of the chart shown: the base chart, or the layer under way of branch l.chart_layer (ChartPrestige
## layer_nodes); the base chart when l is null.
static func _nodes(l: Lobby) -> Dictionary:
	if l == null or l.chart_layer == "" or ChartPrestige.branch(l.chart_layer).is_empty():
		return _c().chart_nodes
	return ChartPrestige.layer_nodes(l.chart_layer, ChartPrestige.layer(l.account, l.chart_layer))


## A point's state on the chart shown: "owned", "open" or "locked".
static func _state(l: Lobby, id: String, own: Dictionary) -> String:
	if l.chart_layer == "":
		return MeridianChart.state_in(own, id)
	return ChartPrestige.state(l.account, l.chart_layer, id)


## A point's branch: its name, glyph and colour. A point shared by two branches (its "between") has both names, its
## own glyph and the two colours mixed; the origin has the origin's.
static func _branch(n: Dictionary) -> Dictionary:
	var b: int = int(AccountContent.num(n, "branch"))
	var bs: Array = _c().chart_branches
	if b >= 0 and b < bs.size():
		return bs[b]
	var two: Variant = n.get("between", null)
	if two is Array and (two as Array).size() == 2:
		var p: int = int(AccountNum.f((two as Array)[0]))
		var q: int = int(AccountNum.f((two as Array)[1]))
		if p >= 0 and p < bs.size() and q >= 0 and q < bs.size():
			var bp: Dictionary = bs[p]
			var bq: Dictionary = bs[q]
			var c: Color = Color.html(str(bp.get("color", "#deb978"))).lerp(Color.html(str(bq.get("color", "#deb978"))), 0.5)
			return {"name": "%s and %s" % [bp.get("name", ""), bq.get("name", "")], "glyph": str(n.get("glyph", "合")),
				"color": "#" + c.to_html(false)}
	return {"name": "Origin", "glyph": "元", "color": "#deb978"}


## The base chart's hexagon in tree units (chart.json "frame"): its corners, the first again at the end; empty when
## the chart has none.
static func frame_corners() -> PackedVector2Array:
	var out: PackedVector2Array = PackedVector2Array()
	var f: Dictionary = _c().chart_frame
	if f.is_empty():
		return out
	var o: Vector2 = Vector2(AccountContent.num(f, "x"), AccountContent.num(f, "y"))
	var r: float = AccountContent.num(f, "r")
	for i: int in 7:
		out.append(o + Vector2.from_angle(deg_to_rad(AccountContent.num(f, "corner") + 60.0 * float(i % 6))) * r)
	return out


## The chart's frame in tree units: the points' bounding box, and the hexagon's on the base chart (the base chart's
## when l is null).
static func _box(l: Lobby = null) -> Rect2:
	var nodes: Dictionary = _nodes(l)
	var lo: Vector2 = Vector2(INF, INF)
	var hi: Vector2 = Vector2(-INF, -INF)
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		var p: Vector2 = Vector2(AccountContent.num(n, "x"), AccountContent.num(n, "y"))
		lo = lo.min(p)
		hi = hi.max(p)
	if l == null or l.chart_layer == "":
		for p: Vector2 in frame_corners():
			lo = lo.min(p)
			hi = hi.max(p)
	return Rect2(lo, hi - lo)


## Pixels a tree unit at zoom 1: 1 for the base chart; more for a small tree, so that it fills the window.
static func _scale(box: Rect2) -> float:
	return maxf(1.0, (VIEW_H - PAD * 2.0) / maxf(1.0, maxf(box.size.x, box.size.y)))


static func _at(n: Dictionary, box: Rect2) -> Vector2:
	var k: float = _scale(box)
	return Vector2(PAD + (AccountContent.num(n, "x") - box.position.x) * k, PAD + (AccountContent.num(n, "y") - box.position.y) * k)


## The drawn chart's size in pixels at zoom 1.
static func _stage_size(box: Rect2) -> Vector2:
	return box.size * _scale(box) + Vector2(PAD, PAD) * 2.0


static func build(l: Lobby, body: VBoxContainer) -> void:
	_cancel_tap(l)
	var acc: Dictionary = l.account
	if l.chart_layer != "" and ChartPrestige.branch(l.chart_layer).is_empty():
		l.chart_layer = ""
	_head(l, body)
	if acc.is_empty():
		l.para(body, "No account is open.")
		return
	var cols: HBoxContainer = l.row(body, 14)
	var left: VBoxContainer = VBoxContainer.new()
	cols.add_child(left)
	_graph(l, left)
	# The zoom buttons in the chart's top left corner, over it, on a dark plate that hides the lines under them.
	var plate: PanelContainer = PanelContainer.new()
	var pb: StyleBoxFlat = StyleBoxFlat.new()
	pb.bg_color = GameTheme.color("shade")
	pb.set_corner_radius_all(8)
	pb.set_content_margin_all(4.0)
	plate.add_theme_stylebox_override("panel", pb)
	plate.position = Vector2(6.0, 6.0)
	l.chart_stage.add_child(plate)
	var zoom_row: HBoxContainer = l.row(plate)
	# How to move about it is told in the side panel (_side), not over the chart.
	l.button(zoom_row, "+", func() -> void: zoom(l, STEP)).tooltip_text = "Zoom in (or scroll, or pinch)"
	l.button(zoom_row, "−", func() -> void: zoom(l, 1.0 / STEP)).tooltip_text = "Zoom out"
	l.button(zoom_row, "Fit", func() -> void: fit(l)).tooltip_text = "Show the whole chart"
	# The point and its purchase action stay in sight while the branch list and totals scroll below.
	var right: VBoxContainer = VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_theme_constant_override("separation", 8)
	cols.add_child(right)
	var point: VBoxContainer = l.panel(right)
	var purse: String = "Jade available ◆ " + LobbyText.num(AccountNum.f(acc.get("jade", 0.0)))
	if l.chart_layer == "":
		purse += "   ·   Invested ◆ " + LobbyText.num(MeridianChart.spent(acc))
	l.para(point, purse, 16, Lobby.GOOD)
	l.rule(point, false)
	_detail_slot(l, point)
	var side: ScrollContainer = ScrollContainer.new()
	side.name = "ChartSide"
	side.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	side.size_flags_vertical = Control.SIZE_EXPAND_FILL
	right.add_child(side)
	(l.chart_stage as Stage).sidebar = side
	if l.chart_layer == "":
		_side(l, l.panel(side))
	else:
		LobbyPrestige.side(l, l.panel(side))


## The page's kicker, its title with the two tabs beside it (the Meridian Chart, Prestige; a dot on a tab with a
## point that can be bought now), and the gold rule.
static func _head(l: Lobby, body: VBoxContainer) -> void:
	l.kicker(body, "The Meridian Chart")
	var top: HBoxContainer = l.row(body, 8)
	var t: Label = l.label(top, "Meridians" if l.chart_layer == "" else "Prestige", 30)
	t.theme_type_variation = "TitleLabel"
	t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	if not l.account.is_empty():
		var tabs: Array = [["Meridian Chart", "", any_buyable(l.account)], ["Prestige", "prestige", any_prestige_buyable(l.account)]]
		for tab: Variant in tabs:
			var a: Array = tab
			var on: bool = (l.chart_layer == "") == (str(a[1]) == "")
			# A press toggles the button; it is put back first, so the tab already shown stays lit (show_tab
			# redraws the page only when the tab changes).
			var hold: Array[Button] = []
			var b: Button = l.button(top, str(a[0]) + ("  •" if a[2] == true else ""), _tab_pressed.bind(l, hold, on, str(a[1])))
			hold.append(b)
			b.toggle_mode = true
			b.set_pressed_no_signal(on)
			b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	l.rule(body, false)


static func _tab_pressed(l: Lobby, hold: Array[Button], on: bool, tab: String) -> void:
	hold[0].set_pressed_no_signal(on)
	show_tab(l, tab)


## A tab: "" the base chart; "prestige" the Prestige tab, on the branch it showed last (or the first whose base is
## all owned, or the first).
static func show_tab(l: Lobby, tab: String) -> void:
	if tab == "":
		if l.chart_layer != "":
			show_layer(l, "")
		return
	if l.chart_layer != "":
		return
	var pick: String = l.prestige_pick
	if ChartPrestige.branch(pick).is_empty():
		pick = ""
		for bid: String in ChartPrestige.ids():
			if pick == "" and ChartPrestige.base_done(l.account, bid):
				pick = bid
		if pick == "" and not ChartPrestige.ids().is_empty():
			pick = ChartPrestige.ids()[0]
	show_layer(l, pick)


## The view's centre in chart pixels (as hallTreeView: x, y) and zoom (z); z 0 means not set yet: the whole chart.
static func _view(l: Lobby) -> Vector3:
	if l.chart_view.z <= 0.0:
		var c: Vector2 = _centre(l)
		l.chart_view = Vector3(c.x, c.y, fit_k(l))
	return l.chart_view


## The chart's window size.
static func view_size() -> Vector2:
	return Vector2(VIEW_W, VIEW_H)


## The zoom that shows the whole chart shown in its window (at most 1).
static func fit_k(l: Lobby = null) -> float:
	var v: Vector2 = view_size()
	var s: Vector2 = _stage_size(_box(l))
	return minf(1.0, minf(v.x / s.x, v.y / s.y))


## The window's middle, where the view's centre is drawn.
static func _middle() -> Vector2:
	return view_size() / 2.0


## The chart's centre in chart pixels, which zoom 1 shows in the middle of the window.
static func _centre(l: Lobby = null) -> Vector2:
	return _stage_size(_box(l)) / 2.0


## hallTreeClamp: the centre stays on the chart.
static func _clamp(l: Lobby, v: Vector3) -> Vector3:
	var hi: Vector2 = _stage_size(_box(l)) - Vector2(PAD, PAD)
	return Vector3(clampf(v.x, PAD, hi.x), clampf(v.y, PAD, hi.y), v.z)


static func _apply(l: Lobby) -> void:
	_cancel_tap(l)
	var st: Stage = l.chart_stage as Stage
	if st == null or not is_instance_valid(st):
		return
	var v: Vector3 = _view(l)
	st.view.scale = Vector2(v.z, v.z)
	st.view.position = _middle() - Vector2(v.x, v.y) * v.z
	_sizes(st, v.z)
	st.pulse.queue_redraw()


## Draws every point at least its least size on the screen at zoom z (and the lines at least MIN_LINE_PX wide):
## a point is scaled up about its centre, its glyph and its clickable area with it (its size, and so its layout,
## stay).
static func _sizes(st: Stage, z: float) -> void:
	for i: int in st.buttons.size():
		var s: float = maxf(st.sides[i], st.mins[i] / maxf(0.01, z))
		if s == st.shown[i]:
			continue
		st.shown[i] = s
		var f: float = s / st.sides[i]
		st.buttons[i].scale = Vector2(f, f)
	var lines: Lines = st.lines as Lines
	if lines != null:
		lines.width = maxf(LINE_W, MIN_LINE_PX / maxf(0.01, z))
		lines.queue_redraw()


## hallZoom without a point: zooms by f about the window's centre.
static func zoom(l: Lobby, f: float) -> void:
	zoom_at(l, f, _middle())


## hallZoom: zooms by f keeping the chart point under s (a place on the window) where it is.
static func zoom_at(l: Lobby, f: float, s: Vector2) -> void:
	var v: Vector3 = _view(l)
	var k: float = clampf(v.z * f, minf(K_MIN, fit_k(l)), K_MAX)
	if k == v.z:
		return
	var c: Vector2 = _middle()
	var p: Vector2 = Vector2(v.x, v.y) + (s - c) / v.z
	var to: Vector2 = p - (s - c) / k
	l.chart_view = _clamp(l, Vector3(to.x, to.y, k))
	_apply(l)


## hallPan: moves the chart by d window pixels.
static func pan(l: Lobby, d: Vector2) -> void:
	var v: Vector3 = _view(l)
	l.chart_view = _clamp(l, Vector3(v.x - d.x / v.z, v.y - d.y / v.z, v.z))
	_apply(l)


## The Fit button: the whole chart again.
static func fit(l: Lobby) -> void:
	l.chart_view = Vector3.ZERO
	_apply(l)


## hallFocusBranch: centres the base chart on branch b and zooms in on it (from a prestige layer, the base chart
## comes back first).
static func focus(l: Lobby, b: int) -> void:
	if l.chart_layer != "":
		l.chart_layer = ""
		l.node_id = ""
		l.chart_view = Vector3.ZERO
		l.refresh()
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
	l.chart_view = _clamp(l, Vector3(at.x, at.y, FOCUS_K))
	_apply(l)


## Shows layer bid whole, with no point chosen: "" the base chart, else that branch on the Prestige tab.
static func show_layer(l: Lobby, bid: String) -> void:
	l.chart_layer = bid
	if bid != "":
		l.prestige_pick = bid
	l.node_id = ""
	l.chart_view = Vector3.ZERO
	l.refresh()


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
	var nodes: Dictionary = _nodes(l)
	var box: Rect2 = _box(l)
	var win: Stage = Stage.new()
	win.lobby = l
	win.clip_contents = true
	win.custom_minimum_size = view_size()
	parent.add_child(win)
	var stage: Control = Control.new()
	stage.size = _stage_size(box)
	stage.mouse_filter = Control.MOUSE_FILTER_IGNORE
	win.add_child(stage)
	win.view = stage
	l.chart_stage = win
	var lines: Lines = Lines.new()
	lines.size = stage.size
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(lines)
	lines.stage = win
	win.lines = lines
	if l.chart_layer == "":
		for p: Vector2 in frame_corners():
			lines.frame.append(PAD * Vector2.ONE + (p - box.position) * _scale(box))
	var pulse: Pulse = Pulse.new()
	pulse.size = stage.size
	pulse.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(pulse)
	pulse.stage = win
	win.pulse = pulse
	# The owned set is built once for the whole chart (each point's state and whether it can be bought read it).
	var own: Dictionary = MeridianChart.owned_set(acc)
	var states: Dictionary = {}
	for id: Variant in nodes:
		states[id] = _state(l, str(id), own)
	# The points' boxes, one set per colour, state, kind and size, shared by the points that have them.
	var boxes: Dictionary = {}
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		var a: Vector2 = _at(n, box)
		for o: Variant in n.get("links", []):
			if str(o) < str(id) and nodes.has(o):
				var on: bool = states[id] == "owned" and states[o] == "owned"
				# A link within a branch in its colour; one from the origin or across two branches in the far one's.
				var m: Dictionary = nodes[o]
				var c: Color = branch_color(n if str(n.get("kind", "")) != "root" else m)
				lines.segs.append(a)
				lines.segs.append(_at(m, box))
				lines.colors.append(c if on else dim(c))
	for id: Variant in nodes:
		var n: Dictionary = nodes[id]
		var sid: String = str(id)
		var st: String = states[id]
		var br: Dictionary = _branch(n)
		var kind: String = str(n.get("kind", ""))
		var side: float = side_in(l, kind)
		var b: Button = l.button(stage, glyph_of(kind, br), _pick.bind(l, win, sid))
		b.theme_type_variation = "ChartNode"
		b.add_theme_font_size_override("font_size", roundi(side * (0.5 if kind != "keystone" else 0.55)))
		b.custom_minimum_size = Vector2(side, side)
		b.size = Vector2(side, side)
		# Centred on its place at the size it takes (at least side; its text may ask for more), and scaled about it.
		b.position = _at(n, box) - b.size / 2.0
		b.pivot_offset = b.size / 2.0
		b.tooltip_text = "%s · %s" % [n.get("name", ""), n.get("desc", "")]
		b.toggle_mode = true
		b.set_pressed_no_signal(l.node_id == sid)
		b.set_meta("chart_id", sid)
		var c: Color = branch_color(n)
		var key: String = "%s %s %s" % [c.to_html(), st == "owned", kind]
		if not boxes.has(key):
			boxes[key] = _node_boxes(c, st == "owned", kind, side)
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
		var mid: Vector2 = _at(n, box)
		var at: float = float(win.buttons.size())
		win.buttons.append(b)
		win.points[sid] = b
		win.centres.append(mid)
		win.sides.append(side)
		var least: float = MIN_PX.get(kind, 0.0)
		win.mins.append(least)
		win.shown.append(side)
		if kind == "keystone":
			# The keystone's second ring.
			lines.rings.append(Vector2(at, RING_GAP))
			lines.ring_colors.append(c if st == "owned" else Color(dim(c), 0.7 if st == "locked" else 1.0))
		var can: bool = buyable(acc, sid, own) if l.chart_layer == "" else prestige_buyable(acc, l.chart_layer, sid)
		if can:
			pulse.rings.append(Vector2(at, PULSE_GAP + (RING_GAP if kind == "keystone" else 0.0)))
			pulse.colors.append(c)
	_apply(l)


## A point's branch colour (the origin's gold for the origin).
static func branch_color(n: Dictionary) -> Color:
	return Color.html(str(_branch(n).get("color", "#deb978")))


## The base chart's side panel.
static func _side(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var spent: float = MeridianChart.spent(acc)
	l.label(col, "Branches", 19, Lobby.GOLD)
	var chips: HFlowContainer = HFlowContainer.new()
	col.add_child(chips)
	for b: int in _c().chart_branches.size():
		var br: Dictionary = _c().chart_branches[b]
		var chip: Button = l.button(chips, "%s %s" % [br.get("glyph", ""), br.get("name", "")], focus.bind(l, b))
		chip.theme_type_variation = "ChipButton"
		l.tint(chip, Color.html(str(br.get("color", "#deb978"))))
	_prestige_list(l, col)
	var owned: int = MeridianChart.owned_set(acc).size()
	l.rule(col, false)
	l.label(col, "Total bonuses · %d / %d opened" % [owned - 1, _c().chart_nodes.size() - 1], 17, Lobby.GOLD)
	var layers_done: int = 0
	for bid: String in ChartPrestige.ids():
		layers_done += int(AccountNum.f(ChartPrestige.entry(acc, bid)["done"]))
	if layers_done > 0:
		l.para(col, "With %d prestige layer%s completed and the layers under way." % [layers_done, "" if layers_done == 1 else "s"], 13, Lobby.DIM)
	var lines: PackedStringArray = LobbyText.stat_lines(MeridianChart.totals(acc))
	l.para(col, "\n".join(lines) if not lines.is_empty() else "No meridians opened yet.", 14, Lobby.DIM if lines.is_empty() else Color(0.9, 0.9, 0.88))
	l.role(l.button(col, "Reset the chart  (full refund · ◆ %s)" % LobbyText.num(spent), func() -> void: respec_dialog(l), true, spent == 0.0), "danger")


## Every branch's prestige: its layer under way, what opens it, or none (Wind); each a chip that shows the branch
## on the Prestige tab.
static func _prestige_list(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	l.rule(col, false)
	l.label(col, "Prestige", 19, Lobby.GOLD)
	var box: VBoxContainer = VBoxContainer.new()
	col.add_child(box)
	for b: int in _c().chart_branches.size():
		var br: Dictionary = _c().chart_branches[b]
		var bid: String = str(br.get("id", ""))
		var head: String = "%s %s" % [br.get("glyph", ""), br.get("name", "")]
		var color: Color = Color.html(str(br.get("color", "#deb978")))
		if ChartPrestige.branch(bid).is_empty():
			l.label(box, head + " · no prestige", 14, Lobby.DIM)
			continue
		var text: String
		if not ChartPrestige.base_done(acc, bid):
			text = "%s · own every point to open (%d left)" % [head, ChartPrestige.base_left(acc, bid)]
		elif ChartPrestige.layer(acc, bid) > ChartPrestige.max_layers(bid):
			text = "%s · Prestige complete" % head
		else:
			text = "%s · Prestige %d · %d / %d" % [head, ChartPrestige.layer(acc, bid),
					(ChartPrestige.entry(acc, bid)["cur"] as Array).size(), ChartPrestige.points(bid).size()]
		var chip: Button = l.button(box, text, show_layer.bind(l, bid))
		chip.theme_type_variation = "ChipButton"
		chip.alignment = HORIZONTAL_ALIGNMENT_LEFT
		chip.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.tint(chip, color if ChartPrestige.base_done(acc, bid) else color.lerp(Lobby.DIM, 0.65))


## Keep the chart, its focus and its input targets mounted between the two presses.
## Only these few rows depend on the selection, on both tabs.
static func _detail_slot(l: Lobby, col: VBoxContainer) -> void:
	var win: Stage = l.chart_stage as Stage
	win.detail = VBoxContainer.new()
	# Reserve the normal four rows. Long descriptions can still grow and take room from the list.
	win.detail.custom_minimum_size.y = 156.0
	win.detail.add_theme_constant_override("separation", 6)
	col.add_child(win.detail)
	_update_detail(l, win.detail)


static func _update_detail(l: Lobby, col: VBoxContainer) -> void:
	for child: Node in col.get_children():
		child.free()
	var n: Dictionary = _nodes(l).get(l.node_id, {})
	if not n.is_empty():
		_detail(l, col, n)
	elif l.chart_layer == "":
		l.label(col, "Choose a point", 21, Lobby.GOLD)
		l.para(col, "Select a point to see its bonus for all wanderers. Double-click or double-tap a pulsing point to open it with Jade.", 16)
		l.para(col, "Drag to pan. Scroll or pinch to zoom.", 15, Lobby.DIM)
	else:
		l.label(col, LobbyPrestige.layer_name(l.account, l.chart_layer), 20, Lobby.GOLD)
		if not ChartPrestige.base_done(l.account, l.chart_layer):
			l.para(col, "Select any point to preview its bonus and Jade cost before you unlock this layer.", 16)
		elif ChartPrestige.layer(l.account, l.chart_layer) > ChartPrestige.max_layers(l.chart_layer):
			l.para(col, "Select an opened point to review its bonus.", 16)
		else:
			l.para(col, "Open the gate first, then follow the links. Double-click or double-tap a pulsing point to open it.", 16)


## hall.js hallNodeDetail, for a point of the chart shown.
static func _detail(l: Lobby, col: VBoxContainer, n: Dictionary) -> void:
	var acc: Dictionary = l.account
	var br: Dictionary = _branch(n)
	var id: String = str(n["id"])
	var bid: String = l.chart_layer
	var st: String = MeridianChart.state(acc, id) if bid == "" else ChartPrestige.state(acc, bid, id)
	var cost: float = AccountContent.num(n, "cost")
	var jade: float = AccountNum.f(acc.get("jade", 0.0))
	var where: String = "" if bid == "" else " · Prestige %d" % ChartPrestige.layer(acc, bid)
	l.para(col, "%s %s%s · %s" % [br.get("glyph", ""), br.get("name", ""), where, KINDS.get(str(n.get("kind", "")), str(n.get("kind", "")))], 15, Lobby.DIM)
	l.para(col, str(n.get("name", "")), 22, Color.html(str(br.get("color", "#deb978"))))
	# The point's words already say what it gives (every point's desc names each of its stats); the stat list is
	# shown only for a point without words, so a point does not say the same thing twice (the owner, 23 December 2026).
	var desc: String = str(n.get("desc", ""))
	if desc != "":
		l.para(col, desc, 17)
	else:
		var stats: PackedStringArray = LobbyText.stat_lines(AccountNum.meta_obj(n.get("stats", null)))
		if not stats.is_empty():
			l.para(col, "\n".join(stats), 17)
	if st == "owned":
		l.label(col, "✓ Opened", 16, Lobby.GOOD)
	elif st == "locked":
		var why: String = "open a linked point first"
		if bid != "" and not ChartPrestige.base_done(acc, bid):
			why = "own the whole branch first"
		elif bid != "" and ChartPrestige.layer(acc, bid) > ChartPrestige.max_layers(bid):
			why = "every layer is complete"
		var price: String = " · ◆ " + LobbyText.num(cost) if is_finite(cost) else ""
		_unavailable(l, col, "Sealed  ·  " + why + price)
	elif jade < cost:
		_unavailable(l, col, "Need ◆ %s more  (costs ◆ %s)" % [LobbyText.num(cost - jade), LobbyText.num(cost)])
	else:
		l.role(l.button(col, "Open for ◆ " + LobbyText.num(cost), func() -> void: buy(l, id)), "primary")


## Keep the price and the reason readable even for very large prestige costs.
static func _unavailable(l: Lobby, col: VBoxContainer, text: String) -> void:
	var b: Button = l.button(col, text, func() -> void: pass, false, true)
	b.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	b.add_theme_color_override("font_disabled_color", Lobby.DIM)


## A point's button: picks it unless the press was a drag; a second click soon after on the same point buys it.
static func _pick(l: Lobby, win: Stage, id: String) -> void:
	if win != l.chart_stage:
		return
	if win.moved >= DRAG:
		win.points[id].set_pressed_no_signal(l.node_id == id)
		return
	tap(l, id, Time.get_ticks_msec())


static func _cancel_tap(l: Lobby) -> void:
	l.chart_tap_id = ""
	l.chart_tap_ms = -1


## A click (or tap) on point id at ms milliseconds: chooses it, and buys it when it was clicked last, less than
## DOUBLE_MS before, and can be bought (the Open button's action). A click on a point that cannot be bought only
## chooses it.
static func tap(l: Lobby, id: String, ms: int) -> void:
	var again: bool = l.chart_tap_id == id and l.chart_tap_ms >= 0 and ms - l.chart_tap_ms <= DOUBLE_MS
	l.chart_tap_id = id
	l.chart_tap_ms = ms
	if again and l.node_id == id and _can_buy(l, id):
		_cancel_tap(l)
		buy(l, id)
		return
	select(l, id)


static func select(l: Lobby, id: String) -> void:
	var win: Stage = l.chart_stage as Stage
	if win.points.has(l.node_id):
		win.points[l.node_id].set_pressed_no_signal(false)
	l.node_id = id
	if win.points.has(id):
		win.points[id].set_pressed_no_signal(true)
	_update_detail(l, win.detail)
	win.pulse.queue_redraw()


## hall.js hallTreeBuy; on a prestige layer, AccountActions.prestige_buy.
static func buy(l: Lobby, id: String) -> void:
	# An account action rebuilds the page. Restore the list once the new scrollbar has a range.
	var previous: Stage = l.chart_stage as Stage
	var offset: int = previous.sidebar.scroll_vertical if is_instance_valid(previous) else 0
	_buy_point(l, id)
	if offset > 0 and l.page == "tree" and l.node_id == id:
		(l.chart_stage as Stage).sidebar.set_deferred("scroll_vertical", offset)


static func _buy_point(l: Lobby, id: String) -> void:
	var bid: String = l.chart_layer
	if bid != "" and not ChartPrestige.point(bid, id).is_empty():
		_buy_prestige(l, bid, id)
		return
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_buy(a, c, id))
	var n: Dictionary = MeridianChart.node(id)
	l.say("buy" if r.ok else "error")
	if not r.ok:
		l.flash("Cannot open %s: %s" % [n.get("name", id), "not enough Jade" if MeridianChart.state(l.account, id) == "open"
				else "it is not linked to an opened point" if MeridianChart.state(l.account, id) == "locked" else "already opened"])
		return
	l.flash(str(n.get("name", id)) + " opened")


static func _buy_prestige(l: Lobby, bid: String, id: String) -> void:
	var name: String = str(ChartPrestige.point(bid, id).get("name", id))
	var before: int = ChartPrestige.layer(l.account, bid)
	var st: String = ChartPrestige.state(l.account, bid, id)
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.prestige_buy(a, c, bid, id))
	l.say("buy" if r.ok else "error")
	if not r.ok:
		l.flash("Cannot open %s: %s" % [name, "not enough Jade" if st == "open" else "already opened" if st == "owned"
				else "it is not linked to an opened point"])
		return
	if ChartPrestige.layer(l.account, bid) > before:
		l.node_id = ""
		l.chart_view = Vector3.ZERO
		l.refresh()
		l.flash("Prestige %d complete: layer %d opens" % [before, before + 1])
		return
	l.flash(name + " opened")


## hall.js hallRespec.
static func respec_dialog(l: Lobby) -> void:
	var spent: float = MeridianChart.spent(l.account)
	if spent == 0.0:
		return
	l.open_dialog("Reset the chart", "Close every meridian?",
			"All points except the origin close%s, and every piece of Jade invested returns to you. You can reopen them at any time.\n\n◆ %s refunded" % [
				", and so do the prestige layers" if l.account.has(ChartPrestige.KEY) else "", LobbyText.num(spent)],
			[["Reset and refund ◆ " + LobbyText.num(spent), func() -> void: respec(l), "danger"], ["Keep my meridians", null, "ghost"]])


static func respec(l: Lobby) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_respec(a, c))
	if not r.ok:
		l.flash("Nothing to refund")
		return
	l.node_id = ""
	l.chart_layer = ""
	l.chart_view = Vector3.ZERO
	l.refresh()
	l.flash(LobbyText.num(AccountNum.f(r.value)) + " Jade refunded")
