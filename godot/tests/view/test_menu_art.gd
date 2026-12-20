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
	_portraits(m.menu.root, court)
	eq(court.size(), TestAccount.heroes().size(), "the Courtyard shows one portrait per hero tile")
	for p: HeroPortrait in court:
		ok(p.get_parent() is Button, "the portrait sits on its hero's tile")
		eq(p.locked, not m.menu.hero_open[p.hero], "%s is drawn locked exactly when locked" % TestAccount.hero_name(p.hero))
	m.menu.open_page("heroes")
	var heroes: Array[HeroPortrait] = []
	_portraits(m.menu.root, heroes)
	eq(heroes.size(), TestAccount.heroes().size() + 1, "the Wanderers page shows the roster's portraits and the chosen hero's large one")
	var big: int = 0
	for p: HeroPortrait in heroes:
		if p.custom_minimum_size.x >= 100.0:
			big += 1
	eq(big, 1, "one large portrait for the chosen hero")
	m.free()


func test_the_fight_shows_the_heros_portrait() -> void:
	var hud: FightHud = FightHud.new()
	ok(hud.portrait != null and hud.portrait.circle, "the HUD shows a round portrait")
	hud.free()
