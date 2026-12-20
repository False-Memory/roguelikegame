class_name LobbyChart
extends RefCounted
## The Meridians page (hall.js hallTree, hallNodeDetail, hallTreeBuy, hallRespec): the chart drawn as a graph (a
## button per point at its place, lines for its links), the chosen point's branch, kind, effect, cost and Open
## button, the Jade available and invested, the total bonuses, and the reset with its refund. The JavaScript
## chart's zoom and pan are left out: the whole chart fits the page.

const SIZE: float = 560.0
const PAD: float = 40.0
const KINDS: Dictionary = {"root": "Origin", "minor": "Minor point", "major": "Major point", "keystone": "Keystone"}


## The links between the points, drawn under the buttons.
class Lines:
	extends Control
	var segs: PackedVector2Array = PackedVector2Array()
	var colors: PackedColorArray = PackedColorArray()

	func _draw() -> void:
		for k: int in colors.size():
			draw_line(segs[k * 2], segs[k * 2 + 1], colors[k], 2.0)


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
	l.label(body, "The Meridian Chart", 14, Lobby.DIM)
	l.label(body, "Meridians", 26, Lobby.GOLD)
	if acc.is_empty():
		l.para(body, "No account is open.")
		return
	var cols: HBoxContainer = l.row(body, 14)
	_graph(l, cols)
	_side(l, l.panel(cols))


static func _graph(l: Lobby, parent: Control) -> void:
	var acc: Dictionary = l.account
	var box: Rect2 = _box()
	var stage: Control = Control.new()
	stage.custom_minimum_size = Vector2(SIZE + PAD * 2.0, SIZE + PAD * 2.0)
	parent.add_child(stage)
	var lines: Lines = Lines.new()
	lines.set_anchors_preset(Control.PRESET_FULL_RECT)
	lines.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stage.add_child(lines)
	var jade: float = AccountNum.f(acc.get("jade", 0.0))
	var states: Dictionary = {}
	for id: Variant in _c().chart_nodes:
		states[id] = MeridianChart.state(acc, str(id))
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var a: Vector2 = _at(n, box)
		for o: Variant in n.get("links", []):
			if str(o) < str(id) and _c().chart_nodes.has(o):
				var on: bool = states[id] == "owned" and states[o] == "owned"
				lines.segs.append(a)
				lines.segs.append(_at(_c().chart_nodes[o] as Dictionary, box))
				lines.colors.append(Lobby.GOLD if on else Color(0.35, 0.35, 0.35))
	for id: Variant in _c().chart_nodes:
		var n: Dictionary = _c().chart_nodes[id]
		var sid: String = str(id)
		var st: String = states[id]
		var br: Dictionary = _branch(n)
		var big: bool = str(n.get("kind", "")) in ["root", "keystone"]
		var b: Button = l.button(stage, str(br.get("glyph", "·")), func() -> void: select(l, sid))
		b.add_theme_font_size_override("font_size", 18 if big else 13)
		var side: float = 40.0 if big else 28.0
		b.custom_minimum_size = Vector2(side, side)
		b.size = Vector2(side, side)
		b.position = _at(n, box) - Vector2(side, side) / 2.0
		b.tooltip_text = "%s · %s" % [n.get("name", ""), n.get("desc", "")]
		b.toggle_mode = true
		b.set_pressed_no_signal(l.node_id == sid)
		match st:
			"owned":
				b.modulate = Color.html(str(br.get("color", "#deb978")))
			"open":
				b.modulate = Lobby.GOLD if jade >= AccountContent.num(n, "cost") else Color(0.9, 0.9, 0.9)
			_:
				b.modulate = Color(0.45, 0.45, 0.45)


static func _side(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var spent: float = MeridianChart.spent(acc)
	l.label(col, "Jade available ◆ %s   ·   Invested ◆ %s" % [LobbyText.num(AccountNum.f(acc.get("jade", 0.0))), LobbyText.num(spent)], 16)
	var n: Dictionary = MeridianChart.node(l.node_id) if l.node_id != "" else {}
	if n.is_empty():
		l.para(col, "Select a point on the chart. Points linked to an opened point can be bought with Jade; every bonus applies to all wanderers.", 14, Lobby.DIM)
		l.para(col, "Colours: opened (its branch's colour) · gold: affordable · white: reachable · grey: sealed", 13, Lobby.DIM)
	else:
		_detail(l, col, n)
	var owned: int = 0
	for id: Variant in _c().chart_nodes:
		if MeridianChart.state(acc, str(id)) == "owned":
			owned += 1
	l.label(col, "Total bonuses · %d / %d opened" % [owned - 1, _c().chart_nodes.size() - 1], 17, Lobby.GOLD)
	var lines: PackedStringArray = LobbyText.stat_lines(MeridianChart.totals(acc))
	l.para(col, "\n".join(lines) if not lines.is_empty() else "No meridians opened yet.", 14, Lobby.DIM if lines.is_empty() else Color(0.9, 0.9, 0.88))
	l.button(col, "Reset the chart  (full refund · ◆ %s)" % LobbyText.num(spent), func() -> void: respec_dialog(l), true, spent == 0.0)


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
		l.button(col, "Open for ◆ " + LobbyText.num(cost), func() -> void: buy(l, id))


static func select(l: Lobby, id: String) -> void:
	l.node_id = id
	l.refresh()


## hall.js hallTreeBuy.
static func buy(l: Lobby, id: String) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_buy(a, c, id))
	var n: Dictionary = MeridianChart.node(id)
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
			[["Reset and refund ◆ " + LobbyText.num(spent), func() -> void: respec(l)], ["Keep my meridians", null]])


static func respec(l: Lobby) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.tree_respec(a, c))
	if not r.ok:
		l.flash("Nothing to refund")
		return
	l.node_id = ""
	l.refresh()
	l.flash(LobbyText.num(AccountNum.f(r.value)) + " Jade refunded")
