extends PortTest
## The menus' pictures (view/hero_portrait.gd): every hero's portrait comes from the roster's data, a missing one
## falls back to a plain card, and the screens that show portraits in the browser game show them here.


func _main(acc: Dictionary = {}) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	m.account_rng = RngStream.new(4242)
	m.setup()
	m.scripted = true
	return m


func _fresh() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	return acc


## Every HeroPortrait under n.
func _portraits(n: Node, out: Array[HeroPortrait]) -> Array[HeroPortrait]:
	if n is HeroPortrait:
		out.append(n as HeroPortrait)
	for c: Node in n.get_children():
		_portraits(c, out)
	return out


func test_every_hero_has_a_portrait_from_data() -> void:
	var n: int = TestAccount.heroes().size()
	ok(n >= 7, "the roster lists the heroes")
	for i: int in n:
		var p: String = HeroPortrait.path(i)
		ok(p.begins_with("res://"), "%s names a portrait in the roster" % TestAccount.hero_name(i))
		var t: Texture2D = HeroPortrait.texture(i)
		ok(t != null, "%s's portrait loads" % TestAccount.hero_name(i))
		if t != null:
			ok(t.get_width() > 0 and t.get_width() <= 256, "%s's portrait is imported at 256 px or less" % TestAccount.hero_name(i))
		ok(HeroPortrait.grey_texture(i) != null, "%s has a locked look" % TestAccount.hero_name(i))
	# Each hero its own file.
	var seen: Dictionary = {}
	for i: int in n:
		seen[HeroPortrait.path(i)] = true
	eq(seen.size(), n, "each hero names its own portrait")


func test_a_missing_portrait_falls_back() -> void:
	ok(HeroPortrait.texture(99) == null, "a hero the roster does not list has no picture")
	ok(HeroPortrait.texture_at("res://art/heroes/portraits/nobody.webp") == null, "a file that is not there gives no picture")
	ok(HeroPortrait.texture_at("") == null, "no path gives no picture")
	# The plain card draws without a picture (inside the tree, so _draw runs at the next frame without an error).
	var p: HeroPortrait = HeroPortrait.make(99, 40.0, 40.0)
	p.circle = true
	p.border = Color.WHITE
	ok(p.mouse_filter == Control.MOUSE_FILTER_IGNORE, "a portrait takes no mouse")
	p.free()


func test_the_screens_show_portraits() -> void:
	var m: GameMain = _main(_fresh())
	var court: Array[HeroPortrait] = []
	_portraits(m.menu.body, court)
	eq(court.size(), TestAccount.heroes().size(), "the Courtyard shows one portrait per hero tile")
	for p: HeroPortrait in court:
		ok(p.get_parent() is Button, "the portrait sits on its hero's tile")
		eq(p.locked, not m.menu.hero_open[p.hero], "%s is drawn locked exactly when locked" % TestAccount.hero_name(p.hero))
	# The figure beside the menu: the chosen hero's portrait stands in until its model has come (never, here: the
	# lobby is not in the tree).
	var sc: HeroShowcase = m.menu.showcase
	eq(sc.kind, "court", "the Courtyard shows the hero's figure")
	ok(sc.fallback != null and sc.fallback.visible and sc.fallback.hero == m.menu.hero, "its portrait stands in while the model has not come")
	m.menu.open_page("heroes")
	var heroes: Array[HeroPortrait] = []
	_portraits(m.menu.body, heroes)
	eq(heroes.size(), TestAccount.heroes().size(), "the Wanderers page shows the roster's portraits")
	eq(sc.kind, "hero", "the Wanderers page shows the hero's figure")
	ok(m.menu.hero_slot != null and m.menu.hero_slot.custom_minimum_size.x >= 300.0, "in its large box")
	ok(sc.fallback != null and sc.fallback.visible and sc.fallback.hero == m.menu.hero, "the chosen hero's portrait fills it until the model has come")
	m.free()


func test_the_fight_shows_the_heros_portrait() -> void:
	var hud: FightHud = FightHud.new()
	ok(hud.portrait != null and hud.portrait.circle, "the HUD shows a round portrait")
	hud.free()


