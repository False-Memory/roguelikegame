class_name LobbyHeroes
extends RefCounted
## The Wanderers page (hall.js hallHeroes, hallHeroTop, hallHeroStats, hallLevelTrack, hallStarTrack, hallHeroArts):
## the roster, the chosen hero's level, stars, shards and Recruit or Ascend button with its cost, the attributes
## from HeroBuild.build (gear and chart included), the talents by level, the star perks with their costs, and
## the hero's arsenal (arts and unions in unlock order, New marks shown this visit).

## The roster's portraits (hall.js hero-card).
const ROSTER_PIC: float = 44.0
## The arsenal's glyphs (style.css .glyph.sm is 30 px; a little larger here, beside two lines).
const ARS_ICON: float = 36.0


static func _c() -> AccountContent:
	return AccountContent.shared()


static func build(l: Lobby, body: VBoxContainer) -> void:
	var acc: Dictionary = l.account
	l.page_head(body, "Choose your hero and starting weapon", "Wanderers")
	if acc.is_empty():
		l.para(body, "No account is open.")
		return
	var i: int = l.hero
	# The roster, figure and upgrade actions stay put while the details scroll.
	var columns: HBoxContainer = l.row(body, 12)
	columns.size_flags_vertical = Control.SIZE_EXPAND_FILL
	var roster: VBoxContainer = VBoxContainer.new()
	roster.name = "Roster"
	roster.custom_minimum_size.x = 216.0
	roster.add_theme_constant_override("separation", 5)
	columns.add_child(roster)
	for j: int in TestAccount.heroes().size():
		var a: Dictionary = LobbyText._hero_rec(acc, j)
		var act: Dictionary = LobbyText.hero_action(acc, j)
		var txt: String = TestAccount.hero_name(j)
		if AccountProgress.is_unlocked(acc, j):
			txt += "\n%s Lv%s" % [LobbyText.stars(int(AccountNum.f(a.get("stars", 1.0)))), LobbyText.num(AccountNum.f(a.get("level", 1.0)))]
		else:
			txt += "\n%s" % (("%s / %s shards" % [LobbyText.num(AccountNum.f(a.get("shards", 0.0))), LobbyText.num(_c().recruit_cost)])
					if act["kind"] == "recruit" else "locked")
		if act["ready"] == true:
			txt = "• " + txt
		var b: Button = l.button(roster, txt, l.select_hero.bind(j))
		b.size_flags_vertical = Control.SIZE_EXPAND_FILL
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.add_theme_font_size_override("font_size", 15)
		b.toggle_mode = true
		b.set_pressed_no_signal(j == i)
		b.theme_type_variation = "TileButton"
		# hall.js hero-card: the portrait left of the name, grey while locked, framed in the hero's colour when chosen.
		var pic: HeroPortrait = HeroPortrait.make(j, ROSTER_PIC, ROSTER_PIC)
		pic.locked = not AccountProgress.is_unlocked(acc, j)
		l.with_art(b, pic, false)
		if j == i:
			l.tint(b, TestAccount.hero_color(j))
			pic.border = TestAccount.hero_color(j)
	var figure: VBoxContainer = VBoxContainer.new()
	figure.alignment = BoxContainer.ALIGNMENT_CENTER
	figure.add_theme_constant_override("separation", 8)
	columns.add_child(figure)
	l.hero_slot = figure_box(i)
	figure.add_child(l.hero_slot)
	var name_label: Label = l.label(figure, TestAccount.hero_name(i), 24, TestAccount.hero_color(i))
	name_label.theme_type_variation = "TitleLabel"
	name_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	if AccountProgress.is_unlocked(acc, i):
		var train: Button = l.role(l.button(figure, "Train in the courtyard →", func() -> void: l.open_page("court")), "ghost")
		train.custom_minimum_size.y = 42.0
	else:
		var locked: Label = l.label(figure, "Locked", 16, Lobby.DIM)
		locked.custom_minimum_size.y = 42.0
		locked.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		locked.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	var info: VBoxContainer = VBoxContainer.new()
	info.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	info.add_theme_constant_override("separation", 10)
	columns.add_child(info)
	_top(l, info, i)
	_details(l, info, i)


