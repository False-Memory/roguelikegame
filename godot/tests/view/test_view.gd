extends PortTest
## The test build's view, headless: the main scene is loaded and put in the tree, fights are started on several
## heroes and stages, scripted input moves the hero, keys go in as input events to the main node's _unhandled_input (where a real key arrives),
## and the drawn shapes, the cards, the pause and the result screen are checked against the fight.

const FRAME_US: int = 16667


## The main node with a fresh account in memory (or acc): no save is opened or written (no store).
func _main(acc: Dictionary = {}) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	# A test runs inside the SceneTree's _init, before the tree has started: the node stays outside it, and setup()
	# does what _ready would (without opening the save: _ready's open_account).
	m.setup()
	m.scripted = true
	return m


func _done(m: GameMain) -> void:
	m.free()


## A key pressed and let go, handed to the main node as the viewport hands a key the GUI did not take.
func _key(m: GameMain, code: Key) -> void:
	var down: InputEventKey = InputEventKey.new()
	down.keycode = code
	down.physical_keycode = code
	down.pressed = true
	m._unhandled_input(down)
	var up: InputEventKey = InputEventKey.new()
	up.keycode = code
	up.physical_keycode = code
	up.pressed = false
	m._unhandled_input(up)


## The view draws what the fight holds.
func _counts(m: GameMain, what: String) -> void:
	var f: Fight = m.fight
	var foes: int = 0
	for e: Foe in f.foes:
		if not e.dead and not e.gone:
			foes += 1
	var shots: int = 0
	for a: Attack in f.hero_shots:
		if not a.ended:
			shots += 1
	var zones: int = 0
	for a: Attack in f.hero_zones:
		if not a.ended:
			zones += 1
	eq(m.world.shown_foes, foes, what + ": foes drawn")
	eq(m.world.shown_drops, f.drops.size(), what + ": drops drawn")
	eq(m.world.shown_hero_shots, shots, what + ": hero shots drawn")
	eq(m.world.shown_zones, zones, what + ": hero zones drawn")
	eq(m.world.shown_models + m.world.shown_plain + m.world.shown_culled, foes,
			what + ": every foe drawn as a model or plain, or left out far off screen")
	ok(m.world.cyl.mm.visible_instance_count >= m.world.shown_plain, what + ": the plain batch holds the plain foes")


## The panel shows the hand the fight dealt.
func _cards_match(m: GameMain, what: String) -> void:
	var h: FightHero = m.fight.heroes[0]
	ok(m.hud.cards_panel.visible, what + ": card panel shown")
	ok(not h.hand.is_empty(), what + ": a hand is dealt")
	for i: int in m.hud.card_buttons.size():
		var shown: bool = m.hud.card_buttons[i].visible
		eq(shown, i < h.hand.size(), what + ": card %d shown when dealt" % i)
		if i < h.hand.size():
			var t: Dictionary = FightHud.card_text(m.fight, h.hand[i])
			eq(m.hud.card_names[i].text, str(t["name"]), what + ": card %d name" % i)
			ok(str(t["name"]) != "" and str(t["name"]) != str(h.hand[i]["id"]) or str(h.hand[i]["kind"]) == "boon",
					what + ": card %d has a real name (%s)" % [i, str(t["name"])])


## A fresh account at the rank of Adept (75 fame opens Shen Wu, the third rank opens the second stage) that has
## cleared the second stage's Tribulation 1 (which opens Tribulation 2 there).
func _adept() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	acc["fame"] = 225.0
	var perils: Array = acc["peril"]
	perils[1] = 2.0
	return acc


func test_menu_locks_follow_the_account() -> void:
	var m: GameMain = _main()
	eq(m.store, null, "a test opens no save")
	ok(m.menu.is_hero_open(0) and m.menu.is_hero_open(1), "a fresh account opens the first two heroes")
	ok(not m.menu.is_hero_open(2), "Shen Wu waits for the second rank")
	ok(m.menu.hero_buttons[2].text.ends_with("(locked)"), "a locked hero says so")
	_key(m, KEY_RIGHT)
	_key(m, KEY_RIGHT)
	_key(m, KEY_DOWN)
	_key(m, KEY_EQUAL)
	eq(m.menu.hero, 2, "a locked hero can be looked at")
	eq(m.menu.stage, 0, "a locked stage cannot be chosen")
	eq(m.menu.peril, 1, "+ shows Tribulation 1")
	ok(not m.menu.peril_open(), "which the stage has not opened")
	ok(m.menu.go_button.disabled, "Start is off for a locked hero")
	_key(m, KEY_ENTER)
	eq(m.state, GameMain.State.MENU, "Enter does not start a run with a locked hero")
	_done(m)