## Every kind of card the fight deals shows the glyph and colour its data gives (hud.js hudCard's ov-icon), a union
## in the fused look; the Ascent's summit cards take theirs from the view's icons.json.
func test_every_card_kind_has_an_icon() -> void:
	var f: Fight = Fight.new(9, 0, 0)
	var weapon: String = ""
	var passive: String = ""
	var inscription: String = ""
	for id: Variant in f.data.arts:
		var a: Dictionary = f.data.arts[id]
		var k: String = str(a.get("kind", a.get("type", "")))
		if k == "weapon" and weapon == "":
			weapon = str(id)
		elif k == "passive" and passive == "":
			passive = str(id)
		elif k == "inscription" and inscription == "":
			inscription = str(id)
	var union: Dictionary = f.data.unions[0]
	var boon: Dictionary = f.data.boons[0]
	var blessing: Dictionary = (f.data.events.get("boons", []) as Array)[0]
	var gift: Dictionary = (f.data.ascent.get("gifts", []) as Array)[0]
	var cards: Array = [
		[{"kind": "weapon", "id": weapon, "level": 1}, f.data.arts.get(weapon, {}), ""],
		[{"kind": "passive", "id": passive, "level": 2}, f.data.arts.get(passive, {}), ""],
		[{"kind": "inscription", "id": inscription, "level": 1}, f.data.arts.get(inscription, {}), ""],
		[{"kind": "union", "id": str(union["id"])}, union, "fused"],
		[{"kind": "boon", "id": str(boon["id"])}, boon, ""],
		[{"kind": "blessing", "id": "x", "boon": str(blessing["id"])}, blessing, ""],
		[{"kind": "gift", "id": "asc-x", "gift": str(gift["id"]), "boon": ""}, gift, ""],
		[{"kind": "ascent", "act": "bank"}, (GlyphIcon.icons()["cards"] as Dictionary)["ascent:bank"], ""],
		[{"kind": "ascent", "act": "ascend"}, (GlyphIcon.icons()["cards"] as Dictionary)["ascent:ascend"], ""],
	]
	ok(weapon != "" and passive != "" and inscription != "", "the arts hold a weapon, a passive and an inscription")
	for c: Array in cards:
		var card: Dictionary = c[0]
		var def: Dictionary = c[1]
		var what: String = "%s card" % str(card["kind"])
		var t: Dictionary = FightHud.card_text(f, card)
		ok(str(def.get("glyph", "")) != "", what + ": its data has a glyph")
		eq(str(t["glyph"]), str(def.get("glyph", "")), what + ": shows its data's glyph")
		eq(t["color"], Color.html(str(def.get("color", ""))), what + ": in its data's colour")
		eq(str(t["look"]), str(c[2]), what + ": drawn as its kind")
		eq(GameFont.missing(str(t["glyph"])), "", what + ": the game fonts have its glyph")
	# A card whose data has no glyph shows the default star.
	var t0: Dictionary = FightHud.card_text(f, {"kind": "weapon", "id": "no-such-art", "level": 1})
	eq(str(t0["glyph"]), str(GlyphIcon.fallback()["glyph"]), "an art without data shows the default glyph")
	# The HUD's cards hold an icon each, counted in the card's height.
	var h: FightHud = FightHud.new()
	eq(h.card_icons.size(), h.card_buttons.size(), "each card has an icon")
	h.free()


## The side rail (hall.js hallNav): a glyph per page from icons.json, in the game fonts; the page open is marked by
## keys, by a click and by a tap (a tap on a button is a press; the browser check taps the rail itself); the key
## numbers are left out while touch is in use.
func test_the_rail() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	var pages: Dictionary = GlyphIcon.icons()["pages"]
	for k: int in Lobby.PAGES.size():
		var id: String = Lobby.PAGES[k]
		var g: GlyphIcon = l.nav_icons[id]
		ok(str(pages.get(id, "")) != "", id + ": icons.json gives the page a glyph")
		eq(g.glyph, str(pages.get(id, "")), id + ": the rail shows the data's glyph")
		eq(GameFont.missing(g.glyph), "", id + ": the game fonts have its glyph")
		ok(g.get_parent() == (l.nav_buttons[id] as Button), id + ": the glyph sits on its button")
		ok((l.nav_keys[id] as Label).visible, id + ": its key is shown")
	# Keys.
	for k: int in Lobby.PAGES.size():
		var down: InputEventKey = InputEventKey.new()
		down.keycode = (KEY_0 + (k + 1) % 10) as Key
		down.physical_keycode = down.keycode
		down.pressed = true
		m._unhandled_input(down)
		for j: int in Lobby.PAGES.size():
			var on: bool = j == k
			var g: GlyphIcon = l.nav_icons[Lobby.PAGES[j]]
			if (l.nav_buttons[Lobby.PAGES[j]] as Button).button_pressed != on or (g.look == "awake") != on:
				ok(false, "key %d: only %s is marked (%s is not right)" % [k + 1, Lobby.PAGES[k], Lobby.PAGES[j]])
		eq((l.nav_icons[Lobby.PAGES[k]] as GlyphIcon).color, GameTheme.color("gold2"), "key %d: the open page's glyph is gold" % (k + 1))
	# A click (or a tap: a press either way).
	(l.nav_buttons["bounties"] as Button).pressed.emit()
	eq(l.page, "bounties", "a click on the rail opens its page")
	ok((l.nav_buttons["bounties"] as Button).button_pressed and not (l.nav_buttons["saves"] as Button).button_pressed,
			"the clicked page is the one marked")
	# Touch: the key numbers go, and come back with the keys.
	l.set_touch(true)
	for id: Variant in l.nav_keys:
		ok(not (l.nav_keys[id] as Label).visible, "%s: no key number on a touch screen" % str(id))
	(l.nav_buttons["tree"] as Button).pressed.emit()
	eq(l.page, "tree", "a tap on the rail opens its page")
	l.set_touch(false)
	for id: Variant in l.nav_keys:
		ok((l.nav_keys[id] as Label).visible, "%s: the key number is back with the keys" % str(id))
	m.free()


