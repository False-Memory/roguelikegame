class_name RunResult
extends RefCounted
## The results screen's content, in pictures: the run's numbers as tiles, what it brought the account (rewards, shards,
## pages, the gear itself), its merit, news, ranks, vows and climb on the left; the graph of the run, the damage by
## source and the final build on the right. Built once from what the bank returned (RunBank.bank), the account after it
## and the finished fight; FightHud puts it on screen. The JavaScript original is hud.js hudResultParts, as text.

const ITEM_W: float = 92.0
const SLOT_W: float = 70.0
const ITEM_PX: float = 66.0


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _n(r: Dictionary, key: String) -> float:
	return AccountNum.or0(r.get(key, null))


# ---------------------------------------------------------------- pieces

static func label(parent: Control, text: String, px: int, tone: String = "text", kind: String = "") -> Label:
	var l: Label = Label.new()
	l.text = GameFont.shown(text)
	l.theme_type_variation = kind
	l.add_theme_font_size_override("font_size", px)
	if tone != "":
		l.add_theme_color_override("font_color", GameTheme.color(tone))
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


static func para(parent: Control, text: String, px: int = 15, tone: String = "text") -> Label:
	var l: Label = label(parent, text, px, tone)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


static func box(parent: Control, vertical: bool, gap: int) -> BoxContainer:
	var b: BoxContainer = VBoxContainer.new() if vertical else HBoxContainer.new()
	b.add_theme_constant_override("separation", gap)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(b)
	return b


static func flow(parent: Control, gap: int = 8) -> HFlowContainer:
	var f: HFlowContainer = HFlowContainer.new()
	f.add_theme_constant_override("h_separation", gap)
	f.add_theme_constant_override("v_separation", gap)
	f.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(f)
	return f


## A framed tile of the menus (theme.json "tile").
static func frame(parent: Control, vertical: bool, w: float = 0.0, style: String = "tile", gap: int = 8) -> BoxContainer:
	var p: PanelContainer = PanelContainer.new()
	p.add_theme_stylebox_override("panel", GameTheme.box(style))
	p.custom_minimum_size.x = w
	p.mouse_filter = Control.MOUSE_FILTER_PASS
	parent.add_child(p)
	return box(p, vertical, gap)


static func section(col: Control, title: String) -> void:
	label(col, title, 19, "gold", "HeadingLabel")
	var r: TextureRect = TextureRect.new()
	r.texture = GameTheme.rule_texture()
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.custom_minimum_size.y = GameTheme.rule_height()
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(r)


## An icon that names itself when pointed at.
static func _hint(c: Control, tip: String) -> void:
	c.tooltip_text = GameFont.shown(tip)
	c.mouse_filter = Control.MOUSE_FILTER_PASS


static func _middle(c: Control) -> void:
	c.size_flags_vertical = Control.SIZE_SHRINK_CENTER


## A picture with a number and what it counts: icon left, the words beside it.
static func stat_tile(parent: Control, icon: Control, value: String, name: String, w: float = 0.0, tone: String = "text") -> void:
	var row: BoxContainer = frame(parent, false, w)
	_middle(icon)
	row.add_child(icon)
	var words: BoxContainer = box(row, true, -4)
	_middle(words)
	label(words, value, 20, tone)
	label(words, name, 12, "mute")


static func _line(parent: Control, icon: Control, text: String) -> void:
	var row: BoxContainer = box(parent, false, 10)
	_middle(icon)
	row.add_child(icon)
	var l: Label = para(row, text)
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER


# ---------------------------------------------------------------- the run's numbers

## hud.js hudTally, as tiles across the screen.
static func tally(row: Control, f: Fight, r: Dictionary) -> void:
	for t: Array in [
			["time", FightHud.clock_text(_n(r, "time")), "Time"],
			["kills", LobbyText.num(_n(r, "kills")), "Defeated"],
			["elites", LobbyText.num(_n(r, "elites")), "Elites"],
			["events", LobbyText.num(_n(r, "events")), "Events"],
			["level", str(f.heroes[0].level), "Level reached"],
			["damage", FightText.compact(f.damage_total), "Damage dealt"]]:
		stat_tile(row, GlyphIcon.mark(str(t[0]), 38.0), str(t[1]), str(t[2]))
		var tile: Control = row.get_child(row.get_child_count() - 1) as Control
		tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL


# ---------------------------------------------------------------- what the run brought

