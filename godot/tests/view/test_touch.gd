extends PortTest
## Touch (view/touch_input.gd and GameMain's touch_event), headless: InputEventScreenTouch and InputEventScreenDrag are
## handed to the main node as its _input would get them. The stick must move the hero as the matching keys do, the
## dead zone must hold, the HUD's touch buttons must dash and pause, a tap must wait out the grace after a hand
## opens, the hints must say "tap", a list must scroll by a finger, and the chart must pinch-zoom.

const FRAME_US: int = 16667


func _main(acc: Dictionary = {}) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	m.setup()
	m.scripted = true
	return m


func _touch(m: GameMain, index: int, at: Vector2, down: bool) -> bool:
	var t: InputEventScreenTouch = InputEventScreenTouch.new()
	t.index = index
	t.position = at
	t.pressed = down
	return m.touch_event(t)


func _drag(m: GameMain, index: int, at: Vector2, rel: Vector2) -> bool:
	var d: InputEventScreenDrag = InputEventScreenDrag.new()
	d.index = index
	d.position = at
	d.relative = rel
	return m.touch_event(d)


## n frames of a fight (seed s, hero 0, stage 0) moved by the keys k (scripted) or, when stick is not zero, by a finger
## held that far from where it was pressed. Returns the hero's place after each frame ([x, y] pairs).
func _walk(s: int, k: Vector2, stick: Vector2, n: int) -> Array[float]:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, s)
	var out: Array[float] = []
	if stick != Vector2.ZERO:
		m.scripted = false
		m.set_touch(true)
		_touch(m, 0, Vector2(400.0, 400.0), true)
		_drag(m, 0, Vector2(400.0, 400.0) + stick, stick)
	else:
		m.script_move = k
	for i: int in n:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
			if stick != Vector2.ZERO:
				# game.js clears the stick at a choice: the finger is pressed again.
				_touch(m, 0, Vector2(400.0, 400.0), true)
				_drag(m, 0, Vector2(400.0, 400.0) + stick, stick)
		var h: FightHero = m.fight.heroes[0]
		out.append(h.x)
		out.append(h.y)
	m.free()
	return out


func test_the_stick_moves_the_hero_as_the_keys_do() -> void:
	var right_keys: Array[float] = _walk(81, Vector2(1.0, 0.0), Vector2.ZERO, 90)
	var right_stick: Array[float] = _walk(81, Vector2.ZERO, Vector2(30.0, 0.0), 90)
	ok(right_keys[right_keys.size() - 2] > right_keys[0] + 20.0, "the keys moved the hero right")
	var same: bool = right_keys.size() == right_stick.size()
	for i: int in right_keys.size():
		same = same and right_keys[i] == right_stick[i]
	ok(same, "a finger dragged right moves the hero exactly as D does, every frame")
	var up_keys: Array[float] = _walk(82, Vector2(0.0, -1.0), Vector2.ZERO, 60)
	var up_stick: Array[float] = _walk(82, Vector2.ZERO, Vector2(0.0, -44.0), 60)
	same = up_keys.size() == up_stick.size()
	for i: int in up_keys.size():
		same = same and up_keys[i] == up_stick[i]
	ok(same, "a finger dragged up moves the hero exactly as W does")
	var diag_keys: Array[float] = _walk(83, Vector2(1.0, 1.0), Vector2.ZERO, 60)
	var diag_stick: Array[float] = _walk(83, Vector2.ZERO, Vector2(25.0, 25.0), 60)
	var far: float = 0.0
	for i: int in diag_keys.size():
		far = maxf(far, absf(diag_keys[i] - diag_stick[i]))
	ok(far < 0.001, "a finger dragged down and right moves the hero as S and D do (to %f)" % far)


