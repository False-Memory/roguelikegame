extends PortTest
## The lobby's stage selector for the endless stages (◀ ▶ through the open stages, a jump to the highest) and the
## Ascent mode's dialog (a look, a checkpoint, Begin the climb), headless, as test_lobby.gd drives the lobby.


func _main(acc: Dictionary) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	m.account_rng = RngStream.new(4242)
	m.settings = GameSettings.new()
	m.setup()
	m.scripted = true
	return m


func _key(m: GameMain, code: Key) -> void:
	var down: InputEventKey = InputEventKey.new()
	down.keycode = code
	down.physical_keycode = code
	down.pressed = true
	m._unhandled_input(down)


func _press(b: Button, what: String) -> void:
	ok(b != null, what + ": the button is there")
	if b == null:
		return
	ok(not b.disabled, what + ": the button can be pressed")
	b.pressed.emit()


func _fresh() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	return acc


## The highest rank, stages 1 to cleared cleared once.
func _cleared(cleared: int) -> Dictionary:
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	var p: Array = acc["peril"]
	for i: int in cleared:
		if i < p.size():
			p[i] = 1.0
		else:
			p.append(1.0)
	return acc


func test_the_stage_selector_steps_through_the_open_stages() -> void:
	var m: GameMain = _main(_cleared(8))
	var l: Lobby = m.menu
	eq(l.stage_open.size(), 9, "nine stages named: eight cleared and the next")
	eq(l.stage_buttons.size(), 1, "one stage tile: the chosen stage")
	ok(l.stage_prev != null and l.stage_next != null and l.stage_top != null, "the arrows and the jump")
	ok(l.stage_prev.disabled, "no stage before the first")
	_press(l.stage_next, "▶")
	eq(l.stage, 1, "stage 2")
	_key(m, KEY_DOWN)
	eq(l.stage, 2, "Down: stage 3")
	_key(m, KEY_UP)
	eq(l.stage, 1, "Up: stage 2")
	_press(l.stage_top, "Highest")
	eq(l.stage, 8, "the highest open: stage 9")
	ok(l.stage_buttons[0].text.begins_with("9  " + TestAccount.stage_name(8)), "its tile: " + l.stage_buttons[0].text)
	ok(l.stage_next.disabled, "stage 10 waits for stage 9")
	ok(l.stage_next.tooltip_text.contains("Defeat"), "and says what opens it: " + l.stage_next.tooltip_text)
	ok(l.stage_top.disabled, "already at the highest")
	_key(m, KEY_DOWN)
	eq(l.stage, 8, "Down at the highest stays")
	_key(m, KEY_ENTER)
	ok(m.fight != null and m.fight.stage_index == 8 and m.fight.look == 2, "stage 9 starts in stage 3's look")
	m.free()


func test_a_fresh_account_has_one_stage_and_no_way_on() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	ok(l.stage_prev.disabled and l.stage_next.disabled and l.stage_top.disabled, "stage 1 only")
	_key(m, KEY_DOWN)
	eq(l.stage, 0, "a locked stage cannot be chosen")
	m.free()


func test_the_ascent_dialog_picks_a_look_and_a_checkpoint() -> void:
	var acc: Dictionary = _cleared(2)
	var best: Array = (acc["ascent"] as Dictionary)["best"]
	best[0] = 12.0
	best[2] = 4.0
	var m: GameMain = _main(acc)
	var l: Lobby = m.menu
	_press(l.find_button("登 Ascent · best floor 12"), "the Ascent chip")
	eq(l.dialog_title.text, "The Ascent", "the Ascent's dialog")
	eq(l.asc_look, 0, "stage 1's look")
	eq(l.asc_from, 0, "from floor 1 at first")
	_press(l._find(l.dialog_extra, "Highest"), "Highest checkpoint")
	eq(l.asc_from, 10, "floor 12 cleared: the highest start is after floor 10")
	ok(l._find(l.dialog_extra, "▶").disabled, "no later checkpoint")
	_press(l._find(l.dialog_extra, "◀"), "an earlier checkpoint")
	eq(l.asc_from, 5, "after floor 5")
	_press(l._find(l.dialog_extra, TestAccount.stage_name(2)), "stage 3's look")
	eq(l.asc_look, 2, "stage 3's look chosen")
	eq(l.asc_from, 0, "floor 4 cleared there: floor 1 is the only start")
	ok(l._find(l.dialog_extra, "▶").disabled and l._find(l.dialog_extra, "Highest").disabled, "no checkpoint to step to")
	_press(l._find(l.dialog_extra, TestAccount.stage_name(0)), "back to stage 1's look")
	_press(l._find(l.dialog_extra, "◀"), "an earlier checkpoint")
	eq(l.asc_from, 5, "after floor 5")
	_press(l._find(l.dialog_row, "Begin the climb · Floor 6"), "Begin the climb")
	ok(m.fight != null and m.fight.asc != null and m.fight.asc.mode, "the climb began")
	ok(m.fight.stage_index == 0 and m.fight.peril == 0 and m.fight.asc.from == 5, "in stage 1's look from the checkpoint 5, no Tribulation")
	ok(FightText.trial_of(m.fight).begins_with("The Ascent · "), "the HUD names the Ascent: " + FightText.trial_of(m.fight))
	m.restart()
	ok(m.fight.asc.mode and m.fight.asc.from == 5, "Restart climbs again from the same checkpoint")
	m.free()


func test_the_ascent_before_its_rank() -> void:
	var m: GameMain = _main(_fresh())
	var l: Lobby = m.menu
	_press(l.find_button("登 Ascent: reach"), "the Ascent chip before its rank")
	ok(l.dialog_body.text.contains("Reach the rank"), "the dialog says where it opens")
	var go: Button = l._find(l.dialog_row, "Begin the climb")
	ok(go != null and go.disabled, "no climb to begin")
	m.free()
