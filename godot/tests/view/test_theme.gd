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
