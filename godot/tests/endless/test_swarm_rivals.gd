extends PortTest
## The paced stage's own events (data/fight/events.json paced; StageEvents with Fight.ev_paced): about one event a
## minute, the Swarm once per stage (a full ring outside the no-spawn circle, rare elites, faster and softer foes,
## under the foe cap), and the rival duelists by their own rule (a rising chance, at most two standing, chasing
## faster for every second they live, with no cap). use_js_pace and the Ascent keep today's events.


func _ev() -> Dictionary:
	return FightData.shared().events


func _swarm_def() -> Dictionary:
	return (_ev()["defs"] as Dictionary)["swarm"]


func _riv() -> Dictionary:
	return (_ev()["paced"] as Dictionary)["rivals"]


# A paced fight with an empty field, a hero who cannot fall and no weapons, so only the test's blows kill.
func _fight(seed32: int = 11) -> Fight:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0]])
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.fused.clear()
	return f


func _steps(f: Fight, n: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in n:
		f.step()
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
		log.append_array(f.events)
	return log


# Starts the Swarm and runs its warning, so it is active.
func _swarm(f: Fight) -> StageEvent:
	StageEvents.begin(f, "swarm")
	var s: StageEvent = f.ev
	var n: int = 0
	while s.phase == "warn" and n < 400:
		f.step()
		n += 1
	return s


func test_the_paced_stage_has_its_own_timeline_and_js_pace_keeps_the_old() -> void:
	var f: Fight = Fight.new(5, 0, 0)
	ok(f.ev_paced, "a paced stage runs the new events")
	var pr: Dictionary = _ev()["paced"]
	var rows: Array = pr["timeline"]
	var last: Dictionary = rows.back()
	var at: Array = last["at"]
	eq(f.ev_slots.size(), at.size(), "the slots of Tribulation 0")
	var a0: float = at[0]
	eq(f.ev_slots[0], a0, "unstretched before the first step")
	ok(is_inf(f.swarm_at), "the Swarm's moment is drawn at the first step")
	f.step()
	var jit: float = FightData.num(pr, "jitter")
	for i: int in at.size():
		var ai: float = at[i]
		ok(absf(f.ev_slots[i] - ai) <= jit, "slot %d moved by at most %s s" % [i, jit])
	ok(f.swarm_at >= FightData.num(pr, "swarm_from") and f.swarm_at <= FightData.num(pr, "swarm_to"),
		"the Swarm between 3 and 4 minutes (%s s)" % f.swarm_at)
	var js: Fight = Fight.new(5, 0, 0)
	js.use_js_pace()
	ok(not js.ev_paced, "use_js_pace: today's events")
	ok(is_inf(js.rival_next), "no rival rule")
	js.step()
	ok(is_inf(js.swarm_at), "and no Swarm")
	var asc: Fight = Fight.new(5, 0, 0)
	asc.ascent_mode(0)
	ok(not asc.ev_paced, "the Ascent keeps its own events")
	ok(is_inf(asc.rival_next), "and its own rivals")


func test_the_swarm_comes_once_per_stage_and_events_about_once_a_minute() -> void:
	var pool: Array = (_ev()["paced"] as Dictionary)["pool"]
	var sums: PackedStringArray = PackedStringArray()
	var t0: int = Time.get_ticks_usec()
	for seed32: int in [3, 17, 2026]:
		var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0]])
		var swarms: int = 0
		var swarm_t: float = -1.0
		var begun: Array[String] = []
		var most: int = 0
		var biggest: int = 0
		while f.master == null and f.result == "":
			f.step()
			f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
			most = maxi(most, f.rivals_up.size())
			biggest = maxi(biggest, f.alive_count())
			for ev: Dictionary in f.events:
				if ev["type"] == "event_begin":
					var id: String = ev["source"]
					begun.append("%s@%d" % [id, int(f.time())])
					if id == "swarm":
						swarms += 1
						swarm_t = f.time()
					else:
						ok(pool.has(id), "%s comes from the paced pool" % id)
		eq(swarms, 1, "seed %d: the Swarm once" % seed32)
		ok(swarm_t >= 170.0 and swarm_t < 240.0, "seed %d: the Swarm around minutes 3 to 4 (%s s)" % [seed32, swarm_t])
		ok(begun.size() >= 4, "seed %d: about one event a minute (%d)" % [seed32, begun.size()])
		ok(most <= 2, "seed %d: never more than two rivals standing (%d)" % [seed32, most])
		ok(biggest <= int(FightData.shared().rule("foe_cap")), "seed %d: within the foe cap (%d)" % [seed32, biggest])
		sums.append("seed %d: %s; rivals came %d, most standing %d, most foes %d" % [seed32, ", ".join(begun), f.rivals_came,
			most, biggest])
	for line: String in sums:
		print("PACED " + line)
	print("PACED three 5-minute stages: %d ms" % ((Time.get_ticks_usec() - t0) / 1000))


