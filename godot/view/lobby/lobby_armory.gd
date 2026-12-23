class_name LobbyArmory
extends RefCounted
## The Armory page (hall.js hallArmory, hallWorn, hallBag, hallItemPanel, hallCompare, hallBulkSalvage): the slots
## with their upgrade level, the item worn in each and the slot's Upgrade button (upgrades belong to the slot:
## AccountGear), the combined bonuses and legendary effects, the bag filtered and sorted, and the open item with its
## base stats and what they are at its slot's level, the comparison with the item worn in its slot, and Equip, Lock
## and Salvage. Every change is a named action (AccountActions) run through Lobby.act.

const SORTS: Array[String] = ["rarity", "tier", "newest"]
const SORT_NAMES: Array[String] = ["Rarity", "Tier", "Newest"]

## The item tiles: in the bag, on the worn rows and at the head of the open item (style.css .tile: 58 px).
const BAG_TILE: float = 64.0
const WORN_TILE: float = 34.0
const HEAD_TILE: float = 58.0


static func _c() -> AccountContent:
	return AccountContent.shared()


static func build(l: Lobby, body: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	l.page_head(body, "Equipment kept between runs", "Armory")
	if acc.is_empty():
		l.para(body, "No account is open.")
		return
	var bag: Array = acc.get("bag", [])
	var tools: HBoxContainer = l.row(body, 10)
	l.label(tools, "Bag %d / %s" % [bag.size(), LobbyText.num(_c().bag_cap)], 16)
	var fresh: int = 0
	for v: Variant in bag:
		if AccountNum.truthy(AccountNum.at(v, "fresh")):
			fresh += 1
	l.gear_seen = l.role(l.button(tools, "", func() -> void: seen_all(l)), "ghost")
	_seen(l, fresh)
	l.role(l.button(tools, "Salvage…", func() -> void: bulk_dialog(l)), "danger")
	var cols: HBoxContainer = l.row(body, 12)
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_worn(l, _scroll(l.panel(cols, "Equipped")))
	var bag_col: VBoxContainer = l.panel(cols, "Bag")
	bag_col.get_parent_control().size_flags_stretch_ratio = 1.12
	_bag(l, bag_col)
	l.gear_details = l.panel(cols, "Item details")
	_inspect(l)


static func _seen(l: Lobby, fresh: int) -> void:
	l.gear_seen.visible = fresh > 0
	l.gear_seen.text = "Mark %d new as seen" % fresh


static func _scroll(col: VBoxContainer) -> VBoxContainer:
	var sc: ScrollContainer = ScrollContainer.new()
	sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	sc.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sc.follow_focus = true
	col.add_child(sc)
	var list: VBoxContainer = VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 8)
	sc.add_child(list)
	return list


static func _track(l: Lobby, b: Button, id: float) -> void:
	l.gear_buttons[id] = b
	b.toggle_mode = true
	b.set_pressed_no_signal(l.item_id == id)


static func _inspect(l: Lobby) -> void:
	if l.gear_details == null:
		return
	var col: VBoxContainer = l.gear_details
	# Leave the heading and rule, and retire the old controls after the input callback.
	while col.get_child_count() > 2:
		var old: Node = col.get_child(2)
		col.remove_child(old)
		l._trash.append(old)
	for key: float in l.gear_buttons:
		var b: Button = l.gear_buttons[key]
		b.set_pressed_no_signal(key == l.item_id)
	var it: Dictionary = AccountGear.item_by_id(l.account, l.item_id)
	if it.is_empty():
		l.para(col, "Select gear to see its stats and compare it with what you wear.", 17, Lobby.DIM)
	else:
		_item_panel(l, col, it)


# ---------------------------------------------------------------- worn

