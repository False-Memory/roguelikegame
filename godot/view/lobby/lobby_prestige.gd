class_name LobbyPrestige
extends RefCounted
## The Meridians page's Prestige tab (the owner, 21 December 2026: "You may create a separate page just to show the
## prestiges"): the side panel beside one branch's layer under way (LobbyChart draws the layer, picks and buys its
## points). It holds the branch chips (one for each branch with layers, a dot on one with a point that can be bought
## now), the branch's layer and progress, the price of the whole layer and of the next layer's first point, the point
## chosen, and what the branch's layers give together. Reads the account; changes it only through LobbyChart.buy.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _br(bid: String) -> Dictionary:
	return _c().chart_branches[ChartPrestige.branch_index(bid)]


## The title of branch bid's layer under way: "刃 Blade · Prestige 2", or "· Prestige complete".
static func layer_name(acc: Dictionary, bid: String) -> String:
	var br: Dictionary = _br(bid)
	if ChartPrestige.layer(acc, bid) > ChartPrestige.max_layers(bid):
		return "%s %s · Prestige complete" % [br.get("glyph", ""), br.get("name", "")]
	return "%s %s · Prestige %d" % [br.get("glyph", ""), br.get("name", ""), ChartPrestige.layer(acc, bid)]


## Whether a point of branch bid's layer under way can be bought now.
static func _any(acc: Dictionary, bid: String) -> bool:
	if not ChartPrestige.base_done(acc, bid):
		return false
	for p: Variant in ChartPrestige.points(bid):
		if LobbyChart.prestige_buyable(acc, bid, str((p as Dictionary)["id"])):
			return true
	return false


static func side(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var bid: String = l.chart_layer
	# The branch chips.
	var chips: HFlowContainer = l.flow(col, 6)
	for id: String in ChartPrestige.ids():
		var br: Dictionary = _br(id)
		var chip: Button = l.button(chips, "%s %s%s" % [br.get("glyph", ""), br.get("name", ""), "  •" if _any(acc, id) else ""],
				func() -> void: LobbyChart.show_layer(l, id))
		chip.theme_type_variation = "ChipButton"
		chip.toggle_mode = true
		chip.set_pressed_no_signal(id == bid)
		var color: Color = Color.html(str(br.get("color", "#deb978")))
		l.tint(chip, color if ChartPrestige.base_done(acc, id) else LobbyChart.dim(color))
	l.label(col, layer_name(acc, bid), 19, Lobby.GOLD)
	l.label(col, "Jade available ◆ %s" % LobbyText.num(AccountNum.f(acc.get("jade", 0.0))), 16)
	_layer_head(l, col, bid)
	var n: Dictionary = LobbyChart._nodes(l).get(l.node_id, {}) if l.node_id != "" else {}
	if n.is_empty():
		l.para(col, "Select a point of the layer. Its gate opens first, then the points linked to an opened one. A pulsing ring marks a point you can open now: double-click (or double-tap) it to open it.", 13, Lobby.DIM)
	else:
		LobbyChart._detail(l, col, n)
	_gives(l, col, bid)
	l.para(col, "Wind has no prestige: its speed and Wind Step stay on the base chart. The chart's reset, on the Meridian Chart tab, refunds every layer too.", 13, Lobby.DIM)


## The layer under way: what opens it, or its progress, its price and the next layer's.
static func _layer_head(l: Lobby, col: VBoxContainer, bid: String) -> void:
	var acc: Dictionary = l.account
	var br: Dictionary = _br(bid)
	var e: Dictionary = ChartPrestige.entry(acc, bid)
	var layer: int = ChartPrestige.layer(acc, bid)
	var total: int = ChartPrestige.points(bid).size()
	var top: int = ChartPrestige.max_layers(bid)
	if not ChartPrestige.base_done(acc, bid):
		l.para(col, "Sealed. Own every point of the %s branch on the base chart to open its first prestige layer: %d still to open." % [
				br.get("name", ""), ChartPrestige.base_left(acc, bid)], 14, Lobby.GOLD)
		l.label(col, "Layer 1 costs ◆ %s in all." % LobbyText.num(ChartPrestige.layer_cost(bid, 1)), 14, Lobby.DIM)
		return
	if layer > top:
		l.para(col, "Every prestige layer of the %s branch is complete (%d)." % [br.get("name", ""), top], 14, Lobby.GOOD)
		return
	var got: int = (e["cur"] as Array).size()
	l.label(col, "Layer %d: %d / %d opened" % [layer, got, total], 15)
	l.bar(col, float(got) / float(maxi(1, total)), 300.0, Color.html(str(br.get("color", "#deb978"))))
	var next: String = "the last layer counted" if layer >= top else "layer %d starts at ◆ %s a point" % [
			layer + 1, LobbyText.num(ChartPrestige.first(bid, layer + 1))]
	l.para(col, "◆ %s for the whole layer. Completing it opens the next, which gives the same again%s: %s. Layers completed: %d of %d." % [
			LobbyText.num(ChartPrestige.layer_cost(bid, layer)),
			_layer_note(bid),
			next, layer - 1, top], 14, Lobby.DIM)


## How the next layer differs from this one: Fortune's luck fades, flat attack, health and Armor rise.
static func _layer_note(bid: String) -> String:
	if not (ChartPrestige.branch(bid)["fade_share"] as Dictionary).is_empty():
		return " (Fortune a little less each layer)"
	var rise: Dictionary = ChartPrestige.rises()
	var base: Dictionary = AccountNum.meta_obj(ChartPrestige.branch(bid).get("base", null))
	var fixed: Dictionary = AccountNum.meta_obj(ChartPrestige.branch(bid).get("fixed", null))
	for k: Variant in rise:
		if base.has(k) or fixed.has(k):
			return " (its flat stats %s times as much each layer)" % JsNum.num_text(AccountNum.f(rise[k]))
	return ""


## What the branch's layers give together: every completed layer, then the points of the layer under way.
static func _gives(l: Lobby, col: VBoxContainer, bid: String) -> void:
	var acc: Dictionary = l.account
	var e: Dictionary = ChartPrestige.entry(acc, bid)
	var done: int = int(AccountNum.f(e["done"]))
	var sum: Dictionary = {}
	for k: int in range(1, done + 1):
		for p: Variant in ChartPrestige.points(bid):
			_add(sum, ChartPrestige.point_stats(p as Dictionary, k))
	for pid: Variant in (e["cur"] as Array):
		_add(sum, ChartPrestige.point_stats(ChartPrestige.point(bid, str(pid)), done + 1))
	l.label(col, "%s's prestige gives" % _br(bid).get("name", ""), 17, Lobby.GOLD)
	var lines: PackedStringArray = LobbyText.stat_lines(sum)
	l.para(col, "\n".join(lines) if not lines.is_empty() else "Nothing yet.", 14, Lobby.DIM if lines.is_empty() else Color(0.9, 0.9, 0.88))


static func _add(out: Dictionary, st: Dictionary) -> void:
	for k: Variant in st:
		out[k] = AccountNum.fixed2(AccountNum.or0(out.get(k, null)) + AccountNum.f(st[k]))