func test_the_swarm_ring_is_outside_the_no_spawn_circle() -> void:
	var f: Fight = _fight()
	var d: Dictionary = _swarm_def()
	var h: FightHero = f.heroes[0]
	h.x = 500.0
	h.y = -300.0
	var s: StageEvent = _swarm(f)
	eq(s.phase, "active", "the Swarm begins after its warning")
	eq(s.band.size(), int(FightData.num(d, "burst")), "its first burst")
	var safe: float = FightData.num(d, "safe")
	var ring: float = FightData.num(d, "ring")
	var spread: float = FightData.num(d, "spread")
	var quarters: PackedInt32Array = PackedInt32Array([0, 0, 0, 0])
	ok(ring >= safe, "the ring lies outside the no-spawn circle")
	for e: Foe in s.band:
		var dx: float = e.x - h.x
		var dy: float = e.y - h.y
		var dist: float = sqrt(dx * dx + dy * dy)
		ok(dist >= safe - 1e-9, "outside the no-spawn circle (%s)" % dist)
		ok(dist >= ring - 1e-9 and dist <= ring + spread + 1e-9, "on the ring (%s)" % dist)
		quarters[(0 if dx >= 0.0 else 1) + (0 if dy >= 0.0 else 2)] += 1
	for q: int in 4:
		ok(quarters[q] > 0, "foes on every side (quarter %d: %d)" % [q, quarters[q]])
	# The circle is kept from every living hero: a second hero inside the ring pushes the spots out of his circle.
	var g: Fight = _fight(12)
	var two: FightHero = FightHero.new()
	two.stats = StatSheet.new(g.data.hero)
	two.hp = 100.0
	two.x = ring
	two.y = 0.0
	g.heroes.append(two)
	var gs: StageEvent = _swarm(g)
	for e: Foe in gs.band:
		var dx: float = e.x - two.x
		var dy: float = e.y - two.y
		ok(sqrt(dx * dx + dy * dy) >= safe - 1e-6, "outside the second hero's circle too")
	g.heroes.pop_back()


func test_the_swarm_fills_the_cap_without_passing_it() -> void:
	var f: Fight = _fight()
	var d: Dictionary = _swarm_def()
	# A busy field first: 150 ordinary foes.
	for i: int in 150:
		f.spawn("bandit")
	var s: StageEvent = _swarm(f)
	var cap: int = int(f.data.rule("foe_cap"))
	var most: int = 0
	var most_band: int = 0
	var t: int = 0
	while f.ev == s and t < 50 * 60:
		_steps(f, 1)
		t += 1
		most = maxi(most, f.alive_count())
		var up: int = 0
		for e: Foe in s.band:
			if not e.dead:
				up += 1
		most_band = maxi(most_band, up)
	ok(most <= cap, "never past the cap (%d)" % most)
	ok(most_band <= int(FightData.num(d, "hold")), "at most hold of the swarm standing (%d)" % most_band)
	ok(most_band >= int(FightData.num(d, "hold")) - int(FightData.num(d, "per_pulse")), "the swarm fills up to hold (%d)" % most_band)
	eq(s.why, "timeout", "nobody kills them: it ends on its clock")
	ok(absf(float(t) / 60.0 - FightData.num(d, "dur")) < 0.05, "after %s s" % FightData.num(d, "dur"))
	print("SWARM size %d sent %d, most standing %d of the swarm, %d foes in all" % [s.size, s.wave, most_band, most])
	# Those still standing stay as ordinary foes.
	var left: int = 0
	for e: Foe in s.band:
		if not e.dead:
			left += 1
			ok(not e.ev, "an ordinary foe now")
	ok(left > 0, "some still stand")
	# Killed as they come: it ends done, with its Jade.
	var k: Fight = _fight()
	var ks: StageEvent = _swarm(k)
	var jade: float = k.jade
	var n: int = 0
	while k.ev == ks and n < 50 * 60:
		for e: Foe in ks.band:
			if not e.dead:
				k.deal(e, e.hp * 10.0, "test")
		_steps(k, 1)
		n += 1
	eq(ks.why, "done", "all cut down")
	eq(ks.wave, ks.size, "after all came")
	ok(k.jade >= jade + FightData.num(_swarm_def(), "jade"), "with its Jade")


