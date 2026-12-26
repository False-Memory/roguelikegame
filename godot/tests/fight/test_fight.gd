extends PortTest
## The first fight slice (godot/fight/): data, the status list, the stat sheet, spawning at the fixed view's edge,
## chasing, touch damage, the cap, the director, the master, and that a seed gives the same fight every time.


func _sha(f: Fight) -> String:
	var nums: PackedFloat64Array = PackedFloat64Array()
	for h: FightHero in f.heroes:
		nums.append_array([h.x, h.y, h.hp, h.inv])
	for e: Foe in f.foes:
		nums.append_array([e.x, e.y, e.hp, e.speed, e.dmg, float(e.id)])
	var ctx: HashingContext = HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(nums.to_byte_array())
	return ctx.finish().hex_encode()


## Runs secs of fight with the hero walking a slow circle (the same inputs every time).
func _run(f: Fight, secs: float) -> void:
	var n: int = int(secs * 60.0)
	for i: int in n:
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()


## Sends the opening bandits away, for tests that need an empty field.
func _clear(f: Fight) -> void:
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()


func _sturdy() -> Array:
	return [["max", "=", 1000000000.0]]


func test_data_loads() -> void:
	var d: FightData = FightData.shared()
	eq(d.errors.size(), 0, "no errors reading data/fight: " + ", ".join(d.errors))
	eq(d.kinds.size(), 9, "nine foe kinds")
	eq(d.stages.size(), 6, "six stages")
	eq(d.rule("view_w"), 1280.0, "view width")
	eq(d.rule("view_h"), 720.0, "view height")
	eq(d.kind("guard").jade, true, "guards pay Jade")
	eq(d.kind("master").boss, true, "the master is a boss")
	eq(d.stages[5].archer_after, 30.0, "archers come early on stage 6")


func test_status_list() -> void:
	var s: StatusList = StatusList.new()
	s.afflict("slow", 2.0)
	s.afflict("slow", 1.0)
	eq(s.secs("slow"), 2.0, "the longer time stays")
	s.afflict("burn", 1.0, 5.0)
	s.afflict("burn", 0.5, 3.0)
	eq(s.power("burn"), 5.0, "the stronger power stays")
	s.tick(0.5)
	eq(s.secs("slow"), 1.5, "counted down")
	ok(s.has("burn"), "burn left 0.5")
	s.tick(0.5)
	ok(not s.has("burn"), "burn ended")
	eq(s.power("burn"), 0.0, "an ended status has no power")
	var m: StatusList = StatusList.new(FightData.shared().status_on_master)
	m.afflict("stun", 3.0)
	ok(not m.has("stun"), "a master ignores stun")
	m.afflict("slow", 2.0)
	m.tick(0.5)
	eq(m.secs("slow"), 1.0, "a master shakes off slow twice as fast")
	m.afflict("burn", 2.0, 1.0)
	m.tick(0.5)
	eq(m.secs("burn"), 1.5, "other statuses run normally on a master")


func test_stat_sheet() -> void:
	var s: StatSheet = StatSheet.new({"speed": 195.0, "max": 100.0})
	s.apply([["speed", "*", 1.5], ["max", "+", 20], ["crit", "+", 0.25], ["max", "min", 110.0], ["hp", "copy", "max"],
		["flags", "flag", "ghost"]], "test:one")
	eq(s.get_stat("speed"), 292.5, "times")
	eq(s.get_stat("max"), 110.0, "plus then min")
	eq(s.get_stat("crit"), 0.25, "plus on a missing stat starts from 0")
	eq(s.get_stat("hp"), 110.0, "copy")
	ok(s.has_flag("ghost"), "flag")
	var tr: Array[Dictionary] = s.trace("max")
	eq(tr.size(), 2, "two changes to max recorded")
	eq(tr[0]["source"], "test:one", "with their source")
	eq(tr[1]["op"], "min", "in order")


