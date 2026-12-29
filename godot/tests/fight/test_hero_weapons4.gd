extends PortTest
## Yan Zhaoxue's Road-Opening Charge, Road-Barring Guard, Escort Banner, Nine Rings Open the Road and One Blade Holds
## the Pass (godot/fight/arms_hero4.gd, numbers in data/fight/weapons.json).


# A fight with no foes yet, Yan Zhaoxue (stars) holding only weapon id at level lv (or union id when union); she
# cannot fall and never crits.
func _fight(id: String, lv: int = 1, awake: bool = false, stars: int = 1, union: bool = false) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], 6, stars)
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


# A broadsword that never swings by itself, so only the other weapons light its rings.
func _idle_sword(f: Fight) -> WeaponState:
	var h: FightHero = f.heroes[0]
	h.armory.weapons["ringdao"] = 1
	var w: WeaponState = WeaponState.new()
	w.t = 1000000000.0
	h.ws["ringdao"] = w
	return w


# Walks (mx, my) for steps steps (0, 0: stands), keeping the foes in hold where they stand beside her.
func _walk(f: Fight, steps: int, mx: float, my: float, hold: Array[Foe] = []) -> Array[Dictionary]:
	var h: FightHero = f.heroes[0]
	var off: PackedFloat64Array = PackedFloat64Array()
	for e: Foe in hold:
		off.append(e.x - h.x)
		off.append(e.y - h.y)
	var log: Array[Dictionary] = []
	f.set_move(0, mx, my)
	for i: int in steps:
		f.step()
		log.append_array(f.events)
		for j: int in hold.size():
			hold[j].x = h.x + off[2 * j]
			hold[j].y = h.y + off[2 * j + 1]
			hold[j].kx = 0.0
			hold[j].ky = 0.0
	f.set_move(0, 0.0, 0.0)
	return log