static func gains(col: Control, r: Dictionary, acc: Dictionary) -> void:
	section(col, "Rewards")
	_rewards(col, r, acc)
	_gear(col, r)
	var news: Array[Dictionary] = FightText.news(r, acc)
	var ranks: Array = r.get("ranks", [])
	if not news.is_empty() or not ranks.is_empty():
		section(col, "News")
	for n: Dictionary in news:
		_line(col, GlyphIcon.mark(str(n["mark"]), 36.0) if n.has("mark") else GlyphIcon.make(LobbyText.art(str(n["id"])), 36.0), str(n["text"]))
	for e: Variant in ranks:
		_line(col, GlyphIcon.mark("rank", 36.0), FightText.rank_note(e as Dictionary))
	_climb(col, r)
	_vows(col, r)


## hud.js hudRewards and hudHeroXp: Jade, Renown, Spirit Stones, pills, then the shards and the manual pages.
static func _rewards(col: Control, r: Dictionary, acc: Dictionary) -> void:
	var row: BoxContainer = box(col, false, 8)
	for t: Array in [["jade", "jade", "Jade", "jade"], ["renown", "fame", "Renown", "gold2"],
			["stones", "stones", "Spirit Stones", "stone"], ["pills", "pills", "Pills", "text"]]:
		var tile: BoxContainer = frame(row, true, 0.0, "tile", 0)
		(tile.get_parent() as Control).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var icon: GlyphIcon = GlyphIcon.mark(str(t[0]), 52.0)
		icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		tile.add_child(icon)
		label(tile, "+" + LobbyText.num(_n(r, str(t[1]))), 21, str(t[3])).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		label(tile, str(t[2]), 12, "mute").horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		if str(t[0]) == "pills":
			(tile.get_parent() as Control).tooltip_text = "Bone-Tempering Pills: they raise a hero's level"
		if _n(r, str(t[1])) <= 0.0:
			(tile.get_parent() as Control).modulate.a = 0.5
	var more: HFlowContainer = flow(col)
	var shards: Array = r.get("shards", [])
	for i: int in shards.size():
		var n: float = AccountNum.or0(shards[i])
		if n > 0.0:
			var face: HeroPortrait = HeroPortrait.make(i, 42.0, 42.0)
			face.circle = true
			face.border = TestAccount.hero_color(i)
			stat_tile(more, face, "+" + LobbyText.num(n), "%s shard%s" % [TestAccount.hero_name(i), "s" if n > 1.0 else ""])
	var per: float = _c().pages_per_manual
	var have_all: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	var pages: Dictionary = r.get("pages", {})
	for id: Variant in pages:
		var n: float = AccountNum.f(pages[id])
		var have: float = minf(per, AccountNum.or0(have_all.get(id, null)))
		stat_tile(more, GlyphIcon.make(LobbyText.art(str(id)), 42.0), "+%s page%s" % [LobbyText.num(n), "s" if n > 1.0 else ""],
				"%s · %s/%s" % [LobbyText.art_name(str(id)), LobbyText.num(have), LobbyText.num(per)])
	if more.get_child_count() == 0:
		col.remove_child(more)
		more.free()


## The equipment found and salvaged, as the Armory's tiles, under the merit that rolled it.
static func _gear(col: Control, r: Dictionary) -> void:
	var lost: Array = r.get("salvaged", [])
	var lost_ids: Dictionary = {}
	for it: Variant in lost:
		lost_ids[AccountNum.or0((it as Dictionary).get("id", null))] = true
	var kept: Array = []
	for it: Variant in r.get("items", []):
		if not lost_ids.has(_n(it as Dictionary, "id")):
			kept.append(it)
	var m: Dictionary = AccountNum.meta_obj(r.get("merit", null))
	if m.is_empty() and kept.is_empty() and lost.is_empty():
		return
	section(col, "Equipment found")
	if not m.is_empty():
		_merit(col, m)
	if not kept.is_empty():
		var row: HFlowContainer = flow(col, 6)
		for it: Variant in kept:
			_item(row, it as Dictionary)
	if not lost.is_empty():
		label(col, "Salvaged · bag full", 15, "danger")
		var gone: HFlowContainer = flow(col, 6)
		for it: Variant in lost:
			_item(gone, it as Dictionary)
			(gone.get_child(gone.get_child_count() - 1) as Control).modulate.a = 0.5
		var stones: float = _n(r, "salvageStones")
		if stones > 0.0:
			_line(col, GlyphIcon.mark("stones", 30.0), "+%s Spirit Stones from the salvage" % LobbyText.num(stones))
		para(col, "Free space in the Armory to keep future finds.", 13, "mute")