## Keep the same subject in view when comparing heroes or buying an upgrade. Selection belongs
## to this lobby session, never to the saved account.
const SECTIONS: Array[String] = ["Overview", "Level track", "Star track", "Arsenal"]


static func _details(l: Lobby, info: VBoxContainer, i: int) -> void:
	var tabs: HBoxContainer = l.row(info, 5)
	tabs.name = "HeroTabs"
	var pages: VBoxContainer = VBoxContainer.new()
	pages.name = "HeroDetails"
	pages.size_flags_vertical = Control.SIZE_EXPAND_FILL
	info.add_child(pages)
	for k: int in SECTIONS.size():
		var b: Button = l.button(tabs, SECTIONS[k], _show_section.bind(l, tabs, pages, k))
		b.toggle_mode = true
		b.theme_type_variation = "TileButton"
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.custom_minimum_size.y = 40.0
		var sc: ScrollContainer = ScrollContainer.new()
		sc.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
		sc.size_flags_vertical = Control.SIZE_EXPAND_FILL
		sc.follow_focus = true
		pages.add_child(sc)
		var content: VBoxContainer = VBoxContainer.new()
		content.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		content.add_theme_constant_override("separation", 8)
		sc.add_child(content)
		match k:
			0:
				if AccountProgress.is_unlocked(l.account, i):
					_start_row(l, l.panel(content, "Starting weapon"), i)
				_stats(l, l.panel(content, "Attributes"), i)
				var best: float = AccountNum.or0(AccountNum.item(AccountNum.meta_obj(l.account.get("ascent", null)).get("hero", []) as Array, i))
				if best > 0.0:
					l.label(l.panel(content, "Ascent"), "Best Ascent: floor %d" % int(best), 16)
			1: _levels(l, l.panel(content), i)
			2: _stars(l, l.panel(content), i)
			3: _arts(l, l.panel(content), i)
	_show_section(l, tabs, pages, l.get_meta("hero_section", 0) as int)


static func _show_section(l: Lobby, tabs: HBoxContainer, pages: VBoxContainer, index: int) -> void:
	l.set_meta("hero_section", index)
	for k: int in SECTIONS.size():
		(tabs.get_child(k) as Button).set_pressed_no_signal(k == index)
		(pages.get_child(k) as ScrollContainer).visible = k == index


## Spend extra desktop width on the figure without taking room from the detail tabs.
## The height limit keeps the name and training action below it on short screens.
static func figure_size(view: Vector2) -> Vector2:
	var bd: Dictionary = LobbyScene.part("hero_box", LobbyScene.part("showcase"))
	var base: float = LobbyScene.num(bd, "width", 300.0)
	var extra: float = clampf(minf((view.x - 1280.0) * 0.6, (view.y - 720.0) * 0.8), 0.0, 140.0)
	var w: float = base + floorf(extra)
	return Vector2(w, roundf(w / LobbyScene.num(bd, "aspect", 0.86)))