func _count(log: Array[Dictionary], type: String, source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func _amounts(log: Array[Dictionary], source: String, foe: Foe) -> Array[float]:
	var out: Array[float] = []
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == source and ev["foe"] == foe:
			var a: float = ev["amount"]
			out.append(a)
	return out


# What Fight.deal makes of n with no crit, no vulnerability.
func _dealt(f: Fight, n: float) -> float:
	var h: FightHero = f.heroes[0]
	return maxf(1.0, JsNum.math_round(n * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg")))


func _near(a: float, b: float, what: String) -> void:
	ok(absf(a - b) < 0.000000001, "%s (%.12f, want %.12f)" % [what, a, b])


func test_each_weapon_and_union_strikes() -> void:
	# The charge: a straight run with a foe just ahead.
	var f: Fight = _fight("ram")
	var e: Foe = _dummy(f, 20.0, 0.0)
	var log: Array[Dictionary] = _walk(f, 120, 1.0, 0.0, [e])
	ok(_count(log, "hit", "ram", e) > 0, "ram tramples a foe ahead")
	ok(_count(log, "fire", "ram") > 0, "ram tells the view it fired")
	# The guard: a hit on her.
	f = _fight("parry")
	e = _dummy(f, 100.0, 0.0)
	_walk(f, 1, 0.0, 0.0)
	f.hurt(f.heroes[0], 50.0)
	log = _walk(f, 1, 0.0, 0.0)
	ok(e.hp < e.max_hp, "parry's riposte strikes a foe 100 units away")
	ok(_count(log, "fire", "parry") > 0, "parry tells the view it fired")
	for id: String in ["gallop", "gate"]:
		f = _fight(id, 1, false, 1, true)
		e = _dummy(f, 100.0, 0.0)
		log = _walk(f, 60, 0.0, 0.0, [e])
		ok(_count(log, "hit", id, e) > 0, "%s strikes a foe 100 units away" % id)
		ok(_count(log, "fire", id) > 0, "%s tells the view it fired" % id)


func test_momentum_builds_spills_and_fades() -> void:
	var f: Fight = _fight("ram")
	var h: FightHero = f.heroes[0]
	_walk(f, 61, 1.0, 0.0)
	var w: WeaponState = h.ws["ram"]
	# The first step only notes where she stands; then 60 steps of real movement, 1.6 s to full.
	var m: float = 0.0
	for i: int in 60:
		m = minf(1.0, m + f.dt / 1.6)
	eq(w.mom, m, "momentum builds 1/1.6 a second while she really moves")
	eq(w.hx, 1.0, "heading east")
	# A sharp turn spills momentum once and the heading snaps.
	_walk(f, 1, 0.0, -1.0)
	m = minf(1.0, m * 0.4 + f.dt / 1.6)
	eq(w.mom, m, "a sharp turn keeps 40%")
	ok(w.hx == 0.0 and w.hy == -1.0, "and the heading snaps north")
	# A gentle turn eases the heading and spills nothing.
	var hy0: float = w.hy
	_walk(f, 1, 1.0, -2.0)
	ok(w.hx > 0.0 and w.hx < 0.45 and w.hy > hy0, "a gentle turn eases the heading (%f, %f)" % [w.hx, w.hy])
	m = minf(1.0, m + f.dt / 1.6)
	eq(w.mom, m, "and spills nothing")
	# Standing, it fades in half a second.
	_walk(f, 2, 0.0, 0.0)
	m = maxf(0.0, maxf(0.0, m - f.dt / 0.5) - f.dt / 0.5)
	eq(w.mom, m, "standing, it fades 2 a second")
	# Level 3 fills in 1.28 s; awakened, a sharp turn spills nothing.
	var g: Fight = _fight("ram", 3, true)
	_walk(g, 41, 1.0, 0.0)
	var gw: WeaponState = g.heroes[0].ws["ram"]
	var gm: float = gw.mom
	_near(gm, 40.0 * g.dt / 1.28, "level 3 fills in 1.28 s")
	_walk(g, 1, -1.0, 0.0)
	_near(gw.mom, gm + g.dt / 1.28, "awakened, a sharp turn spills nothing")
	# Wind Step fills it at once and holds it 0.6 s.
	f.dash(0)
	eq(w.mom, 1.0, "Wind Step fills momentum")
	eq(w.hold, 0.6, "and holds it 0.6 s")
	_walk(f, 30, 0.0, 0.0)
	eq(w.mom, 1.0, "held while standing")
	_walk(f, 10, 0.0, 0.0)
	ok(w.mom < 1.0, "then it fades")


func test_trample_ahead_stuns_and_waits() -> void:
	var f: Fight = _fight("ram")
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 20.0, 0.0)
	var back: Foe = _dummy(f, -30.0, 0.0)
	var hold: Array[Foe] = [e, back]
	var first: float = -1.0
	var hit_m: float = 0.0
	var hits: Array[int] = []
	for k: int in 160:
		var log: Array[Dictionary] = _walk(f, 1, 1.0, 0.0, hold)
		var w: WeaponState = h.ws["ram"]
		var am: Array[float] = _amounts(log, "ram", e)
		if not am.is_empty():
			hits.append(k)
			if first < 0.0:
				first = am[0]
				hit_m = w.mom
				ok(e.statuses.secs("stun") == 0.35, "a trampled foe is stunned 0.35 s (%f)" % e.statuses.secs("stun"))
		if not _amounts(log, "ram", back).is_empty():
			ok(false, "a foe behind her is never trampled")
	ok(hit_m >= 0.5 and hit_m < 0.5 + 2.0 * f.dt / 1.6, "the trample starts at half momentum (%f)" % hit_m)
	eq(first, _dealt(f, Arms.base(f, h, "ram") * (1.2 + 1.8 * hit_m) + 4.0 * h.stats.get_stat("count")),
		"damage: hero damage x (1.2 + 1.8 x momentum) + 4 x count")
	ok(hits.size() >= 3, "trampled again and again (%d)" % hits.size())
	for i: int in range(1, hits.size()):
		ok(hits[i] - hits[i - 1] == 36 or hits[i] - hits[i - 1] == 37, "once per 0.6 s (%d steps)" % (hits[i] - hits[i - 1]))
	eq(back.hp, back.max_hp, "the foe behind her is untouched")


func test_full_charge_speed_and_ring() -> void:
	var f: Fight = _fight("ram", 4)
	var h: FightHero = f.heroes[0]
	var sword: WeaponState = _idle_sword(f)
	var base: float = h.stats.get_stat("speed")
	_walk(f, 110, 1.0, 0.0)
	var w: WeaponState = h.ws["ram"]
	eq(w.mom, 1.0, "full momentum")
	eq(h.stats.get_stat("speed"), base + 0.12 * base, "level 4: 12% faster at full momentum")
	# Three foes trampled in one full charge light one ring, once.
	var foes: Array[Foe] = [_dummy(f, 22.0, -12.0), _dummy(f, 22.0, 0.0), _dummy(f, 22.0, 12.0)]
	_walk(f, 1, 1.0, 0.0, foes)
	ok(w.lit and w.hits >= 3, "three trampled at full speed light the charge (%d)" % w.hits)
	eq(sword.rings, 1, "one ring lit on the broadsword")
	_walk(f, 80, 1.0, 0.0, foes)
	eq(sword.rings, 1, "only once per charge")
	_walk(f, 30, 0.0, 0.0)
	ok(not w.lit, "a stop ends the charge")
	_near(h.stats.get_stat("speed"), base, "and the speed comes off")
	# A charge's speed comes off when the charge is forged away.
	f.dash(0)
	_walk(f, 2, 1.0, 0.0)
	ok(h.stats.get_stat("speed") > base, "full again after Wind Step")
	h.armory.weapons.erase("ram")
	_walk(f, 1, 0.0, 0.0)
	_near(h.stats.get_stat("speed"), base, "the speed comes off when the charge is gone")
	eq(h.spd[ArmsHero4.Spd.RAM], 0.0, "and nothing is left counted")


func test_parry_blocks_and_ripostes() -> void:
	var f: Fight = _fight("parry")
	var h: FightHero = f.heroes[0]
	var sword: WeaponState = _idle_sword(f)
	var e: Foe = _dummy(f, 100.0, 0.0)
	_walk(f, 1, 0.0, 0.0)
	var w: WeaponState = h.ws["parry"]
	ok(w.up and w.left == 1 and h.ward, "the guard is up at once and raises the ward")
	var hp: float = h.hp
	f.hurt(h, 50.0)
	eq(h.hp, hp, "the guard blocks the hit")
	eq(f.support_by["parry"]["Ward blocks"], 1.0, "the guard gets credit")
	eq(e.max_hp - e.hp, _dealt(f, Arms.base(f, h, "parry") * 4.5 + 4.0 * h.stats.get_stat("count")),
		"the riposte strikes hero damage x 4.5 + 4 x count")
	eq(e.statuses.secs("stun"), 0.5, "and stuns 0.5 s")
	eq(sword.rings, 2, "and lights two rings")
	ok(not w.up and not h.ward, "the guard breaks")
	eq(w.t, maxf(4.0, 9.0 / h.stats.get_stat("haste")), "and returns in 9 s")
	var n: int = 0
	while not w.up and n < 700:
		_walk(f, 1, 0.0, 0.0)
		n += 1
	ok(n >= 539 and n <= 541, "the guard returns after 9 s (%d steps)" % n)
	ok(h.ward, "and the ward with it")
	eq(h.roared, -9.0, "a plain riposte is no roar")
	# Level 3 heals 4 and reaches 20% farther; level 5 lights three rings.
	var g: Fight = _fight("parry", 5)
	var gh: FightHero = g.heroes[0]
	var gs: WeaponState = _idle_sword(g)
	var far: Foe = _dummy(g, 0.0, 0.0)
	far.x = gh.x + 170.0 + far.r
	_walk(g, 1, 0.0, 0.0)
	gh.hp = gh.stats.get_stat("max") - 100.0
	g.hurt(gh, 50.0)
	eq(gh.hp, gh.stats.get_stat("max") - 96.0, "level 3: the riposte restores 4 health")
	ok(far.hp < far.max_hp, "level 3: it reaches 180 units")
	eq(gs.rings, 3, "level 5: three rings")
	eq(gh.ws["parry"].t, maxf(4.0, 7.0 / gh.stats.get_stat("haste")), "level 4: the guard returns in 7 s")
	var near: Fight = _fight("parry", 2)
	var ne: Foe = _dummy(near, 0.0, 0.0)
	ne.x = near.heroes[0].x + 170.0 + ne.r
	_walk(near, 1, 0.0, 0.0)
	near.hurt(near.heroes[0], 50.0)
	eq(ne.hp, ne.max_hp, "level 2: 170 units is out of reach")


func test_awakened_guard_blocks_twice_and_roars() -> void:
	var f: Fight = _fight("parry", 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	_walk(f, 1, 0.0, 0.0)
	var w: WeaponState = h.ws["parry"]
	eq(w.left, 2, "awakened, the guard blocks two hits")
	f.hurt(h, 50.0)
	eq(h.roared, f.time(), "the riposte is a roar")
	eq(e.statuses.secs("stun"), 0.6, "with the roar's stun")
	ok(w.up and w.left == 1 and not h.ward, "one block left")
	_walk(f, 1, 0.0, 0.0, [e])
	ok(h.ward, "the ward is raised again")
	_walk(f, 30, 0.0, 0.0, [e])
	var hp: float = h.hp
	f.hurt(h, 50.0)
	eq(h.hp, hp, "the second hit is blocked too")
	ok(not w.up, "then the guard breaks")
	eq(e.max_hp - e.hp, 2.0 * _dealt(f, Arms.base(f, h, "parry") * 4.5 + 4.0 * h.stats.get_stat("count")),
		"two ripostes struck")


func test_banner_after_a_roar_and_roar_sets_it() -> void:
	var f: Fight = _fight("ringdao")
	var h: FightHero = f.heroes[0]
	h.armory.passives["banner"] = 2
	var e: Foe = _dummy(f, 100.0, 0.0)
	var dmg0: float = h.stats.get_stat("dmg_mul")
	var sp0: float = h.stats.get_stat("speed")
	_walk(f, 1, 0.0, 0.0, [e])
	var w: WeaponState = h.ws["ringdao"]
	eq(h.stats.get_stat("dmg_mul"), dmg0, "no banner before a roar")
	w.rings = 9
	w.t = 0.0
	_walk(f, 1, 0.0, 0.0, [e])
	eq(w.rings, 0, "the broadsword roars")
	var at: int = f.steps
	eq(h.roared, f.time(), "and the roar is noted")
	_walk(f, 1, 0.0, 0.0, [e])
	_near(h.stats.get_stat("dmg_mul"), dmg0 * 1.12, "level 2: 12% more damage after a roar")
	_near(h.stats.get_stat("speed"), sp0 + 0.06 * sp0, "and 6% faster")
	_walk(f, at + 238 - f.steps, 0.0, 0.0, [e])
	ok(h.banner_mul > 1.0, "still on just under 4 s later")
	_walk(f, 3, 0.0, 0.0, [e])
	eq(h.banner_mul, 1.0, "off after 4 s")
	_near(h.stats.get_stat("dmg_mul"), dmg0, "damage back")
	_near(h.stats.get_stat("speed"), sp0, "speed back")
	eq(h.spd[ArmsHero4.Spd.BANNER], 0.0, "nothing left counted")


func test_escort_heals_on_roars_at_three_stars() -> void:
	for stars: int in [1, 3]:
		var f: Fight = _fight("gate", 1, false, stars, true)
		var h: FightHero = f.heroes[0]
		var foes: Array[Foe] = [_dummy(f, 60.0, 0.0), _dummy(f, -60.0, 0.0), _dummy(f, 0.0, 60.0)]
		_walk(f, 1, 0.0, 0.0, foes)
		var w: WeaponState = h.ws["gate"]
		w.g = 1
		w.t = 1000.0
		_walk(f, 1, 0.0, 0.0, foes)
		h.hp = h.stats.get_stat("max") - 100.0
		f.hurt(h, 50.0)
		eq(h.hp, h.stats.get_stat("max") - (94.0 if stars == 3 else 100.0),
			"%d stars: a counter-roar striking three heals %d" % [stars, 6 if stars == 3 else 0])


func test_gallop_cleaves_lights_rings_by_distance_and_roars() -> void:
	var f: Fight = _fight("gallop", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	var log: Array[Dictionary] = _walk(f, 1, 0.0, 0.0, [e])
	var w: WeaponState = h.ws["gallop"]
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var am: Array[float] = _amounts(log, "gallop", e)
	ok(am.size() == 1 and am[0] == _dealt(f, hd * 5.2), "the cleave strikes 5.2 x hero damage")
	eq(w.rings, 1, "and lights a ring")
	eq(w.t, 0.8 / h.stats.get_stat("haste"), "every 0.8 s")
	# Six rings: the roar, nine crescents, a surge.
	w.rings = 6
	w.t = 1000.0
	var shots: int = f.hero_shots.size()
	log = _walk(f, 1, 0.0, 0.0, [e])
	eq(_amounts(log, "gallop", e)[0], _dealt(f, hd * 9.0), "six rings: the roar strikes 9 x hero damage")
	eq(e.statuses.secs("stun"), 0.7, "and stuns 0.7 s")
	eq(f.hero_shots.size() - shots, 9, "nine crescents")
	ok(w.rings == 0 and w.mom == 1.0 and w.hold == 2.0 and w.surge == 2.0, "rings spent, momentum full and held, a surge")
	eq(h.roared, f.time(), "the roar is noted")
	var sp: float = h.stats.get_stat("speed")
	_walk(f, 1, 0.0, 0.0, [e])
	_near(h.stats.get_stat("speed"), sp + 0.15 * sp, "the surge: 15% faster")
	# Distance at full momentum lights rings: one each 110 units.
	var g: Fight = _fight("gallop", 1, false, 1, true)
	var gh: FightHero = g.heroes[0]
	_walk(g, 1, 0.0, 0.0)
	var gw: WeaponState = gh.ws["gallop"]
	gw.mom = 1.0
	gw.hold = 100.0
	var moved: float = 0.0
	for k: int in 150:
		_walk(g, 1, 1.0, 0.0)
		moved += gw.mv
	eq(gw.rings, int(moved / 110.0), "one ring per 110 units at full speed (%f units)" % moved)
	ok(gw.rings >= 2, "rings lit by running (%d)" % gw.rings)


func test_dash_cuts_and_lights() -> void:
	var f: Fight = _fight("gallop", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	_walk(f, 1, 0.0, 0.0)
	var w: WeaponState = h.ws["gallop"]
	w.t = 1000.0
	var e: Foe = _dummy(f, 100.0, 0.0)
	f.dash(0)
	eq(e.max_hp - e.hp, _dealt(f, ArmsUnion._hero_dmg(f, h) * 4.4), "Wind Step cuts 4.4 x hero damage along its path")
	ok(w.rings == 1 and w.mom == 1.0 and w.hold == 0.6, "lights a ring, fills and holds momentum")
	var hp: float = e.hp
	f.dash(0)
	eq(e.hp, hp, "a foe is cut once per 0.3 s")
	var g: Fight = _fight("gate", 1, false, 1, true)
	var gh: FightHero = g.heroes[0]
	_walk(g, 1, 0.0, 0.0)
	var gw: WeaponState = gh.ws["gate"]
	gw.t = 1000.0
	var ge: Foe = _dummy(g, 100.0, 0.0)
	gw.lit_n = 2
	g.dash(0)
	eq(ge.max_hp - ge.hp, _dealt(g, ArmsUnion._hero_dmg(g, gh) * 4.7), "the gate's Wind Step cuts 4.7 x hero damage")
	ok(gw.rings == 1 and gw.lit_n == 3 and gw.g == 1, "lights a ring, and the third raises a guard")
	# The charge: momentum only.
	var r: Fight = _fight("ram")
	var re: Foe = _dummy(r, 100.0, 0.0)
	_walk(r, 1, 0.0, 0.0)
	r.dash(0)
	eq(re.hp, re.max_hp, "the charge alone cuts nothing")


func test_gate_guards_counter_fury_and_roar() -> void:
	var f: Fight = _fight("gate", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	var hd: float = ArmsUnion._hero_dmg(f, h)
	var log: Array[Dictionary] = _walk(f, 1, 0.0, 0.0, [e])
	var w: WeaponState = h.ws["gate"]
	eq(_amounts(log, "gate", e)[0], _dealt(f, hd * 5.6), "the cleave strikes 5.6 x hero damage")
	ok(w.rings == 1 and w.lit_n == 1 and w.g == 0, "and lights a ring")
	eq(w.t, 0.85 / h.stats.get_stat("haste"), "every 0.85 s")
	log = _walk(f, 120, 0.0, 0.0, [e])
	eq(w.lit_n, 3, "three cleaves, three rings")
	eq(w.g, 1, "every third ring a guard")
	ok(h.ward, "a guard raises the ward")
	ok(h.armory.grant("shield"), "take the shield while the gate is guarding")
	f._armory_events(h)
	# A blocked hit: the counter-roar, then fury.
	var hp: float = h.hp
	f.hurt(h, 50.0)
	eq(h.hp, hp, "blocked")
	eq(f.support_by["gate"]["Ward blocks"], 1.0, "the gate raised this ward")
	ok(not f.support_by.has("shield"), "no second owner for a single blocked hit")
	ok(w.g == 0 and w.fury == 3.0 and h.roared == f.time(), "a guard spent on the counter-roar, fury for 3 s")
	eq(e.statuses.secs("stun"), 0.7, "the counter stuns 0.7 s")
	w.t = 0.0
	log = _walk(f, 12, 0.0, 0.0, [e])
	var am: Array[float] = _amounts(log, "gate", e)
	ok(am.has(_dealt(f, hd * 5.6)) and am.has(_dealt(f, hd * 5.6 * 0.6)), "in fury each cleave echoes at 60%")
	# Nine rings: the great roar.
	w.rings = 9
	w.t = 1000.0
	log = _walk(f, 1, 0.0, 0.0, [e])
	eq(_amounts(log, "gate", e)[0], _dealt(f, hd * 11.0), "nine rings: the great roar strikes 11 x hero damage")
	ok(w.rings == 0 and e.statuses.secs("stun") == 0.8, "spends the rings and stuns 0.8 s")
	# No guard: a hit is not countered.
	h.ward = true
	var before: float = e.hp
	f.hurt(h, 50.0)
	eq(e.hp, before, "no guard, no counter")


func test_hero_weapons4_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(59, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 6, 5)
	var b: Fight = Fight.new(59, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 6, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		h.armory.weapons.clear()
		h.armory.weapons["ram"] = 5
		h.armory.awake["ram"] = true
		h.armory.weapons["parry"] = 5
		h.armory.awake["parry"] = true
		h.armory.passives["banner"] = 5
		h.armory.fused["gallop"] = true
		h.armory.fused["gate"] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	var wards: int = 0
	for k: int in 120 * 60:
		# Runs of two seconds, turning a quarter each time, a Wind Step in each; a second standing every eight.
		var leg: int = floori(k / 120.0) % 4
		var mx: float = [1.0, 0.0, -1.0, 0.0][leg]
		var my: float = [0.0, 1.0, 0.0, -1.0][leg]
		if k % 480 >= 420:
			mx = 0.0
			my = 0.0
		for f: Fight in [a, b]:
			f.set_move(0, mx, my)
			if k % 120 == 60:
				f.dash(0)
		a.step()
		b.step()
		for ev: Dictionary in a.events:
			if ev["type"] == "ward":
				wards += 1
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with the charge, guard, banner, gallop and gate")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in ["ram", "parry", "gallop", "gate"]:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	ok(wards > 0, "the ward took hits (%d)" % wards)
	print("INFO hero weapons 4: 120 s with the charge, guard, banner, gallop and gate on one hero, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
