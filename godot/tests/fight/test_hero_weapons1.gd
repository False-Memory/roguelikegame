extends PortTest
## Shen Wu's Iron Lantern and Daybreak Vanguard, Gu Feng's Shrike's Thorns and Night of Thorns
## (godot/fight/arms_hero1.gd, numbers in data/fight/weapons.json).


# A fight with no foes yet, the hero (hero_i, stars) holding only weapon id at level lv (or union id when union);
# the hero cannot fall and never crits.
func _fight(id: String, lv: int = 1, awake: bool = false, hero_i: int = 2, stars: int = 1, union: bool = false) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], hero_i, stars)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	if union:
		h.armory.fused[id] = true
	else:
		h.armory.weapons[id] = lv
		if awake:
			h.armory.awake[id] = true
	return f


func _dummy(f: Fight, dx: float, dy: float) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = 1000000000.0
	e.max_hp = e.hp
	e.speed = 0.0
	return e


func _run(f: Fight, steps: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in steps:
		f.step()
		log.append_array(f.events)
	return log


func _count(log: Array[Dictionary], type: String, source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func test_each_weapon_and_union_strikes() -> void:
	var cases: Array = [["lantern", 2, false], ["thorn", 3, false], ["dawn", 2, true], ["briar", 3, true]]
	for c: Array in cases:
		var id: String = c[0]
		var hero_i: int = c[1]
		var union: bool = c[2]
		var f: Fight = _fight(id, 1, false, hero_i, 1, union)
		var e: Foe = _dummy(f, 100.0, 0.0)
		var log: Array[Dictionary] = _run(f, 300)
		ok(_count(log, "hit", id, e) > 0, "%s strikes a foe 100 units away" % id)
		ok(_count(log, "fire", id) > 0, "%s tells the view it fired" % id)


func test_lantern_beam_turns_slows_and_burns_at_level_4() -> void:
	var f: Fight = _fight("lantern", 4)
	var h: FightHero = f.heroes[0]
	var lit: Foe = _dummy(f, 100.0, 0.0)
	var behind: Foe = _dummy(f, -100.0, 0.0)
	_run(f, 50)
	var w: WeaponState = h.ws["lantern"]
	ok(lit.hp < lit.max_hp, "the beam strikes the foe it faces")
	eq(behind.hp, behind.max_hp, "not the foe behind")
	ok(lit.statuses.has("slow"), "foes in the light are slowed")
	eq(lit.lit_n, 3, "three beam ticks in 50 steps (one every 0.3 s)")
	ok(not lit.statuses.has("burn"), "not yet burning after three ticks")
	_run(f, 10)
	ok(lit.statuses.has("burn"), "level 4: the fourth tick in a row sets it alight")
	# The beam turns toward the hero's facing at 5 radians a second.
	h.dx = 0.0
	h.dy = 1.0
	var a0: float = w.a
	_run(f, 12)
	ok(absf(w.a - a0 - 1.0) < 0.000001, "the beam turns 1 radian in 12 steps (%f)" % (w.a - a0))
	_run(f, 30)
	ok(absf(w.a - PI / 2.0) < 0.000001, "and stops at the facing")


func test_lantern_quaking_step_flash_and_dawn_flare() -> void:
	var f: Fight = _fight("lantern", 1, false, 2, 3)
	var e: Foe = _dummy(f, 100.0, 0.0)
	var first: int = -1
	for k: int in 200:
		f.step()
		if first < 0 and e.statuses.has("stun"):
			first = k
	ok(first >= 140 and first <= 150, "Quaking Step (three stars): the ninth tick flashes and stuns (step %d)" % first)
	# Awakened: a foe that dies in the light flares and strikes the foe behind it, out of the beam.
	var g: Fight = _fight("lantern", 1, true)
	var a: Foe = _dummy(g, 240.0, 0.0)
	var b: Foe = _dummy(g, 300.0, 0.0)
	a.hp = 1.0
	var log: Array[Dictionary] = _run(g, 3)
	ok(a.dead, "the foe in the light falls")
	eq(_count(log, "hit", "lantern", b), 1, "its flare strikes the foe beside it")
	var plain: Fight = _fight("lantern", 1, false)
	var pa: Foe = _dummy(plain, 240.0, 0.0)
	var pb: Foe = _dummy(plain, 300.0, 0.0)
	pa.hp = 1.0
	_run(plain, 3)
	eq(pb.hp, pb.max_hp, "no flare before awakening")


func test_dawn_beam_sweep_stun_and_flare() -> void:
	var f: Fight = _fight("dawn", 1, false, 2, 3, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	var pushed: bool = false
	var first: int = -1
	var log: Array[Dictionary] = []
	for k: int in 120:
		f.step()
		log.append_array(f.events)
		pushed = pushed or e.kx > 0.0
		if first < 0 and e.statuses.has("stun"):
			first = k
		e.x = h.x + 100.0
		e.y = h.y
		e.kx = 0.0
		e.ky = 0.0
	ok(e.statuses.has("burn") and e.statuses.has("slow"), "the dawn beam burns and slows")
	ok(pushed, "the sweep hurls the foe back")
	eq(_count(log, "fire", "dawn"), 4, "a sweep every 0.62 s: four in two seconds")
	ok(first >= 70 and first <= 80, "Quaking Step (three stars): the third sweep stuns (step %d)" % first)
	var g: Fight = _fight("dawn", 1, false, 2, 1, true)
	var a: Foe = _dummy(g, 300.0, 0.0)
	var b: Foe = _dummy(g, 370.0, 0.0)
	a.hp = 1.0
	var glog: Array[Dictionary] = _run(g, 3)
	ok(a.dead, "a foe falls in the dawn beam")
	eq(_count(glog, "hit", "dawn", b), 1, "and flares, striking the foe beyond the beam")


func test_thorn_pins_exposes_and_waits() -> void:
	var f: Fight = _fight("thorn", 1, false, 3)
	var a: Foe = _dummy(f, 100.0, 0.0)
	var b: Foe = _dummy(f, 0.0, 120.0)
	var c: Foe = _dummy(f, 0.0, -250.0)
	var log: Array[Dictionary] = []
	var held: float = 0.0
	for k: int in 20:
		f.step()
		log.append_array(f.events)
		if held == 0.0 and a.statuses.has("pinned"):
			held = a.statuses.secs("stun")
	ok(a.statuses.has("pinned") and a.statuses.has("stun"), "a thorn pins the nearest foe")
	ok(b.statuses.has("pinned"), "and the second nearest")
	eq(c.hp, c.max_hp, "two thorns at level 1: the third foe is spared")
	ok(_count(log, "crit", "thorn", a) == 1, "the thorn's own hit is critical (the hero never crits)")
	ok(a.statuses.has("exposed"), "the pinned foe is exposed")
	ok(held > 1.0 and held <= 1.2, "pinned for 1.2 s (%f left when first seen)" % held)
	var later: Array[Dictionary] = _run(f, 160)
	ok(_count(later, "hit", "thorn", c) > 0, "the next throw goes first to the foe not pinned in the last 2.5 s")
	var g: Fight = _fight("thorn", 1, false, 3)
	var elite: Foe = _dummy(g, 100.0, 0.0)
	elite.elite = true
	_run(g, 20)
	ok(elite.statuses.has("pinned") and elite.statuses.secs("pinned") < 0.6, "an elite is pinned for half as long")


func test_thorn_awake_leaps_from_the_fallen() -> void:
	var f: Fight = _fight("thorn", 1, true, 3)
	var a: Foe = _dummy(f, 200.0, 0.0)
	var b: Foe = _dummy(f, 350.0, 0.0)
	a.hp = 1.0
	var log: Array[Dictionary] = _run(f, 40)
	ok(a.dead, "the thorned foe falls")
	ok(_count(log, "hit", "thorn", b) == 1, "its thorn leaps to the foe beyond the thorns' reach")
	ok(b.statuses.has("pinned"), "and pins it")
	var g: Fight = _fight("thorn", 1, false, 3)
	var ga: Foe = _dummy(g, 200.0, 0.0)
	var gb: Foe = _dummy(g, 350.0, 0.0)
	ga.hp = 1.0
	_run(g, 40)
	eq(gb.hp, gb.max_hp, "no leap before awakening")


func test_briar_thorns_pin_and_burst() -> void:
	var f: Fight = _fight("briar", 1, false, 3, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 150.0, 0.0)
	var pinned: bool = false
	for k: int in 30:
		f.step()
		pinned = pinned or e.statuses.has("pinned")
	ok(e.thorns >= 3, "every dagger leaves a thorn (%d)" % e.thorns)
	ok(pinned and e.statuses.has("exposed"), "three thorns pin and expose")
	_run(f, 120)
	eq(e.thorns, 6, "at most six thorns")
	var w: WeaponState = h.ws["briar"]
	var want: int = mini(12, mini(2 * e.thorns, int(floorf(w.flares))))
	e.hp = 1.0
	var burst: int = 0
	for k: int in 30:
		f.step()
		if e.dead:
			for s: Attack in f.hero_shots:
				if s.source == "briar" and s.crit > 0.0:
					burst += 1
			break
	ok(e.dead, "the riddled foe falls")
	eq(burst, want, "its thorns burst out as %d blades" % want)


func test_hero_weapons1_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 2, 5)
	var b: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 2, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		h.armory.weapons.clear()
		h.armory.weapons["lantern"] = 5
		h.armory.awake["lantern"] = true
		h.armory.weapons["thorn"] = 5
		h.armory.awake["thorn"] = true
		h.armory.fused["dawn"] = true
		h.armory.fused["briar"] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for k: int in 120 * 60:
		var mx: float = 1.0 if k % 480 < 240 else -1.0
		a.set_move(0, mx, 0.3)
		b.set_move(0, mx, 0.3)
		if k % 90 == 45:
			a.dash(0)
			b.dash(0)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with the lantern, thorns, dawn and briar")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in ["lantern", "thorn", "dawn", "briar"]:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	print("INFO hero weapons 1: 120 s with the lantern, thorns, dawn and briar on one hero, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
