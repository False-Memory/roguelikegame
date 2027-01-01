extends PortTest
## The developers' auto-dodge (AutoDodge through FightDriver): it is hit far less than a hero who stands still or walks
## in a circle, obeys the player while that is safe, changes nothing while off, and only developers have it.

const Dodge: GDScript = preload("res://tests/levels/support_dodge.gd")
const STEP_US: int = 16667


func _run(seed32: int, stage: int, secs: int, mode: int, walk: bool = false) -> Array[float]:
	return Dodge.call("run", seed32, stage, secs, mode, walk)


func test_it_is_hit_less() -> void:
	var off: Array[float] = _run(5, 4, 60, 0, true)
	var on: Array[float] = _run(5, 4, 60, 1)
	ok(off[0] >= 10.0 and on[0] < off[0] * 0.4, "hit %d times with auto-dodge, %d walking in a circle" % [int(on[0]), int(off[0])])


func test_paths_alone_change_nothing() -> void:
	var a: Array[float] = _run(7, 5, 40, 0, true)
	var b: Array[float] = _run(7, 5, 40, 2, true)
	for i: int in [0, 1, 3, 4]:
		eq(b[i], a[i], "the same fight with only the paths drawn (%d)" % i)


func test_obeys_and_stands() -> void:
	var f: Fight = Fight.new(3)
	f.clear_field(99.0, 99.0, 99.0)
	var d: AutoDodge = AutoDodge.new()
	d.steer(f, 0.0, 0.0)
	ok(d.move_x == 0.0 and d.move_y == 0.0 and not d.dash_now and not d.active, "nothing near: it stands")
	d.steer(f, 0.0, -1.0)
	ok(d.move_x == 0.0 and d.move_y == -1.0 and not d.active, "nothing near: the player's way")
	# A shot straight at the hero: it steps aside, and a hero with no time left presses Wind Step.
	var h: FightHero = f.mine()
	f.shoot(h.x - 200.0, h.y, 0.0, 310.0, 5.0, "arrow")
	d.steer(f, 0.0, 0.0)
	ok(d.active and absf(d.move_y) > 0.5 and not d.dash_now, "a shot: it steps aside (%.2f, %.2f)" % [d.move_x, d.move_y])
	f.attacks.clear()
	d.reset()
	f.shoot(h.x - 20.0, h.y, 0.0, 310.0, 5.0, "arrow")
	h.charges = 1
	h.inv = 0.0
	d.steer(f, 0.0, 0.0)
	ok(d.dash_now, "a shot already on it: Wind Step")
	ok(f.dash_toward(0, d.dash_x, d.dash_y) and h.dash > 0.0 and h.dx == d.dash_x, "along the way it chose")


func test_settings_and_who_has_it() -> void:
	var s: GameSettings = GameSettings.new()
	s.read_prefs(s.read(GameSettings.PREFS_KEY))
	ok(not s.auto_dodge and not s.dodge_paths, "off until turned on")
	s.set_auto_boon("stone")
	s.set_auto_dodge(true)
	eq(s.read(GameSettings.PREFS_KEY), '{"autoBoon":"stone","devAutoDodge":true}', "kept beside the others")
	s.load_all()
	ok(s.auto_dodge and not s.dodge_paths, "read back")
	var m: GameMain = GameMain.new()
	m.setup()
	ok(m.dodge_allowed(), "a developer's own build has it")
	m.cloud = CloudSync.new(m, CloudLink.new())
	m.cloud.number = 11.0
	ok(not m.dodge_allowed(), "player 11 has not")
	m.settings.set_auto_dodge(true)
	m.scripted = true
	m.start_fight(0, 0, 0, 9)
	m.frame(STEP_US)
	ok(m.driver.dodge == null and not m.hud.dodge_chip.visible, "even when the setting is on")
	m.hud.show_settings()
	ok(m.hud.pause_settings.find_child("AutoDodge", true, false) == null, "and sees no row for it")
	m.cloud.number = 3.0
	m.frame(STEP_US)
	ok(m.driver.dodge != null and m.driver.dodge_on and m.hud.dodge_chip.visible, "player 3 has it")
	m.hud.show_settings()
	ok(m.hud.pause_settings.find_child("AutoDodge", true, false) != null, "with its row in the pause")
	m.hud.dodge_chip.pressed.emit()
	m.frame(STEP_US)
	ok(not m.settings.auto_dodge and m.driver.dodge == null and not m.hud.dodge_chip.visible, "the chip turns it off")
	m.cloud = null
	m.free()