func test_the_dead_zone_holds() -> void:
	var still: Array[float] = _walk(84, Vector2.ZERO, Vector2.ZERO, 40)
	var small: Array[float] = _walk(84, Vector2.ZERO, Vector2(5.0, 0.0), 40)
	var same: bool = still.size() == small.size()
	for i: int in still.size():
		same = same and still[i] == small[i]
	ok(same, "a finger moved 5 (inside the dead zone of 6) does not move the hero")
	var t: TouchInput = TouchInput.new()
	t.stick_press(0, Vector2(100.0, 100.0))
	t.stick_drag(0, Vector2(104.0, 104.0))
	eq(t.move(Vector2(-1.0, 0.0)), Vector2(-1.0, 0.0), "inside the dead zone the keys count")
	t.stick_drag(0, Vector2(110.0, 100.0))
	eq(t.move(Vector2(-1.0, 0.0)), Vector2(10.0, 0.0), "outside it the stick wins over the keys")
	ok(not t.stick_press(1, Vector2(500.0, 500.0)), "a second finger does not take the stick")
	t.stick_release(1)
	ok(t.stick_on, "nor does its release end it")
	t.stick_drag(0, Vector2(200.0, 100.0))
	eq(t.knob(), Vector2(100.0 + TouchInput.STICK_TRAVEL, 100.0), "the knob stays within its travel of 44")
	t.stick_release(0)
	ok(not t.stick_on, "the stick ends when its finger lets go")
	eq(t.move(Vector2(0.0, 1.0)), Vector2(0.0, 1.0), "then the keys count again")


func test_the_touch_buttons_dash_and_pause() -> void:
	var m: GameMain = _main()
	ok(not m.hud.pad.visible, "no touch buttons before a finger touches (the desktop is unchanged)")
	m.start_fight(0, 0, 0, 85)
	for i: int in 30:
		m.frame(FRAME_US)
	var w: Vector2 = m.hud.pad_size()
	ok(_touch(m, 0, Vector2(640.0, 360.0), true), "a finger on the fight is used (the stick)")
	ok(m.touch.used and m.hud.pad.visible and m.hud.touch_on and m.menu.touch_on, "a touch turns touch on")
	ok(m.touch.stick_on, "and holds the stick")
	var h: FightHero = m.fight.heroes[0]
	var before: int = h.charges
	ok(before > 0, "Wind Step is ready")
	eq(m.hud.touch_hit(_dash_at(w)), "dash", "the Wind Step button is where it is drawn")
	ok(_touch(m, 1, _dash_at(w), true), "a second finger presses Wind Step while the first holds the stick")
	m.frame(FRAME_US)
	ok(h.charges < before, "Wind Step was taken (%d to %d charges)" % [before, h.charges])
	ok(m.touch.stick_on, "the stick is still held")
	_touch(m, 1, _dash_at(w), false)
	_touch(m, 0, Vector2(640.0, 360.0), false)
	ok(not m.touch.stick_on, "the stick ends with its finger")
	var r: Rect2 = FightHud.TouchPad.pause_rect(w)
	ok(_touch(m, 0, r.get_center(), true), "the pause button takes the tap")
	eq(m.state, GameMain.State.PAUSED, "and pauses")
	ok(not m.touch.stick_on, "no stick from the pause button")
	_touch(m, 0, r.get_center(), false)
	ok(not FightHud.panel_text(m.hud.pause_panel).contains("WASD"), "the pause does not list the keys with touch")
	var pt: String = FightHud.panel_text(m.hud.pause_panel)
	ok(pt.contains("Resume") and not pt.contains("(Esc)") and not pt.contains("(R)") and not pt.contains("(M)"), "the buttons drop their keys")
	m.resume()
	eq(m.state, GameMain.State.RUNNING, "resumed")
	# A real mouse click turns touch off again: the desktop look comes back.
	var click: InputEventMouseButton = InputEventMouseButton.new()
	click.device = 0
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	ok(not m.touch_event(click), "a mouse click goes on to the GUI")
	ok(not m.touch.used and not m.hud.pad.visible and not m.hud.touch_on, "a mouse click turns touch off")
	m.free()


static func _dash_at(w: Vector2) -> Vector2:
	return FightHud.TouchPad.dash_at(w)


