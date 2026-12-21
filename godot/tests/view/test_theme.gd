extends PortTest
## The look (view/game_theme.gd, data/view/theme.json): the theme is read from its data file and reaches every
## control, also one made outside the tree, and the screens use its variations.


func _style(d: Dictionary, name: String) -> Dictionary:
	return (d["styles"] as Dictionary)[name] as Dictionary


func test_theme_comes_from_data() -> void:
	GameTheme.install()
	var d: Dictionary = GameTheme.data()
	ok(not d.is_empty(), "the theme's data file is read")
	ok(GameTheme.color("gold") == Color.html(str((d["palette"] as Dictionary)["gold"])), "a palette name gives its colour")
	var b: Button = Button.new()
	var sb: StyleBoxFlat = b.get_theme_stylebox("normal") as StyleBoxFlat
	ok(sb != null, "a plain button has the theme's box")
	if sb != null:
		ok(sb.bg_color == Color.html(str(_style(d, "btn")["bg"])), "the button's fill is the data's")
		ok(sb.border_color == Color.html(str(_style(d, "btn")["border"])), "the button's border is the data's")
		eq(sb.corner_radius_top_left, int(AccountNum.f(_style(d, "btn")["radius"])), "the button's corners are the data's")
	ok(b.get_theme_stylebox("focus") is StyleBoxFlat, "a focused button shows the theme's focus ring")
	b.free()
	# A variation (a control outside the tree is drawn with its base type's boxes, so the variation is read from the
	# installed theme itself).
	var dt: Theme = ThemeDB.get_default_theme()
	eq(dt.get_type_variation_base("PrimaryButton"), &"Button", "the primary button is a variation of Button")
	var p: StyleBoxFlat = dt.get_stylebox("normal", "PrimaryButton") as StyleBoxFlat
	ok(p != null and p.bg_color == Color.html(str(_style(d, "primary")["bg"])), "the primary button's fill is the data's")
	var l: Label = Label.new()
	ok(l.get_theme_color("font_color") == GameTheme.color("text"), "text takes the palette's text colour")
	l.free()
	var pc: PanelContainer = PanelContainer.new()
	var ps: StyleBoxFlat = pc.get_theme_stylebox("panel") as StyleBoxFlat
	ok(ps != null and ps.border_color == GameTheme.color("line"), "a panel has the sheet's border")
	pc.free()
	ok(GameTheme.theme() == GameTheme.theme(), "the theme is built once")


## A name given twice in theme.json keeps only its last entry, so each style and type is named once.
func test_no_name_twice() -> void:
	var text: String = FileAccess.get_file_as_string("res://data/view/theme.json")
	var d: Dictionary = GameTheme.data()
	for part: String in ["styles", "types"]:
		for name: Variant in (d[part] as Dictionary).keys():
			eq(text.count("\"%s\": {" % name), 1, "%s %s is named once" % [part, name])


func test_screens_use_the_theme() -> void:
	var l: Lobby = Lobby.new()
	ok(l.go_button.theme_type_variation == "PrimaryButton", "the Courtyard's Begin is the primary button")
	ok((l.nav_buttons["court"] as Button).theme_type_variation == "NavButton", "the nav uses the nav buttons")
	l.help()
	ok(l.dialog_open(), "How to play opens")
	ok(l.dialog_scroll.custom_minimum_size.y > 0.0 and l.dialog_scroll.custom_minimum_size.y <= Lobby.DIALOG_TEXT_MAX_H,
			"the dialog's text gets a height and scrolls past the most the screen has room for")
	l.free()
	var h: FightHud = FightHud.new()
	ok(h.card_buttons[0].theme_type_variation == "CardButton", "the level-up cards are cards")
	ok(h.card_buttons[0].get_theme_stylebox("normal") != h.card_buttons[1].get_theme_stylebox("normal"),
			"each card has a box of its own for its colour")
	h.free()


