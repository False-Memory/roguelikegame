extends PortTest
## Hazard storms (godot/fight/storms.gd, numbers in data/fight/storms.json and stages.json): the timer per stage and
## Tribulation, the last minute and the master, each stage's pattern, the falling shell's path, the burst's share and
## floor, rooted memory, the grace a burst ignores and the grace it keeps, and Su Wanqing's domes catching shells.

const EVERY: Array[float] = [13.0, 6.0, 8.0, 9.0, 8.0, 7.0]
const COUNT: Array[int] = [4, 4, 7, 6, 7, 7]
const RADIUS: Array[float] = [72.0, 72.0, 94.0, 78.0, 70.0, 80.0]


# A fight with an empty field; the hero cannot fall unless max is given.
func _fight(stage_i: int = 0, peril_n: int = 0, hero_mods: Array = [["max", "=", 1000000000.0]], world_mods: Array = [],
		hero_i: int = 0) -> Fight:
	var f: Fight = Fight.new(7, stage_i, peril_n, hero_mods, world_mods, hero_i)
	f.use_js_pace()
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	return f


func _shells(f: Fight) -> Array[Attack]:
	var out: Array[Attack] = []
	for a: Attack in f.attacks:
		if a.shape == Attack.Shape.STORM and not a.ended:
			out.append(a)
	return out


# A shell landing on (x, y) after `life` seconds, falling straight down from 410 high.
func _shell(f: Fight, x: float, y: float, life: float, r: float = 72.0) -> Attack:
	var s: Attack = Attack.new()
	s.shape = Attack.Shape.STORM
	s.x = x
	s.y = y
	s.peak = 410.0
	s.life = life
	s.max_life = 1.35
	s.r = r
	s.look = "fire"
	s.source = "storm"
	f.attacks.append(s)
	return s


func _count(log: Array[Dictionary], type: String) -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type:
			c += 1
	return c