func test_spawn_at_the_fixed_view_edge() -> void:
	var f: Fight = Fight.new(1)
	_unarmed(f)
	var e: Foe = f.spawn("bandit", false, 0.0)
	eq(e.x, 685.0, "angle 0: half the view width plus the margin")
	eq(e.y, 0.0, "angle 0: on the line")
	var n: Foe = f.spawn("bandit", false, 0.0, true)
	eq(n.x, 480.0, "near: three quarters of the way to the edge")
	for i: int in 200:
		var r: Foe = f.spawn()
		ok(absf(r.x) > 640.0 or absf(r.y) > 360.0, "outside the view (%s, %s)" % [r.x, r.y])
		ok(absf(r.x) <= 685.0 and absf(r.y) <= 405.0, "within the margin of it (%s, %s)" % [r.x, r.y])


func test_same_seed_same_fight() -> void:
	var a: Fight = Fight.new(7, 0, 0, _sturdy())
	_unarmed(a)
	var b: Fight = Fight.new(7, 0, 0, _sturdy())
	_unarmed(b)
	var c: Fight = Fight.new(8, 0, 0, _sturdy())
	_unarmed(c)
	_run(a, 75.0)
	_run(b, 75.0)
	_run(c, 75.0)
	ok(a.foes.size() > 50, "a crowd after 75 s (%d foes)" % a.foes.size())
	eq(_sha(a), _sha(b), "same seed, same inputs: the same fight")
	ok(_sha(a) != _sha(c), "another seed: another fight")
	eq(a.spawned, b.spawned, "same number spawned")


func test_chase_and_touch() -> void:
	var f: Fight = Fight.new(3)
	_unarmed(f)
	var e: Foe = f.spawn("bandit", false, NAN, false, 60.0, 0.0)
	eq(e.dmg, 5.0, "touch damage is halved at 0:00")
	var start: float = e.x
	f.step()
	ok(e.x < start, "the foe walks toward the hero")
	eq(e.x, start - 74.0 * (1.0 / 60.0), "at its speed")
	var hurt_at: int = -1
	for i: int in 120:
		f.step()
		if f.heroes[0].hp < 100.0:
			hurt_at = f.steps
			break
	ok(hurt_at > 0, "the hero was hurt")
	eq(f.heroes[0].hp, 95.0, "by 5")
	for i: int in 30:
		f.step()
	eq(f.heroes[0].hp, 95.0, "and not again for 0.62 s")
	for i: int in 10:
		f.step()
	eq(f.heroes[0].hp, 90.0, "then again")


func test_stun_and_slow() -> void:
	var f: Fight = Fight.new(3)
	_unarmed(f)
	var e: Foe = f.spawn("bandit", false, NAN, false, 10.0, 0.0)
	e.statuses.afflict("stun", 1.0)
	for i: int in 30:
		f.step()
	eq(e.x, 10.0, "a stunned foe stands still")
	eq(f.heroes[0].hp, 100.0, "and does not hurt by touch")
	var s: Foe = f.spawn("bandit", false, NAN, false, 0.0, 300.0)
	s.statuses.afflict("slow", 5.0)
	var y0: float = s.y
	f.step()
	eq(s.y, y0 - s.speed * 0.65 * (1.0 / 60.0), "a slowed foe walks at 65%")


func test_cap_and_cull() -> void:
	var f: Fight = Fight.new(4)
	_unarmed(f)
	_clear(f)
	for i: int in 219:
		f.spawn("bandit", false, NAN, false, 100.0 + i, 0.0)
	var far: Foe = f.spawn("bandit", false, NAN, false, 900.0, 0.0)
	eq(f.alive_count(), 220, "full")
	var elite: Foe = f.spawn("guard", true)
	ok(elite != null, "room is made")
	eq(f.alive_count(), 220, "still 220")
	ok(far.gone, "the farthest ordinary foe left")
	var g: Fight = Fight.new(4)
	_unarmed(g)
	_clear(g)
	for i: int in 220:
		g.spawn("bandit", true)
	ok(g.spawn("bandit") == null, "no room when every foe is an elite")


