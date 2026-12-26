extends PortTest
## The tutorial (view/tutorial.gd), headless: the question a new player is asked, the guided run's coach and card
## advice, skipping it, and the tour of the Sect Hall after a run. Its rules (which art is wanted) are
## TutorialPlan's, checked here through the hands a guided run deals.

const DIR: String = "res://tests/view/gen/tutorial"


func _main(acc: Dictionary = {}, stored: bool = true) -> GameMain:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.account = acc
	m.account_rng = RngStream.new(77)
	m.settings = GameSettings.new()
	if stored:
		_clear()
		DirAccess.make_dir_recursive_absolute(DIR)
		m.store = SaveStore.new(DIR)
	m.setup()
	m.scripted = true
	return m


func _clear() -> void:
	if DirAccess.dir_exists_absolute(DIR):
		for name: String in DirAccess.get_files_at(DIR):
			DirAccess.remove_absolute(DIR.path_join(name))
		DirAccess.remove_absolute(DIR)


func _done(m: GameMain) -> void:
	m.free()
	_clear()


func _begin(m: GameMain) -> void:
	m.tutor.offer()
	m.menu.dialog_button("Play the tutorial").pressed.emit()


## An account that has played, with jade, stones and one item in the bag.
func _after_run(jade: float) -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	acc["jade"] = jade
	acc["stones"] = 500.0
	(acc["totals"] as Dictionary)["runs"] = 1.0
	return acc


func test_only_a_new_player_is_asked() -> void:
	var m: GameMain = _main()
	ok(m.tutor.may_offer(), "an account that never played is asked")
	m.tutor.offer()
	ok(m.menu.dialog_open(), "the question is a dialog")
	ok(not m.tutor.may_offer(), "it is not asked over a dialog")
	m.menu.dialog_button("Skip tutorial").pressed.emit()
	eq(m.settings.tutorial, "done", "skipping is kept")
	ok(not m.tutor.may_offer(), "and it is not asked again")
	eq(m.state, GameMain.State.MENU, "the lobby stays")
	_done(m)
	m = _main(_after_run(10.0))
	ok(not m.tutor.may_offer(), "an account with progress is not asked")
	_done(m)
	m = _main({}, false)
	ok(not m.tutor.may_offer(), "nor is a build that stores nothing")
	_done(m)


func test_a_player_with_progress_elsewhere_is_not_asked() -> void:
	var m: GameMain = _main()
	if m.cloud == null:
		m.cloud = CloudSync.new(m, CloudLink.new())
	m.cloud.off = false
	m.cloud.ready = true
	m.cloud._first_session = false
	ok(m.tutor.may_offer(), "signed out, nothing pending: asked")
	m.cloud.syncing = true
	ok(not m.tutor.may_offer(), "not while a save is on its way")
	m.cloud.syncing = false
	m.tutor.offer()
	m.cloud.elsewhere = true
	m.menu.open_dialog("Cloud", "Another question", "", [["Yes", Callable(), ""]])
	m.tutor.hall_frame()
	ok(m.menu.dialog_open(), "the cloud's own question stays open")
	ok(not m.tutor.offering, "and the offer is over")
	m.menu.close_dialog()
	ok(not m.tutor.may_offer(), "progress in the cloud: not a new player")
	_done(m)
	m = _main()
	m.store.status = "unreadable"
	ok(not m.tutor.may_offer(), "a save that could not be read is not a new player")
	_done(m)


func test_a_locked_hero_is_not_played() -> void:
	var m: GameMain = _main()
	for i: int in range(1, 7):
		if not m.menu.is_hero_open(i):
			m.menu.select_hero(i)
			break
	ok(not m.menu.is_hero_open(m.menu.hero), "a locked hero is looked at")
	_begin(m)
	eq(m.fight.heroes[0].index, 0, "the first hero is played instead")
	_done(m)


func test_beginning_a_run_ends_the_tour() -> void:
	var m: GameMain = _main(_after_run(0.0))
	m.settings.set_tutorial("hall")
	m.tutor.hall_frame()
	m.tutor.tour = Tutorial.TOUR.find("go")
	m.start_fight(0, 0, 0)
	eq(m.settings.tutorial, "done", "the last step is done by beginning a run")
	ok(not m.tutor.guided, "an ordinary run")
	_done(m)