func test_elites_in_a_swarm_are_rare() -> void:
	var d: Dictionary = _swarm_def()
	var all: int = 0
	var elites: int = 0
	for seed32: int in 6:
		var f: Fight = _fight(100 + seed32)
		StageEvents.begin(f, "swarm")
		var s: StageEvent = f.ev
		# Every foe of the swarm, killed as it comes so that all of its size spawn.
		var n: int = 0
		while f.ev == s and n < 50 * 60:
			for e: Foe in s.band:
				if not e.dead:
					f.deal(e, e.hp * 10.0, "test")
			f.step()
			n += 1
			for ev: Dictionary in f.events:
				if ev["type"] == "elite":
					var e: Foe = ev["foe"]
					if e.swarm:
						elites += 1
		all += s.wave
	var p: float = FightData.num(d, "elite")
	ok(p <= 0.02, "the elite chance is small (%s)" % p)
	ok(all >= 6 * int(FightData.num(d, "size")), "every swarm sent its size (%d)" % all)
	ok(float(elites) / all < p * 3.0, "elites are rare: %d of %d" % [elites, all])
	print("SWARM elites %d of %d swarm foes" % [elites, all])


func test_swarm_foes_are_faster_and_softer() -> void:
	var f: Fight = _fight()
	var d: Dictionary = _swarm_def()
	var s: StageEvent = _swarm(f)
	var one: Foe = null
	for e: Foe in s.band:
		if e.kind.name == "bandit" and not e.elite:
			one = e
			break
	ok(one != null, "a bandit of the swarm")
	# An ordinary bandit at the same moment.
	var plain: Foe = f.spawn("bandit")
	eq(one.speed, plain.speed * FightData.num(d, "speed"), "speed x %s" % FightData.num(d, "speed"))
	eq(one.dmg, plain.dmg * FightData.num(d, "dmg"), "damage x %s" % FightData.num(d, "dmg"))
	ok(FightData.num(d, "speed") > 1.0 and FightData.num(d, "dmg") < 1.0, "faster, a little softer")
	ok(one.swarm and one.ev and not plain.swarm, "marked as the swarm's")


func test_a_rival_chases_faster_the_longer_he_lives_without_a_cap() -> void:
	var f: Fight = _fight()
	var g: Dictionary = _riv()
	var h: FightHero = f.heroes[0]
	var e: Foe = StageEvents.rival_comes(f, f.time())
	ok(e != null and e.elite and e.ev, "an elite rival")
	ok(e.look >= 0 and e.look != h.index and e.name != "", "someone else's rival, named")
	var base: float = e.base_speed
	var rate: float = FightData.num(g, "speed_per_s")
	var hero: float = h.stats.get_stat("speed")
	var line: PackedStringArray = PackedStringArray()
	var last: float = 0.0
	for age: float in [0.0, 30.0, 60.0, 120.0, 600.0, 3600.0]:
		e.born = f.time() + f.dt - age
		e.phase = Foe.Duel.CHASE
		e.phase_t = 10.0
		e.x = h.x + 2000.0
		e.y = h.y
		var x0: float = e.x
		f.step()
		var want: float = base * (1.0 + rate * age)
		ok(absf(e.speed - want) < 1e-9, "at %s s alive: %s (want %s)" % [age, e.speed, want])
		ok(absf((x0 - e.x) - e.speed * f.dt) < 1e-6, "and he chases at it")
		ok(e.speed > last, "faster than before")
		last = e.speed
		line.append("%ds %.1f (%.2fx hero)" % [int(age), e.speed, e.speed / hero])
	ok(last > hero * 10.0, "no cap: after an hour %s, the hero %s" % [last, hero])
	print("RIVAL speed by seconds alive: %s; hero %.1f" % [", ".join(line), hero])
	# A rival of today's event keeps his speed.
	var o: Fight = _fight()
	StageEvents.begin(o, "rival")
	while o.ev.phase == "warn":
		o.step()
	var r: Foe = o.ev.rival
	var sp: float = r.speed
	_steps(o, 600)
	eq(r.speed, sp, "the event's rival does not grow")