func _steps(f: Fight, n: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in n:
		f.step()
		log.append_array(f.events)
	return log


func test_storm_data_per_stage() -> void:
	var d: FightData = FightData.shared()
	var patterns: Array[String] = ["spiral", "spiral", "spiral", "ring", "line", "rain"]
	var looks: Array[String] = ["fire", "fire", "fire", "spout", "ice", "arrows"]
	for i: int in 6:
		var st: Dictionary = d.stages[i].storm
		eq(FightData.num(st, "every"), EVERY[i], "stage %d storm every" % (i + 1))
		eq(int(FightData.num(st, "n")), COUNT[i], "stage %d shells" % (i + 1))
		eq(FightData.num(st, "r"), RADIUS[i], "stage %d burst radius" % (i + 1))
		eq(str(st["pattern"]), patterns[i], "stage %d pattern" % (i + 1))
		eq(str(st["look"]), looks[i], "stage %d look" % (i + 1))
		eq(d.stages[i].gust, i == 5, "only stage 6 has the desert wind")


func test_first_storm_at_25_seconds() -> void:
	var f: Fight = _fight()
	eq(f.storm_next, 25.0, "the first storm is due at 25 s")
	var first: int = -1
	for i: int in 1600:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "storm" and first < 0:
				first = f.steps
	eq(first, 1500, "it falls on the step the clock reaches 25 s")
	eq(f.storm_next, 25.0 + 13.0, "then every 13 s on stage 1 at Tribulation 0")
	var g: Fight = _fight(0, 0, [["max", "=", 1000000000.0]], [["storm", "*", 2.0]])
	eq(g.storm_next, 12.5, "the world's storm tune brings the first one sooner")


func test_storm_interval_by_stage_peril_last_minute_and_master() -> void:
	for s: int in 6:
		for p: int in [0, 3, 10]:
			var f: Fight = _fight(s, p)
			var want: float = EVERY[s] / (1.0 + 0.04 * p)
			eq(Storms.interval(f, 100.0), want, "stage %d, Tribulation %d: every / (1 + 4%% a Tribulation)" % [s + 1, p])
			eq(Storms.interval(f, 119.9), want, "not yet the last minute at 119.9 s")
			eq(Storms.interval(f, 120.0), want * 0.7, "0.7 times in the last minute (from 120 s)")
	var g: Fight = _fight(1, 0, [["max", "=", 1000000000.0]], [["storm", "*", 2.0]])
	eq(g.storm_next, 12.5, "the tune divides the first storm too")
	eq(Storms.interval(g, 100.0), 3.0, "the tune divides every interval (stage 2: 6 / 2)")
	# The master's fight: storms a second after he arrives, then every 3 s, whatever the stage.
	var m: Fight = _fight(2, 4)
	m._master_at = 0.5
	while m.master == null and m.steps < 60:
		m.step()
	ok(m.master != null, "the master came")
	eq(m.storm_next, m.time() + 1.0, "the next storm a second after the master arrives")
	eq(Storms.interval(m, 200.0), 3.0, "every 3 s in the master's fight")


func test_patterns_around_the_hero() -> void:
	for s: int in 6:
		var f: Fight = _fight(s)
		var h: FightHero = f.heroes[0]
		h.x = 1000.0
		h.y = -400.0
		h.dx = 0.6
		h.dy = 0.8
		h.moving = true
		Storms.volley(f, 30.0)
		var list: Array[Attack] = _shells(f)
		eq(list.size(), COUNT[s], "stage %d drops %d shells" % [s + 1, COUNT[s]])
		for a: Attack in list:
			eq(a.r, RADIUS[s], "stage %d burst radius" % (s + 1))
			eq(a.max_life, 1.35, "a shell falls for 1.35 s")
		var d0: float = sqrt(Fight._d2(list[0].x, list[0].y, h.x, h.y))
		match s:
			0, 1, 2:
				eq(d0, 0.0, "spiral: the first shell on the hero")
				for i: int in range(1, list.size()):
					ok(absf(sqrt(Fight._d2(list[i].x, list[i].y, h.x, h.y)) - (90.0 + i * 24.0)) < 1e-9, "spiral: shell %d at 90 + 24 x %d" % [i, i])
			3:
				for a: Attack in list:
					ok(absf(sqrt(Fight._d2(a.x, a.y, h.x, h.y)) - 110.0) < 1e-9, "ring: every shell 110 from the hero")
			4:
				# A wall across the hero's path, 60 ahead, shells 120 apart.
				var cx: float = h.x + h.dx * 60.0
				var cy: float = h.y + h.dy * 60.0
				for i: int in list.size():
					var o: float = (i - 3.0) * 120.0
					ok(absf(list[i].x - (cx - h.dy * o)) < 1e-9 and absf(list[i].y - (cy + h.dx * o)) < 1e-9, "line: shell %d" % i)
			5:
				var lead: float = 195.0 * 0.9
				ok(absf(list[0].x - (h.x + h.dx * lead)) < 1e-9 and absf(list[0].y - (h.y + h.dy * lead)) < 1e-9,
					"rain: the first where the hero is heading, 0.9 s of his speed ahead")
				for i: int in range(1, list.size()):
					var d: float = sqrt(Fight._d2(list[i].x, list[i].y, h.x, h.y))
					ok(d >= 60.0 - 1e-9 and d <= 300.0 + 1e-9, "rain: the scatter 60 to 300 from the hero")
		# Standing still, rain falls on the hero.
		if s == 5:
			var g: Fight = _fight(s)
			g.heroes[0].moving = false
			Storms.volley(g, 30.0)
			var gl: Array[Attack] = _shells(g)
			eq(sqrt(Fight._d2(gl[0].x, gl[0].y, g.heroes[0].x, g.heroes[0].y)), 0.0, "rain on a hero standing still")


func test_patterns_in_the_masters_fight() -> void:
	var want: Array[int] = [8, 8, 8, 5, 7, 8]
	for s: int in 6:
		var f: Fight = _fight(s)
		f.master = f.spawn("bandit", false, NAN, false, 5000.0, 0.0)
		Storms.volley(f, 190.0)
		var list: Array[Attack] = _shells(f)
		eq(list.size(), want[s], "stage %d: %d shells in the master's fight" % [s + 1, want[s]])
		eq(f.storm_next, 193.0, "the next 3 s later")
		if s == 3:
			var h: FightHero = f.heroes[0]
			eq(sqrt(Fight._d2(list[4].x, list[4].y, h.x, h.y)), 0.0, "ring: one shell on the hero in the master's fight")


func test_mortar_path() -> void:
	var f: Fight = _fight()
	Storms.volley(f, 40.0)
	for a: Attack in _shells(f):
		var drift: float = sqrt(a.ox * a.ox + a.oy * a.oy)
		ok(drift >= 150.0 - 1e-9 and drift <= 240.0 + 1e-9, "a shell drifts 150 to 240 on its way down")
		ok(a.peak >= 410.0 and a.peak <= 495.0, "and falls from 410 to 495 high")
		var p0: PackedFloat64Array = Storms.pos(f, a, 0.0)
		eq(p0[0], a.x + a.ox, "it starts above its offset")
		eq(p0[2], a.peak, "at its peak")
		var p1: PackedFloat64Array = Storms.pos(f, a, 1.0)
		eq(p1[0], a.x, "it lands on its spot")
		eq(p1[1], a.y, "it lands on its spot")
		eq(p1[2], 0.0, "on the ground")
		var crest: float = Storms.pos(f, a, 0.15 / 2.3)[2]
		ok(crest > a.peak, "it crests just after it starts (u = 0.065)")
		ok(Storms.pos(f, a, 0.03)[2] < crest and Storms.pos(f, a, 0.1)[2] < crest, "the crest is the highest point")
		eq(Storms.pos(f, a, 0.5)[2], a.peak * 0.5 * 1.575, "half way: peak x 0.5 x (1 + 1.15 x 0.5)")
	# The same clock and spot give the same path (a hash, not the random stream).
	var g: Fight = _fight()
	var before: int = g.rng.next_u32()
	g = _fight()
	Storms.volley(g, 40.0)
	eq(g.rng.next_u32(), before, "a spiral volley draws no random number")
	eq(_shells(g)[1].ox, _shells(f)[1].ox, "the same path for the same volley")
	ok(_shells(f)[1].ox != _shells(f)[2].ox, "each shell its own path")


func test_shell_lands_after_its_fall() -> void:
	var f: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	var h: FightHero = f.heroes[0]
	var s: Attack = _shell(f, h.x + 50.0, h.y, 1.35)
	var landed: int = -1
	var hp_before: float = h.hp
	for i: int in 90:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "storm_burst" and landed < 0:
				landed = f.steps
	ok(landed == 81 or landed == 82, "it bursts after 1.35 s (step 81 or 82, by the float sum), got %d" % landed)
	ok(s.ended, "and is gone")
	eq(h.hp, hp_before - 120.0, "a burst 50 away with radius 72 hurts")
	var g: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	var gh: FightHero = g.heroes[0]
	_shell(g, gh.x + 72.0, gh.y, 1.0 / 60.0)
	g.step()
	eq(gh.hp, 1000.0, "a burst exactly 72 away does not reach")


func test_hurt_share_floor_armour_and_tribulation() -> void:
	# 12% of max health, at least 15.
	var f: Fight = _fight(0, 0, [["max", "=", 100.0]])
	var h: FightHero = f.heroes[0]
	Storms.hit(f, h, _shell(f, h.x, h.y, 1.0))
	eq(h.hp, 85.0, "a 100-health hero loses 15 (the floor, not 12)")
	var g: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	Storms.hit(g, g.heroes[0], _shell(g, 0.0, 0.0, 1.0))
	eq(g.heroes[0].hp, 880.0, "a 1000-health hero loses 12%")
	# +1% a Tribulation, before armour; the stage's and Tribulation's damage do not raise it.
	for p: int in [1, 5, 10]:
		var t: Fight = _fight(5, p, [["max", "=", 1000.0]])
		Storms.hit(t, t.heroes[0], _shell(t, 0.0, 0.0, 1.0))
		eq(t.heroes[0].hp, 1000.0 - (120.0 + 10.0 * p), "Tribulation %d on stage 6: %d%%" % [p, 12 + p])
	var a: Fight = _fight(0, 0, [["max", "=", 1000.0], ["armor", "=", 50.0]])
	Storms.hit(a, a.heroes[0], _shell(a, 0.0, 0.0, 1.0))
	eq(a.heroes[0].hp, 940.0, "armour takes its share off")
	var w: Fight = _fight(0, 0, [["max", "=", 1000.0]], [["foe_dmg", "*", 1.5]])
	Storms.hit(w, w.heroes[0], _shell(w, 0.0, 0.0, 1.0))
	eq(w.heroes[0].hp, 820.0, "the world's foe damage tune counts")


func test_rooted_storm_memory() -> void:
	# The clock is moved by hand (Storms.hit reads only the time), so no other foe or storm joins in.
	var f: Fight = _fight(0, 0, [["max", "=", 10000.0]])
	var h: FightHero = f.heroes[0]
	f.steps = 600
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 8800.0, "the first burst: 12%")
	eq(h.storm_t, 10.0, "remembered when")
	eq(h.storm_x, h.x, "and where")
	f.steps += 60
	h.inv = 0.0
	h.x += 79.0
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 8800.0 - 2400.0, "within 80 and 20 s of the last: doubled (rooted)")
	f.steps += 60
	h.inv = 0.0
	h.x += 80.0
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 6400.0 - 1200.0, "80 or more from the last: not rooted")
	f.steps += 20 * 60 - 1
	h.inv = 0.0
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 5200.0 - 2400.0, "the same spot a step under 20 s later: rooted")
	f.steps += 20 * 60
	h.inv = 0.0
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 2800.0 - 1200.0, "20 s later: no longer rooted")
	var g: Fight = _fight(0, 0, [["max", "=", 10000.0]])
	Storms.hit(g, g.heroes[0], _shell(g, 0.0, 0.0, 1.0))
	eq(g.heroes[0].hp, 8800.0, "no burst remembered at the start, even at 0 s")


