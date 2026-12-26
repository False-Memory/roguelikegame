extends PortTest
## The seven signature weapons firing (godot/fight/arms.gd, numbers in data/fight/weapons.json).

const SIGS: Array[String] = ["sword", "fan", "staff", "daggers", "guqin", "brush", "ringdao"]


# A fight for hero hero_i with no foes yet; the hero cannot fall.
func _fight(hero_i: int, stars: int = 1, mods: Array = [], seed32: int = 5) -> Fight:
	var all: Array = [["max", "=", 1000000000.0], ["crit", "=", 0.0]]
	all.append_array(mods)
	var f: Fight = Fight.new(seed32, 0, 0, all, [], hero_i, stars)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	return f


# A foe that does not die, at (dx, dy) from the hero.
func _dummy(f: Fight, dx: float, dy: float) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = 1000000000.0
	e.max_hp = e.hp
	return e


func _num(f: Fight, id: String, key: String) -> float:
	var g: Dictionary = f.data.weapons[id]
	var v: float = g[key]
	return v


func _hits(log: Array[Dictionary], source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func _steps(f: Fight, n: int, log: Array[Dictionary]) -> void:
	for i: int in n:
		f.step()
		log.append_array(f.events)


func test_every_hero_fires_their_signature() -> void:
	for i: int in SIGS.size():
		var id: String = SIGS[i]
		var f: Fight = _fight(i)
		_dummy(f, 90.0, 0.0)
		var log: Array[Dictionary] = []
		_steps(f, 120, log)
		var fired: int = 0
		for ev: Dictionary in log:
			if ev["type"] == "fire" and ev["source"] == id:
				fired += 1
		ok(fired > 0, id + " fires")
		var dealt: float = f.damage_by.get(id, 0.0)
		ok(dealt > 0.0, id + " deals damage")


func test_sword_blade() -> void:
	var f: Fight = _fight(0)
	var e: Foe = _dummy(f, 300.0, 0.0)
	f.step()
	eq(f.hero_shots.size(), 1, "one blade at level 1")
	var s: Attack = f.hero_shots[0]
	eq(s.v, _num(f, "sword", "v"), "at the blade's speed")
	eq(s.pierce, 2, "piercing two more foes")
	var w: WeaponState = f.heroes[0].ws["sword"]
	eq(w.t, _num(f, "sword", "cd"), "and the cooldown starts")
	var log: Array[Dictionary] = []
	_steps(f, 40, log)
	ok(_hits(log, "sword", e) >= 1, "the blade reaches the foe")
	eq(f.damage_by["sword"], 13.0, "for the hero's damage (13)")
	f.heroes[0].armory.weapons["sword"] = 3
	f.heroes[0].armory.awake["sword"] = true
	for k: int in 40:
		f.step()
		if f.heroes[0].ws["sword"].t > 0.4:
			break
	var heaven: int = 0
	var blades: int = 0
	for x: Attack in f.hero_shots:
		if x.age <= f.dt:
			if x.look == "heaven":
				heaven += 1
			elif x.look == "blade":
				blades += 1
	eq(blades, 2, "level 3 fires two blades")
	eq(heaven, 5, "awakened, five more")


func test_thousand_blades_at_three_stars() -> void:
	var f: Fight = _fight(0, 3)
	_dummy(f, 300.0, 0.0)
	var most: int = 0
	for k: int in 150:
		f.step()
		most = maxi(most, f.hero_shots.size())
	ok(most >= 8, "every fourth strike adds a ring of eight blades")


func test_fan_petals_come_back() -> void:
	var f: Fight = _fight(1)
	_dummy(f, 250.0, 0.0)
	f.step()
	eq(f.hero_shots.size(), 3, "three petals")
	var s: Attack = f.hero_shots[0]
	for k: int in 36:
		f.step()
	ok(s.back, "a petal turns back after its time out")
	var h: FightHero = f.heroes[0]
	var to_hero: float = Arms.angle_to(s.x, s.y, h.x, h.y)
	ok(absf(Arms.angle_diff(s.a, to_hero)) < 0.000001, "and flies at the hero")
	for k: int in 120:
		f.step()
	ok(s.life <= 0.0, "it ends at the hero or when its time is up")


func test_staff_sweeps_and_stuns_at_three_stars() -> void:
	var f: Fight = _fight(2, 3)
	var e: Foe = _dummy(f, 60.0, 0.0)
	var log: Array[Dictionary] = []
	var stunned: bool = false
	for k: int in 200:
		f.step()
		log.append_array(f.events)
		stunned = stunned or e.statuses.has("stun")
	ok(_hits(log, "staff", e) >= 3, "the staff sweeps around the hero")
	ok(stunned, "every third sweep stuns")
	var g: Fight = _fight(2, 1)
	var b: Foe = _dummy(g, 60.0, 0.0)
	var none: bool = false
	for k: int in 200:
		g.step()
		none = none or b.statuses.has("stun")
	ok(not none, "not below three stars")


func test_daggers_pair_and_ricochet() -> void:
	var f: Fight = _fight(3)
	_dummy(f, 200.0, 0.0)
	f.step()
	eq(f.hero_shots.size(), 2, "two daggers at level 1")
	eq(f.hero_shots[0].v, _num(f, "daggers", "v"), "fast")
	var g: Fight = _fight(3)
	g.heroes[0].armory.awake["daggers"] = true
	var a: Foe = _dummy(g, 200.0, 0.0)
	var b: Foe = _dummy(g, 200.0, 150.0)
	var log: Array[Dictionary] = []
	g.step()
	eq(g.hero_shots.size(), 5, "awakened, five")
	_steps(g, 30, log)
	ok(_hits(log, "daggers", a) >= 1 and _hits(log, "daggers", b) >= 1, "a dagger bounces to the next foe")


func test_guqin_faster_standing_still() -> void:
	var f: Fight = _fight(4)
	_dummy(f, 200.0, 0.0)
	f.step()
	var w: WeaponState = f.heroes[0].ws["guqin"]
	eq(w.t, _num(f, "guqin", "cd"), "a note at the normal pace first")
	var s: Attack = f.hero_shots[0]
	var r0: float = s.r
	f.step()
	ok(s.r > r0, "the wave widens as it flies")
	var fast: float = _num(f, "guqin", "cd") / _num(f, "guqin", "still_fast")
	var seen: bool = false
	for k: int in 120:
		var t0: float = w.t
		f.step()
		if w.t > t0 and w.t == fast:
			seen = true
	ok(seen, "standing still half a second plays faster")


func test_brush_trail_and_flick() -> void:
	var f: Fight = _fight(5)
	f.set_move(0, 1.0, 0.0)
	for k: int in 60:
		f.step()
	# 59 steps of 195/60 units after the first: 191.75 units, a dot every 20.
	eq(f.hero_zones.size(), 9, "walking lays an ink dot every 20 units")
	var z: Attack = f.hero_zones[0]
	eq(z.look, "ink", "plain ink at level 1")
	var g: Fight = _fight(5)
	var e: Foe = _dummy(g, 200.0, 0.0)
	var log: Array[Dictionary] = []
	_steps(g, 30, log)
	ok(_hits(log, "brush", e) >= 1, "standing, ink is flicked at the nearest foe")
	ok(e.statuses.has("slow"), "and slows it")


func test_brush_dots_burst() -> void:
	var f: Fight = _fight(5)
	var e: Foe = _dummy(f, 60.0, 0.0)
	e.speed = 0.0
	f.set_move(0, 1.0, 0.0)
	var log: Array[Dictionary] = []
	_steps(f, 60, log)
	f.set_move(0, 0.0, 0.0)
	_steps(f, 60, log)
	ok(_hits(log, "brush", e) >= 2, "the trail strikes the foe it was laid over")


func test_final_stroke_at_three_stars() -> void:
	var f: Fight = _fight(5, 3)
	f.step()
	var before: int = f.hero_zones.size()
	ok(f.dash(0), "a Wind Step")
	eq(f.hero_zones.size() - before, 9, "lays nine heavy dots")
	eq(f.hero_zones[f.hero_zones.size() - 1].look, "inkheavy", "heavy ink")
	var g: Fight = _fight(5, 1)
	g.step()
	var b0: int = g.hero_zones.size()
	g.dash(0)
	eq(g.hero_zones.size(), b0, "not below three stars")


func test_ringdao_rings_and_roar() -> void:
	var f: Fight = _fight(6, 3, [["max", "=", 100.0]])
	var e: Foe = _dummy(f, 60.0, 0.0)
	var h: FightHero = f.heroes[0]
	var most: int = 0
	var roared: bool = false
	var stunned: bool = false
	for k: int in 900:
		h.hp = 50.0
		f.step()
		var w: WeaponState = h.ws["ringdao"]
		if w.rings == 0 and most == 9 and not roared:
			roared = true
			stunned = e.statuses.has("stun")
			ok(h.hp > 50.0, "the roar heals Yan Zhaoxue at three stars")
		most = maxi(most, w.rings)
	eq(most, 9, "each cleave lights a ring, up to nine")
	ok(roared, "with nine lit, the next strike is the roar")
	ok(stunned, "which stuns")


func test_ringdao_wind_step_cut() -> void:
	var f: Fight = _fight(6)
	var e: Foe = _dummy(f, 60.0, 0.0)
	f.step()
	var w: WeaponState = f.heroes[0].ws["ringdao"]
	var rings: int = w.rings
	var hits: float = f.damage_by.get("ringdao", 0.0)
	f.heroes[0].dx = 1.0
	f.heroes[0].dy = 0.0
	ok(f.dash(0), "a Wind Step")
	var after: float = f.damage_by.get("ringdao", 0.0)
	ok(after > hits, "cuts the foe on its path")
	eq(w.rings, rings + 1, "and lights a ring")
	ok(e.hp < e.max_hp, "the foe was struck")


func test_weapons_are_repeatable() -> void:
	for i: int in SIGS.size():
		var a: Fight = Fight.new(21, 0, 0, [["max", "=", 1000000000.0]], [], i, 3)
		var b: Fight = Fight.new(21, 0, 0, [["max", "=", 1000000000.0]], [], i, 3)
		for k: int in 1800:
			var mx: float = 1.0 if k % 240 < 120 else -1.0
			a.set_move(0, mx, 0.0)
			b.set_move(0, mx, 0.0)
			if k % 200 == 100:
				a.dash(0)
				b.dash(0)
			a.step()
			b.step()
		eq(a.damage_total, b.damage_total, SIGS[i] + ": same seed, same damage")
		eq(a.kills, b.kills, SIGS[i] + ": same kills")
		ok(a.kills > 10, SIGS[i] + " clears foes over 30 s (" + str(a.kills) + ")")


# Speed: all seven signature weapons at level 5, awakened, in one hero's hands (more than a run allows), walking
# back and forth through stage 1 for 3 minutes. Prints the time a step; the mark is about 16 ms for a whole frame.
func test_speed_with_every_weapon() -> void:
	var f: Fight = Fight.new(31, 0, 0, [["max", "=", 1000000000.0]], [], 0, 5)
	var h: FightHero = f.heroes[0]
	for id: String in SIGS:
		h.armory.weapons[id] = 5
		h.armory.awake[id] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	var shots: int = 0
	var zones: int = 0
	for k: int in 180 * 60:
		f.set_move(0, 1.0 if k % 480 < 240 else -1.0, 0.0)
		f.step()
		most = maxi(most, f.foes.size())
		shots = maxi(shots, f.hero_shots.size())
		zones = maxi(zones, f.hero_zones.size())
	var us: int = Time.get_ticks_usec() - t0
	ok(f.kills > 100, "the weapons clear the crowd (%d kills)" % f.kills)
	print("INFO weapons: 180 s with all seven weapons took %.2f s (%.3f ms a step, up to %d foes, %d shots, %d zones, %d kills)"
		% [us / 1e6, us / 1000.0 / f.steps, most, shots, zones, f.kills])


func test_pierce_mark_and_ring_band() -> void:
	# A level 1 blade pierces two more foes: three in its line, not the fourth.
	var f: Fight = _fight(0)
	var row: Array[Foe] = []
	for i: int in 4:
		var e: Foe = _dummy(f, 150.0 + 60.0 * i, 0.0)
		e.speed = 0.0
		row.append(e)
	f.step()
	var s: Attack = f.hero_shots[0]
	for k: int in 60:
		if s.life <= 0.0:
			break
		f.step()
	var struck: int = 0
	for e: Foe in row:
		if e.hp < e.max_hp:
			struck += 1
	eq(struck, 3, "a blade with pierce 2 strikes three foes")
	# Assassin's Mark: more damage on a foe at full health.
	var g: Fight = _fight(0)
	g.heroes[0].armory.passives["mark"] = 2
	var m: Foe = _dummy(g, 300.0, 0.0)
	eq(Arms.hit(g, g.heroes[0], m, 100.0, "test"), 116.0, "Mark level 2: +16% on a foe at full health")
	m.hp = m.max_hp * 0.5
	eq(Arms.hit(g, g.heroes[0], m, 100.0, "test"), 100.0, "nothing extra below 70% health")
	# A Flowing Water ring strikes only its own band.
	var q: Fight = _fight(4)
	var near: Foe = _dummy(q, 30.0, 0.0)
	var far: Foe = _dummy(q, 150.0, 0.0)
	Arms._qin_ring(q, q.heroes[0], q.heroes[0].x, q.heroes[0].y, 180.0, 10.0)
	ok(near.hp == near.max_hp, "a foe inside the band's inner edge is not struck")
	ok(far.hp < far.max_hp, "a foe in the band is")