## Every glyph the view's icons.json names is in the game fonts; the Courtyard's stages show theirs (the lock while
## closed), and the Wanderers' arsenal and the Library show the arts' own.
func test_glyphs_on_the_pages() -> void:
	var ic: Dictionary = GlyphIcon.icons()
	var all: String = str(ic.get("lock", "")) + str(ic.get("bounty_default", "")) + str((ic["bounty_bonus"] as Dictionary)["glyph"])
	for v: Variant in (ic["pages"] as Dictionary).values() + (ic["bounties"] as Dictionary).values():
		all += str(v)
	for v: Variant in ic["stages"]:
		all += str((v as Dictionary)["glyph"])
	for v: Variant in (ic["cards"] as Dictionary).values():
		all += str((v as Dictionary)["glyph"])
	eq(GameFont.missing(all), "", "the game fonts hold every glyph of icons.json")
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	for i: int in l.stage_buttons.size():
		var g: GlyphIcon = null
		for c: Node in l.stage_buttons[i].get_children():
			if c is GlyphIcon:
				g = c as GlyphIcon
		ok(g != null, "stage %d shows a glyph" % (i + 1))
		if g != null:
			var want: String = str(((ic["stages"] as Array)[i] as Dictionary)["glyph"]) if l.stage_open[i] else str(ic["lock"])
			eq(g.glyph, want, "stage %d's glyph is the data's" % (i + 1))
	l.open_page("heroes")
	ok(_icons(l.root, []).size() >= 3, "the arsenal shows its arts' glyphs")
	l.open_page("library")
	ok(_icons(l.root, []).size() >= 3, "the Library shows its arts' glyphs")
	m.free()


func _icons(n: Node, out: Array[GlyphIcon]) -> Array[GlyphIcon]:
	if n is GlyphIcon and not (n.get_parent() is Button and (n.get_parent() as Button).theme_type_variation == &"NavButton"):
		out.append(n as GlyphIcon)
	for c: Node in n.get_children():
		_icons(c, out)
	return out


func test_courtyard_choice_has_room_for_the_roster_and_stats() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	var count: int = l.hero_buttons.size()
	var roster: HFlowContainer = l.hero_buttons[0].get_parent() as HFlowContainer
	var needed: float = float(roster.get_theme_constant("h_separation") * (count - 1))
	var pad: float = GameTheme.box("portrait").get_minimum_size().x
	for b: Button in l.hero_buttons:
		needed += maxf(b.custom_minimum_size.x, float(b.icon.get_width()) + pad)
	ok(needed <= Lobby.STAGE_ROW_W, "the seven portraits fit across the trial column")
	for i: int in count:
		l.select_hero(i)
		var lines: PackedStringArray = LobbyText.hero_card(l.account, i).split("\n")
		var col: VBoxContainer = l.hero_info.get_parent() as VBoxContainer
		var heading: Label = col.get_child(-3) as Label
		var standing: Label = col.get_child(-2) as Label
		eq(heading.text, GameFont.shown(lines[0]), "the weapon shares the full title line with the name")
		eq(standing.text, GameFont.shown(lines[2]), "the level and cost have a line of their own")
		eq(l.hero_info.text, GameFont.shown(lines[1]), "the trait follows the stats")
	m.free()


func test_short_lobby_preserves_dialog_actions() -> void:
	var l: Lobby = Lobby.new()
	l.root.set_anchors_preset(Control.PRESET_TOP_LEFT)
	l.root.size = Vector2(1280.0, 600.0)
	l._fit_frame()
	ok(l.compact and not l.court_heading.visible, "the heading gives way on short screens")
	ok(l.hero_buttons[0].icon.get_height() < Lobby.PICK_H, "the short roster reserves less height")
	l.open_dialog("Test", "Details", "Long text\n".repeat(100), [["Close", null]])
	l.fit_dialog()
	var short_h: float = l.dialog_scroll.custom_minimum_size.y
	l.root.size = Vector2(1600.0, 900.0)
	l._fit_frame()
	ok(not l.compact and l.court_heading.visible, "the heading comes back on a taller screen")
	eq(float(l.hero_buttons[0].icon.get_height()), Lobby.PICK_H, "portrait height is restored")
	l.fit_dialog()
	ok(short_h > 0.0 and short_h <= 330.0, "room for title and actions at 600 high")
	ok(l.dialog_scroll.custom_minimum_size.y > short_h, "more text is visible on a tall display")
	l.free()