static func _worn(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var equip: Dictionary = AccountNum.meta_obj(acc.get("equip", null))
	for sv: Variant in _c().slots:
		var s: Dictionary = sv
		var sid: String = str(s["id"])
		var level: float = AccountGear.slot_level(acc, sid)
		var line: VBoxContainer = VBoxContainer.new()
		col.add_child(line)
		var it: Dictionary = AccountGear.item_by_id(acc, equip.get(sid, null))
		var main: String = str(s["main"])
		if it.is_empty():
			var e: Label = l.label(line, "%s %s +%s · Empty · %s slot" % [s["glyph"], s["name"], LobbyText.num(level),
					(_c().stats[main] as Dictionary)["name"]], 15, Lobby.DIM)
			e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		else:
			var st: Dictionary = AccountGear.stats_in_slot(acc, it)
			var id: float = AccountNum.f(it["id"])
			# The tile shows the slot; the row gives the slot's level and the item (its main stat there in the tooltip,
			# the bonuses below and the item's own page: with the upgrade button beside it the row has no room).
			var b: Button = l.button(line, "+%s · %s" % [LobbyText.num(level), _name(it)], func() -> void: open_item(l, id))
			b.tooltip_text = "%s slot at +%s: %s" % [s["name"], LobbyText.num(level),
					LobbyText.stat(main, AccountNum.f(st.get(main, 0.0)))]
			l.tint(b, LobbyText.rarity_color(it))
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			b.clip_text = true
			l.with_art(b, tile(it, WORN_TILE, level), false)
			_track(l, b, id)
		_upgrade_button(l, line, sid, level).add_theme_font_size_override("font_size", 15)
	l.label(col, "Combined bonuses", 17, Lobby.GOLD)
	var tot: Dictionary = AccountGear.totals(acc)
	var all: Dictionary = tot["t"]
	var t: Dictionary = {}
	for k: Variant in all:
		if AccountNum.truthy(all[k]):
			t[k] = all[k]
	var lines: PackedStringArray = LobbyText.stat_lines(t)
	if lines.is_empty():
		l.para(col, "Nothing equipped yet. Gear drops from elites, events, masters and, rarely, from any foe.", 14, Lobby.DIM)
	else:
		for entry: String in lines:
			_stat_row(l, col, entry, Lobby.GOOD)
	var effects: PackedStringArray = PackedStringArray()
	for u: String in (tot["u"] as PackedStringArray):
		var ud: Dictionary = LobbyText.unique(u)
		if not ud.is_empty():
			effects.append("%s: %s" % [ud.get("name", ""), ud.get("desc", "")])
	if not effects.is_empty():
		l.label(col, "Legendary effects", 17, Lobby.GOLD)
		l.para(col, "\n".join(effects), 15, Color(1.0, 0.75, 0.4))


## Slot sid's Upgrade button on its row: the next level and its price, off when the slot is full or the price is
## more than the account has.
static func _upgrade_button(l: Lobby, parent: Control, sid: String, level: float) -> Button:
	var acc: Dictionary = l.account
	var top: float = AccountGear.plus_max()
	var cost: Dictionary = AccountGear.slot_cost(level)
	var can: bool = level < top and AccountNum.f(acc.get("stones", 0.0)) >= AccountNum.f(cost["stones"]) \
			and AccountNum.f(acc.get("jade", 0.0)) >= AccountNum.f(cost["jade"])
	var text: String = "Slot full  (+%s)" % LobbyText.num(top) if level >= top else "Upgrade +%s  ◇ %s · ◆ %s" % [
			LobbyText.num(level + 1.0), LobbyText.num(AccountNum.f(cost["stones"])), LobbyText.num(AccountNum.f(cost["jade"]))]
	var b: Button = l.button(parent, text, func() -> void: enhance_slot(l, sid), true, not can)
	b.tooltip_text = "Upgrades the %s slot: whatever you wear there gets its level." % str((_c().slot_by_id[sid] as Dictionary)["name"])
	return b


# ---------------------------------------------------------------- bag

## hall.js hallBagItems: the unequipped items of the chosen slot, sorted as chosen.
static func bag_items(l: Lobby) -> Array[Dictionary]:
	var acc: Dictionary = l.account
	var out: Array[Dictionary] = []
	for v: Variant in acc.get("bag", []):
		if not (v is Dictionary):
			continue
		var it: Dictionary = v
		if AccountActions._is_equipped(acc, it):
			continue
		if l.bag_slot != "all" and str(it.get("slot", "")) != l.bag_slot:
			continue
		out.append(it)
	var by: String = l.bag_sort
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return _before(a, b, by))
	return out


## hall.js hallSorts: highest first, ties by the next key, the newest id last of all.
static func _before(a: Dictionary, b: Dictionary, by: String) -> bool:
	var keys: Array[String] = ["id"]
	match by:
		"rarity":
			keys = ["rarity", "tier", "id"]
		"tier":
			keys = ["tier", "rarity", "id"]
	for k: String in keys:
		var x: float = AccountNum.f(a.get(k, 0.0))
		var y: float = AccountNum.f(b.get(k, 0.0))
		if x != y:
			return x > y
	return false


