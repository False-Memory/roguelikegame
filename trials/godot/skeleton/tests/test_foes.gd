extends SliceTest
## Foes (step 2): kinds from data, spawning, chasing the nearest hero, pushing apart, the cap, contact damage,
## hero health and death, repeatable state.


func _quiet_fight(fight_seed: int, kinds: PackedInt32Array) -> Fight:
	# No opening bandits and no spawner: the test places every foe itself.
	var f: Fight = Fight.new(FightData.load_default(), fight_seed, kinds, false)
	f.spawning = false
	return f


func _idle(f: Fight, steps: int) -> void:
	var none: Array[HeroCommand] = []
	for s: int in steps:
		f.step(none)


## Largest overlap (world units) between any two foes, and the largest overlap as a share of their gap (r1 + r2).
func _worst_overlap(f: Fight) -> Vector2:
	var worst: float = 0.0
	var worst_share: float = 0.0
	for a: int in f.foe_count():
		for b: int in range(a + 1, f.foe_count()):
			var gap: float = f.foe_r[a] + f.foe_r[b]
			var dx: float = f.foe_x[a] - f.foe_x[b]
			var dy: float = f.foe_y[a] - f.foe_y[b]
			var over: float = gap - sqrt(dx * dx + dy * dy)
			if over > worst:
				worst = over
			if over / gap > worst_share:
				worst_share = over / gap
	return Vector2(worst, worst_share)


func test_kinds_come_from_data() -> void:
	var d: FightData = FightData.load_default()
	check(d.foes.size() == 3, "expected 3 foe kinds, got %d" % d.foes.size())
	# game.js runKinds
	var want: Dictionary[String, PackedFloat64Array] = {
		"bandit": PackedFloat64Array([13, 18, 74, 0.36, 10]),
		"scout": PackedFloat64Array([9, 14, 166, 0.32, 10]),
		"guard": PackedFloat64Array([45, 24, 53, 0.23, 16])}
	for id: String in want:
		var i: int = d.foe_index(id)
		check(i >= 0, "no foe kind " + id)
		if i < 0:
			continue
		var k: FoeDef = d.foes[i]
		var w: PackedFloat64Array = want[id]
		check(k.hp == w[0] and k.radius == w[1] and k.speed == w[2] and k.growth == w[3] and k.dmg == w[4],
			"%s numbers differ from game.js runKinds" % id)
		check(k.solid, id + " should be solid")
	check(d.foe_rules.foe_cap == 220, "foe cap is not 220")
	check(d.foe_rules.spawn_cap == 160, "ambient spawn cap is not 160")
	check_near(d.heroes[1].max_hp, 85.0, 0.0, "Mei Lan health (100 - 15)")
	check_near(d.heroes[2].max_hp, 130.0, 0.0, "Shen Wu health (100 + 30)")


func test_opening_and_spawning() -> void:
	var f: Fight = make_fight(4, PackedInt32Array([0]))
	check(f.foe_count() == 6, "game.js start() places 6 bandits, got %d" % f.foe_count())
	# The opening bandits stand inside the view (near: 0.75 of the way to the edge).
	for i: int in f.foe_count():
		check(absf(f.foe_x[i]) <= 1250.0 * 0.5 and absf(f.foe_y[i]) <= 703.0 * 0.5, "opening foe %d outside the view" % i)
	# First ambient spawn on the first step (spawnIn starts at 0), then about every 0.85 s early on.
	f.step([] as Array[HeroCommand])
	check(f.foe_count() == 7, "no ambient spawn on the first step")
	var newest: int = f.foe_count() - 1
	var ex: float = f.foe_x[newest]
	var ey: float = f.foe_y[newest]
	# A new foe appears just outside the view (edge + 45), not inside it.
	check(absf(ex) > 1250.0 * 0.5 or absf(ey) > 703.0 * 0.5, "ambient foe appeared inside the view")
	_idle(f, 59)
	check(f.foe_count() == 8, "expected 2 ambient spawns in the first second, got %d" % (f.foe_count() - 6))
	# Before 0:15 only bandits; scouts and guards later (runPickKind).
	var kinds_seen: Dictionary[int, bool] = {}
	for i: int in f.foe_count():
		kinds_seen[f.foe_kind[i]] = true
	check(kinds_seen.size() == 1 and kinds_seen.has(0), "only bandits should appear in the first second")
	var g: Fight = make_fight(4, PackedInt32Array([0]))
	g.hero_hp[0] = 1e9   # test only: an unkillable hero so the spawner keeps running
	var seen: Dictionary[int, bool] = {}
	for s: int in 60 * 70:
		g.step([] as Array[HeroCommand])
		for i: int in g.foe_count():
			seen[g.foe_kind[i]] = true
	check(seen.size() == 3, "all three kinds should have appeared by 1:10, saw %d" % seen.size())