func test_cards_by_tap_and_the_grace() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 86)
	m.set_touch(true)
	var guard: int = 0
	while m.state != GameMain.State.CHOOSING and guard < 3000:
		m.frame(FRAME_US)
		guard += 1
	eq(m.state, GameMain.State.CHOOSING, "a hand opens")
	eq(m.hud.cards_hint.text, "Tap a card", "the hint says tap")
	ok(not m.hud.reroll_button.text.contains("(R)") and m.hud.reroll_button.text.begins_with("Reroll"), "Reroll without its key: " + m.hud.reroll_button.text)
	ok(not m.hud.banish_button.text.contains("(B)"), "Banish without its key: " + m.hud.banish_button.text)
	var tap: InputEventMouseButton = InputEventMouseButton.new()
	tap.device = InputEvent.DEVICE_ID_EMULATION
	tap.button_index = MOUSE_BUTTON_LEFT
	tap.pressed = true
	m.opened_ms = Time.get_ticks_msec()
	ok(m.touch_event(tap), "a tap just after the hand opened is held back (hud.js hudGrace)")
	m.opened_ms = Time.get_ticks_msec() - TouchInput.GRACE_CHOICES_MS - 1
	ok(not m.touch_event(tap), "after 350 ms a tap reaches the cards")
	m.opened_ms = Time.get_ticks_msec()
	var click: InputEventMouseButton = InputEventMouseButton.new()
	click.device = 0
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	ok(not m.touch_event(click), "a mouse click never waits")
	ok(not m.hud.touch_on, "and turns touch off")
	ok(m.hud.reroll_button.text.contains("(R)") and m.hud.banish_button.text.contains("(B)"), "the keys are back on the buttons")
	ok(m.hud.cards_hint.text.begins_with("Press 1-"), "and in the hint")
	m.set_touch(true)
	var hand: String = str(m.fight.heroes[0].hand)
	m.hud.card_buttons[0].pressed.emit()
	ok(m.state != GameMain.State.CHOOSING or str(m.fight.heroes[0].hand) != hand, "a tapped card is picked")
	m.free()


## hud.js hudOpen: every deal, reroll and banish redraw restarts the grace, so a quick second tap on Reroll does not
## spend a second reroll and a tap in banish mode cannot take the card just dealt in.
func test_the_grace_restarts_on_every_redraw() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 86)
	m.set_touch(true)
	var guard: int = 0
	while m.state != GameMain.State.CHOOSING and guard < 3000:
		m.frame(FRAME_US)
		guard += 1
	eq(m.state, GameMain.State.CHOOSING, "a hand opens")
	var h: FightHero = m.fight.heroes[0]
	h.rerolls = 2
	h.banishes = 1
	var tap: InputEventMouseButton = InputEventMouseButton.new()
	tap.device = InputEvent.DEVICE_ID_EMULATION
	tap.button_index = MOUSE_BUTTON_LEFT
	tap.pressed = true
	m.opened_ms = Time.get_ticks_msec() - TouchInput.GRACE_CHOICES_MS - 1
	ok(not m.touch_event(tap), "long after the deal a tap reaches the buttons")
	m.reroll()
	eq(h.rerolls, 1, "Reroll spent one")
	ok(m.in_grace() and m.touch_event(tap), "the rerolled hand restarts the grace: a quick second tap on Reroll is held back")
	m.opened_ms = Time.get_ticks_msec() - TouchInput.GRACE_CHOICES_MS - 1
	m.toggle_banish()
	ok(m.banishing, "banish mode on")
	ok(m.in_grace() and m.touch_event(tap), "the banish redraw restarts it too")
	m.opened_ms = Time.get_ticks_msec() - TouchInput.GRACE_CHOICES_MS - 1
	m.choose(0)
	eq(h.banishes, 0, "a card banished")
	ok(m.in_grace() and m.touch_event(tap), "and the hand drawn after it: a second tap cannot take the card dealt in")
	m.free()