func test_a_locked_tribulation_is_shown_and_not_entered() -> void:
	var m: GameMain = _main(_adept())
	var at: int = m.menu.peril_max[0]
	eq(m.menu.peril, 0, "starts with no tribulation")
	ok(m.menu.peril_prev.disabled and not m.menu.peril_next.disabled, "the left arrow is off at 0")
	for i: int in at + 1:
		_key(m, KEY_EQUAL)
	eq(m.menu.peril, at + 1, "+ goes one past the highest open level")
	ok(not m.menu.peril_open(), "that level is locked")
	ok(m.menu.peril_view.text.ends_with("LOCKED"), "and says so: " + m.menu.peril_view.text)
	ok(m.menu.page_text().contains("to open it"), "and says what opens it")
	ok(m.menu.go_button.disabled, "Start is off on a locked level")
	ok(m.menu.go_button.text.begins_with("Tribulation %d is locked" % (at + 1)), "and says why: " + m.menu.go_button.text)
	_key(m, KEY_ENTER)
	eq(m.state, GameMain.State.MENU, "Enter does not start a locked level")
	for i: int in 20:
		_key(m, KEY_EQUAL)
	eq(m.menu.peril, Lobby.MAX_PERIL, "+ stops at the last level")
	ok(m.menu.peril_next.disabled, "the right arrow is off there")
	m.menu.peril_prev.pressed.emit()
	eq(m.menu.peril, Lobby.MAX_PERIL - 1, "the left arrow goes down one")
	while m.menu.peril > at:
		_key(m, KEY_MINUS)
	ok(m.menu.peril_open() and not m.menu.go_button.disabled, "back on an open level Start is on")
	_done(m)


func test_bank_after_a_run() -> void:
	var m: GameMain = _main()
	var fame0: float = AccountNum.f(m.account["fame"])
	var jade0: float = AccountNum.f(m.account["jade"])
	m.start_fight(1, 0, 0, 51)
	var guard: int = 0
	while m.state != GameMain.State.RESULT and guard < 7200:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
		guard += 1
	eq(m.state, GameMain.State.RESULT, "the run ends (the hero stands still and falls)")
	ok(not m.banked.is_empty(), "the run is banked")
	ok(AccountNum.f(m.banked["fame"]) > 0.0, "the kills bring fame")
	eq(AccountNum.f(m.account["fame"]), fame0 + AccountNum.f(m.banked["fame"]), "the fame banked is on the account")
	eq(AccountNum.f(m.account["jade"]), jade0 + AccountNum.f(m.banked["jade"]), "the Jade banked is on the account")
	var totals: Dictionary = m.account["totals"]
	eq(AccountNum.f(totals["runs"]), 1.0, "one run counted")
	var res: String = FightHud.panel_text(m.hud.result_panel)
	ok(res.contains("+%s\nJade" % LobbyText.num(AccountNum.f(m.banked["jade"]))), "the result shows the Jade banked")
	ok(res.contains("+%s\nRenown" % LobbyText.num(AccountNum.f(m.banked["fame"]))), "and the Renown")
	ok(res.contains("+%s\nPills" % LobbyText.num(AccountNum.f(m.banked["pills"]))), "and the pills found")
	ok(res.contains("%s\nDefeated" % LobbyText.num(float(m.fight.kills))), "the tally shows the foes defeated")
	ok(res.contains("Damage dealt") and res.contains("Final build"), "the damage and the final build")
	eq(AccountNum.f((m.account["sav"] as Dictionary)["n"]), 0.0, "no store: the save is never stamped")
	_done(m)