static func _item(row: Control, it: Dictionary) -> void:
	var b: BoxContainer = box(row, true, 3)
	b.custom_minimum_size.x = ITEM_W
	var tile: GlyphIcon = LobbyArmory.tile(it, ITEM_PX)
	tile.fresh = false
	tile.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	_hint(tile, LobbyText.item_line(it))
	b.add_child(tile)
	var name: Label = para(b, str(it.get("name", "")), 12, "")
	name.add_theme_color_override("font_color", LobbyText.rarity_color(it))
	name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	label(b, LobbyText.rarity_name(it), 11, "mute").horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER


## The run's merit: its level and the way to the next one (data/account/gear.json merit levels).
static func _merit(col: Control, m: Dictionary) -> void:
	var points: float = JsNum.math_floor(_n(m, "points"))
	var level: int = int(_n(m, "level"))
	var row: BoxContainer = frame(col, false, 0.0, "tile", 12)
	var icon: GlyphIcon = GlyphIcon.mark("merit", 42.0)
	_middle(icon)
	row.add_child(icon)
	var words: BoxContainer = box(row, true, 3)
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var top: BoxContainer = box(words, false, 8)
	label(top, "Merit level %d" % level, 16, "gold2").size_flags_horizontal = Control.SIZE_EXPAND_FILL
	label(top, "Tier %s gear" % LobbyText.num(_n(m, "tier")) if _n(m, "items") > 0.0 else "Too little for gear", 13,
			"jade" if _n(m, "items") > 0.0 else "mute")
	var levels: Array = (_c().gear2["merit"] as Dictionary)["levels"]
	var from: float = AccountNum.f(levels[clampi(level - 1, 0, levels.size() - 1)])
	var last: bool = level >= levels.size()
	var to: float = points if last else AccountNum.f(levels[level])
	var bar: VitalBar = VitalBar.make("bar_gold", 0.0, 10.0)
	bar.set_share(1.0 if last else (points - from) / maxf(to - from, 1.0))
	words.add_child(bar)
	label(words, "%s merit%s" % [LobbyText.num(points), "" if last else " · next level at %s" % LobbyText.num(to)], 12, "mute")


## ascent.js's results section: how far the climb went and its purse.
static func _climb(col: Control, r: Dictionary) -> void:
	var a: Dictionary = r.get("ascent", {})
	if a.is_empty():
		return
	var fell: bool = a.get("fell", false) == true
	var floor_n: float = _n(a, "floor")
	section(col, "Ascent")
	_line(col, GlyphIcon.mark("climb", 42.0), ("Fell on floor %d · %d cleared" % [int(_n(a, "at")), int(floor_n)]) if fell
			else "Descended after floor %d" % int(floor_n))
	for p: Array in [["Purse earned", "purse"], ["Purse kept" + (" (fall)" if fell else ""), "kept"]]:
		var row: BoxContainer = box(col, false, 10)
		label(row, str(p[0]), 15, "mute").size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var x: Dictionary = AccountNum.meta_obj(a.get(p[1], null))
		for kind: Array in [["jade", "jade", "jade"], ["renown", "fame", "gold2"]]:
			row.add_child(GlyphIcon.mark(str(kind[0]), 24.0))
			label(row, FightText.asc_num(_n(x, str(kind[1]))), 16, str(kind[2]))
	if a.get("record", false) == true and floor_n > 0.0:
		_line(col, GlyphIcon.mark("rank", 36.0), "New record for %s: floor %d" % [TestAccount.stage_name(int(_n(r, "stage"))), int(floor_n)])
	elif a.get("heroRecord", false) == true and floor_n > 0.0:
		_line(col, GlyphIcon.mark("rank", 36.0), "New best for %s: floor %d" % [TestAccount.hero_name(int(_n(r, "hero"))), int(floor_n)])


