extends PortTest
## Exercise the same pointer paths as the web build, with slots placed by hand outside the SceneTree.


func test_inspect_equipped_arts_pauses_and_shows_only_earned_levels() -> void:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.account = {}
	m.setup()
	m.scripted = true
	m.start_fight(0, 0, 0, 51)
	var ar: Armory = m.fight.heroes[0].armory
	ar.weapons["sword"] = 5
	ar.passives["seal"] = 1
	ar.inscriptions["flame"] = 2
	ar.awake["sword"] = true
	ar.fused["tribulation"] = true
	m.fight.damage_by = {"sword": 750.0, "flame": 250.0}
	m.fight.damage_total = 1000.0
	m.fight.hits_by = {"sword": 8, "flame": 5}
	m.fight.record_support("frost", "Freezes", 3.0)
	var bar: BuildBar = m.hud.build_bar
	bar.refresh(m.fight)
	var slot: Control = bar.equipped["flame"]
	slot.position = Vector2(300.0, 300.0)
	slot.size = Vector2(40.0, 51.0)
	var click: InputEventMouseButton = InputEventMouseButton.new()
	click.button_index = MOUSE_BUTTON_LEFT
	click.pressed = true
	click.position = slot.get_global_rect().get_center()
	ok(m.touch_event(click), "a real click on an inscription was consumed")
	var panel: BuildReadout = m.hud.readout
	ok(m.state == GameMain.State.PAUSED and panel.visible and not m.hud.pause_panel.visible, "only the build is open")
	var before: float = m.fight.time()
	m.frame(100000)
	eq(m.fight.time(), before, "a frame while inspecting does not advance the fight")
	var text: String = FightHud.panel_text(panel.list)
	eq(panel.selected_id, "flame", "the tapped art is selected")
	eq(panel.buttons.keys(), ["sword", "tribulation", "seal", "flame", "totals"], "HUD order, then run totals")
	ok(text.contains("Flame Scripture") and not text.contains("Jade Sword"), "one detail card")
	ok(text.contains("This run") and text.contains("250 damage") and text.contains("Hits  5"), "selected art actuals")
	ok(text.contains("Hits burn for 30%") and text.contains("burn for 45%") and not text.contains("burn for 60%"), "only earned levels")
	(panel.buttons["seal"] as Button).pressed.emit()
	ok(FightHud.panel_text(panel.list).contains("Spirit Seal"), "passive selected")
	(panel.buttons["sword"] as Button).pressed.emit()
	text = FightHud.panel_text(panel.list)
	ok(text.contains("Jade Sword") and text.contains("Heavenfall") and text.contains("five golden blades"), "awakened weapon")
	(panel.buttons["tribulation"] as Button).pressed.emit()
	text = FightHud.panel_text(panel.list)
	ok(text.contains("Tribulation Bell") and text.contains("chaining lightning"), "a fused union's effect")
	(panel.buttons["totals"] as Button).pressed.emit()
	text = FightHud.panel_text(panel.list)
	ok(text.contains("Jade Sword") and text.contains("Flame Scripture") and text.contains("750") and text.contains("250"), "actual totals for each source")
	ok(text.contains("Support") and text.contains("Current effects"), "passive bonus shown separately")
	ok(text.contains("Freezes  3") and not text.contains("Freezes  3.0"), "whole support counts, including previous sources")
	eq(m.fight.time(), before, "switching tabs keeps the simulation paused")
	m.handle_key(KEY_R)
	ok(m.state == GameMain.State.PAUSED, "no hidden restart shortcut")
	m.handle_key(KEY_ESCAPE)
	ok(m.state == GameMain.State.RUNNING and not panel.visible, "Escape resumes")
	var tap: InputEventScreenTouch = InputEventScreenTouch.new()
	tap.position = click.position
	tap.pressed = true
	m.touch.stick_press(2, Vector2(100.0, 100.0))
	ok(m.touch_event(tap) and not panel.visible, "a finger put down on an art does not pause")
	tap.pressed = false
	m.touch_event(tap)
	ok(panel.visible and not m.touch.stick_on, "letting go at once opens the list and cancels the stick")
	eq(panel.selected_id, "flame", "reopening follows the new HUD tap")
	panel.resume_button.pressed.emit()
	ok(m.state == GameMain.State.RUNNING and not panel.visible, "the Resume button returns to the fight")
	click.position = Vector2(1000.0, 100.0)
	ok(not m.touch_event(click) and m.state == GameMain.State.RUNNING, "outside the equipment a click does nothing")
	# A thumb that steers from the build bar: it moves the hero and never opens the build, even when it comes back.
	var at: Vector2 = tap.position
	tap.pressed = true
	m.touch_event(tap)
	ok(m.touch.stick_on, "a finger on an art holds the stick")
	var drag: InputEventScreenDrag = InputEventScreenDrag.new()
	drag.position = at + Vector2(40.0, 0.0)
	ok(m.touch_event(drag), "the drag was consumed")
	eq(m.touch.move(Vector2.ZERO), Vector2(40.0, 0.0), "the drag steers")
	drag.position = at
	m.touch_event(drag)
	tap.pressed = false
	m.touch_event(tap)
	ok(m.state == GameMain.State.RUNNING and not panel.visible and not m.touch.stick_on, "a drag from an art only steers")
	tap.pressed = true
	m.touch_event(tap)
	m.touch.tap_ms -= TouchInput.TAP_MS + 1
	tap.pressed = false
	m.touch_event(tap)
	ok(m.state == GameMain.State.RUNNING and not panel.visible, "a finger that rests on an art does not open the build")
	tap.pressed = true
	m.touch_event(tap)
	tap.pressed = false
	tap.canceled = true
	m.touch_event(tap)
	ok(m.state == GameMain.State.RUNNING, "a touch the system took away is not a tap")
	m.free()