func test_broken_data_falls_back() -> void:
	eq(str(GameTheme._four([5.0])), str([5.0, 5.0, 5.0, 5.0]), "one number is all four sides")
	eq(str(GameTheme._four([2.0, 3.0])), str([2.0, 3.0, 2.0, 3.0]), "two numbers are left-right and top-bottom")
	eq(str(GameTheme._four("x")), str([0.0, 0.0, 0.0, 0.0]), "a broken list is 0")
	var sb: StyleBoxFlat = GameTheme._style({"a": {"pad": [6.0], "sides": [1.0, 2.0], "shadow_offset": [3.0]}, "b": 7.0}, "a", 0)
	eq(sb.content_margin_top, 6.0, "a short pad list still pads")
	eq(sb.shadow_offset, Vector2(3.0, 3.0), "a short shadow offset still offsets")
	ok(GameTheme._style({"b": 7.0}, "b", 0) != null, "a style that is not a table gives a plain box")
	eq(GameTheme._dict([1.0]).size(), 0, "a table that is not a table is read as empty")
	ok(GameTheme.data() == GameTheme.data() and GameTheme._read, "the data is read once")
	ok(GameTheme.rule_height() >= 1.0, "the rule has a height")


## A page that draws its dialog again from a press inside it (as the Vows' - and +).
func _draw_steps(l: Lobby) -> void:
	l.open_dialog("Test", "Steps", "Some text\nover two lines.", [["Done", null, "primary"]])
	for n: String in ["A", "B", "C"]:
		var b: Button = l.button(l.dialog_extra, "+", _draw_steps.bind(l))
		b.tooltip_text = "Raise " + n


func test_dialog_drawn_again_keeps_its_place() -> void:
	var l: Lobby = Lobby.new()
	_draw_steps(l)
	l._process(0.0)
	eq(l.dialog_focused, l.dialog_button("Done"), "a new dialog focuses its button")
	var h: float = l.dialog_scroll.custom_minimum_size.y
	var pressed: Button = l.dialog_extra.get_child(1) as Button
	pressed.pressed.emit()
	ok(l.dialog_scroll.custom_minimum_size.y >= h, "drawn again, the dialog keeps its height until it is laid out")
	l._process(0.0)
	ok(l.dialog_focused != null and l.dialog_focused != pressed and l.dialog_focused.tooltip_text == "Raise B",
			"the focus is on the pressed button drawn again, not on Done")
	l.close_dialog()
	_draw_steps(l)
	l._process(0.0)
	eq(l.dialog_focused, l.dialog_button("Done"), "opened afresh, the focus goes where a new dialog puts it")
	l.free()


func test_top_bar_fits_at_a_high_rank() -> void:
	var l: Lobby = Lobby.new()
	l.jade_label.text = "◆ 1,234,567 Jade"
	l.stones_label.text = "◇ 123,456 stones"
	l.shards_label.text = "1,234 Yan Zhaoxue shards"
	# The highest rank's name, and one longer than any, so that the title has to give way.
	for rank: String in ["★ Lord of Ten Thousand Peaks", "★ Lord of Ten Thousand Peaks, Rivers, Clouds and Moons"]:
		l.rank_button.text = rank
		l._fit_top()
		# Laid out as the HBoxContainer does (it is not sorted outside the tree): each child at its least width,
		# the separation between, the title at what _fit_top gave it.
		var x: float = 18.0
		var sep: float = float(l.top_bar.get_theme_constant("separation"))
		var right: float = 0.0
		for c: Node in l.top_bar.get_children():
			var ctl: Control = c as Control
			if ctl.visible:
				x += Lobby.min_width(ctl)
				if ctl == l.help_button:
					right = x
				x += sep
		ok(right > 18.0 and right <= 1280.0, "with %s the ? button ends inside the 1280 view (at %.0f)" % [rank, right])
		ok(l.brand_label.custom_minimum_size.x >= Lobby.BRAND_MIN_W, "the title keeps some room")
	ok(l.brand_label.custom_minimum_size.x < l.brand_label.get_theme_font("font").get_string_size(l.brand_label.text,
			HORIZONTAL_ALIGNMENT_LEFT, -1.0, 22).x, "and gives way to a long rank")
	l.free()


## The height text needs in label l at width w, measured here apart from the HUD's own measure.
func _h(l: Label, text: String, w: float, max_lines: int = -1) -> float:
	var f: Font = l.get_theme_font("font")
	var fs: int = l.get_theme_font_size("font_size")
	var one: float = f.get_height(fs)
	var lines: float = maxf(1.0, roundf(f.get_multiline_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, w, fs).y / one))
	if max_lines > 0:
		lines = minf(lines, float(max_lines))
	return lines * one + (lines - 1.0) * float(l.get_theme_constant("line_spacing"))