func test_foes_chase_the_nearest_standing_hero() -> void:
	var f: Fight = _quiet_fight(1, PackedInt32Array([0, 1]))
	f.hero_x[0] = 0.0
	f.hero_y[0] = 0.0
	f.hero_x[1] = 1000.0
	f.hero_y[1] = 0.0
	f.add_foe(0, 300.0, 0.0)    # nearer hero 0
	f.add_foe(0, 700.0, 0.0)    # nearer hero 1
	_idle(f, 60)
	# Bandit speed 74 at time 0: one second moves it 74 units.
	check_near(f.foe_x[0], 300.0 - 74.0, 1e-6, "foe 0 should walk 74 units toward hero 0")
	check_near(f.foe_x[1], 700.0 + 74.0, 1e-6, "foe 1 should walk 74 units toward hero 1")
	# When hero 1 falls, foe 1 turns to hero 0.
	f.hero_hp[1] = 0.0
	var x1: float = f.foe_x[1]
	_idle(f, 60)
	check_near(f.foe_x[1], x1 - 74.0, 1e-6, "foe 1 should chase hero 0 once hero 1 has fallen")


func test_foes_do_not_overlap_after_settling() -> void:
	# 150 foes of all kinds dropped in a heap (heavily overlapping), with nobody to chase: pushing apart alone.
	var f: Fight = _quiet_fight(5, PackedInt32Array([0]))
	f.hero_hp[0] = 0.0
	for i: int in 150:
		f.add_foe(i % 3, 700.0 + f.rng.randf() * 120.0, f.rng.randf() * 120.0)
	var start: Vector2 = _worst_overlap(f)
	_idle(f, 300)
	var settled: Vector2 = _worst_overlap(f)
	print("     heap of 150: worst overlap %.1f -> %.2f units after 5 s" % [start.x, settled.x])
	check(start.x > 30.0, "the heap should start heavily overlapped")
	check(settled.x < 1.0, "foes still overlap by %.2f units after settling" % settled.x)
	# Crowding a walking hero (who cannot die here): foes keep pressing in from behind, so they never fully settle
	# and some overlap stays. Measured 17 Dec 2026: worst 53% of a gap (grid) and 64% (plain scan, game.js
	# runSeparateAll) over 20 s; around a STANDING hero 60-90% with both methods. That is the JS push rule itself
	# (one 0.3 push per pair per step), see AGENTS.md. The limit below guards against the grid getting worse.
	var g: Fight = _quiet_fight(6, PackedInt32Array([0]))
	g.hero_hp[0] = 1e9
	for i: int in 150:
		g.add_foe(i % 3, 400.0 + g.rng.randf() * 200.0, -100.0 + g.rng.randf() * 200.0)
	var worst: float = 0.0
	for s: int in 600:
		var a: float = float(s) * 0.01
		g.step([HeroCommand.from_vector(Vector2(cos(a), sin(a)))] as Array[HeroCommand])
		if s % 120 == 119:
			worst = maxf(worst, _worst_overlap(g).y)
	print("     crowd of 150 on a walking hero: worst overlap %.0f%% of the gap" % (worst * 100.0))
	check(worst < 0.75, "crowding foes overlap by %.0f%% of their gap" % (worst * 100.0))


