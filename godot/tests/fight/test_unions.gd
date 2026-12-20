extends PortTest
## The eight unions (godot/fight/arms_union.gd, numbers in data/fight/weapons.json).

const UNIONS: Array[String] = ["tribulation", "wildfire", "halberd", "tempest", "myriad", "vermilion", "pillar", "eclipse"]


# A fight with no foes yet, the hero holding only union id; the hero cannot fall and never crits.
func _fight(id: String, hero_i: int = 0, stars: int = 1, seed32: int = 5) -> Fight:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], hero_i, stars)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.fused[id] = true
	return f


func _dummy(f: Fight, dx: float, dy: float, hp: float = 1000000000.0) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = hp
	e.max_hp = maxf(hp, 1000.0)
	e.speed = 0.0
	return e


func _run(f: Fight, steps: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in steps:
		f.step()
		log.append_array(f.events)
	return log


func _hits(log: Array[Dictionary], source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func test_each_union_strikes_and_fires() -> void:
	for id: String in UNIONS:
		var f: Fight = _fight(id)
		var near: Foe = _dummy(f, 100.0, 0.0)
		_dummy(f, -150.0, 60.0)
		var log: Array[Dictionary] = _run(f, 300)
		ok(_hits(log, id, near) > 0, "%s strikes a foe 100 units away" % id)
		var fired: int = 0
		for ev: Dictionary in log:
			if ev["type"] == "fire" and ev["source"] == id:
				fired += 1
		ok(fired > 0, "%s tells the view it fired" % id)


func test_tribulation_heals_and_arcs() -> void:
	var f: Fight = _fight("tribulation")
	var h: FightHero = f.heroes[0]
	h.hp = 10.0
	_dummy(f, 300.0, 0.0)
	_dummy(f, 340.0, 0.0)
	var log: Array[Dictionary] = _run(f, 2)
	ok(h.hp > 10.0, "each toll heals")
	ok(_hits(log, "tribulation") >= 3, "the lightning strikes a far foe and leaps to the next (%d hits)" % _hits(log, "tribulation"))


func test_halberd_swings_back_then_splits() -> void:
	var f: Fight = _fight("halberd")
	var near: Foe = _dummy(f, 100.0, 0.0)
	near.boss = true  # not pushed out of the back swing's reach
	var far: Foe = _dummy(f, 450.0, 0.0)
	var log: Array[Dictionary] = _run(f, 20)
	eq(_hits(log, "halberd", near), 2, "the swing and the back swing")
	eq(_hits(log, "halberd", far), 0, "the far foe is not yet struck")
	log = _run(f, 15)
	eq(_hits(log, "halberd", far), 1, "the split reaches it along the line")
	ok(far.statuses.has("stun"), "and stuns it")


func test_myriad_swords_pick_different_foes() -> void:
	var f: Fight = _fight("myriad")
	for i: int in 3:
		_dummy(f, 250.0, -200.0 + 200.0 * i)
	var ours: Array[Foe] = []
	for e: Foe in f.foes:
		ours.append(e)
	var shots: int = 0
	var claim: Dictionary = {}
	for k: int in 30:
		f.step()
	for s: Attack in f.hero_shots:
		if s.source == "myriad" and s.steer == Arms.Steer.MYRIAD:
			shots += 1
			claim = s.claim
	eq(shots, 8, "a volley of eight swords")
	for e: Foe in ours:
		ok(claim.has(e.id), "the volley's swords spread over every foe (foe %d claimed)" % e.id)
	var g: Fight = _fight("myriad")
	g.step()
	var w: WeaponState = g.heroes[0].ws["myriad"]
	eq(w.sub.orbs.size(), 3, "three spirit swords circle the hero")


func test_wildfire_pools_leap_once() -> void:
	var f: Fight = _fight("wildfire")
	_dummy(f, 200.0, 0.0)
	_dummy(f, 330.0, 0.0)
	var gens: Dictionary = {}
	for k: int in 240:
		f.step()
		for z: Attack in f.hero_zones:
			if z.look == "samadhi":
				gens[z.gen] = true
	ok(gens.has(0), "the talismans burst into true-fire pools")
	ok(gens.has(1), "which leap to a foe nearby")
	ok(not gens.has(2), "and the leapt pools do not leap again")
	var g: Fight = _fight("wildfire")
	var h: FightHero = g.heroes[0]
	var e: Foe = _dummy(g, 300.0, 0.0, 50.0)
	Afflict.ignite(g, h, e, 10.0, 2.0, "wildfire", "samadhi")
	Arms.hit(g, h, e, 1000.0, "test", 0)
	var z: Attack = g.hero_zones[g.hero_zones.size() - 1]
	eq(z.source, "wildfire", "a foe burning with true fire spreads it when it falls")
	eq(z.look, "samadhi", "as true fire")


func test_eclipse_executes_weak_foes_not_masters() -> void:
	var f: Fight = _fight("eclipse")
	var weak: Foe = _dummy(f, 200.0, 0.0, 200.0)
	weak.max_hp = 1000.0
	var m: Foe = f.spawn("master", false, 0.0)
	m.x = f.heroes[0].x - 200.0
	m.y = f.heroes[0].y
	m.speed = 0.0
	m.hp = 100000.0
	m.max_hp = 1000000.0
	var log: Array[Dictionary] = _run(f, 30)
	ok(weak.dead, "a foe under a quarter of its health is cut down")
	ok(_hits(log, "eclipse", m) > 0 and not m.dead, "a master at a tenth of its health is cut, not executed")
	var crit_cut: bool = false
	for ev: Dictionary in log:
		if ev["type"] == "crit" and ev["source"] == "eclipse":
			crit_cut = true
	ok(crit_cut, "the clones' cuts are critical")


func test_pillar_stuns_and_scorches() -> void:
	var f: Fight = _fight("pillar")
	var e: Foe = _dummy(f, 300.0, 0.0)
	var stunned: bool = false
	var scorch: bool = false
	for k: int in 40:
		f.step()
		stunned = stunned or e.statuses.has("stun")
		for z: Attack in f.hero_zones:
			scorch = scorch or z.look == "scorch"
	ok(stunned, "the pillar stuns the foe it falls on")
	ok(scorch, "and leaves scorched ground")


func test_tempest_and_vermilion_orbit() -> void:
	var f: Fight = _fight("tempest")
	f.step()
	var w: WeaponState = f.heroes[0].ws["tempest"]
	eq(w.orbs.size(), 3, "three hammers circle the hero")
	var g: Fight = _fight("vermilion")
	var e: Foe = _dummy(g, 140.0, 0.0)
	var burned: bool = false
	var back: bool = false
	for k: int in 120:
		g.step()
		burned = burned or e.statuses.has("burn")
		for s: Attack in g.hero_shots:
			back = back or (s.source == "vermilion" and s.back)
	ok(burned, "the bird sets the foes it touches alight")
	ok(back, "its feathers fly back")


func test_unions_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 0, 5)
	var b: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 0, 5)
	for f: Fight in [a, b]:
		f.heroes[0].armory.weapons.clear()
		for id: String in UNIONS:
			f.heroes[0].armory.fused[id] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for k: int in 120 * 60:
		var mx: float = 1.0 if k % 480 < 240 else -1.0
		a.set_move(0, mx, 0.3)
		b.set_move(0, mx, 0.3)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with all eight unions")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in UNIONS:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	print("INFO unions: 120 s with all eight unions, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
