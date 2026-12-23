extends PortTest
## The player should be able to browse without having to chase the arrows or Begin.


func test_compact_court_reserves_the_same_trait_and_footer_space() -> void:
	var l: Lobby = Lobby.new()
	l.root.set_anchors_preset(Control.PRESET_TOP_LEFT)
	l.root.size = Vector2(1280.0, 600.0)
	l.set_account(SaveClean.new().fresh())
	l._fit_frame()
	l.set_touch(true)
	var trait_height: float = l.hero_info.custom_minimum_size.y
	ok(trait_height >= 2.0 * l.hero_info.get_line_height(), "reserve a second line for longer traits")
	for i: int in l.hero_buttons.size():
		l.select_hero(i)
		eq(l.hero_info.custom_minimum_size.y, trait_height, "trait space is independent of the selected hero")
		ok(l.court_note.visible and not l.court_note.text.is_empty(), "the action has a note for every hero")
		ok(l.hero_buttons[i].button_pressed, "the selected portrait stays highlighted")
	l.select_hero(0)
	l._set_peril(1)
	ok(l.court_note.visible and l.go_button.disabled, "locked difficulties keep the same footer")
	ok(l.stage_info.text.contains("Defeat"), "explain how to open the difficulty")
	l._set_peril(0)
	ok(l.stage_info.text.contains(TestAccount.stage_info(0)), "the open trial describes its waves")
	ok(not l.stage_info.text.contains(l.peril_view.text), "show the difficulty only once")
	l.free()