static func _bag(l: Lobby, col: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	var chips: HFlowContainer = l.flow(col, 4)
	var filters: Array = [["all", "All"]]
	for sv: Variant in _c().slots:
		var s: Dictionary = sv
		filters.append([str(s["id"]), "%s %s" % [s["glyph"], s["name"]]])
	for f: Variant in filters:
		var id: String = (f as Array)[0]
		var b: Button = l.button(chips, str((f as Array)[1]), func() -> void: set_slot(l, id))
		b.toggle_mode = true
		b.set_pressed_no_signal(l.bag_slot == id)
	var sorts: HFlowContainer = l.flow(col, 4)
	l.label(sorts, "Sort", 14, Lobby.DIM)
	for k: int in SORTS.size():
		var id: String = SORTS[k]
		var b: Button = l.button(sorts, SORT_NAMES[k], func() -> void: set_sort(l, id))
		b.toggle_mode = true
		b.set_pressed_no_signal(l.bag_sort == id)
	var list: VBoxContainer = _scroll(col)
	l.gear_bag = list.get_parent() as ScrollContainer
	var items: Array[Dictionary] = bag_items(l)
	if items.is_empty():
		l.para(list, "No unequipped items here." if not (acc.get("bag", []) as Array).is_empty()
				else "Your bag is empty. Defeat elites and complete events to find gear.", 14, Lobby.DIM)
		return
	# As in the original bag, the grid gains columns as room becomes available.
	var grid: HFlowContainer = l.flow(list, 8)
	for it: Dictionary in items:
		var id: float = AccountNum.f(it["id"])
		var b: Button = l.button(grid, "", func() -> void: open_item(l, id))
		b.accessibility_name = _name(it)
		b.custom_minimum_size = Vector2.ONE * (BAG_TILE + 8.0)
		var art: GlyphIcon = tile(it, BAG_TILE)
		b.add_child(art)
		art.size = art.custom_minimum_size
		art.position = Vector2(4.0, 4.0)
		_track(l, b, id)
		b.tooltip_text = LobbyText.item_line(it)


## An item's tile (hall.js hallTileHtml) of size px, its marks from the item, and plus (the level of the slot it
## sits in, 0 for none) as its + mark.
static func tile(it: Dictionary, px: float, plus: float = 0.0) -> GlyphIcon:
	var s: Dictionary = _c().slot_by_id.get(it.get("slot", ""), {})
	var g: GlyphIcon = GlyphIcon.make_tile(str(s.get("glyph", "?")), LobbyText.rarity_color(it), px)
	g.picture = ItemIcons.gear(it)
	g.tier = "T" + LobbyText.num(AccountNum.f(it.get("tier", 1.0)))
	g.plus = "+" + LobbyText.num(plus) if plus > 0.0 else ""
	g.item_locked = AccountNum.truthy(it.get("locked", null))
	g.fresh = AccountNum.truthy(it.get("fresh", null))
	return g


static func _name(it: Dictionary) -> String:
	return str(it.get("name", ""))


# ---------------------------------------------------------------- the open item

static func _item_panel(l: Lobby, pane: VBoxContainer, it: Dictionary) -> void:
	var acc: Dictionary = l.account
	var col: VBoxContainer = _scroll(pane)
	var id: float = AccountNum.f(it["id"])
	var s: Dictionary = _c().slot_by_id.get(it.get("slot", ""), {})
	var rar: Dictionary = _c().rarities[clampi(int(AccountNum.f(it.get("rarity", 0.0))), 0, _c().rarities.size() - 1)]
	var worn: bool = AccountActions._is_equipped(acc, it)
	var locked: bool = AccountNum.truthy(it.get("locked", null))
	var sid: String = str(it.get("slot", ""))
	var level: float = AccountGear.slot_level(acc, sid)
	var head: HBoxContainer = l.row(col, 10)
	head.add_child(tile(it, HEAD_TILE))
	var title: Label = l.label(head, _name(it), 22, LobbyText.rarity_color(it))
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	title.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	title.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.role(l.button(head, "Close", func() -> void: close_item(l)), "ghost")
	l.label(col, "%s %s · Tier %s%s" % [rar["name"], s.get("name", ""), LobbyText.num(AccountNum.f(it.get("tier", 1.0))),
			" · Equipped" if worn else ""], 14, Lobby.DIM)
	l.rule(col, false)
	l.kicker(col, "%s slot at +%s" % [s["name"], LobbyText.num(level)])
	var base: Dictionary = AccountGear.item_stats(it, 0.0)
	var up: Dictionary = AccountGear.stats_in_slot(acc, it)
	var index: int = 0
	for key: String in base:
		if index == 1:
			l.rule(col, false)
			l.kicker(col, "Additional bonuses")
		var after: String = ""
		if index == 0 and level > 0.0:
			after = LobbyText.stat(key, AccountNum.or0(up.get(key, null)))
		_stat_row(l, col, LobbyText.stat(key, AccountNum.f(base[key])), Lobby.GOOD if index == 0 else Lobby.TEXT, after)
		index += 1
	var u: Variant = it.get("unique", null)
	if AccountNum.truthy(u):
		var ud: Dictionary = LobbyText.unique(str(u))
		l.para(col, "Legendary effect: %s" % ud.get("desc", ud.get("name", str(u))), 15, Color(1.0, 0.75, 0.4))
	var cmp: PackedStringArray = compare(acc, it)
	if not cmp.is_empty():
		l.rule(col, false)
		l.para(col, cmp[0], 18, Lobby.GOLD)
	for i: int in range(1, cmp.size()):
		var line: String = cmp[i]
		var tone: Color = Lobby.GOOD if line.begins_with("▲") else (Lobby.BAD if line.begins_with("▼") else Lobby.DIM)
		if line.length() > 2 and line[2].is_valid_int():
			_stat_row(l, col, line.substr(2), tone, "", line.left(2))
		else:
			l.para(col, line, 16, tone)
	var acts: HFlowContainer = l.flow(pane, 8)
	l.role(l.button(acts, "Unequip" if worn else "Equip", func() -> void: equip(l, id)), "ghost" if worn else "primary")
	l.role(l.button(acts, "锁 Unlock" if locked else "Lock", func() -> void: lock(l, id)), "ghost")
	var stext: String = "Salvage  (%s)" % ("unequip first" if worn else ("unlock first" if locked else
			"◇ +" + LobbyText.num(AccountRolls.salvage_value(it))))
	l.role(l.button(acts, stext, func() -> void: salvage(l, id), true, worn or locked), "danger")


## LobbyText.stat puts the signed value before the first space, including any percent sign.
static func _stat_row(l: Lobby, col: VBoxContainer, stat: String, tone: Color, after: String = "", prefix: String = "") -> void:
	var line: HBoxContainer = l.row(col, 8)
	var name: Label = l.label(line, stat.substr(stat.find(" ") + 1), 16)
	name.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	var value: String = prefix + stat.get_slice(" ", 0)
	if after != "":
		value += " → " + after.get_slice(" ", 0)
	l.label(line, value, 18, tone)


## hall.js hallCompare: the stat differences against the item worn in the same slot, both at the slot's level (none when it is that item or
## the slot is empty). The first line names the worn item.
static func compare(acc: Dictionary, it: Dictionary) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	var equip: Dictionary = AccountNum.meta_obj(acc.get("equip", null))
	var worn: Dictionary = AccountGear.item_by_id(acc, equip.get(str(it.get("slot", "")), null))
	if worn.is_empty() or is_same(worn, it) or AccountNum.same(worn.get("id", null), it.get("id", null)):
		return out
	out.append("Compared with " + _name(worn))
	var a: Dictionary = AccountGear.stats_in_slot(acc, it)
	var b: Dictionary = AccountGear.stats_in_slot(acc, worn)
	var rows: int = 0
	var tenth: float = 1.0 / 20.0
	for k: Variant in _c().stats:
		var d: float = AccountNum.or0(a.get(k, null)) - AccountNum.or0(b.get(k, null))
		if absf(d) >= tenth:
			var t: String = LobbyText.stat(str(k), absf(d))
			if t.begins_with("+") or t.begins_with("−"):
				t = t.substr(1)
			out.append(("▲ " if d > 0.0 else "▼ ") + t)
			rows += 1
	var ua: String = str(it.get("unique", "")) if AccountNum.truthy(it.get("unique", null)) else ""
	var ub: String = str(worn.get("unique", "")) if AccountNum.truthy(worn.get("unique", null)) else ""
	if ub != "" and ub != ua:
		out.append("▼ Loses " + str(LobbyText.unique(ub).get("name", ub)))
		rows += 1
	if ua != "" and ua != ub:
		out.append("▲ Gains " + str(LobbyText.unique(ua).get("name", ua)))
		rows += 1
	if rows == 0:
		out.append("No difference")
	return out


# ---------------------------------------------------------------- the buttons

static func set_slot(l: Lobby, id: String) -> void:
	l.bag_slot = id
	l.refresh()


static func set_sort(l: Lobby, id: String) -> void:
	l.bag_sort = id
	l.refresh()


## hall.js hallOpenItem: the item opens and its New mark is taken off.
static func open_item(l: Lobby, id: float) -> void:
	l.item_id = id
	if l.gear_details == null:
		l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.open_item(a, c, id))
		return
	if l.main != null:
		var r: AccountActions.Result = l.main.account_action(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.open_item(a, c, id))
		if r.ok and r.writes > 0:
			l.account = l.main.account
			l._top_bar()
			_seen(l, int(AccountNum.f(l.badges().get("armory", 0))))
			var b: Button = l.gear_buttons.get(id) as Button
			if b != null:
				for child: Node in b.get_children():
					if child is GlyphIcon:
						(child as GlyphIcon).fresh = false
						(child as GlyphIcon).queue_redraw()
	_inspect(l)