func test_a_banished_card_leaves_a_wanted_one() -> void:
	var m: GameMain = _main()
	_begin(m)
	var h: FightHero = m.fight.heroes[0]
	for n: int in 20:
		h.hand = h.armory.choices(m.fight.rng, 3)
		var a: Dictionary = TutorialPlan.advise(h.armory, h.hand)
		if a.is_empty():
			break
		h.banishes = 1
		var at: int = a["i"]
		m.fight.banish_card(0, at)
		var wants: bool = not TutorialPlan.wants(h.armory).is_empty()
		ok(not wants or not TutorialPlan.advise(h.armory, h.hand).is_empty(), "banish %d leaves advice" % n)
	_done(m)


func test_the_words_are_all_there() -> void:
	for id: String in Tutorial.BASICS:
		ok(Tutorial.word("steps", id, "title") != "" and Tutorial.word("steps", id, "text") != "", "step " + id)
	for id: String in ["awaken", "union", "elite", "event", "hurt"]:
		ok(Tutorial.word("lessons", id, "title") != "" and Tutorial.word("lessons", id, "text") != "", "lesson " + id)
	for id: String in ["awaken", "union", "forge", "master", "fight"]:
		ok(Tutorial.word("goals", id, "title") != "" and Tutorial.word("goals", id, "text") != "", "goal " + id)
	for id: String in ["chart", "point", "point_buy", "point_poor", "armory", "equip", "equip_worn", "equip_none", "slot", "go"]:
		ok(Tutorial.word("hall", id, "title") != "" and Tutorial.word("hall", id, "text") != "", "hall " + id)
	for id: String in [TutorialPlan.UNION, TutorialPlan.AWAKEN_LEVEL, TutorialPlan.AWAKEN_PASSIVE, TutorialPlan.UNION_PART,
			TutorialPlan.UNION_LEVEL, TutorialPlan.UNION_PASSIVE, TutorialPlan.STRONGER]:
		ok(Tutorial.word("why", id).contains("%s"), "why " + id)


func test_the_coach_leads_from_walking_to_the_goal() -> void:
	var m: GameMain = _main()
	_begin(m)
	eq(m.state, GameMain.State.RUNNING, "the run began")
	eq(m.fight.stage_index, 0, "on the first stage")
	ok(m.fight.heroes[0].armory.guided, "its hands are guided")
	eq(m.hud.coach_title.text, "Walk", "walking first")
	m.script_move = Vector2(1.0, 0.0)
	for i: int in 240:
		if m.tutor.basic > 0:
			break
		m.frame(16667)
	eq(m.hud.coach_title.text, "Wind Step", "then the Wind Step")
	m.driver.press_dash()
	for i: int in 5:
		m.frame(16667)
	eq(m.tutor.basic, 2, "a Wind Step is seen")
	eq(m.hud.coach_title.text, "Gather qi", "then qi")
	m.tutor.basic = 3
	m.tutor.run_frame(m.fight, 0.0)
	ok(m.hud.coach_title.text.begins_with("Goal: awaken "), "then the goal: " + m.hud.coach_title.text)
	_done(m)


## Takes the advised card of every hand, through awakening and union.
func test_the_advised_cards_lead_to_a_union() -> void:
	for hero: int in 7:
		var m: GameMain = _main()
		m.menu.hero = hero
		_begin(m)
		var h: FightHero = m.fight.heroes[0]
		m.tutor.basic = 3
		var bad: int = 0
		for n: int in 40:
			if not h.armory.fused.is_empty():
				break
			h.choices.append({"kind": "level"})
			m._open_choice()
			var i: int = m.hud._advised
			if i < 0 or not m.hud.advice_skip.visible or m.hud.advice_label.text.contains("%s"):
				bad += 1
				i = 0
			elif m.hud.card_frames[i].advice != "Recommended":
				bad += 1
			m.choose(i)
		eq(bad, 0, "hero %d: every hand is advised" % hero)
		ok(h.armory.awake.size() + h.armory.consumed.size() > 0, "hero %d: a weapon awakened" % hero)
		ok(not h.armory.fused.is_empty(), "hero %d: a union was forged" % hero)
		m.tutor.run_frame(m.fight, 0.0)
		ok(m.hud.coach_title.text.begins_with("Awakened: "), "hero %d: the awakening is told first" % hero)
		m.tutor.run_frame(m.fight, 10.0)
		m.tutor.run_frame(m.fight, 0.0)
		ok(m.hud.coach_title.text.begins_with("Union forged: "), "hero %d: then the union" % hero)
		m.tutor.run_frame(m.fight, 10.0)
		m.tutor.run_frame(m.fight, 0.0)
		eq(m.hud.coach_title.text, "Goal: defeat the master", "hero %d: then the master" % hero)
		_done(m)