## The Wanderers page's figure box (style.css .hero-big.r3l-live): 300 wide at 0.86, a glow in the hero's colour at
## its foot over a dark fall, framed in the hero's colour (lobby_scene.json showcase.hero_box). Takes no input.
static func figure_box(i: int) -> Control:
	var bd: Dictionary = LobbyScene.part("hero_box", LobbyScene.part("showcase"))
	var slot: Control = Control.new()
	slot.name = "FigureBox"
	slot.custom_minimum_size = figure_size(Vector2.ZERO)
	slot.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var c: Color = TestAccount.hero_color(i)
	var fall: Gradient = Gradient.new()
	fall.offsets = PackedFloat32Array([0.0, 0.78, 1.0])
	var top: Color = LobbyScene.col(bd, "top", Color("#1c3a3a"))
	var bottom: Color = LobbyScene.col(bd, "bottom", Color("#0c1b1e"))
	fall.colors = PackedColorArray([top, bottom, bottom])
	var glow: Gradient = Gradient.new()
	glow.offsets = PackedFloat32Array([0.0, 0.7, 1.0])
	glow.colors = PackedColorArray([Color(c, LobbyScene.num(bd, "glow", 0.26)), Color(c, 0.0), Color(c, 0.0)])
	for g: Gradient in [fall, glow]:
		var t: GradientTexture2D = GradientTexture2D.new()
		t.gradient = g
		t.width = 64
		t.height = 64
		if g == fall:
			t.fill_from = Vector2(0.5, 0.0)
			t.fill_to = Vector2(0.5, 1.0)
		else:
			t.fill = GradientTexture2D.FILL_RADIAL
			t.fill_from = Vector2(0.5, 0.88)
			t.fill_to = Vector2(1.4, 0.88)
		var r: TextureRect = TextureRect.new()
		r.texture = t
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.stretch_mode = TextureRect.STRETCH_SCALE
		r.set_anchors_preset(Control.PRESET_FULL_RECT)
		slot.add_child(r)
	var frame: Panel = Panel.new()
	frame.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.draw_center = false
	sb.set_border_width_all(1)
	sb.border_color = Color(c, LobbyScene.num(bd, "border", 0.45))
	sb.set_corner_radius_all(4)
	frame.add_theme_stylebox_override("panel", sb)
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	slot.add_child(frame)
	return slot


static func _top(l: Lobby, body: VBoxContainer, i: int) -> void:
	var acc: Dictionary = l.account
	var h: Dictionary = TestAccount.hero(i)
	var rec: Dictionary = LobbyText._hero_rec(acc, i)
	var col: VBoxContainer = l.panel(body)
	var title: HBoxContainer = l.row(col, 8)
	var weapon: String = str(h.get("weapon", ""))
	if AccountProgress.is_unlocked(acc, i):
		weapon = LobbyText.art_name(AccountActions.start_weapon(acc, i))
	var art: Label = l.para(title, weapon, 21, Lobby.GOLD)
	art.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.label(title, LobbyText.stars(int(AccountNum.f(rec.get("stars", 1.0)))), 20, Lobby.GOLD)
	l.para(col, str(h.get("trait", "")), 16)
	var open: bool = AccountProgress.is_unlocked(acc, i)
	if open:
		var lv: Dictionary = LobbyText.level(acc, i)
		l.label(title, str(lv["text"]), 16, Lobby.GOOD)
		l.bar(col, AccountNum.f(lv["frac"]))
	l.para(col, "%s %s shards   ·   %s Bone-Tempering Pills" % [LobbyText.num(AccountNum.f(rec.get("shards", 0.0))),
			TestAccount.hero_name(i), LobbyText.num(AccountNum.f(acc.get("pills", 0.0)))], 16, Lobby.DIM)
	var act: Dictionary = LobbyText.hero_action(acc, i)
	var r: HBoxContainer = l.row(col, 8)
	if open and AccountNum.f(rec.get("level", 1.0)) < AccountProgress.level_cap(rec):
		var cost: Dictionary = AccountActions.level_cost(AccountNum.f(rec.get("level", 1.0)))
		l.role(l.button(r, "Raise level\n◆ %s · %s pills" % [LobbyText.num(AccountNum.f(cost["jade"])), LobbyText.num(AccountNum.f(cost["pills"]))],
				func() -> void: level_up(l, i), true, not AccountActions.can_level(acc, i)), "primary")
	var ready: bool = act["ready"] == true
	match str(act["kind"]):
		"recruit":
			l.role(l.button(r, "%s  (%s / %s shards)" % [act["label"], LobbyText.num(AccountNum.f(rec.get("shards", 0.0))), LobbyText.num(_c().recruit_cost)],
					func() -> void: l.recruit(i), true, not ready), "primary")
		"ascend":
			var cost: Dictionary = act["cost"]
			l.role(l.button(r, "%s\n%s / %s shards · ◆ %s" % [act["label"], LobbyText.num(AccountNum.f(rec.get("shards", 0.0))),
					LobbyText.num(AccountNum.f(cost["shards"])), LobbyText.num(AccountNum.f(cost["jade"]))],
					func() -> void: ascend(l, i), true, not ready), "primary")
		"max":
			l.button(r, str(act["label"]), func() -> void: pass, true, true)
			l.para(col, str(act["note"]), 15, Lobby.DIM)
		_:
			l.button(r, "锁 " + str(act["label"]), func() -> void: pass, true, true)
	for child: Node in r.get_children():
		var action: Button = child as Button
		action.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		action.add_theme_color_override("font_disabled_color", Lobby.DIM)


