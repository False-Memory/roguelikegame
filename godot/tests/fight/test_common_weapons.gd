extends PortTest
## The eleven weapons any hero may take (godot/fight/arms_common.gd, numbers in data/fight/weapons.json).

const COMMON: Array[String] = ["spirit", "ribbon", "quake", "shade", "bell", "knives", "palm", "gourd", "spear", "talisman", "hammer"]


# A fight with no foes yet, the hero holding only weapon id at level lv; the hero cannot fall.
func _fight(id: String, lv: int = 1, awake: bool = false, seed32: int = 5) -> Fight:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], 0, 1)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.weapons[id] = lv
	if awake:
		h.armory.awake[id] = true
	return f


func _dummy(f: Fight, dx: float, dy: float, still: bool = true) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = 1000000000.0
	e.max_hp = e.hp
	if still:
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


func test_each_weapon_strikes_a_foe_nearby() -> void:
	for id: String in COMMON:
		for awake: bool in [false, true]:
			var f: Fight = _fight(id, 5, awake)
			var e: Foe = _dummy(f, 80.0, 0.0)
			f.heroes[0].dx = 1.0
			f.heroes[0].dy = 0.0
			var log: Array[Dictionary] = _run(f, 300)
			ok(_hits(log, id, e) > 0, "%s%s strikes a foe 80 units away" % [id, " (awakened)" if awake else ""])


func test_spirit_swords_lunge_and_return() -> void:
	var f: Fight = _fight("spirit")
	var e: Foe = _dummy(f, 200.0, 0.0)
	var w: WeaponState = null
	var lunged: bool = false
	var back: bool = false
	for k: int in 120:
		f.step()
		w = f.heroes[0].ws["spirit"]
		var b: WeaponState.Orb = w.orbs[0]
		lunged = lunged or b.mode == 1
		back = back or (lunged and b.mode == 0)
	ok(lunged, "the sword lunges at a foe in range")
	ok(back, "and comes back to its orbit")
	ok(e.hp < e.max_hp, "striking it")
	var g: Fight = _fight("spirit", 1, true)
	g.step()
	var gw: WeaponState = g.heroes[0].ws["spirit"]
	eq(gw.orbs.size(), 3, "awakened, three swords")


func test_ribbon_needs_a_foe_in_front() -> void:
	var f: Fight = _fight("ribbon")
	var behind: Foe = _dummy(f, -100.0, 0.0)
	f.heroes[0].dx = 1.0
	f.heroes[0].dy = 0.0
	_run(f, 60)
	ok(behind.hp == behind.max_hp, "a foe behind is not lashed at level 1")
	var g: Fight = _fight("ribbon", 4)
	var b: Foe = _dummy(g, -100.0, 0.0)
	g.heroes[0].dx = 1.0
	g.heroes[0].dy = 0.0
	_run(g, 60)
	ok(b.hp < b.max_hp, "at level 4 a foe behind is enough: the second lash goes behind")


func test_quake_stuns_and_shakes_after() -> void:
	var f: Fight = _fight("quake", 1, true)
	var e: Foe = _dummy(f, 60.0, 0.0)
	var log: Array[Dictionary] = []
	f.step()
	log.append_array(f.events)
	ok(e.statuses.has("stun"), "the stomp stuns")
	log.append_array(_run(f, 50))
	ok(_hits(log, "quake", e) >= 3, "awakened, the aftershocks strike again")


func test_shade_clone_throws() -> void:
	var f: Fight = _fight("shade")
	var e: Foe = _dummy(f, 150.0, 0.0)
	var log: Array[Dictionary] = _run(f, 60)
	ok(_hits(log, "shade", e) >= 1, "without daggers, the clone throws on its own")
	var g: Fight = _fight("shade")
	g.heroes[0].armory.weapons["daggers"] = 1
	var d: Foe = _dummy(g, 150.0, 0.0)
	var glog: Array[Dictionary] = _run(g, 60)
	ok(_hits(glog, "shade", d) >= 1 and _hits(glog, "daggers", d) >= 1, "with daggers, the clone echoes them")
	var before: int = g.hero_shots.size()
	g.dash(0)
	ok(g.hero_shots.size() > before, "a Wind Step throws a clone volley")


func test_bell_rings_and_heals_awakened() -> void:
	var f: Fight = _fight("bell", 1, true)
	var h: FightHero = f.heroes[0]
	h.hp = 10.0
	var e: Foe = _dummy(f, 100.0, 0.0)
	f.step()
	ok(e.hp < e.max_hp, "the bell strikes the foes around")
	ok(h.hp > 10.0, "awakened, it heals")