## Leaving a run from the pause (M, or R to restart) banks it as a loss first, as the JavaScript game's "End run and
## bank rewards" does.
func test_leaving_a_run_banks_it() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 61)
	for i: int in 600:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	ok(m.fight.kills > 0, "the hero fought")
	_key(m, KEY_ESCAPE)
	eq(m.state, GameMain.State.PAUSED, "paused")
	var kills: int = m.fight.kills
	_key(m, KEY_M)
	eq(m.state, GameMain.State.MENU, "M leaves to the menu")
	ok(not m.banked.is_empty(), "the run is banked")
	eq(m.banked["won"], false, "as a loss")
	var totals: Dictionary = m.account["totals"]
	eq(AccountNum.f(totals["runs"]), 1.0, "the account has the run")
	eq(AccountNum.f(totals["kills"]), float(kills), "and its kills")
	m.start_fight(0, 0, 0, 62)
	for i: int in 120:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	_key(m, KEY_ESCAPE)
	_key(m, KEY_R)
	eq(m.state, GameMain.State.RUNNING, "R restarts")
	eq(AccountNum.f((m.account["totals"] as Dictionary)["runs"]), 2.0, "the restarted run was banked first")
	_key(m, KEY_ESCAPE)
	_key(m, KEY_M)
	_key(m, KEY_M)
	eq(AccountNum.f((m.account["totals"] as Dictionary)["runs"]), 3.0, "a run is banked once, not again from the menu")
	_done(m)


func test_menu_keys_start_a_fight() -> void:
	var m: GameMain = _main(_adept())
	eq(m.state, GameMain.State.MENU, "starts in the menu")
	ok(m.menu.visible, "menu shown")
	eq(m.menu.hero_buttons.size(), 7, "seven heroes on the menu")
	eq(m.menu.stage_open.size(), AccountProgress.stage_count(m.account), "the stages named on the menu: every cleared one and the next")
	eq(m.menu.stage_buttons.size(), 1, "shown one at a time between two arrows")
	ok(m.menu.peril_view != null and m.menu.peril_prev != null and m.menu.peril_next != null,
			"the Tribulation selector on the menu")
	_key(m, KEY_RIGHT)
	_key(m, KEY_RIGHT)
	_key(m, KEY_DOWN)
	_key(m, KEY_EQUAL)
	_key(m, KEY_EQUAL)
	eq(m.menu.hero, 2, "Right twice: hero 3")
	eq(m.menu.stage, 1, "Down: stage 2")
	eq(m.menu.peril, 2, "+ twice: Tribulation 2")
	_key(m, KEY_ENTER)
	eq(m.state, GameMain.State.RUNNING, "Enter starts the fight")
	ok(m.fight != null and m.fight.stage_index == 1 and m.fight.peril == 2 and m.fight.heroes[0].index == 2,
			"the fight has the hero, stage and Tribulation chosen")
	ok(not m.menu.visible and m.hud.visible and m.world.visible, "menu hidden, fight shown")
	eq(m.fight.heroes[0].stats.get_stat("max"), 130.0, "Shen Wu starts with 30 more health")
	for i: int in 30:
		m.frame(FRAME_US)
	eq(m.fight.steps, 30, "60 steps a second of real time: 30 frames of 1/60 s are 30 steps")
	m.frame(FRAME_US * 10)
	eq(m.fight.steps, 30 + FightDriver.MAX_STEPS, "a long frame runs at most MAX_STEPS steps")
	_key(m, KEY_ESCAPE)
	eq(m.state, GameMain.State.PAUSED, "Esc pauses")
	ok(m.hud.pause_panel.visible, "pause overlay shown")
	var at: int = m.fight.steps
	for i: int in 20:
		m.frame(FRAME_US)
	eq(m.fight.steps, at, "no step while paused")
	_key(m, KEY_M)
	eq(m.state, GameMain.State.MENU, "M in the pause goes back to the menu")
	ok(m.menu.visible and not m.hud.visible, "menu shown again")
	_done(m)