func test_cap_holds() -> void:
	var f: Fight = _quiet_fight(8, PackedInt32Array([0]))
	f.hero_hp[0] = 1e9
	for i: int in 300:
		f.spawn_foe(i % 3, 0, float(i) * 0.37)
	check(f.foe_count() == 220, "cap: expected 220 foes, got %d" % f.foe_count())
	check(f.culled == 80, "expected 80 culled to make room, got %d" % f.culled)
	# A long fight with the spawner on and a walking, unkillable hero: never above 220, and the ambient
	# spawner stops at 160 (runSpawnCap) so it alone never reaches the hard cap.
	var g: Fight = make_fight(9, PackedInt32Array([0, 2]))
	g.hero_hp[0] = 1e9
	g.hero_hp[1] = 1e9
	var most: int = 0
	for s: int in 60 * 150:
		var a: float = float(s) * 0.004
		g.step([HeroCommand.from_vector(Vector2(cos(a), sin(a))), HeroCommand.idle()] as Array[HeroCommand])
		most = maxi(most, g.foe_count())
	print("     150 s, two heroes: most foes alive %d, vanished %d" % [most, g.vanished])
	check(most <= 220, "more than 220 foes alive (%d)" % most)
	check(most >= 150, "the spawner should fill up toward 160 by 2:30 (most %d)" % most)


func test_standing_hero_dies_in_expected_time() -> void:
	# One bandit touching a standing Lin Yue (100 hp). Spawned at time 0 its contact damage is 10 x runRamp 0.5 = 5.
	# After each hit the hero is safe for 0.62 s (hurt()): the next hit lands 38 steps later (37.2 rounded up).
	# 100 / 5 = 20 hits: first on step 1, last on step 1 + 19 x 38 = 723 (12.05 s).
	var f: Fight = _quiet_fight(2, PackedInt32Array([0]))
	f.add_foe(0, 20.0, 0.0)
	var none: Array[HeroCommand] = []
	f.step(none)
	check_near(f.hero_hp[0], 95.0, 0.0, "first hit should take 5")
	while f.heroes_alive() > 0 and f.step_no < 5000:
		f.step(none)
	check(f.hero_fell_step[0] == 723, "Lin Yue should fall on step 723, fell on %d" % f.hero_fell_step[0])
	# Shen Wu has 130 hp: 26 hits, step 1 + 25 x 38 = 951.
	var g: Fight = _quiet_fight(2, PackedInt32Array([2]))
	g.add_foe(0, 20.0, 0.0)
	while g.heroes_alive() > 0 and g.step_no < 5000:
		g.step(none)
	check(g.hero_fell_step[0] == 951, "Shen Wu should fall on step 951, fell on %d" % g.hero_fell_step[0])
	# A fallen hero takes no more damage and no longer moves.
	var x0: float = g.hero_x[0]
	g.step([HeroCommand.from_vector(Vector2.RIGHT)] as Array[HeroCommand])
	check(g.hero_hp[0] == 0.0 and g.hero_x[0] == x0, "a fallen hero moved or changed health")
	# The full game rule (opening bandits + spawner), standing still: falls in a repeatable time.
	var times: PackedInt32Array = PackedInt32Array()
	for rep: int in 2:
		var h: Fight = make_fight(11, PackedInt32Array([0]))
		while h.heroes_alive() > 0 and h.step_no < 60 * 120:
			h.step(none)
		times.append(h.hero_fell_step[0])
	print("     standing Lin Yue with the real spawner falls at %.2f s (seed 11)" % (float(times[0]) / 60.0))
	check(times[0] == times[1], "same seed, different time of death")
	check(times[0] > 60 * 5 and times[0] < 60 * 60, "standing hero fell at an odd time (step %d)" % times[0])


func test_state_hash_repeatable_with_foes() -> void:
	var hashes: PackedStringArray = PackedStringArray()
	for rep: int in 2:
		var f: Fight = make_fight(77, PackedInt32Array([0, 3]))
		for s: int in 60 * 60:
			var a: float = float(s) * 0.01
			f.step([HeroCommand.from_vector(Vector2(cos(a), sin(a))),
				HeroCommand.from_vector(Vector2(-sin(a), cos(a * 0.7)))] as Array[HeroCommand])
		check(f.foe_count() > 20, "expected a crowd after 60 s, got %d foes" % f.foe_count())
		hashes.append(f.state_hash())
	check(hashes[0] == hashes[1], "same seed + same commands gave different hashes with foes")
	var g: Fight = make_fight(78, PackedInt32Array([0, 3]))
	_idle(g, 600)
	var h: Fight = make_fight(77, PackedInt32Array([0, 3]))
	_idle(h, 600)
	check(g.state_hash() != h.state_hash(), "a different seed gave the same hash")