func test_vanish_when_far() -> void:
	var f: Fight = Fight.new(5)
	_unarmed(f)
	var e: Foe = f.spawn("bandit", false, NAN, false, 1400.0, 0.0)
	var el: Foe = f.spawn("bandit", true, NAN, false, -1400.0, 0.0)
	f.step()
	ok(e.gone and not f.foes.has(e), "an ordinary foe far away leaves")
	ok(not el.gone, "an elite does not")
	eq(f.kills, 0, "leaving is not a kill")


## Armor (armor_flat, the chart's prestige layers): 0 changes nothing; otherwise a hit loses
## armor / (armor + armor_flat_k x hit), after damage reduction, never more than armor_flat_cap; penetration takes its
## share of the armor first, at most pen_cap.
func test_flat_armor() -> void:
	var plain: Fight = Fight.new(6)
	_unarmed(plain)
	eq(plain.heroes[0].stats.get_stat("armor_flat"), 0.0, "a hero has no Armor by default")
	plain.hurt(plain.heroes[0], 50.0)
	eq(plain.heroes[0].hp, 50.0, "and takes the whole hit")
	var f: Fight = Fight.new(6, 0, 0, [["armor_flat", "=", 100.0]])
	_unarmed(f)
	var h: FightHero = f.heroes[0]
	f.hurt(h, 50.0)
	eq(h.hp, 58.0, "100 Armor against a hit of 50: 100 / (100 + 500) off, 41.7 rounds to 42")
	var big: Fight = Fight.new(6, 0, 0, [["armor_flat", "=", 1e6]])
	_unarmed(big)
	big.hurt(big.heroes[0], 50.0)
	eq(big.heroes[0].hp, 75.0, "however much Armor, at least half of a hit lands")
	var both: Fight = Fight.new(6, 0, 0, [["armor", "=", 50.0], ["armor_flat", "=", 100.0]])
	_unarmed(both)
	both.hurt(both.heroes[0], 50.0)
	eq(both.heroes[0].hp, 82.0, "damage reduction first (25), then Armor on what is left: 100 / (100 + 250) off, 17.9 rounds to 18")
	var tiny: Fight = Fight.new(6, 0, 0, [["armor_flat", "=", 1e6]])
	_unarmed(tiny)
	tiny.hurt(tiny.heroes[0], 1.0)
	eq(tiny.heroes[0].hp, 99.0, "a hit still takes at least 1")
	eq(f.armor_cut(100.0, 100.0, 0.0), 100.0 / 1100.0, "the share of a hit of 100")
	eq(f.armor_cut(100.0, 100.0, 0.5), 50.0 / 1050.0, "penetration 0.5 takes half the armor first")
	eq(f.armor_cut(100.0, 100.0, 2.0), 100.0 * (1.0 - 0.8) / (100.0 * (1.0 - 0.8) + 1000.0), "penetration stops at pen_cap (0.8)")
	eq(f.armor_cut(100.0, 100.0, -1.0), 100.0 / 1100.0, "and below 0 counts as 0")
	eq(f.armor_cut(100.0, 0.0, 0.0), 0.0, "no armor: nothing off")
	var a: Fight = Fight.new(9, 0, 0, _sturdy())
	var b: Fight = Fight.new(9, 0, 0, _sturdy() + [["armor_flat", "=", 0.0]])
	for i: int in 600:
		a.step()
		b.step()
	eq([a.heroes[0].hp, a.kills, a.foes.size()], [b.heroes[0].hp, b.kills, b.foes.size()], "Armor 0 plays the fight exactly as before")


func test_armor_and_second_life() -> void:
	var f: Fight = Fight.new(6, 0, 0, [["armor", "=", 80.0], ["lives", "=", 1.0]])
	_unarmed(f)
	var h: FightHero = f.heroes[0]
	f.hurt(h, 50.0)
	eq(h.hp, 80.0, "armour stops at 60%")
	h.inv = 0.0
	f.hurt(h, 500.0)
	eq(h.hp, 50.0, "a second life brings the hero back at half health")
	eq(h.lives, 0, "and is used up")
	eq(h.inv, 2.0, "with two seconds of safety")