static func close_item(l: Lobby) -> void:
	l.item_id = 0.0
	_inspect(l)


static func seen_all(l: Lobby) -> void:
	l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.seen_all(a, c))


static func equip(l: Lobby, id: float) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.equip(a, c, id))
	if r.ok:
		l.say("equip")
		l.flash("Equipped" if r.value == true else "Unequipped")


## A slot's Upgrade button: one more level for the slot (AccountActions.enhance_slot).
static func enhance_slot(l: Lobby, sid: String) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.enhance_slot(a, c, sid))
	var name: String = str((_c().slot_by_id.get(sid, {}) as Dictionary).get("name", sid))
	l.say("upgrade" if r.ok else "error")
	if r.ok:
		l.flash("%s slot upgraded to +%s" % [name, LobbyText.num(AccountNum.f(r.value))])
	else:
		l.flash("Cannot upgrade: " + ("the slot is full" if AccountGear.slot_level(l.account, sid) >= AccountGear.plus_max()
				else "not enough Spirit Stones or Jade"))


static func lock(l: Lobby, id: float) -> void:
	l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.lock(a, c, id))


## hall.js salvage: Epic and Legendary items ask first (an item has no upgrades of its own to lose).
static func salvage(l: Lobby, id: float) -> void:
	var it: Dictionary = AccountGear.item_by_id(l.account, id)
	if it.is_empty():
		return
	var rarity: int = int(AccountNum.f(it.get("rarity", 0.0)))
	if rarity < 3:
		_salvage(l, id)
		return
	var rar: Dictionary = _c().rarities[clampi(rarity, 0, _c().rarities.size() - 1)]
	l.open_dialog("Salvage", "Break down %s?" % _name(it), "This %s item is gone for good." % rar["name"],
			[["Salvage for ◇ +" + LobbyText.num(AccountRolls.salvage_value(it)), func() -> void: _salvage(l, id), "danger"], ["Keep it", null, "ghost"]])