## The hero page's level buy: one level for its Jade and Bone-Tempering Pills.
static func level_up(l: Lobby, i: int) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.level_buy(a, c, i))
	l.say("star" if r.ok else "error")
	if not r.ok:
		l.flash("Not enough Jade or Bone-Tempering Pills")
		return
	l.flash("%s reached level %s" % [TestAccount.hero_name(i), LobbyText.num(AccountNum.f(LobbyText._hero_rec(l.account, i).get("level", 1.0)))])
	l.select_hero(i)


## The hero page's "Starting weapon" row: the hero's three weapons, the one the next run starts with marked, the
## locked ones saying the stars that open them, and pips for the rank it starts at (account.json rules.start).
static func _start_row(l: Lobby, col: VBoxContainer, i: int) -> void:
	var acc: Dictionary = l.account
	var rec: Dictionary = LobbyText._hero_rec(acc, i)
	var st: Dictionary = _c().start
	var stars: float = AccountNum.f(rec.get("stars", 1.0))
	var rank: int = 1
	for at: Variant in st["rank_at"]:
		if stars >= AccountNum.f(at):
			rank += 1
	rank = mini(rank, int(AccountContent.num(st, "rank_cap")))
	var cap: int = int(AccountContent.num(st, "rank_cap"))
	var pips: String = "●".repeat(rank) + "○".repeat(maxi(0, cap - rank))
	l.para(col, "Rank %s %s   ·   Gains a rank at %s." % [rank, pips,
			" and ".join(PackedStringArray((st["rank_at"] as Array).map(func(x: Variant) -> String: return LobbyText.num(AccountNum.f(x)) + "★")))],
			15, Lobby.DIM)
	var chosen: String = AccountActions.start_weapon(acc, i)
	var flow: HFlowContainer = l.flow(col, 8)
	for w: Variant in AccountActions.start_row(i):
		var d: Dictionary = w
		var id: String = str(d["id"])
		var need: float = AccountNum.f(d["stars"])
		var open: bool = stars >= need
		var txt: String = LobbyText.art_name(id)
		if not open:
			txt = "锁 %s\nOpens at %s" % [txt, LobbyText.stars(int(need))]
		elif id == chosen:
			txt = "%s\nStarting · %s" % [txt, pips]
		else:
			txt = "%s\nChoose" % txt
		var b: Button = l.button(flow, txt, func() -> void: pick_start(l, i, id), true, not open)
		b.toggle_mode = true
		b.set_pressed_no_signal(open and id == chosen)
		b.add_theme_color_override("font_disabled_color", Lobby.DIM)
		b.theme_type_variation = "TileButton"


## The starting weapon is chosen (AccountActions.start_pick).
static func pick_start(l: Lobby, i: int, id: String) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.start_pick(a, c, i, id))
	if r.ok:
		l.say("star")
		l.flash("%s will start with %s" % [TestAccount.hero_name(i), LobbyText.art_name(id)])
	l.select_hero(i)


## hall.js hallAscend: the next star; the arts it unlocks are named in the flash.
static func ascend(l: Lobby, i: int) -> void:
	var r: AccountActions.Result = l.act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.ascend(a, c, i))
	l.say("star" if r.ok else "error")
	if not r.ok:
		l.flash("Not enough shards or Jade to ascend")
		return
	var got: PackedStringArray = r.value if r.value is PackedStringArray else PackedStringArray()
	if got.is_empty():
		l.flash("%s ascended to %s" % [TestAccount.hero_name(i), "★".repeat(int(AccountNum.f(LobbyText._hero_rec(l.account, i).get("stars", 1.0))))])
	else:
		var names: PackedStringArray = PackedStringArray()
		for id: String in got:
			names.append(LobbyText.art_name(id))
		l.flash("%s %s the arsenal" % [" and ".join(names), "join" if got.size() > 1 else "joins"])
	# hall.js selectHero then hallHeroArts: the New marks of this visit.
	l.select_hero(i)