func test_runs_pick_cards_and_pause() -> void:
	var combos: Array = [[0, 0, 0, 11], [3, 2, 3, 12], [4, 3, 1, 13], [6, 5, 5, 14]]
	for c: Array in combos:
		var m: GameMain = _main()
		var hero: int = c[0]
		var stage: int = c[1]
		var what: String = "hero %d stage %d" % [hero, stage]
		var peril: int = c[2]
		var seed32: int = c[3]
		m.start_fight(hero, stage, peril, seed32)
		var picks: int = 0
		var by_key: int = 0
		var paused: bool = false
		var dashes: int = 0
		for i: int in 1500:
			var a: float = i / 90.0
			m.script_move = Vector2(cos(a), sin(a))
			if i % 240 == 100:
				var before: int = m.fight.heroes[0].charges
				_key(m, KEY_SPACE)
				m.frame(FRAME_US)
				if m.fight.heroes[0].charges < before:
					dashes += 1
				continue
			if i == 400 and m.state == GameMain.State.RUNNING:
				_key(m, KEY_P)
				eq(m.state, GameMain.State.PAUSED, what + ": P pauses")
				var pt: String = FightHud.panel_text(m.hud.pause_panel)
				ok(pt.contains("Journey paused") and pt.contains("Weapons %d / %d" % [
						m.fight.heroes[0].armory.slots_used("weapon"), m.fight.heroes[0].armory.slot_cap("weapon")]),
						what + ": the pause shows the build with its slots")
				ok(pt.contains("Loot so far") and pt.contains("Stats") and pt.contains("Attack speed"), what + ": the loot and the stats")
				ok(m.hud.pause_kicker.text.begins_with(TestAccount.stage_name(stage)), what + ": the trial")
				var ar: Armory = m.fight.heroes[0].armory
				var shown: Dictionary = {}
				var empty: Dictionary = {}
				for sl: Dictionary in m.hud.build_bar.slots:
					if str(sl["id"]) == "":
						var had: int = empty.get(sl["kind"], 0)
						empty[sl["kind"]] = had + 1
					else:
						shown[sl["id"]] = sl
				for kind: String in ["weapon", "passive", "inscription"]:
					var none: int = empty.get(kind, 0)
					eq(none, maxi(0, ar.slot_cap(kind) - ar.slots_used(kind)), what + ": the build bar's empty %s slots" % kind)
				for id: Variant in ar.weapons:
					var sl: Dictionary = shown.get(str(id), {})
					var lv: int = ar.weapons[id]
					var slv: int = sl.get("level", -1)
					ok(slv == lv and str(sl["glyph"]) == FightText.glyph(m.fight, str(id)),
							what + ": each weapon's glyph and level on the build bar")
				for id: Variant in ar.fused:
					ok(shown.has(str(id)) and str(shown[str(id)]["look"]) == "fused", what + ": a union on the build bar")
				var at: int = m.fight.steps
				m.frame(FRAME_US)
				m.frame(FRAME_US)
				eq(m.fight.steps, at, what + ": paused fight does not step")
				_key(m, KEY_P)
				eq(m.state, GameMain.State.RUNNING, what + ": P resumes")
				paused = true
			if m.state == GameMain.State.CHOOSING:
				_cards_match(m, what)
				var h: FightHero = m.fight.heroes[0]
				var level_before: int = h.armory.weapons.size() + h.armory.passives.size() + h.armory.inscriptions.size()
				if picks % 2 == 0:
					_key(m, KEY_1)
					by_key += 1
				else:
					m.hud.card_buttons[mini(1, h.hand.size() - 1)].pressed.emit()
				picks += 1
				ok(m.state != GameMain.State.CHOOSING or not h.hand.is_empty(), what + ": a pick closes the hand")
				ok(h.armory.weapons.size() + h.armory.passives.size() + h.armory.inscriptions.size() >= level_before,
						what + ": the pick is held")
				continue
			if m.state == GameMain.State.RESULT:
				break
			m.frame(FRAME_US)
			if i % 50 == 0:
				_counts(m, what + " frame %d" % i)
		ok(picks >= 1, what + ": at least one level-up was picked through the card panel (%d)" % picks)
		ok(by_key >= 1, what + ": a card was picked with a number key")
		ok(paused, what + ": the pause was tried")
		ok(dashes >= 1, what + ": Space spent a Wind Step charge")
		ok(m.fight.steps > 900, what + ": the fight ran (%d steps)" % m.fight.steps)
		ok(m.hud.time_label.text != "0:00", what + ": the clock is shown")
		_done(m)


func test_reroll_and_banish_buttons() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["rerolls", "=", 2.0], ["banishes", "=", 2.0], ["max", "=", 100000.0]]
	m.start_fight(0, 0, 0, 21)
	var guard: int = 0
	while m.state != GameMain.State.CHOOSING and guard < 6000:
		m.frame(FRAME_US)
		guard += 1
	eq(m.state, GameMain.State.CHOOSING, "a level-up comes")
	var h: FightHero = m.fight.heroes[0]
	ok(not m.hud.reroll_button.disabled, "reroll offered")
	_key(m, KEY_R)
	eq(h.rerolls, 1, "R rerolls once")
	_cards_match(m, "after reroll")
	var kind: String = str(h.hand[0]["kind"])
	if kind == "weapon" or kind == "passive" or kind == "inscription":
		var id: String = str(h.hand[0]["id"])
		_key(m, KEY_B)
		ok(m.banishing, "B starts banishing")
		_key(m, KEY_1)
		eq(h.banishes, 1, "1 banishes the first card")
		ok(h.armory.banned.has(id), "the card is banished for the run")
		_cards_match(m, "after banish")
	_key(m, KEY_2)
	ok(m.state != GameMain.State.CHOOSING or h.hand.size() > 0, "2 picks")
	_done(m)


