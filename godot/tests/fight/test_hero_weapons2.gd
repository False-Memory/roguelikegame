extends PortTest
## Su Wanqing's Held Chord, Dome of Silence, Quiet Mind, High Mountain, Flowing Water and Hall of Echoes
## (godot/fight/arms_hero2.gd, numbers in data/fight/weapons.json).


# A fight with no foes yet, Su Wanqing (stars) holding only weapon id at level lv (or union id when union); she
# cannot fall and never crits.
func _fight(id: String, lv: int = 1, awake: bool = false, stars: int = 1, union: bool = false) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], 4, stars)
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


# Walks (x, y) for steps steps (0, 0: stands), keeping foe e (if any) at the same place beside her.
func _walk(f: Fight, steps: int, mx: float, my: float, e: Foe = null, dx: float = 0.0, dy: float = 0.0) -> Array[Dictionary]:
	var h: FightHero = f.heroes[0]
	var log: Array[Dictionary] = []
	f.set_move(0, mx, my)
	for i: int in steps:
		f.step()
		log.append_array(f.events)
		if e != null:
			e.x = h.x + dx
			e.y = h.y + dy
			e.kx = 0.0
			e.ky = 0.0
	f.set_move(0, 0.0, 0.0)
	return log


func _count(log: Array[Dictionary], type: String, source: String, foe: Foe = null) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and ev["source"] == source and (foe == null or ev["foe"] == foe):
			c += 1
	return c


func test_each_weapon_and_union_strikes() -> void:
	var cases: Array = [["chord", false], ["hush", false], ["duet", true], ["echo", true]]
	for c: Array in cases:
		var id: String = c[0]
		var union: bool = c[1]
		var f: Fight = _fight(id, 1, false, 1, union)
		var e: Foe = _dummy(f, 100.0, 0.0)
		# Walk a little (the chord charges, the duet gathers notes), then stand.
		var log: Array[Dictionary] = _walk(f, 90, 0.0, 1.0, e, 100.0, 0.0)
		log.append_array(_walk(f, 300, 0.0, 0.0, e, 100.0, 0.0))
		# Walk again (the dome shatters).
		log.append_array(_walk(f, 30, 0.0, 1.0, e, 100.0, 0.0))
		ok(_count(log, "hit", id, e) > 0, "%s strikes a foe 100 units away" % id)
		ok(_count(log, "fire", id) > 0, "%s tells the view it fired" % id)


func test_tracker_moving_still_and_dash() -> void:
	var f: Fight = _fight("chord")
	var h: FightHero = f.heroes[0]
	_walk(f, 30, 1.0, 0.0)
	ok(h.walking, "walking counts as moving")
	ok(absf(h.walk_t - 29.0 / 60.0) < 0.000001 or absf(h.walk_t - 30.0 / 60.0) < 0.000001, "seconds moving counted (%f)" % h.walk_t)
	eq(h.still, 0.0, "and not still")
	_run(f, 40)
	ok(not h.walking and h.still > 0.5, "standing, the stillness counts up (%f)" % h.still)
	# A jump of more than 300 units in one tick is a teleport, not a step.
	h.x += 400.0
	_run(f, 1)
	ok(not h.walking, "a teleport is not a step")
	f.dash(0)
	eq(h.dash_at, f.time(), "Wind Step is stamped for the dome")
	# Another hero has no tracker.
	var g: Fight = Fight.new(5, 0, 0, [], [], 0, 1)
	g.set_move(0, 1.0, 0.0)
	_run(g, 10)
	ok(not g.heroes[0].walking and g.heroes[0].still == 0.0, "only Su Wanqing is tracked")