static func _f(p: Dictionary, k: String) -> float:
	var v: Variant = p.get(k, 0.0)
	return AccountNum.f(v) if (v is float or v is int) else 0.0


static func _fixed2(x: float) -> String:
	return JsNum.to_fixed(x, 2)


## hall.js hallHeroStats.
static func _stats(l: Lobby, col: VBoxContainer, i: int) -> void:
	var q: Dictionary = HeroBuild.build(l.account, i)
	var w: Dictionary = _c().power
	var hundred: float = AccountContent.num(_c().build, "pct")
	var cells: Array = [
		["Power", LobbyText.num(HeroBuild.power(q))],
		["Damage", LobbyText.num(JsNum.math_round(_f(q, "damage") * _f(q, "dmgMul")))],
		["Health", LobbyText.num(JsNum.math_round(_f(q, "max")))],
		["Crit", "%s%% ×%s" % [JsNum.num_text(JsNum.math_round(JsNum.math_min(AccountContent.num(w, "crit_cap"), _f(q, "crit")) * hundred)),
				_fixed2(_f(q, "critDmg"))]],
		["Reduction", JsNum.num_text(JsNum.math_round(JsNum.math_min(AccountContent.num(w, "armor_cap"), _f(q, "armor")))) + "%"],
		["Attack speed", "×" + _fixed2(_f(q, "haste"))],
		["Area", "×" + _fixed2(_f(q, "area"))],
		["Move speed", JsNum.num_text(JsNum.math_round(_f(q, "speed")))],
		["Wind Step", _fixed2(_f(q, "dashCd")) + "s" + (" ×" + JsNum.num_text(_f(q, "dashCharges")) if _f(q, "dashCharges") > 1.0 else "")],
		["Revives", JsNum.num_text(_f(q, "lives"))],
		["Pickup", JsNum.num_text(JsNum.math_round(_f(q, "pickup")))],
		["Art slots", "%s · %s · %s" % [JsNum.num_text(_f(q, "weaponSlots")), JsNum.num_text(_f(q, "passiveSlots")),
				JsNum.num_text(_f(q, "inscriptionSlots"))]],
	]
	# Armor (the chart's prestige layers), after Reduction, only for a hero who has some.
	if _f(q, "armorFlat") > 0.0:
		cells.insert(5, ["Armor", JsNum.num_text(JsNum.math_round(_f(q, "armorFlat")))])
	# Armor penetration (a charm's roll, Blade's major points), after Crit, only for a hero who has some.
	if _f(q, "armorPen") > 0.0:
		cells.insert(4, ["Armor pen", JsNum.num_text(JsNum.math_round(_f(q, "armorPen") * hundred)) + "%"])
	var grid: GridContainer = GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 16)
	col.add_child(grid)
	for c: Variant in cells:
		var cell: Array = c
		l.label(grid, str(cell[0]), 16, Lobby.DIM).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.label(grid, str(cell[1]), 17).horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	l.para(col, "Includes level, stars, talents, equipment and meridians. Art slots: weapons · passives · inscriptions.", 15, Lobby.DIM)