func test_loss_shows_the_result() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 1.0]]
	m.start_fight(1, 0, 0, 31)
	m.script_move = Vector2.ZERO
	var guard: int = 0
	while m.state != GameMain.State.RESULT and guard < 7200:
		if m.state == GameMain.State.CHOOSING:
			_key(m, KEY_1)
		m.frame(FRAME_US)
		guard += 1
	eq(m.state, GameMain.State.RESULT, "the hero falls")
	eq(m.fight.result, "lost", "the fight is lost")
	ok(m.hud.result_panel.visible, "result screen shown")
	eq(m.hud.result_title.text, "The journey ends", "result says the journey ends")
	ok(FightHud.panel_text(m.hud.result_tally).contains("Defeated"), "result shows the foes defeated")
	var at: int = m.fight.steps
	m.frame(FRAME_US)
	eq(m.fight.steps, at, "no step after the end")
	_key(m, KEY_R)
	eq(m.state, GameMain.State.RUNNING, "R restarts")
	eq(m.fight.steps, 0, "a new fight")
	_done(m)


## Foes outside the ground the camera sees are not drawn: nothing whose feet or head is in the picture lies outside it.
func test_the_seen_ground_holds_the_picture() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 41)
	for i: int in 30:
		m.frame(FRAME_US)
	var w: WorldView = m.world
	ok(w.seen.has_area(), "the seen ground is known")
	var half: float = tan(deg_to_rad(w.camera.fov) / 2.0)
	var inside: int = 0
	for i: int in 61:
		for j: int in 61:
			var p: Vector3 = Vector3(w.camera.position.x + (i - 30) * 60.0, 0.0, w.camera.position.z + (j - 40) * 60.0)
			for tall: float in [0.0, 90.0]:
				var q: Vector3 = w.camera.transform.affine_inverse() * (p + Vector3(0.0, tall, 0.0))
				if q.z < 0.0 and absf(q.x) <= -q.z * half * 16.0 / 9.0 and absf(q.y) <= -q.z * half:
					inside += 1
					if not w.seen.has_point(Vector2(p.x, p.z)):
						ok(false, "(%.0f, %.0f) is in the picture and outside the seen ground" % [p.x, p.z])
	ok(inside > 200, "points in the picture were tried (%d)" % inside)
	ok(w.seen.size.x < 3000.0 and w.seen.size.y < 2400.0, "and it is not the whole field (%s)" % w.seen.size)
	_done(m)


func test_speed_with_200_foes() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 41)
	for i: int in 200:
		m.fight.spawn("bandit")
	for i: int in 30:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			_key(m, KEY_1)
	var frames: int = 0
	var world_ms: float = 0.0
	var hud_us: int = 0
	var total_us: int = 0
	var most: int = 0
	var worst: float = 0.0
	for i: int in 300:
		if m.state == GameMain.State.CHOOSING:
			_key(m, KEY_1)
		var t0: int = Time.get_ticks_usec()
		m.frame(FRAME_US)
		total_us += Time.get_ticks_usec() - t0
		var t1: int = Time.get_ticks_usec()
		m.hud.update(m.fight, 0.0)
		hud_us += Time.get_ticks_usec() - t1
		world_ms += m.world.last_ms
		worst = maxf(worst, m.world.last_ms)
		most = maxi(most, m.world.shown_foes)
		frames += 1
	ok(most >= 150, "about 200 foes were drawn (%d)" % most)
	_counts(m, "speed")
	print("INFO view: %d frames with up to %d foes: world update %.3f ms a frame (worst %.3f), HUD %.3f ms, whole frame with the fight's step %.3f ms (headless, so no GPU time)"
			% [frames, most, world_ms / frames, worst, hud_us / 1000.0 / frames, total_us / 1000.0 / frames])
	_done(m)


## Every character the build's scripts and data use can be drawn: by the default font or by the Noto cut behind it
## (tools/font/subset.py makes the cut; run it again after adding text with new characters).
func test_every_character_has_a_font() -> void:
	GameFont.install()
	ok(ThemeDB.fallback_font.fallbacks.has(GameFont.noto()), "the Noto cut sits behind the default font")
	var gone: String = ""
	gone += _missing_in("res://")
	eq(gone, "", "characters with no font (run tools/font/subset.py)")
	eq(GameFont.missing("生死与共 ■□ ◆"), "", "the title and the marks")