func test_skipping_in_the_run() -> void:
	var m: GameMain = _main()
	_begin(m)
	m.fight.heroes[0].choices.append({"kind": "level"})
	m._open_choice()
	ok(m.hud.advice_skip.visible, "the cards offer to skip")
	m.hud.advice_skip.pressed.emit()
	eq(m.state, GameMain.State.CHOOSING, "the hand stays")
	ok(not (m.hud.advice_label.get_parent() as Control).visible and not m.hud.coach_box.visible, "the words go")
	ok(not m.fight.heroes[0].armory.guided, "the hands are ordinary again")
	eq(m.settings.tutorial, "done", "it is kept")
	m.choose(0)
	m.show_menu()
	m.tutor.hall_frame()
	ok(not m.menu.coach_box.visible, "no tour follows")
	_done(m)


func test_an_ordinary_run_has_no_coach() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0)
	ok(not m.fight.heroes[0].armory.guided and not m.hud.coach_box.visible, "no coach without the tutorial")
	m.fight.heroes[0].choices.append({"kind": "level"})
	m._open_choice()
	ok(not (m.hud.advice_label.get_parent() as Control).visible and not m.hud.advice_skip.visible, "nor advice")
	_done(m)


func test_the_run_ends_and_the_hall_is_next() -> void:
	var m: GameMain = _main()
	_begin(m)
	m.restart()
	ok(m.fight.heroes[0].armory.guided, "a restart keeps the coach")
	m.fight.result = "lost"
	m._show_result()
	ok(FightHud.panel_text(m.hud.result_panel).contains(Tutorial.word("result", "text")), "the results say where to go")
	eq(m.settings.tutorial, "hall", "the hall's part waits, also after a reload")
	m.show_menu()
	m.tutor.hall_frame()
	eq(m.menu.coach_title.text, "The Meridian Chart", "the tour begins after a lost run")
	_done(m)


func test_the_tour() -> void:
	_tour(true)
	_tour(false)


func _tour(gear: bool) -> void:
	var acc: Dictionary = _after_run(100000.0)
	if gear:
		AccountRolls.store_item(acc, AccountRolls.make_item(acc, RngStream.new(5), 1.0, 3.0))
	var m: GameMain = _main(acc)
	m.settings.set_tutorial("hall")
	m.tutor.hall_frame()
	var l: Lobby = m.menu
	eq(l.coach_ring.target, l.nav_buttons["tree"], "the ring is on the Meridians page's button")
	l.open_page("tree")
	m.tutor.hall_frame()
	eq(l.coach_title.text, "Open a point", "the chart's page: a point")
	ok(l.coach_ring.target is Button, "one is ringed")
	(l.coach_ring.target as Button).pressed.emit()
	m.tutor.hall_frame()
	ok((l.coach_ring.target as Button).text.begins_with("Open for"), "then its Open button")
	(l.coach_ring.target as Button).pressed.emit()
	eq(MeridianChart.owned(m.account).size(), 2, "a point beside the root is opened")
	m.tutor.hall_frame()
	eq(l.coach_ring.target, l.nav_buttons["armory"], "then the Armory")
	l.coach_button.pressed.emit()
	eq(l.page, "armory", "Next opens the page for the player")
	m.tutor.hall_frame()
	if gear:
		(l.coach_ring.target as Button).pressed.emit()
		m.tutor.hall_frame()
		eq((l.coach_ring.target as Button).text, "Equip", "the item is chosen: its Equip button")
		(l.coach_ring.target as Button).pressed.emit()
	else:
		eq(l.coach_text.text, Tutorial.word("hall", "equip_none", "text"), "an empty bag is explained")
		l.coach_button.pressed.emit()
	m.tutor.hall_frame()
	ok((l.coach_ring.target as Button).text.begins_with("Upgrade +"), "a slot's upgrade is ringed")
	(l.coach_ring.target as Button).pressed.emit()
	m.tutor.hall_frame()
	eq(l.coach_button.text, "Finish", "the last step")
	l.coach_button.pressed.emit()
	eq(m.settings.tutorial, "done", "finished for good")
	m.tutor.hall_frame()
	ok(not l.coach_box.visible, "the bar is gone")
	_done(m)