func test_longest_cards_fit() -> void:
	var d: FightData = FightData.shared()
	var names: PackedStringArray = PackedStringArray()
	var descs: PackedStringArray = PackedStringArray()
	for id: Variant in d.arts:
		var a: Dictionary = d.arts[id]
		names.append(str(a.get("name", "")))
		var levels: Array = a.get("levels", [])
		for k: int in levels.size():
			descs.append((str(a.get("desc", "")) + "\n" + str(levels[k])) if k == 0 else str(levels[k]))
	for list: Array in [d.unions, d.boons, d.events.get("boons", []), d.ascent.get("gifts", [])]:
		for v: Variant in list:
			var e: Dictionary = v
			names.append(str(e.get("name", "")))
			descs.append(str(e.get("desc", "")) + "\nA blessing's name")
			descs.append(str(e.get("desc_no_heal", "")) + "\nA blessing's name")
	descs.append(str(d.ascent.get("ascend_desc", "")))
	descs.append(str(d.ascent.get("bank_desc", "")))
	var h: FightHud = FightHud.new()
	var w: float = FightHud.CARD_W - FightHud.CARD_PAD_X
	var long_name: String = ""
	var long_desc: String = ""
	for n: String in names:
		if _h(h.card_names[0], n, w) > _h(h.card_names[0], long_name, w) or long_name == "":
			long_name = n
	for s: String in descs:
		if _h(h.card_descs[0], s, w) > _h(h.card_descs[0], long_desc, w) or long_desc == "":
			long_desc = s
	for i: int in 3:
		h.card_buttons[i].visible = true
		h.card_kinds[i].text = "%d   Union  ·  A + B" % (i + 1)
		h.card_names[i].text = long_name if i != 1 else "Short"
		h.card_descs[i].text = long_desc if i != 2 else "Short."
	h.card_buttons[3].visible = false
	h.fit_cards()
	var card_h: float = h.card_buttons[0].custom_minimum_size.y
	ok(card_h <= FightHud.CARD_MAX_H, "the cards stay within the most height (%.0f)" % card_h)
	for i: int in 3:
		eq(h.card_buttons[i].custom_minimum_size.y, card_h, "the cards in a hand are one height")
		var need: float = FightHud.CARD_PAD_Y + float(4 * FightHud.CARD_SEP) + FightHud.CARD_ICON + GameTheme.rule_height() \
				+ _h(h.card_kinds[i], "X", w) + _h(h.card_names[i], h.card_names[i].text, w) \
				+ _h(h.card_descs[i], h.card_descs[i].text, w, h.card_descs[i].max_lines_visible)
		ok(need <= card_h, "card %d's text (%.0f) fits inside it (%.0f)" % [i, need, card_h])
	h.free()


## Headings use the Noto Serif SC cut (the browser game's headings are a serif), and what it lacks comes from the
## default font and the Noto Sans cut behind it.
func test_headings_are_serif() -> void:
	GameFont.install()
	var f: Font = GameTheme.font("heading")
	ok(f != null, "the heading font loads")
	if f == null:
		return
	eq(f.resource_path, "res://fonts/noto_serif_sc_game.ttf", "the heading font is the serif cut")
	ok(f.get_font_name().contains("Serif"), "named as a serif (got %s)" % f.get_font_name())
	ok(f.fallbacks.has(ThemeDB.fallback_font), "the default font sits behind it")
	for c: String in ["S", "生", "死", "与", "共"]:
		ok(f.has_char(c.unicode_at(0)), "the serif has %s" % c)
	eq(GameTheme.theme().get_font("font", "TitleLabel"), f, "titles use it")
	# A curly apostrophe is about as wide as a straight one (the cut's own is a full square wide).
	var straight: float = f.get_string_size("Scholar's", HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x
	var curly: float = f.get_string_size("Scholar’s", HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x
	ok(curly < straight + 6.0, "a curly apostrophe leaves no gap (%.0f against %.0f)" % [curly, straight])