static func _salvage(l: Lobby, id: float) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.salvage(a, c, id))
	if not r.ok:
		l.flash("Equipped and locked items are kept")
		return
	l.item_id = 0.0
	l.refresh()
	l.flash("Salvaged for %s Spirit Stones" % LobbyText.num(AccountNum.f(r.value)))


## hall.js hallBulkSalvage: three choices (Common only, Uncommon and below, Rare and below) and Cancel.
static func bulk_dialog(l: Lobby) -> void:
	var acc: Dictionary = l.account
	var actions: Array = []
	for top: int in 3:
		var n: int = 0
		var value: float = 0.0
		for v: Variant in acc.get("bag", []):
			var it: Dictionary = v
			if not AccountActions._is_equipped(acc, it) and not AccountNum.truthy(it.get("locked", null)) \
					and AccountNum.f(it.get("rarity", 0.0)) <= float(top):
				n += 1
				value += AccountRolls.salvage_value(it)
		var name: String = "Common only" if top == 0 else "%s and below" % (_c().rarities[top] as Dictionary)["name"]
		var max_r: int = top
		actions.append(["%s  (%d item%s · ◇ +%s)" % [name, n, "" if n == 1 else "s", LobbyText.num(value)],
				func() -> void: bulk(l, max_r), "danger", n == 0])
	actions.append(["Cancel", null, "ghost"])
	l.open_dialog("Bulk salvage", "Break down unwanted gear",
			"Equipped and locked items are always kept. Salvaging returns Spirit Stones by rarity; upgrades stay on the slots.", actions)


static func bulk(l: Lobby, rarity_max: int) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.bulk_salvage(a, c, rarity_max))
	if not r.ok:
		l.flash("Nothing to salvage")
		return
	var v: Dictionary = r.value
	var n: int = int(AccountNum.f(v["items"]))
	l.item_id = 0.0
	l.refresh()
	l.flash("Salvaged %d item%s for %s Spirit Stones" % [n, "" if n == 1 else "s", LobbyText.num(AccountNum.f(v["stones"]))])
