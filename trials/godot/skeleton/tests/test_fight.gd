extends SliceTest
## The fight core: fixed step, seeded randomness, command input, a list of heroes.


func _walk(f: Fight, steps: int, per_hero: Array[Vector2]) -> void:
	for s: int in steps:
		var cmds: Array[HeroCommand] = []
		for v: Vector2 in per_hero:
			# A little variety so the hash test covers turning, stopping and diagonals.
			var turn: Vector2 = v.rotated(float(s) * 0.05) if s % 7 != 3 else Vector2.ZERO
			cmds.append(HeroCommand.from_vector(turn))
		f.step(cmds)


func test_same_seed_and_commands_give_same_hash() -> void:
	var dirs: Array[Vector2] = [Vector2(1, 0), Vector2(0, -1)]
	var a: Fight = make_fight(12345, PackedInt32Array([0, 1]))
	var b: Fight = make_fight(12345, PackedInt32Array([0, 1]))
	check(a.state_hash() == b.state_hash(), "fresh fights with the same seed differ")
	_walk(a, 600, dirs)
	_walk(b, 600, dirs)
	check(a.step_no == 600, "step counter is %d, expected 600" % a.step_no)
	check(a.state_hash() == b.state_hash(), "same seed + same commands gave different hashes")
	var c: Fight = make_fight(54321, PackedInt32Array([0, 1]))
	_walk(c, 600, dirs)
	check(c.state_hash() != a.state_hash(), "a different seed gave the same hash (seed not in the state?)")
	var d: Fight = make_fight(12345, PackedInt32Array([0, 1]))
	_walk(d, 600, [Vector2(1, 0), Vector2(0, 1)] as Array[Vector2])
	check(d.state_hash() != a.state_hash(), "different commands gave the same hash")


func test_hero_covers_one_second_of_distance_in_60_steps() -> void:
	# game.js runPlayer: step = dt * p.speed; meta.js buildHero: speed = 195 * metaHeroBase[i].speed.
	var expected: Array[float] = [195.0, 195.0 * 1.12, 195.0, 195.0 * 1.08, 195.0, 195.0 * 1.05, 195.0 * 0.97]
	for kind: int in expected.size():
		var f: Fight = make_fight(7, PackedInt32Array([kind]))
		var x0: float = f.hero_x[0]
		for s: int in 60:
			f.step([HeroCommand.from_vector(Vector2.RIGHT)] as Array[HeroCommand])
		check_near(f.hero_x[0] - x0, expected[kind], 1e-6, "hero %d moved the wrong distance right" % kind)
		check_near(f.fight_time(), 1.0, 1e-9, "60 steps are not one second")
	# Diagonal: full speed along the diagonal (normalised), as with two keys held in the JS game.
	var g: Fight = make_fight(7, PackedInt32Array([0]))
	for s: int in 60:
		g.step([HeroCommand.from_vector(Vector2(1, 1))] as Array[HeroCommand])
	# (Not Vector2(...).length(): Vector2 holds 32-bit floats, the fight's arrays hold 64-bit ones.)
	check_near(sqrt(g.hero_x[0] * g.hero_x[0] + g.hero_y[0] * g.hero_y[0]), 195.0, 1e-6, "diagonal distance")
	check_near(g.hero_x[0], g.hero_y[0], 1e-9, "diagonal is not 45 degrees")
	# A half-tilted stick still moves at full speed (JS: any stick past the dead zone is normalised).
	var h: Fight = make_fight(7, PackedInt32Array([0]))
	for s: int in 60:
		h.step([HeroCommand.from_vector(Vector2(0, 0.4))] as Array[HeroCommand])
	check_near(h.hero_y[0], 195.0, 1e-6, "half stick down")


func test_no_command_means_standing_still_and_keeping_facing() -> void:
	var f: Fight = make_fight(3, PackedInt32Array([0]))
	f.step([HeroCommand.from_vector(Vector2.UP)] as Array[HeroCommand])
	var y1: float = f.hero_y[0]
	check(f.hero_moving[0] == 1, "moving flag not set")
	var empty: Array[HeroCommand] = []
	for s: int in 30:
		f.step(empty)
	check_near(f.hero_y[0], y1, 0.0, "hero drifted without a command")
	check(f.hero_moving[0] == 0, "moving flag stuck")
	check_near(f.hero_dy[0], -1.0, 1e-9, "facing lost when stopping")


func test_two_heroes_move_independently() -> void:
	var f: Fight = make_fight(99, PackedInt32Array([0, 1]))
	check(f.hero_count() == 2, "expected 2 heroes")
	var ax: float = f.hero_x[0]
	var ay: float = f.hero_y[0]
	var bx: float = f.hero_x[1]
	var by: float = f.hero_y[1]
	check(Vector2(ax, ay).distance_to(Vector2(bx, by)) > 1.0, "heroes start on the same spot")
	# Hero 0 walks right, hero 1 stands still.
	for s: int in 60:
		f.step([HeroCommand.from_vector(Vector2.RIGHT), HeroCommand.idle()] as Array[HeroCommand])
	check_near(f.hero_x[0] - ax, 195.0, 1e-6, "hero 0 distance")
	check_near(f.hero_x[1], bx, 0.0, "hero 1 moved although idle")
	check_near(f.hero_y[1], by, 0.0, "hero 1 moved although idle")
	# Now hero 1 (Mei Lan, 12% faster) walks up while hero 0 stands still.
	var ax2: float = f.hero_x[0]
	for s: int in 60:
		f.step([HeroCommand.idle(), HeroCommand.from_vector(Vector2.UP)] as Array[HeroCommand])
	check_near(f.hero_x[0], ax2, 0.0, "hero 0 moved although idle")
	check_near(by - f.hero_y[1], 195.0 * 1.12, 1e-6, "hero 1 distance (Mei Lan speed)")
	# A fight of two gives hero 0 the same path as a fight of one (players do not disturb each other).
	var solo: Fight = make_fight(99, PackedInt32Array([0]))
	for s: int in 60:
		solo.step([HeroCommand.from_vector(Vector2.RIGHT)] as Array[HeroCommand])
	check_near(solo.hero_x[0], ax2, 1e-9, "hero 0 path depends on hero 1")


func test_command_quantisation() -> void:
	var c: HeroCommand = HeroCommand.from_vector(Vector2(3, 0))
	check(c.move_x == 127 and c.move_y == 0, "long vector not clamped to 127")
	var z: HeroCommand = HeroCommand.from_vector(Vector2(0.001, -0.001))
	check(not z.is_moving(), "tiny vector should round to no movement")


func test_scripted_check_fight_is_repeatable() -> void:
	# The same fight the game runs with --check / ?check=1; compare its printed hash between builds.
	var data: FightData = FightData.load_default()
	var t0: int = Time.get_ticks_usec()
	var h1: String = FightCheck.run(data)
	var usec: int = Time.get_ticks_usec() - t0
	var h2: String = FightCheck.run(data)
	check(h1 == h2, "scripted check fight is not repeatable")
	print("     check hash=%s steps=%d usec=%d" % [h1, FightCheck.STEPS, usec])
