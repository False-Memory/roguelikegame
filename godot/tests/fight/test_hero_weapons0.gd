extends PortTest
## Lin Yue's Heron's Needle and Heaven's Loom, Mei Lan's Plum-Rain Parasol and Blossom Rain Waltz
## (godot/fight/arms_hero0.gd, numbers in data/fight/weapons.json).


# A fight with no foes yet, the hero (hero_i, stars) holding only weapon id at level lv (or union id when union);
# the hero cannot fall and never crits.
func _fight(id: String, lv: int = 1, awake: bool = false, hero_i: int = 0, stars: int = 1, union: bool = false) -> Fight:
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


func _hits(log: Array[Dictionary], source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func _fired(log: Array[Dictionary], source: String) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "fire" and ev["source"] == source:
			c += 1
	return c


func _dash(f: Fight) -> void:
	f.heroes[0].charges = 5
	ok(f.dash(0), "the hero dashes")


func test_each_weapon_and_union_strikes() -> void:
	var cases: Array = [["needle", 0, false], ["parasol", 1, false], ["loom", 0, true], ["waltz", 1, true]]
	for c: Array in cases:
		var id: String = c[0]
		var hero_i: int = c[1]
		var union: bool = c[2]
		var f: Fight = _fight(id, 1, false, hero_i, 1, union)
		var e: Foe = _dummy(f, 100.0, 0.0)
		var log: Array[Dictionary] = _run(f, 300)
		ok(_hits(log, id, e) > 0, "%s strikes a foe 100 units away" % id)
		ok(_fired(log, id) > 0, "%s tells the view it fired" % id)


func test_needle_dash_plants_and_thread_cuts() -> void:
	var f: Fight = _fight("needle")
	var h: FightHero = f.heroes[0]
	var under: Foe = _dummy(f, 20.0, 0.0)
	f.step()
	var w: WeaponState = h.ws["needle"]
	_dash(f)
	eq(w.pins.size(), 1, "Wind Step plants a needle")
	ok(under.hp < under.max_hp, "the needle's blast strikes the foe beside it")
	_run(f, 1)
	# The hero walks off; a foe standing on the thread between her and the needle is cut, twice a second at most.
	var px: float = w.pins[0].x
	var py: float = w.pins[0].y
	h.x = px + 200.0
	h.y = py
	var mid: Foe = _dummy(f, 0.0, 0.0)
	mid.x = px + 100.0
	mid.y = py
	var off: Foe = _dummy(f, 0.0, 0.0)
	off.x = px + 100.0
	off.y = py + 80.0
	var cuts: int = 0
	for k: int in 60:
		h.x = px + 200.0
		h.y = py
		mid.x = px + 100.0
		mid.y = py
		f.step()
		cuts += _hits(f.events, "needle", mid)
		eq(_hits(f.events, "needle", off), 0, "a foe off the thread is not cut")
	ok(cuts >= 2 and cuts <= 3, "the thread cuts a foe on it every half second (%d cuts in a second)" % cuts)


func test_needle_limits_and_recall() -> void:
	for c: Array in [[1, false, 1], [4, false, 2], [5, true, 3]]:
		var lv: int = c[0]
		var awake: bool = c[1]
		var most: int = c[2]
		var f: Fight = _fight("needle", lv, awake)
		var h: FightHero = f.heroes[0]
		f.step()
		var w: WeaponState = h.ws["needle"]
		for k: int in 4:
			h.x += 50.0
			_dash(f)
		eq(w.pins.size(), most, "level %d%s: %d needles stand at once" % [lv, " awakened" if awake else "", most])
		var back: int = 0
		for s: Attack in f.hero_shots:
			if s.source == "needle" and s.steer == Arms.Steer.RETURN:
				back += 1
		eq(back, 4 - most, "the older needles fly home")
	var g: Fight = _fight("needle")
	g.step()
	_dash(g)
	var gw: WeaponState = g.heroes[0].ws["needle"]
	_run(g, 150)
	eq(gw.pins.size(), 1, "a needle stands for 2.6 s")
	_run(g, 20)
	eq(gw.pins.size(), 0, "then flies home")


func test_needle_tossed_when_idle() -> void:
	var f: Fight = _fight("needle")
	var h: FightHero = f.heroes[0]
	_dummy(f, 300.0, 0.0)
	_run(f, 200)
	var w: WeaponState = h.ws["needle"]
	eq(w.pins.size(), 0, "no needle before 3.5 s without one")
	# The foes the director sends in come too, so the target is whichever is nearest when the needle is tossed.
	var target: Foe = null
	for k: int in 40:
		f.step()
		if w.toss_t > -INF:
			target = Arms.nearest(f, h.x, h.y, 420.0)
			break
	ok(target != null, "a needle is tossed after 3.5 s without one")
	if target == null:
		return
	var tx: float = target.x
	var ty: float = target.y
	eq(w.pins.size(), 0, "it is still in the air")
	_run(f, 15)
	eq(w.pins.size(), 1, "then it lands")
	ok(absf(w.pins[0].x - tx) < 1.0 and absf(w.pins[0].y - ty) < 1.0, "where the nearest foe stood")


func test_needle_awake_threads_between_needles_and_thousand_blades() -> void:
	var f: Fight = _fight("needle", 5, true)
	var h: FightHero = f.heroes[0]
	f.step()
	var w: WeaponState = h.ws["needle"]
	var x0: float = h.x
	var y0: float = h.y
	_dash(f)
	h.x = x0 + 300.0
	_dash(f)
	# The hero stands far below; a foe between the two needles lies only on the needle-to-needle thread.
	var between: Foe = _dummy(f, 0.0, 0.0)
	var cuts: int = 0
	for k: int in 30:
		h.x = x0 + 150.0
		h.y = y0 + 300.0
		between.x = x0 + 150.0
		between.y = y0
		f.step()
		cuts += _hits(f.events, "needle", between)
	eq(w.pins.size(), 2, "two needles stand")
	ok(cuts > 0, "awakened, a thread runs from needle to needle and cuts")
	var g: Fight = _fight("needle", 1, false, 0, 3)
	g.step()
	for k: int in 4:
		_dash(g)
	var blades: int = 0
	for s: Attack in g.hero_shots:
		if s.source == "needle" and s.look == "blade":
			blades += 1
	eq(blades, 8, "Thousand Blades (three stars): the fourth needle throws eight blades")


func test_parasol_picks_the_crowd_pulls_and_snaps() -> void:
	var f: Fight = _fight("parasol", 4, true, 1)
	var lone: Foe = _dummy(f, -200.0, 0.0)
	var crowd: Array[Foe] = []
	for i: int in 3:
		crowd.append(_dummy(f, 200.0 + 30.0 * i, 0.0))
	_run(f, 25)
	var z: Attack = null
	for a: Attack in f.hero_zones:
		if a.look == "parasol":
			z = a
	ok(z != null, "a parasol opens")
	if z == null:
		return
	ok(z.x > 0.0 + f.heroes[0].x, "over the crowd, not the lone foe")
	var struck: int = 0
	var pulled: bool = false
	for k: int in 30:
		f.step()
		struck += _hits(f.events, "parasol", crowd[1])
		for e: Foe in crowd:
			pulled = pulled or (absf(e.x - z.x) > 10.0 and e.kx * (z.x - e.x) > 0.0)
	ok(struck > 0, "its rain strikes the foes under it")
	ok(crowd[0].statuses.has("slow"), "and slows them")
	ok(pulled, "it draws foes in")
	ok(lone.hp == lone.max_hp, "the lone foe far off is untouched")
	var stunned: bool = false
	var petals: int = 0
	for k: int in 130:
		f.step()
		stunned = stunned or crowd[1].statuses.has("stun")
		for s: Attack in f.hero_shots:
			if s.source == "parasol" and s.look == "petal" and s.steer == Arms.Steer.RETURN:
				petals += 1
	ok(stunned, "the snap stuns at level 4")
	ok(petals > 0, "awakened, the snap scatters returning petals")


func test_loom_shuttles_plant_needles() -> void:
	var f: Fight = _fight("loom", 1, false, 0, 1, true)
	var e: Foe = _dummy(f, 300.0, 0.0)
	var w: WeaponState = null
	var most: int = 0
	for k: int in 120:
		f.step()
		w = f.heroes[0].ws["loom"]
		most = maxi(most, w.pins.size())
	ok(most > 0, "the shuttles plant as needles where they stop")
	ok(most <= 12, "at most twelve needles stand")
	ok(e.hp < e.max_hp, "the foe is struck")
	var g: Fight = _fight("loom", 1, false, 0, 3, true)
	_dummy(g, 300.0, 0.0)
	var star: bool = false
	for k: int in 240:
		g.step()
		var gw: WeaponState = g.heroes[0].ws["loom"]
		star = star or gw.pins.size() >= 8
	ok(star, "Thousand Blades (three stars): every fourth volley plants a star of eight needles")


func test_waltz_hops_rains_and_trades_petals() -> void:
	var f: Fight = _fight("waltz", 1, false, 1, 1, true)
	var crowd: Array[Foe] = []
	for i: int in 4:
		crowd.append(_dummy(f, 300.0 + 20.0 * i, 200.0))
	f.step()
	var w: WeaponState = f.heroes[0].ws["waltz"]
	eq(w.orbs.size(), 2, "two parasols")
	var landed: bool = false
	var home: int = 0
	var out: int = 0
	var slowed: bool = false
	var stunned: bool = false
	for k: int in 240:
		f.step()
		for o: WeaponState.Orb in w.orbs:
			landed = landed or (absf(o.x - crowd[0].x) < 80.0 and absf(o.y - crowd[0].y) < 80.0)
		for s: Attack in f.hero_shots:
			if s.source == "waltz":
				if s.steer == Arms.Steer.RETURN:
					home += 1
				else:
					out += 1
		for e: Foe in crowd:
			slowed = slowed or e.statuses.has("slow")
			stunned = stunned or e.statuses.has("stun")
	ok(landed, "a parasol hops onto the crowd")
	ok(stunned, "its landing stuns")
	ok(slowed, "its rain slows")
	ok(home > 0 and out > 0, "petals fly both ways between the hero and the parasols (%d home, %d out)" % [home, out])


func test_hero_weapons0_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 0, 5)
	var b: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 0, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		h.armory.weapons.clear()
		h.armory.weapons["needle"] = 5
		h.armory.awake["needle"] = true
		h.armory.weapons["parasol"] = 5
		h.armory.awake["parasol"] = true
		h.armory.fused["loom"] = true
		h.armory.fused["waltz"] = true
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
	eq(a.damage_total, b.damage_total, "same seed, same damage with the needle, parasol, loom and waltz")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in ["needle", "parasol", "loom", "waltz"]:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	print("INFO hero weapons 0: 120 s with the needle, parasol, loom and waltz on one hero, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