func test_chord_charges_while_moving_and_rings_on_stop() -> void:
	var f: Fight = _fight("chord", 4)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	var w: WeaponState = null
	var log: Array[Dictionary] = _walk(f, 60, 0.0, 1.0, e, 100.0, 0.0)
	w = h.ws["chord"]
	ok(w.charge > 0.45 and w.charge < 0.55, "level 3: two seconds to full, half after one second walking (%f)" % w.charge)
	eq(_count(log, "hit", "chord", e), 0, "no ring while she walks")
	log = _walk(f, 70, 0.0, 1.0, e, 100.0, 0.0)
	eq(w.charge, 1.0, "full after two seconds")
	log = _run(f, 6)
	eq(_count(log, "hit", "chord", e), 0, "she has to stand 0.12 s first")
	log = _run(f, 4)
	eq(_count(log, "hit", "chord", e), 1, "then the full chord rings")
	eq(w.charge, 0.0, "and the charge is spent")
	ok(e.statuses.has("stun"), "level 4: a full chord stuns")
	log = _run(f, 30)
	eq(_count(log, "hit", "chord", e), 1, "and rings a second time 0.3 s later")
	# A short walk does not ring (less than a quarter charge).
	var g: Fight = _fight("chord", 1)
	var ge: Foe = _dummy(g, 100.0, 0.0)
	_walk(g, 20, 0.0, 1.0, ge, 100.0, 0.0)
	var glog: Array[Dictionary] = _run(g, 30)
	eq(_count(glog, "hit", "chord", ge), 0, "a chord charged under a quarter does not ring")