func test_knives_palm_talisman_pick_random_foes() -> void:
	for id: String in ["knives", "palm", "talisman"]:
		var a: Fight = _fight(id, 5, false, 3)
		var b: Fight = _fight(id, 5, false, 3)
		var fa: Array[Foe] = []
		var fb: Array[Foe] = []
		for i: int in 6:
			fa.append(_dummy(a, 120.0 + 40.0 * i, 60.0 * (i % 3) - 60.0))
			fb.append(_dummy(b, 120.0 + 40.0 * i, 60.0 * (i % 3) - 60.0))
		_run(a, 240)
		_run(b, 240)
		var struck: int = 0
		var same: bool = true
		for i: int in 6:
			if fa[i].hp < fa[i].max_hp:
				struck += 1
			same = same and fa[i].hp == fb[i].hp
		ok(struck >= 2, id + " strikes more than one foe (%d of 6)" % struck)
		ok(same, id + ": same seed, same foes struck")


func test_gourd_lob_lands_and_pools() -> void:
	var f: Fight = _fight("gourd", 2, true)
	var e: Foe = _dummy(f, 200.0, 0.0)
	f.step()
	eq(f.hero_shots.size(), 1, "one gourd")
	var s: Attack = f.hero_shots[0]
	ok(s.lob, "lobbed")
	var log: Array[Dictionary] = _run(f, 40)
	ok(f.hero_zones.size() >= 1, "it lands and leaves a pool")
	eq(f.hero_zones[0].look, "dragonfire", "awakened, dragon fire")
	ok(e.statuses.has("burn"), "which sets the foe alight")
	ok(_hits(log, "gourd", e) >= 2, "the splash and the pool both strike")


func test_spear_follows_the_move() -> void:
	var f: Fight = _fight("spear")
	var side: Foe = _dummy(f, 0.0, 150.0)
	f.set_move(0, 1.0, 0.0)
	_run(f, 60)
	ok(side.hp == side.max_hp, "a foe 90 degrees off the way the hero walks is not thrust at")
	f.set_move(0, 0.0, 0.0)
	_run(f, 120)
	ok(side.hp < side.max_hp, "standing still, the spear turns to the nearest foe")


func test_hammer_flings_and_falling_star() -> void:
	var f: Fight = _fight("hammer", 1, true)
	var e: Foe = _dummy(f, 250.0, 0.0)
	var flung: bool = false
	var stunned: bool = false
	for k: int in 400:
		f.step()
		var w: WeaponState = f.heroes[0].ws["hammer"]
		for o: WeaponState.Orb in w.orbs:
			flung = flung or o.mode == 1
		stunned = stunned or e.statuses.has("stun")
	ok(flung, "a hammer lashes out at a foe out of its orbit")
	ok(e.hp < e.max_hp, "and strikes it")
	ok(stunned, "awakened, the Falling Star stuns")


func test_all_weapons_repeatable_and_fast() -> void:
	# Foes 40 times as tough, so that the crowd grows and the weapons have many foes to look through.
	var a: Fight = Fight.new(41, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 3, 5)
	var b: Fight = Fight.new(41, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 3, 5)
	for f: Fight in [a, b]:
		for id: String in COMMON:
			f.heroes[0].armory.weapons[id] = 5
			f.heroes[0].armory.awake[id] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for k: int in 120 * 60:
		var mx: float = 1.0 if k % 480 < 240 else -1.0
		a.set_move(0, mx, 0.3)
		b.set_move(0, mx, 0.3)
		if k % 300 == 150:
			a.dash(0)
			b.dash(0)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with all eleven")
	eq(a.kills, b.kills, "and the same kills")
	ok(a.kills > 20, "they fell tough foes too (%d kills)" % a.kills)
	print("INFO weapons: 120 s with all eleven common weapons and the daggers, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes)"
		% [us / 1e6, us / 2000.0 / a.steps, most])


func test_numbers_reach_the_foes() -> void:
	# Jade Bell at level 1: 13 damage x 1.6 = 20.8, rounded to 21.
	var f: Fight = _fight("bell")
	_dummy(f, 100.0, 0.0)
	f.step()
	eq(f.damage_by["bell"], 21.0, "the bell's level 1 strike")
	# Thunder Palm: two foes struck at level 1, three at level 3.
	for lv: int in [1, 3]:
		var g: Fight = _fight("palm", lv)
		var row: Array[Foe] = []
		for i: int in 5:
			row.append(_dummy(g, 100.0 + 50.0 * i, 0.0))
		g.step()
		var struck: int = 0
		for e: Foe in row:
			if e.hp < e.max_hp:
				struck += 1
		eq(struck, 2 if lv == 1 else 3, "palm at level %d" % lv)
	# A talisman bursts on the foe it touches and strikes the one beside it too.
	var t: Fight = _fight("talisman")
	var a: Foe = _dummy(t, 200.0, 0.0)
	var b: Foe = _dummy(t, 200.0, 30.0)
	_run(t, 90)
	ok(a.hp < a.max_hp and b.hp < b.max_hp, "the talisman's burst strikes both")