func test_grace_a_burst_ignores_and_keeps() -> void:
	# An ordinary hit's grace does not stop a burst.
	var f: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	var h: FightHero = f.heroes[0]
	f.step()
	f.hurt(h, 10.0, "test")
	ok(h.inv > 0.0, "the hit gave grace")
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 1000.0 - 10.0 - 120.0, "the burst hurts through an ordinary hit's grace")
	# ... but a burst's own grace stops the next burst.
	Storms.hit(f, h, _shell(f, 0.0, 0.0, 1.0))
	eq(h.hp, 870.0, "a second burst in the same moment does not")
	f.step()
	f.hurt(h, 10.0, "test")
	eq(h.hp, 870.0, "nor an ordinary hit right after a burst")
	# Wind Step's moment stops it.
	var d: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	d.step()
	ok(d.dash(0), "a Wind Step")
	Storms.hit(d, d.heroes[0], _shell(d, 0.0, 0.0, 1.0))
	eq(d.heroes[0].hp, 1000.0, "Wind Step's moment keeps a burst off")
	# An ordinary hit during Wind Step's moment leaves the moment in force for its 0.32 s.
	var e: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	e.step()
	e.heroes[0].inv = 0.62
	e.heroes[0].hit_inv = e.time() + 0.62
	e.heroes[0].dash_inv_at = e.time() - 0.2
	Storms.hit(e, e.heroes[0], _shell(e, 0.0, 0.0, 1.0))
	eq(e.heroes[0].hp, 1000.0, "within 0.32 s of a Wind Step the grace holds")
	e.heroes[0].dash_inv_at = e.time() - 0.32
	Storms.hit(e, e.heroes[0], _shell(e, 0.0, 0.0, 1.0))
	eq(e.heroes[0].hp, 880.0, "0.32 s after it, it does not")
	# A ward takes the burst.
	var w: Fight = _fight(0, 0, [["max", "=", 1000.0], ["ward_cd", "=", 30.0]])
	var log: Array[Dictionary] = []
	Storms.hit(w, w.heroes[0], _shell(w, 0.0, 0.0, 1.0))
	log.append_array(w.events)
	eq(w.heroes[0].hp, 1000.0, "the ward takes it")
	eq(_count(log, "ward"), 1, "and is spent")
	# A revive's grace keeps the next burst off.
	var r: Fight = _fight(0, 0, [["max", "=", 100.0], ["lives", "=", 1.0]])
	var rh: FightHero = r.heroes[0]
	r.step()
	rh.hp = 10.0
	Storms.hit(r, rh, _shell(r, 0.0, 0.0, 1.0))
	eq(rh.hp, 50.0, "revived at half health")
	Storms.hit(r, rh, _shell(r, 0.0, 0.0, 1.0))
	eq(rh.hp, 50.0, "the revive's grace keeps the next burst off")