## hall.js hallLevelTrack: the cap and the talents by level.
static func _levels(l: Lobby, col: VBoxContainer, i: int) -> void:
	var rec: Dictionary = LobbyText._hero_rec(l.account, i)
	var lv: float = AccountNum.f(rec.get("level", 1.0))
	var cap: float = AccountProgress.level_cap(rec)
	var top: float = AccountProgress.level_cap({"stars": _c().clean.get("stars_max", 5.0)})
	l.label(col, "Level %s · cap %s of %s" % [LobbyText.num(lv), LobbyText.num(cap), LobbyText.num(top)], 15)
	l.bar(col, (JsNum.math_max(1.0, lv) - 1.0) / (top - 1.0))
	l.para(col, "Each level adds 2 health and 2% damage. Each star raises the cap by 10.", 15, Lobby.DIM)
	var talents: Array = (_c().heroes[i] as Dictionary).get("talents", [])
	for t: Variant in talents:
		var td: Dictionary = t
		var at: float = AccountContent.num(td, "level")
		var mark: String = "✓" if lv >= at else "Lv " + LobbyText.num(at)
		var color: Color = Lobby.GOOD if lv >= at else (Lobby.DIM if at > cap else Color(0.9, 0.9, 0.88))
		l.para(col, "%s  %s · %s" % [mark, td.get("name", ""), td.get("desc", "")], 16, color)


## hall.js hallStarTrack.
static func _stars(l: Lobby, col: VBoxContainer, i: int) -> void:
	var rec: Dictionary = LobbyText._hero_rec(l.account, i)
	var st: float = AccountNum.f(rec.get("stars", 1.0))
	l.para(col, "Each star: +8% damage and health, +10 level cap. Ascending costs shards and Jade.", 15, Lobby.DIM)
	var sig: Array = (_c().heroes[i] as Dictionary).get("signature", ["", ""])
	for s: int in range(1, 6):
		var name: String = "Wanderer"
		var desc: String = "Level cap 10 · the trait · the signature weapon to start with"
		if s == 3:
			name = str(sig[0])
			desc = str(sig[1])
		elif LobbyText.STAR_PERKS.has(s):
			var p: Array = LobbyText.STAR_PERKS[s]
			name = str(p[0])
			desc = str(p[1])
		var parts: PackedStringArray = PackedStringArray([desc] if desc != "" else [])
		parts.append_array(_star_start_text(i, s))
		desc = " · ".join(parts)
		var line: String = "★%d  %s · %s" % [s, name, desc]
		if s > 1 and st < float(s):
			var cost: Dictionary = AccountProgress.star_cost(float(s - 1))
			line += "\n      %s shards · ◆ %s" % [LobbyText.num(AccountNum.f(cost["shards"])), LobbyText.num(AccountNum.f(cost["jade"]))]
		var color: Color = Lobby.GOOD if st >= float(s) else (Lobby.GOLD if st + 1.0 == float(s) else Lobby.DIM)
		l.para(col, line, 16, color)


## What star s does for hero i's starting weapon (account.json rules.start): a weapon it opens to start with, and one
## rank more at the stars of rank_at.
static func _star_start_text(i: int, s: int) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for w: Variant in AccountActions.start_row(i):
		var d: Dictionary = w
		if s > 1 and int(AccountNum.f(d["stars"])) == s:
			out.append("%s can be the starting weapon" % LobbyText.art_name(str(d["id"])))
	var st: Dictionary = _c().start
	for at: Variant in st["rank_at"]:
		if int(AccountNum.f(at)) == s:
			out.append("the starting weapon starts every run one rank higher")
	return out