## vows.js's results section: a chip for each vow, a brighter one for a new seal.
static func _vows(col: Control, r: Dictionary) -> void:
	var v: Dictionary = r.get("vows", {})
	if not v.has("pts"):
		return
	var pts: float = AccountNum.f(v["pts"])
	var won: bool = v.get("won", false) == true
	section(col, ("Vows kept: " if won else "Vows sworn: ") + "%d points" % int(pts))
	var sealed: Dictionary = {}
	for e: Variant in v.get("seals", []):
		sealed[str((e as Array)[0])] = true
	var row: HFlowContainer = flow(col, 6)
	for e: Variant in v.get("list", []):
		var pair: Array = e
		var new_seal: bool = sealed.has(str(pair[0]))
		var chip: BoxContainer = frame(row, false, 0.0, "vow_chip")
		label(chip, FightText.vow_name(pair) + (" · new seal" if new_seal else ""), 14, "gold2" if new_seal else "vow_text")
	_line(col, GlyphIcon.mark("vows", 36.0), "Bonus applied: " + LobbyVows.bonus_text(pts, won))
	if v.get("record", false) == true:
		_line(col, GlyphIcon.mark("rank", 36.0), "New record for %s: %d points" % [TestAccount.stage_name(int(_n(r, "stage"))), int(pts)])


# ---------------------------------------------------------------- the record of the run

static func record(col: Control, f: Fight, run_log: RunLog, build: Array[Dictionary]) -> void:
	section(col, "Damage each second")
	var chart: RunChart = RunChart.make(run_log)
	if chart.rows.size() >= 2:
		col.add_child(chart)
	else:
		chart.free()
		para(col, "The run was too short for a graph.", 14, "mute")
	section(col, "Damage dealt")
	_damage(col, f)
	section(col, "Final build")
	_build(col, f, build)


## Each source's share of the damage as a bar against the largest.
static func _damage(col: Control, f: Fight) -> void:
	var rows: Array[Dictionary] = FightText.damage_rows(f)
	if rows.is_empty():
		para(col, "No damage dealt", 14, "mute")
		return
	var most: float = 0.0
	for r: Dictionary in rows:
		most = maxf(most, AccountNum.f(r["share"]))
	for r: Dictionary in rows:
		var row: BoxContainer = box(col, false, 10)
		var id: String = str(r["id"])
		var icon: GlyphIcon
		if ItemIcons.catalog(id) != null or FightText.glyph(f, id) != "?":
			icon = GlyphIcon.make({"id": id, "glyph": FightText.glyph(f, id), "color": FightText.color_of(f, id)}, 34.0,
					"awake" if f.heroes[0].armory.awake.has(id) else "")
		else:
			icon = GlyphIcon.mark("steel" if id == "gear" else "damage", 34.0)
		_middle(icon)
		row.add_child(icon)
		var words: BoxContainer = box(row, true, 2)
		words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		var top: BoxContainer = box(words, false, 8)
		label(top, str(r["name"]), 14).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		label(top, FightText.compact(AccountNum.f(r["value"])), 14, "gold2")
		var share: Label = label(top, FightText.share_text(AccountNum.f(r["share"])), 13, "mute")
		share.custom_minimum_size.x = 38.0
		share.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		var bar: VitalBar = VitalBar.make("bar_gold", 0.0, 9.0)
		bar.set_share(AccountNum.f(r["share"]) / most)
		words.add_child(bar)


## hud.js hudFinalBuild: the build bar's slots with their names, a row for each kind held (build: BuildBar.slots).
static func _build(col: Control, f: Fight, build: Array[Dictionary]) -> void:
	var any: bool = false
	for kind: Array in FightText.SLOT_KINDS:
		var row: HFlowContainer = null
		for e: Dictionary in build:
			var union: bool = e["kind"] == "union"
			if str(e["id"]) == "" or (e["kind"] != kind[1] and not (union and kind[1] == "weapon")):
				continue
			if row == null:
				var line: BoxContainer = box(col, false, 6)
				label(line, str(kind[2]), 13, "mute").custom_minimum_size.x = 78.0
				row = flow(line, 4)
				row.size_flags_horizontal = Control.SIZE_EXPAND_FILL
			var cell: BoxContainer = box(row, true, 2)
			cell.custom_minimum_size.x = SLOT_W
			cell.add_child(BuildBar.slot_of(e))
			var awake: bool = e["look"] == "awake"
			var name: Label = para(cell, FightText.art_label(f, str(e["id"])), 11, "gold2" if awake or union else "text")
			name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			if awake or union:
				label(cell, "Union" if union else "Awakened", 11, "mute").horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
			any = true
	if not any:
		para(col, "No arts learned", 14, "mute")