# Su Wanqing (hero 4) with the Dome of Silence, standing until the dome is grown.
func _su(hush_awake: bool = false) -> Fight:
	var f: Fight = _fight(0, 0, [["max", "=", 100000.0], ["crit", "=", 0.0]], [], 4)
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.weapons["hush"] = 1
	if hush_awake:
		h.armory.awake["hush"] = true
	_steps(f, 240)
	var w: WeaponState = h.ws["hush"]
	ok(w.grow > 0.9 and w.dome_r > 150.0, "the dome grew")
	return f


func test_dome_catches_a_shell_in_the_air() -> void:
	var f: Fight = _su()
	var h: FightHero = f.heroes[0]
	var w: WeaponState = h.ws["hush"]
	var s: Attack = _shell(f, h.x, h.y, 1.35)
	var log: Array[Dictionary] = []
	var caught: int = -1
	for i: int in 90:
		f.step()
		log.append_array(f.events)
		if caught < 0 and _count(f.events, "storm_catch") > 0:
			caught = i + 1
	ok(caught > 0 and caught < 81, "the dome catches it in the air, before it lands (step %d)" % caught)
	ok(s.ended, "the shell is gone")
	eq(_count(log, "storm_burst"), 0, "it never bursts")
	eq(h.hp, 100000.0, "she is not hurt")
	eq(w.grow, 0.0, "the dome is smashed")
	ok(w.brk > 0.0 and w.brk <= 1.2, "and recovers for 1.2 s")
	eq(h.block_t, f.time() - (90 - caught) / 60.0, "the catch is remembered")
	# A shell whose fall passes beside the dome is not caught.
	var g: Fight = _su()
	var gh: FightHero = g.heroes[0]
	var far: Attack = _shell(g, gh.x + 400.0, gh.y, 1.35)
	_steps(g, 90)
	ok(far.ended, "the far shell landed")
	var gw: WeaponState = gh.ws["hush"]
	ok(gw.grow > 0.0, "the dome still stands")