func test_elites_master_and_win() -> void:
	var f: Fight = Fight.new(11, 0, 0, _sturdy())
	f.use_js_pace()
	_unarmed(f)
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	while f.master == null and f.steps < 200 * 60:
		_run(f, 1.0)
		most = maxi(most, f.foes.size())
	var elites: int = 0
	for e: Foe in f.foes:
		if e.elite:
			elites += 1
	var us: int = Time.get_ticks_usec() - t0
	ok(f.master != null, "the master arrives")
	eq(f.steps, 180 * 60, "at 3:00")
	ok(f.master.statuses != null and f.master.boss, "as a boss")
	eq(elites, 4, "elites at 0:45, 1:25, 2:05 and 2:45")
	ok(most >= 150, "the crowd reached %d" % most)
	ok(f.result == "", "the fight goes on")
	f.strike(f.master, f.master.hp, "test")
	f.step()
	eq(f.result, "won", "felling the master wins")
	print("INFO fight: 180 s of stage 1 took %.2f s (%.3f ms a step, up to %d foes)" % [us / 1e6, us / 1000.0 / f.steps, most])


func test_opening_bandits() -> void:
	var f: Fight = Fight.new(2)
	_unarmed(f)
	eq(f.foes.size(), 6, "six bandits open every fight")
	var left: int = 0
	for e: Foe in f.foes:
		eq(e.kind.name, "bandit", "bandits")
		ok(absf(e.x) < 640.0 and absf(e.y) < 360.0, "inside the view")
		if e.x < 0.0:
			left += 1
	eq(left, 3, "three on each side")


func test_stage_peril_and_world_rules() -> void:
	var f: Fight = Fight.new(1, 5, 2, _sturdy(), [["elite_rate", "*", 2.0], ["foe_dmg", "*", 2.0]])
	f.use_js_pace()
	_unarmed(f)
	var e: Foe = f.spawn("bandit", false, NAN, false, 300.0, 0.0)
	eq(e.hp, 46.0, "stage 6 and tribulation 2: 13 x 1.8 x 1.4 x 1.4, rounded up")
	eq(e.speed, 74.0 * 1.1, "stage 6 is faster")
	eq(f.world.get_stat("hurt"), 1.1 * (1.22 * 1.22), "stage 6 and tribulation 2 hurt more")
	var first: int = -1
	while first < 0 and f.steps < 60 * 60 and f.result == "":
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "elite":
				first = f.steps
	eq(first, 1350, "twice the elite rate: the first elite at 0:22.5")
	var g: Fight = Fight.new(1, 0, 0, [], [["foe_dmg", "*", 2.0]])
	_unarmed(g)
	_clear(g)
	g.spawn("bandit", false, NAN, false, 20.0, 0.0)
	g.step()
	eq(g.heroes[0].hp, 90.0, "foe damage x2 at the touch")
	g.world.apply([["foe_dmg", "*", 0.5]], "test")
	g.heroes[0].inv = 0.0
	g.step()
	eq(g.heroes[0].hp, 85.0, "a change mid-fight reaches foes already there")


func test_master_waits_for_room() -> void:
	var f: Fight = Fight.new(9, 0, 0, _sturdy())
	_unarmed(f)
	_clear(f)
	for i: int in 220:
		f.spawn("bandit", true, NAN, false, 100.0 + i, 0.0)
	f._master_at = 1.0
	_run(f, 2.0)
	ok(f.master == null, "no room: no master yet")
	f.vanish(f.foes[0])
	f.vanish(f.foes[1])
	f.step()
	ok(f.master != null, "the master comes as soon as there is room")


# These tests are about moving, touching and the foes' own attacks: the hero holds no weapon, so nothing it fires
# changes what they measure (the weapons are tested in test_weapons.gd).
func _unarmed(f: Fight) -> void:
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()