func test_never_more_than_two_rivals_and_no_limit_per_stage() -> void:
	var f: Fight = _fight()
	var g: Dictionary = _riv()
	var most: int = int(FightData.num(g, "alive_max"))
	eq(most, 2, "two at most")
	var every: int = int(FightData.num(g, "every") * 60.0)
	# Make every check certain: the last rival came long ago.
	f.rival_last = -1000000.0
	_steps(f, int(FightData.num(g, "first") * 60.0) + 1)
	eq(f.rivals_up.size(), 1, "the first check brings one")
	_steps(f, every)
	f.rival_last = -1000000.0
	_steps(f, every)
	eq(f.rivals_up.size(), 2, "then a second")
	for i: int in 4:
		f.rival_last = -1000000.0
		_steps(f, every)
		ok(f.rivals_up.size() <= most, "never a third (%d)" % f.rivals_up.size())
	eq(f.rivals_came, 2, "no third came")
	var came: int = f.rivals_came
	for k: int in 3:
		var e: Foe = f.rivals_up[0]
		f.deal(e, e.hp * 10.0, "test")
		f.rival_last = -1000000.0
		_steps(f, every)
		eq(f.rivals_up.size(), 2, "one falls, another comes (%d)" % k)
	eq(f.rivals_came, came + 3, "no limit per stage")
	# The master's arrival ends the checks; those standing stay.
	f._master_at = f.time() + f.dt
	_steps(f, 2)
	ok(f.master != null, "the master came")
	var now: int = f.rivals_came
	f.rival_last = -1000000.0
	f.deal(f.rivals_up[0], 1000000000.0, "test")
	_steps(f, every * 2)
	eq(f.rivals_came, now, "no rival once the master is here")


func test_the_rival_chance_rises_until_one_comes() -> void:
	var f: Fight = _fight()
	var g: Dictionary = _riv()
	var base: float = FightData.num(g, "base")
	var per: float = FightData.num(g, "per_sec")
	var last: float = -1.0
	for t: float in [30.0, 60.0, 120.0, 240.0]:
		var c: float = StageEvents.rival_chance(f, t)
		ok(absf(c - minf(FightData.num(g, "most"), base + per * t)) < 1e-12, "at %s s: %s" % [t, c])
		ok(c > last, "rising")
		last = c
	ok(StageEvents.rival_chance(f, 1.0e9) <= FightData.num(g, "most"), "at most most")
	StageEvents.rival_comes(f, 100.0)
	eq(f.rival_last, 100.0, "a rival came at 100 s")
	ok(StageEvents.rival_chance(f, 110.0) < StageEvents.rival_chance(f, 90.0 + 100.0), "the chance starts again from him")
	ok(absf(StageEvents.rival_chance(f, 110.0) - (base + per * 10.0)) < 1e-12, "10 s after him")


func test_seeded_repeatability() -> void:
	var a: Array[String] = _trace(41)
	var b: Array[String] = _trace(41)
	var c: Array[String] = _trace(42)
	eq(a.size(), b.size(), "the same seed: the same story")
	eq(",".join(a), ",".join(b), "the same seed: the same swarm moment, slots, events, rivals and swarm foes")
	ok(",".join(a) != ",".join(c), "another seed: another story")


# The paced events of a stage up to 4 minutes: the slots, the Swarm's moment, each event and rival with its step,
# and the swarm's first burst (kinds, elites and spots).
func _trace(seed32: int) -> Array[String]:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0]])
	var out: Array[String] = []
	f.step()
	out.append("swarm@" + PortTest.bits_hex(f.swarm_at))
	for v: float in f.ev_slots:
		out.append("slot@" + PortTest.bits_hex(v))
	var came: int = 0
	while f.time() < 240.0 and f.result == "":
		f.step()
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
		for ev: Dictionary in f.events:
			if ev["type"] == "event_begin":
				out.append("%s@%d" % [ev["source"], f.steps])
				if ev["source"] == "swarm":
					for e: Foe in f.ev.band:
						out.append("%s%s@%s,%s" % [e.kind.name, "*" if e.elite else "", PortTest.bits_hex(e.x), PortTest.bits_hex(e.y)])
		if f.rivals_came > came:
			came = f.rivals_came
			out.append("rival%d@%d" % [came, f.steps])
	return out