func test_a_finger_scrolls_a_list() -> void:
	# Outside the tree (the test runs before it starts) the list's size is set by hand: 2000 tall, 200 shown.
	var sc: ScrollContainer = ScrollContainer.new()
	var bar: VScrollBar = sc.get_v_scroll_bar()
	bar.max_value = 2000.0
	bar.page = 200.0
	var t: TouchInput = TouchInput.new()
	t.scroll_press(sc)
	ok(not t.scroll_drag(Vector2(0.0, -6.0)), "a finger moved 6 does not scroll yet (a tap may still press a button)")
	ok(not t.scroll_drag(Vector2(4.0, 0.0)), "nor does a sideways move")
	var mm: InputEventMouseMotion = InputEventMouseMotion.new()
	mm.relative = Vector2(0.0, -5.0)
	mm.position = Vector2(50.0, 60.0)
	t.steer_emulated(mm)
	eq(mm.relative, Vector2.ZERO, "the finger's mouse does not drag the list a second time (Godot's own drag)")
	eq(mm.position, Vector2(50.0, 60.0), "but still points at the button under it until the list scrolls")
	ok(t.scroll_drag(Vector2(0.0, -6.0)), "moved 12 up (more than sideways): the list scrolls")
	eq(sc.scroll_vertical, 12, "by the whole move so far")
	ok(t.scroll_drag(Vector2(0.0, -100.0)), "and follows the finger")
	eq(sc.scroll_vertical, 112, "dragged up 112, the list went down 112")
	t.steer_emulated(mm)
	eq(mm.position, TouchInput.AWAY, "the finger's mouse goes away, so the button under it is not pressed")
	t.scroll_drag(Vector2(0.0, 5000.0))
	eq(sc.scroll_vertical, 0, "no further than the top")
	t.scroll_drag(Vector2(0.0, -5000.0))
	eq(sc.scroll_vertical, 1800, "nor past the bottom")
	t.scroll_release()
	ok(t.scroll == null, "let go")
	var mm2: InputEventMouseMotion = InputEventMouseMotion.new()
	mm2.relative = Vector2(3.0, 4.0)
	t.steer_emulated(mm2)
	eq(mm2.relative, Vector2(3.0, 4.0), "with no list under the finger its mouse is left alone")
	sc.free()


func test_portrait_asks_to_turn_the_phone() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 87)
	m.set_touch(true)
	m.frame(FRAME_US)
	_touch(m, 0, Vector2(640.0, 360.0), true)
	m.set_portrait(true)
	ok(m.turn_hint != null and m.turn_hint.visible, "upright: the hint shows")
	eq(m.state, GameMain.State.PAUSED, "the run pauses under it")
	ok(not m.touch.stick_on, "and the stick lets go")
	ok(_touch(m, 1, Vector2(640.0, 360.0), true), "taps under the hint are used up")
	ok(m.handle_key(KEY_ESCAPE) and m.handle_key(KEY_P), "keys under the hint are used up (a tablet's keyboard)")
	eq(m.state, GameMain.State.PAUSED, "and Esc or P do not resume a run nobody can see")
	m.state = GameMain.State.RUNNING
	m.set_portrait(true)
	eq(m.state, GameMain.State.PAUSED, "a run that got going under the hint is paused again at the next frame")
	eq(GameFont.missing("Turn your phone sideways Sworn to the End is played with the screen held wide. 风"), "", "its text has a font")
	m.set_portrait(false)
	ok(not m.turn_hint.visible, "sideways again: the hint goes")
	eq(m.state, GameMain.State.PAUSED, "the run stays paused until resumed")
	ok(not m.menu.covered, "the hall is uncovered")
	m.show_menu()
	m.set_portrait(true)
	ok(m.menu.covered, "the hall knows it is covered")
	var page: String = m.menu.page
	ok(m.handle_key(KEY_ENTER) and m.handle_key(KEY_RIGHT), "keys in the hall are used up under the hint")
	eq(m.state, GameMain.State.MENU, "Enter starts no fight")
	eq(m.menu.page, page, "and no page turns")
	m.set_portrait(false)
	m.set_touch(false)
	m.set_portrait(false)
	m.free()