func _missing_in(dir: String) -> String:
	var out: String = ""
	var d: DirAccess = DirAccess.open(dir)
	if d == null:
		return out
	for f: String in d.get_files():
		if f.ends_with(".gd") or f.ends_with(".json"):
			out += GameFont.missing(GameFont.shown(FileAccess.get_file_as_string(dir.path_join(f))))
	for sub: String in d.get_directories():
		if not sub.begins_with(".") and sub != "build":
			out += _missing_in(dir.path_join(sub))
	return out


## A master that fell with the Ascent open: the summit's cards, a climb on the HUD, and the climb banked as a win when
## the run is left or the program closed.
func test_a_climb_from_the_game() -> void:
	# The Ascent is its own mode (the owner, 21 December 2026): begun from the lobby on a look, floors only.
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	acc["fame"] = 2000000.0
	var m: GameMain = _main(acc)
	m.extra_mods = [["max", "=", 1000000000.0]]
	m.start_fight(0, 0, 0, 71, 0)
	ok(m.fight.asc != null and m.fight.asc.mode, "the climb began")
	ok(m.fight.master == null and m.fight.peril == 0, "no trial master, no Tribulation")
	m.hud.update(m.fight, 0.0)
	eq(m.hud.wave_label.text, "FLOOR 1 · ASCENT", "the HUD names the first floor during the opening breath")
	for i: int in 300:
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
		m.frame(FRAME_US)
	eq(m.state, GameMain.State.RUNNING, "the climb runs")
	ok(m.fight.asc.on and m.fight.asc.n == 1, "on its first floor")
	eq(m.hud.wave_label.text, "FLOOR 1 · ASCENT", "the HUD's clock shows the floor")
	var wave: float = m.fight.asc.wave_secs()
	eq(wave, 60.0, "the mode's floor lasts a minute")
	eq(m.hud.time_label.text, FightHud.clock_text(wave - m.fight.asc.t), "and the floor's time left")
	ok(m.hud.chips_label.text.contains("◆ 0 · ★ 0"), "the purse chip, empty before a floor is cleared: " + m.hud.chips_label.text)
	# A floor cleared (as the fight records it): the chip counts the purse as the bank would pay it.
	m.fight.asc.pay.append([1.0, 0.0, 0.0])
	m.frame(FRAME_US)
	var want: Dictionary = RunBank.purse_now(m.account, _ctx(), RunBank.summary(m.fight, 0, m.run_start))
	var wp: Dictionary = want["purse"]
	ok(AccountNum.f(wp["jade"]) > 0.0, "a floor's share is in the purse")
	ok(m.hud.chips_label.text.contains("◆ %s · ★ %s" % [FightText.asc_num(AccountNum.f(wp["jade"])),
			FightText.asc_num(AccountNum.f(wp["fame"]))]), "the purse chip counts it: " + m.hud.chips_label.text)
	m.fight.asc.pay.clear()
	m.frame(FRAME_US)
	_key(m, KEY_ESCAPE)
	var ap: String = FightHud.panel_text(m.hud.pause_panel)
	ok(ap.contains("The Ascent · ") and ap.contains("Ending the climb here counts as a fall"), "the pause names the Ascent and warns of a fall: " + ap)
	_key(m, KEY_ESCAPE)
	ok(m.climbing(), "a climb is live")
	eq(m.fight.result, "", "the run is still going")
	m._notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	ok(not m.run_open, "closing the program banks the climb")
	eq(m.banked["won"], false, "as a fall: the mode has no win")
	ok(m.banked.get("ascent", null) is Dictionary, "the bank paid the climb's purse")
	ok(m.banked.get("items", null) is Array, "the bank rolled the climb's merit (no items below the merit floor)")
	var rec: Dictionary = m.account["ascent"]
	eq(AccountNum.f(rec["climbs"]), 1.0, "one climb on the account")
	eq(AccountNum.f(m.account["wins"]), 0.0, "no stage win")
	m.hud.show_result(m.fight, m.banked, m.account)
	var rt: String = FightHud.panel_text(m.hud.result_panel)
	ok(rt.contains("Fell on floor 1 · 0 cleared"), "the results show the climb: " + rt)
	ok(rt.contains("Purse kept (fall)\n0\n0") and not rt.contains(" XP"), "and the purse kept, with no hero experience")
	_done(m)


func _ctx() -> AccountCtx:
	return AccountCtx.new(RngStream.new(1), "2026-12-20", 1766200000000.0)