func test_dome_volley_window() -> void:
	var f: Fight = _su()
	var h: FightHero = f.heroes[0]
	var a: Attack = _shell(f, h.x, h.y, 1.35)
	var caught_at: float = -1.0
	while not a.ended:
		f.step()
	caught_at = h.block_t
	eq(caught_at, f.time(), "caught this step")
	# Another shell of the volley over the dome's footprint is caught in the window even though the dome is down.
	var b: Attack = _shell(f, h.x + 20.0, h.y, 0.3)
	var log: Array[Dictionary] = _steps(f, 14)
	ok(b.ended, "the second shell is caught within 0.25 s")
	eq(_count(log, "storm_catch"), 1, "by the window")
	eq(h.hp, 100000.0, "unhurt")
	# On the ground: a burst within 0.25 s of the catch is caught too.
	var hit_before: float = h.hp
	Storms.hit(f, h, _shell(f, h.x, h.y, 1.0))
	eq(h.hp, hit_before, "a burst on the ground 0.23 s after the catch is caught")
	_steps(f, 2)
	ok(f.time() - h.block_t >= 0.25, "the window has passed")
	h.inv = 0.0
	Storms.hit(f, h, _shell(f, h.x, h.y, 1.0))
	eq(h.hp, hit_before - 12000.0, "after 0.25 s a burst hurts (the dome is still recovering)")


func test_dome_catches_a_burst_on_the_ground() -> void:
	var f: Fight = _su()
	var h: FightHero = f.heroes[0]
	var w: WeaponState = h.ws["hush"]
	# Lands just beyond the dome's rim, so its fall misses the dome, but its burst still reaches her.
	var s: Attack = _shell(f, h.x + w.dome_r + 30.0, h.y, 1.0 / 60.0, w.dome_r + 40.0)
	var log: Array[Dictionary] = _steps(f, 1)
	ok(s.ended, "it landed")
	eq(_count(log, "storm_burst"), 1, "and burst")
	eq(_count(log, "storm_catch"), 1, "the dome caught the burst")
	eq(h.hp, 100000.0, "she is not hurt")
	eq(w.grow, 0.0, "the dome is smashed")
	# Walking (no dome), the same burst hurts.
	var g: Fight = _fight(0, 0, [["max", "=", 100000.0]], [], 4)
	var gh: FightHero = g.heroes[0]
	gh.armory.weapons.clear()
	gh.armory.weapons["hush"] = 1
	Storms.hit(g, gh, _shell(g, gh.x, gh.y, 1.0))
	eq(gh.hp, 88000.0, "no dome, no catch")


func test_echo_dome_catches_too() -> void:
	var f: Fight = _fight(0, 0, [["max", "=", 100000.0], ["crit", "=", 0.0]], [], 4)
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.fused["echo"] = true
	_steps(f, 240)
	var w: WeaponState = h.ws["echo"]
	ok(w.grow > 0.0, "the Hall of Echoes stands")
	var s: Attack = _shell(f, h.x, h.y, 1.35)
	var log: Array[Dictionary] = _steps(f, 90)
	ok(s.ended, "gone")
	eq(_count(log, "storm_catch"), 1, "caught by the Hall of Echoes")
	eq(h.hp, 100000.0, "unhurt")
	ok(w.brk > 0.0, "the hall recovers")