func test_the_chart_pinches() -> void:
	var m: GameMain = _main(SaveClean.new().fresh())
	var l: Lobby = m.menu
	l.open_page("tree")
	var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
	ok(st != null, "the chart has its window")
	ok(st.is_in_group("touch_drags"), "a finger on the chart pans it, not the page")
	var k0: float = st.view.scale.x
	var a: InputEventScreenTouch = InputEventScreenTouch.new()
	a.index = 0
	a.pressed = true
	a.position = Vector2(300.0, 300.0)
	st.handle_touch(a, a.position)
	var b: InputEventScreenTouch = InputEventScreenTouch.new()
	b.index = 1
	b.pressed = true
	b.position = Vector2(400.0, 300.0)
	st.handle_touch(b, b.position)
	eq(st.moved, 99.0, "a second finger makes it a pinch, never a tap")
	var d: InputEventScreenDrag = InputEventScreenDrag.new()
	d.index = 1
	d.position = Vector2(500.0, 300.0)
	st.handle_touch(d, d.position)
	ok(is_equal_approx(st.view.scale.x, k0 * 2.0), "the fingers twice as far apart: twice the zoom (%f to %f)" % [k0, st.view.scale.x])
	var d2: InputEventScreenDrag = InputEventScreenDrag.new()
	d2.index = 1
	d2.position = Vector2(450.0, 300.0)
	st.handle_touch(d2, d2.position)
	ok(is_equal_approx(st.view.scale.x, k0 * 1.5), "closer again: zooms out (%f)" % st.view.scale.x)
	var release: InputEventScreenTouch = InputEventScreenTouch.new()
	release.index = 1
	release.pressed = false
	st.handle_touch(release, Vector2.ZERO)
	var k1: float = st.view.scale.x
	var one: InputEventScreenDrag = InputEventScreenDrag.new()
	one.index = 0
	one.position = Vector2(250.0, 250.0)
	st.handle_touch(one, one.position)
	eq(st.view.scale.x, k1, "one finger left: no zoom (it pans through the mouse)")
	# Android gives a new finger the lowest free index: finger 0 lets go while finger 1 is down, and the next finger
	# arrives as 0 again. Finger 1 must stay in the pinch.
	var up0: InputEventScreenTouch = InputEventScreenTouch.new()
	up0.index = 0
	up0.pressed = false
	st.handle_touch(up0, Vector2.ZERO)
	ok(st._touches.is_empty(), "both fingers up: none held")
	var f1: InputEventScreenTouch = InputEventScreenTouch.new()
	f1.index = 1
	f1.pressed = true
	f1.position = Vector2(300.0, 300.0)
	st.handle_touch(f1, f1.position)
	var f2: InputEventScreenTouch = InputEventScreenTouch.new()
	f2.index = 2
	f2.pressed = true
	f2.position = Vector2(350.0, 300.0)
	st.handle_touch(f2, f2.position)
	var f2up: InputEventScreenTouch = InputEventScreenTouch.new()
	f2up.index = 2
	f2up.pressed = false
	st.handle_touch(f2up, Vector2.ZERO)
	var reused: InputEventScreenTouch = InputEventScreenTouch.new()
	reused.index = 0
	reused.pressed = true
	reused.position = Vector2(400.0, 300.0)
	st.handle_touch(reused, reused.position)
	eq(st._touches.size(), 2, "a new finger with index 0 joins the one still down (index 1)")
	ok(st._touches.has(1) and st._touches.has(0), "both by their own index")
	var k2: float = st.view.scale.x
	var spread: InputEventScreenDrag = InputEventScreenDrag.new()
	spread.index = 0
	spread.position = Vector2(425.0, 300.0)
	st.handle_touch(spread, spread.position)
	ok(is_equal_approx(st.view.scale.x, k2 * 1.25), "and they pinch (%f to %f)" % [k2, st.view.scale.x])
	# Under the "turn your phone sideways" screen the chart takes nothing.
	l.covered = true
	var k3: float = st.view.scale.x
	var under: InputEventScreenDrag = InputEventScreenDrag.new()
	under.index = 0
	under.position = Vector2(700.0, 300.0)
	st.handle_touch(under, under.position)
	eq(st.view.scale.x, k3, "covered: a pinch does not zoom")
	ok(st._touches.is_empty(), "and the fingers are let go")
	var wheel: InputEventMouseButton = InputEventMouseButton.new()
	wheel.button_index = MOUSE_BUTTON_WHEEL_UP
	wheel.pressed = true
	ok(not st.handle(wheel, Vector2(300.0, 300.0)), "nor does the wheel")
	eq(st.view.scale.x, k3, "the zoom is unchanged")
	l.covered = false
	m.free()


func test_the_hints_say_tap() -> void:
	var m: GameMain = _main(SaveClean.new().fresh())
	var court: String = FightHud.panel_text(m.menu)
	ok(court.contains("WASD") and court.contains("Enter the courtyard  (Enter)"), "the keys with no touch")
	m.set_touch(true)
	court = FightHud.panel_text(m.menu)
	ok(not court.contains("WASD") and court.contains("drag anywhere to move"), "the taps with touch")
	ok(court.contains("Enter the courtyard") and not court.contains("(Enter)"), "Begin drops its key")
	m.set_touch(false)
	ok(FightHud.panel_text(m.menu).contains("(Enter)"), "and gets it back")
	m.free()