func test_chord_high_mountain_and_mountain_echo() -> void:
	var f: Fight = _fight("chord", 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	_walk(f, 160, 0.0, 1.0, e, 100.0, 0.0)
	var log: Array[Dictionary] = _walk(f, 160, 0.0, 0.0, e, 100.0, 0.0)
	eq(_count(log, "hit", "chord", e), 5, "High Mountain: a full chord and four fading echoes")
	var g: Fight = _fight("chord", 1, false, 3)
	var gh: FightHero = g.heroes[0]
	var ge: Foe = _dummy(g, 100.0, 0.0)
	var glog: Array[Dictionary] = []
	for k: int in 3:
		_walk(g, 60, 0.0, 1.0 if k % 2 == 0 else -1.0, ge, 100.0, 0.0)
		glog.append_array(_walk(g, 40, 0.0, 0.0, ge, 100.0, 0.0))
	eq(_count(glog, "hit", "chord", ge), 3, "three chords, no pull")
	_walk(g, 60, 0.0, -1.0, ge, 100.0, 0.0)
	# The fourth chord: the foe is let go; the ring pushes it away, the pull 0.4 s later draws it back.
	var pulled: bool = false
	for k: int in 40:
		var kx: float = ge.kx
		g.step()
		glog.append_array(g.events)
		if _count(g.events, "hit", "chord", ge) == 1 and _count(glog, "hit", "chord", ge) == 5:
			pulled = ge.kx < kx and ge.x > gh.x
	eq(_count(glog, "hit", "chord", ge), 5, "Mountain Echo (three stars): the fourth chord returns as a pull")
	ok(pulled, "and pulls the foe toward her")
	ok(h.ws.has("chord"), "the chord was held")


func test_hush_grows_slows_dissolves_and_breaks() -> void:
	var f: Fight = _fight("hush", 4)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	var log: Array[Dictionary] = _run(f, 160)
	var w: WeaponState = h.ws["hush"]
	eq(w.grow, 1.0, "level 3: full in 2.5 s")
	ok(absf(w.dome_r - (70.0 + 120.0) * 1.15) < 0.000001, "and 15%% wider (%f)" % w.dome_r)
	ok(_count(log, "hit", "hush", e) >= 5, "the dome ticks every 0.5 s")
	ok(e.statuses.has("slow"), "and slows")
	var shot: Attack = f.shoot(h.x + 50.0, h.y, PI, 0.0, 5.0, "arrow")
	_run(f, 1)
	ok(shot.ended and shot.dmg == 0.0, "an arrow inside the dome dissolves")
	eq(f.support_by["hush"]["Shots dissolved"], 1.0, "the dome gets credit for the intercepted arrow")
	var hp: float = e.hp
	log = _walk(f, 3, 0.0, 1.0)
	ok(e.hp < hp and e.statuses.has("stun"), "moving shatters the full dome: a blast that stuns at level 4")
	eq(w.grow, 0.0, "and the dome is gone")
	# A dome under 0.3 grown breaks without a blast.
	var g: Fight = _fight("hush")
	var ge: Foe = _dummy(g, 60.0, 0.0)
	_run(g, 40)
	var ghp: float = ge.hp
	var glog: Array[Dictionary] = _walk(g, 3, 0.0, 1.0)
	eq(_count(glog, "fire", "hush"), 0, "a small dome only fades")
	ok(ge.hp == ghp, "and strikes nothing (%f)" % (ghp - ge.hp))


func test_hush_silence_before_thunder() -> void:
	var f: Fight = _fight("hush", 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	_run(f, 200)
	var w: WeaponState = h.ws["hush"]
	f.set_move(0, 0.0, 1.0)
	f.dash(0)
	_run(f, 6)
	ok(w.grow > 0.9, "awakened: Wind Step does not break the dome")
	var log: Array[Dictionary] = _run(f, 20)
	f.set_move(0, 0.0, 0.0)
	eq(w.grow, 0.0, "walking on shatters it")
	var waves: int = 0
	for s: Attack in f.hero_shots:
		if s.source == "hush":
			waves += 1
	eq(waves, 8, "and eight sound waves fly out")
	ok(_count(log, "hit", "hush", e) >= 1, "the shatter strikes")


func test_calm_lingers_and_strikes_harder() -> void:
	var f: Fight = _fight("chord")
	var h: FightHero = f.heroes[0]
	h.armory.passives["calm"] = 2
	var base: float = h.stats.get_stat("dmg_mul")
	_run(f, 40)
	ok(absf(h.stats.get_stat("dmg_mul") - base * 1.08) < 0.000001, "Quiet Mind 2: +8% damage while still")
	eq(h.calm, 0.5, "stillness lingers 0.5 s")
	_walk(f, 15, 1.0, 0.0)
	ok(h.calm > 0.0 and absf(h.stats.get_stat("dmg_mul") - base * 1.08) < 0.000001, "still strong a moment after moving")
	_walk(f, 30, 1.0, 0.0)
	eq(h.calm, 0.0, "the lingering ends")
	ok(absf(h.stats.get_stat("dmg_mul") - base) < 0.000001, "and the damage goes back")
	# The lingering stillness quickens the guqin.
	var g: Fight = _fight("guqin", 1, false, 1)
	var gh: FightHero = g.heroes[0]
	gh.armory.passives["calm"] = 5
	_dummy(g, 100.0, 0.0)
	_run(g, 40)
	var gw: WeaponState = gh.ws["guqin"]
	_walk(g, 2, 1.0, 0.0)
	gw.t = 0.0
	_walk(g, 1, 1.0, 0.0)
	var cd: float = 0.8 / 1.3
	ok(absf(gw.t - cd) < 0.000001, "walking with Quiet Mind lingering, the guqin plays faster (%f)" % gw.t)


func test_duet_notes_burst_and_still_play() -> void:
	var f: Fight = _fight("duet", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	_walk(f, 60, 0.0, 1.0, e, 100.0, 0.0)
	var w: WeaponState = h.ws["duet"]
	ok(absf(w.notes - 3.4) < 0.001 or absf(w.notes - 59.0 * 3.4 / 60.0) < 0.001, "notes gather as she walks (%f)" % w.notes)
	_walk(f, 300, 0.0, 1.0, e, 100.0, 0.0)
	eq(w.notes, 12.0, "at most twelve")
	var log: Array[Dictionary] = _run(f, 8)
	eq(w.notes, 0.0, "stopping lets them fly")
	ok(e.statuses.has("stun"), "twelve notes: the burst stuns")
	var waves: int = 0
	for s: Attack in f.hero_shots:
		if s.source == "duet":
			waves += 1
	eq(waves, 12, "a wave for every note")
	ok(_count(log, "hit", "duet", e) >= 1, "the burst strikes")
	# Standing still: waves, and every third volley rings.
	log = _walk(f, 300, 0.0, 0.0, e, 100.0, 0.0)
	ok(_count(log, "fire", "duet") >= 9, "standing still it plays every 0.38 s")
	var rings: bool = false
	for ev: Dictionary in log:
		rings = rings or (ev["type"] == "hit" and ev["source"] == "duet" and e.statuses.has("slow"))
	ok(rings, "and its rings slow")


func test_echo_dome_rebounds_and_breaks() -> void:
	var f: Fight = _fight("echo", 1, false, 1, true)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 100.0, 0.0)
	_run(f, 100)
	var w: WeaponState = h.ws["echo"]
	eq(w.grow, 1.0, "the dome is full in 1.6 s")
	ok(absf(w.dome_r - 220.0) < 0.000001, "220 units wide")
	var bounced: bool = false
	for k: int in 120:
		f.step()
		e.x = h.x + 100.0
		e.y = h.y
		for s: Attack in f.hero_shots:
			bounced = bounced or (s.source == "echo" and s.bn > 0)
	ok(bounced, "waves rebound off the rim")
	ok(e.statuses.has("slow"), "the dome slows")
	# Short steps carry the dome; walking on shatters it.
	_walk(f, 15, 0.0, 1.0, e, 100.0, 0.0)
	ok(w.grow > 0.0, "a short step carries the dome")
	var hp: float = e.hp
	var before: Array[Attack] = []
	for s: Attack in f.hero_shots:
		if s.source == "echo":
			before.append(s)
	var log: Array[Dictionary] = _walk(f, 10, 0.0, 1.0, e, 100.0, 0.0)
	eq(w.grow, 0.0, "walking 0.35 s shatters it")
	ok(e.hp < hp and _count(log, "hit", "echo", e) >= 1 and e.statuses.has("stun"), "with a stunning blast")
	var waves: int = 0
	var stopped: int = 0
	# Waves in the air at the break stop rebounding (the guqin keeps firing fresh ones, as in JS).
	for s: Attack in before:
		if f.hero_shots.has(s):
			waves += 1
			if s.bn >= 99:
				stopped += 1
	ok(waves > 0 and stopped == waves, "and all its waves in the air stop rebounding")


func test_hero_weapons2_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 4, 5)
	var b: Fight = Fight.new(47, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 40.0]], 4, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		h.armory.weapons.clear()
		h.armory.weapons["chord"] = 5
		h.armory.awake["chord"] = true
		h.armory.weapons["hush"] = 5
		h.armory.awake["hush"] = true
		h.armory.passives["calm"] = 5
		h.armory.fused["duet"] = true
		h.armory.fused["echo"] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for k: int in 120 * 60:
		# Walk a second, stand a second, the other way.
		var phase: int = k % 240
		var mx: float = 0.0
		if phase < 60:
			mx = 1.0
		elif phase >= 120 and phase < 180:
			mx = -1.0
		a.set_move(0, mx, 0.3 if mx != 0.0 else 0.0)
		b.set_move(0, mx, 0.3 if mx != 0.0 else 0.0)
		if k % 240 == 30:
			a.dash(0)
			b.dash(0)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with the chord, dome, duet and echo")
	eq(a.kills, b.kills, "and the same kills")
	for id: String in ["chord", "hush", "duet", "echo"]:
		var d: float = a.damage_by.get(id, 0.0)
		ok(d > 0.0, "%s deals damage in a real fight" % id)
	print("INFO hero weapons 2: 120 s with the chord, dome, Quiet Mind, duet and echo on one hero, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d kills)"
		% [us / 1e6, us / 2000.0 / a.steps, most, a.kills])