## hall.js hallHeroArts: hero i's arts and unions in unlock order; a union stays unnamed until it was forged once.
static func _arts(l: Lobby, col: VBoxContainer, i: int) -> void:
	var acc: Dictionary = l.account
	var rec: Dictionary = LobbyText._hero_rec(acc, i)
	var seen: Dictionary = AccountNum.meta_obj(acc.get("seen", null))
	l.para(col, "%s’s own arts: one weapon to start each run with (choose one in Overview) and a passive that opens with hero levels. Other heroes’ weapons are never dealt." % TestAccount.hero_name(i), 15, Lobby.DIM)
	# The hero's weapons are only ever the starting weapon (account.json rules.start), and the hero unions are no
	# longer forged with the wider arsenal on (Armory.union_list): the rows say so.
	var starts: Dictionary = {}
	for w: Variant in AccountActions.start_row(i):
		starts[str((w as Dictionary)["id"])] = AccountNum.f((w as Dictionary)["stars"])
	var wide: bool = AccountNum.f(FightData.shared().rules.get("wide_arsenal", 0.0)) != 0.0
	var chosen: String = AccountActions.start_weapon(acc, i)
	for rv: Variant in AccountArsenal.rows(i):
		var r: Dictionary = rv
		var id: String = str(r["id"])
		if wide and r.get("union", false) == true:
			continue
		var d: Dictionary = LobbyText.art(id)
		var open: bool = AccountArsenal.unlocked(acc, r, l.stored())
		var u: Dictionary = r["unlock"] if r.get("unlock", null) is Dictionary else {}
		var kick: String = LobbyText.slot_name(r)
		if starts.has(id):
			var need: float = AccountNum.f(starts[id])
			open = AccountNum.f(rec.get("stars", 1.0)) >= need
			kick += " · starting weapon" + (" (chosen)" if id == chosen else "")
			if not open:
				kick += " · opens at ★%s  (★%s / ★%s)" % [LobbyText.num(need), LobbyText.num(AccountNum.f(rec.get("stars", 1.0))), LobbyText.num(need)]
		elif not open:
			kick += " · unlocks at " + ("★%s" % LobbyText.num(AccountNum.f(u["stars"])) if AccountNum.truthy(u.get("stars", null))
					else "hero level " + LobbyText.num(AccountNum.f(u.get("level", 1.0))))
			kick += "  (%s)" % ("★%s / ★%s" % [LobbyText.num(AccountNum.f(rec.get("stars", 1.0))), LobbyText.num(AccountNum.f(u["stars"]))]
					if AccountNum.truthy(u.get("stars", null)) else "Level %s / %s" % [LobbyText.num(AccountNum.f(rec.get("level", 1.0))),
					LobbyText.num(AccountNum.f(u.get("level", 1.0)))])
		elif not d.get("signature", false):
			kick += " · unlocked"
		if open and l.ars_now.has(id):
			kick += "  NEW"
		var name: String = str(d.get("name", id))
		var desc: String = str(d.get("desc", ""))
		if r.get("union", false) == true:
			var forged: bool = AccountNum.truthy(seen.get("fus:" + id, null))
			var parts: PackedStringArray = PackedStringArray()
			for n: Variant in d.get("needs", []):
				parts.append(LobbyText.art_name(str(n)))
			if not (forged or open):
				name = "Unknown union"
				desc = "Awaken both weapons in one run to forge it."
			elif not forged:
				desc += " Awaken both weapons in one run to forge it."
			desc += "\n%s · both awakened" % " + ".join(parts)
		else:
			desc += _awaken_line(acc, d)
		# hall.js hallHeroArts: the art's glyph in its ring (grey until unlocked, a union fused) beside its lines.
		var r2: HBoxContainer = l.row(col, 10)
		var look: String = "locked" if not open else ("fused" if r.get("union", false) == true else "")
		var g: GlyphIcon = GlyphIcon.make(d, ARS_ICON, look)
		g.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		r2.add_child(g)
		var lines: VBoxContainer = VBoxContainer.new()
		lines.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		lines.add_theme_constant_override("separation", 2)
		r2.add_child(lines)
		l.para(lines, kick, 15, Lobby.GOLD if open else Lobby.DIM)
		l.para(lines, "%s — %s" % [name, desc], 16, Color(0.92, 0.92, 0.9) if open else Lobby.DIM)


## hall.js hallAwakenLine: "Max level + Spirit Seal → ???" until the awakened form was seen.
static func _awaken_line(acc: Dictionary, a: Dictionary) -> String:
	var aw: Variant = a.get("awaken", null)
	if not (aw is Dictionary):
		return ""
	var awd: Dictionary = aw
	var seen: bool = AccountNum.truthy(AccountNum.meta_obj(acc.get("seen", null)).get("awk:" + str(a.get("id", "")), null))
	return "\nMax level + %s → %s" % [LobbyText.art_name(str(awd.get("needs", ""))),
			"%s · %s" % [awd.get("name", ""), awd.get("desc", "")] if seen else "???"]