func test_desert_wind_on_stage_6() -> void:
	var f: Fight = _fight(5)
	var h: FightHero = f.heroes[0]
	eq(f.gust_next, 20.0, "the first gust at 20 s")
	while f.time() < 20.0:
		f.step()
	ok(f.gust_on, "it blows from 20 s")
	eq(f.gust_next, 48.0, "the next 28 s later")
	var x0: float = h.x
	var y0: float = h.y
	f.step()
	ok(absf(sqrt(Fight._d2(h.x, h.y, x0, y0)) - 55.0 / 60.0) < 1e-9, "it pushes the hero 55 a second")
	var steps: int = 1
	while f.gust_on:
		f.step()
		steps += 1
	ok(steps >= 299 and steps <= 301, "for 5 s")
	var g: Fight = _fight(0)
	while g.time() < 21.0:
		g.step()
	ok(not g.gust_on, "no wind on other stages")


## A paced stage (and so an endless stage and the Ascent) splits a burst (the owner, 22 December 2026: "n% max hp +
## x (scaling number), so we avoid the one shot problem"): split_share + share_peril x Tribulation of max health that
## nothing grows, plus flat, which grows with the stage's and Tribulation's damage, the world's foe damage and the
## run's time; standing in the last burst's spot doubles both; armor cuts both.
func test_a_paced_burst_is_a_fixed_share_plus_a_growing_part() -> void:
	var g: Dictionary = FightData.shared().storms["hit"]
	var share: float = FightData.num(g, "split_share")
	var flat: float = FightData.num(g, "flat")
	ok(FightData.num(g, "split") > 0.0, "the split is on")
	for c: Array in [[0, 0, 1.0, 1.0], [2, 3, 1.0, 1.0], [5, 10, 4.0, 1.0], [0, 0, 25.0, 40.0], [3, 6, 80.0, 400.0]]:
		var st: int = c[0]
		var pr: int = c[1]
		var fd: float = c[2]
		var tm: float = c[3]
		var f: Fight = Fight.new(7, st, pr, [["max", "=", 1.0e8]], [["foe_dmg", "*", fd]])
		ok(f.paced, "a paced stage")
		for e: Foe in f.foes:
			f.vanish(e)
		f.foes.clear()
		f.hurt_time = tm
		var h: FightHero = f.heroes[0]
		var fixed: float = (share + FightData.num(g, "share_peril") * float(pr)) * 1.0e8
		var grow: float = flat * f.world.get_stat("hurt") * f.world.get_stat("foe_dmg") * tm
		Storms.hit(f, h, _shell(f, h.x, h.y, 1.0))
		eq(1.0e8 - h.hp, maxf(1.0, JsNum.math_round(grow + fixed)), "stage %d, Tribulation %d, foe damage x%s, time x%s: %d%% of max health plus %s" % [st + 1, pr, str(fd), str(tm), int(fixed / 1.0e6), str(grow)])
	# The fixed part does not grow: with no growing part left a burst takes the share, however late the run.
	var z: Fight = Fight.new(7, 0, 0, [["max", "=", 1000.0]], [["foe_dmg", "*", 0.0]])
	z.hurt_time = 1000.0
	Storms.hit(z, z.heroes[0], _shell(z, z.heroes[0].x, z.heroes[0].y, 1.0))
	eq(1000.0 - z.heroes[0].hp, share * 1000.0, "the share alone, %d%%, at x1000 time" % int(share * 100.0))
	# Armor cuts both parts; rooted doubles both.
	var a: Fight = Fight.new(7, 0, 0, [["max", "=", 1000.0], ["armor", "=", 50.0]])
	var ha: FightHero = a.heroes[0]
	var both: float = flat * a.world.get_stat("hurt") + share * 1000.0
	Storms.hit(a, ha, _shell(a, ha.x, ha.y, 1.0))
	eq(1000.0 - ha.hp, JsNum.math_round(both * 0.5), "armor 50 halves both")
	ha.hp = 1000.0
	ha.inv = 0.0
	ha.hit_inv = -INF
	Storms.hit(a, ha, _shell(a, ha.x, ha.y, 1.0))
	eq(1000.0 - ha.hp, JsNum.math_round(both * 0.5 * FightData.num(g, "rooted_mul")), "standing in the same spot doubles both")
	# With use_js_pace the JavaScript game's burst stays (test_hurt_share_floor_armour_and_tribulation).
	var j: Fight = _fight(0, 0, [["max", "=", 1000.0]])
	Storms.hit(j, j.heroes[0], _shell(j, 0.0, 0.0, 1.0))
	eq(j.heroes[0].hp, 880.0, "use_js_pace: 12% of max health")
