extends PortTest


func test_comparing_wanderers_keeps_the_section_and_the_figure() -> void:
	var l: Lobby = Lobby.new()
	l.set_account(SaveClean.new().fresh())
	l.open_page("heroes")
	var roster: VBoxContainer = l.body.find_child("Roster", true, false) as VBoxContainer
	var tabs: HBoxContainer = l.body.find_child("HeroTabs", true, false) as HBoxContainer
	var pages: VBoxContainer = l.body.find_child("HeroDetails", true, false) as VBoxContainer
	eq(roster.get_child_count(), TestAccount.heroes().size(), "all heroes remain in the roster")
	ok(not pages.is_ancestor_of(l.hero_slot), "the figure stays outside the scrolling details")
	ok(not pages.is_ancestor_of(l.find_button("Raise level")), "level purchases remain accessible")
	var before: String = JsJson.write(l.account)
	for k: int in LobbyHeroes.SECTIONS.size():
		(tabs.get_child(k) as Button).pressed.emit()
		for j: int in LobbyHeroes.SECTIONS.size():
			eq((tabs.get_child(j) as Button).button_pressed, j == k, "only the active section is selected")
			eq((pages.get_child(j) as ScrollContainer).visible, j == k, "only one section is visible")
	(roster.get_child(4) as Button).pressed.emit()
	eq(l.hero, 4, "the selected locked hero can be inspected")
	ok(l.find_button("Arsenal").button_pressed, "the same section remains selected")
	ok(l.find_button("Recruit ") != null, "a locked hero offers recruitment")
	ok(l.find_button("Train in") == null, "a locked hero cannot be taken into battle")
	l.select_hero(1)
	ok(l.find_button("Arsenal").button_pressed, "returning to a playable hero keeps the section")
	ok(l.find_button("Train in") != null, "a playable hero can return to the courtyard")
	eq(JsJson.write(l.account), before, "browsing the details changes no account data")
	l.free()


func test_figure_uses_desktop_space_without_crowding_short_windows() -> void:
	eq(LobbyHeroes.figure_size(Vector2(1280, 720)), Vector2(300, 349), "reference layout")
	eq(LobbyHeroes.figure_size(Vector2(1920, 720)), Vector2(300, 349), "short landscape keeps actions visible")
	eq(LobbyHeroes.figure_size(Vector2(1920, 1080)), Vector2(440, 512), "extra room for the model")
