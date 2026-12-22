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


# Takes the first card of every hand (level-ups and the Ascent's gifts).
static func _answer(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	for k: int in 40:
		if h.hand.is_empty():
			if h.choices.is_empty():
				return
			f.next_choice(0)
		if h.hand.is_empty() or not f.pick(0, 0):
			h.hand = []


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
	ok(is_inf(f.swarm_at), "the Swarm's moment is not drawn yet")
	# Each draw is made as late as it can be: the next slot's when the clock reaches the earliest it could come,
	# the Swarm's at swarm_from.
	var jit: float = FightData.num(pr, "jitter")
	var lo: float = FightData.num(pr, "swarm_from")
	StageEvents._roll(f, a0 - jit - 1.0)
	eq(f.ev_slots[0], a0, "not moved before it could come")
	StageEvents._roll(f, a0 - jit)
	ok(absf(f.ev_slots[0] - a0) <= jit and f.ev_slots[0] != a0, "then moved by at most %s s (%s)" % [jit, f.ev_slots[0]])
	var moved: float = f.ev_slots[0]
	StageEvents._roll(f, a0)
	eq(f.ev_slots[0], moved, "and only once")
	for i: int in range(1, at.size()):
		var ai: float = at[i]
		eq(f.ev_slots[i], ai, "slot %d waits its turn" % i)
	StageEvents._roll(f, lo - 1.0)
	ok(is_inf(f.swarm_at), "the Swarm's moment waits for swarm_from")
	StageEvents._roll(f, lo)
	ok(f.swarm_at >= lo and f.swarm_at <= FightData.num(pr, "swarm_to"),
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
	ok(asc.rivals_on, "but the rival rule runs in its floor waves")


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
	print("PACED three 5-minute stages: %.0f ms" % ((Time.get_ticks_usec() - t0) / 1000.0))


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
	# The foes have taken their first step (and the field's rocks push some aside), so the ring is checked loosely:
	# none nearer than the no-spawn circle, none far past the ring's far edge, nearly all within 10 units of the ring.
	var on_ring: int = 0
	for e: Foe in s.band:
		var dx: float = e.x - h.x
		var dy: float = e.y - h.y
		var dist: float = sqrt(dx * dx + dy * dy)
		ok(dist >= safe - 1e-9, "outside the no-spawn circle (%s)" % dist)
		ok(dist <= ring + spread + 60.0, "not far past the ring (%s)" % dist)
		if dist >= ring - 10.0 and dist <= ring + spread + 10.0:
			on_ring += 1
		quarters[(0 if dx >= 0.0 else 1) + (0 if dy >= 0.0 else 2)] += 1
	ok(on_ring * 10 >= s.band.size() * 9, "on the ring: %d of %d" % [on_ring, s.band.size()])
	for q: int in 4:
		ok(quarters[q] > 0, "foes on every side (quarter %d: %d)" % [q, quarters[q]])
	# The circle is kept from every living hero: a second hero inside the ring pushes the spots out of his circle.
	var g: Fight = _fight(12)
	var two: FightHero = FightHero.new()
	two.stats = StatSheet.new(g.data.hero)
	two.hp = 100.0
	two.x = ring
	two.y = 0.0
	var gs: StageEvent = _swarm(g)
	# The spots are drawn with the second hero standing (no step is taken with him: he has no weapons).
	g.heroes.append(two)
	var before: int = gs.band.size()
	StageEvents._swarm_wave(g, gs, 120)
	ok(gs.band.size() > before, "more came (%d)" % (gs.band.size() - before))
	for i: int in range(before, gs.band.size()):
		var e: Foe = gs.band[i]
		var dx: float = e.x - two.x
		var dy: float = e.y - two.y
		ok(sqrt(dx * dx + dy * dy) >= safe - 1e-6, "outside the second hero's circle too")
	g.heroes.pop_back()
	# The review's case: a second hero 680 away, whose push-out could land a spot inside the focus hero's circle.
	var k: Fight = _fight(12)
	var far: FightHero = FightHero.new()
	far.stats = StatSheet.new(k.data.hero)
	far.hp = 100.0
	far.x = k.heroes[0].x + 680.0
	far.y = k.heroes[0].y
	k.heroes.append(far)
	StageEvents.begin(k, "swarm")
	StageEvents._fire(k, k.ev)
	var inside: int = 0
	for e: Foe in k.ev.band:
		for o: FightHero in k.heroes:
			var dx: float = e.x - o.x
			var dy: float = e.y - o.y
			if sqrt(dx * dx + dy * dy) < safe - 1e-6:
				inside += 1
	ok(k.ev.band.size() > 0, "the swarm came (%d)" % k.ev.band.size())
	eq(inside, 0, "no spot inside either hero's circle, the focus hero's included")
	k.heroes.pop_back()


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
	# Make every check certain: the wait is long.
	f.rival_wait = 1000000.0
	_steps(f, int(FightData.num(g, "first") * 60.0) + 1)
	eq(f.rivals_up.size(), 1, "the first check brings one")
	_steps(f, every)
	f.rival_wait = 1000000.0
	_steps(f, every)
	eq(f.rivals_up.size(), 2, "then a second")
	for i: int in 4:
		f.rival_wait = 1000000.0
		_steps(f, every)
		ok(f.rivals_up.size() <= most, "never a third (%d)" % f.rivals_up.size())
	eq(f.rivals_came, 2, "no third came")
	var came: int = f.rivals_came
	for k: int in 3:
		var e: Foe = f.rivals_up[0]
		f.deal(e, e.hp * 10.0, "test")
		f.rival_wait = 1000000.0
		_steps(f, every)
		eq(f.rivals_up.size(), 2, "one falls, another comes (%d)" % k)
	eq(f.rivals_came, came + 3, "no limit per stage")
	# The master's arrival ends the checks; those standing stay.
	f._master_at = f.time() + f.dt
	_steps(f, 2)
	ok(f.master != null, "the master came")
	var now: int = f.rivals_came
	f.rival_wait = 1000000.0
	f.deal(f.rivals_up[0], 1000000000.0, "test")
	_steps(f, every * 2)
	eq(f.rivals_came, now, "no rival once the master is here")


func test_the_rival_chance_rises_until_one_comes() -> void:
	var f: Fight = _fight()
	var g: Dictionary = _riv()
	var base: float = FightData.num(g, "base")
	var dbl: float = FightData.num(g, "doubling")
	var most: float = FightData.num(g, "most")
	# The owner (21 December 2026): exponential, so that at least one comes in a 5-minute stage.
	var full: float = dbl * log(most / base) / log(2.0)
	ok(full < 240.0, "the chance is certain after %s s of waiting" % full)
	var last: float = -1.0
	var line: PackedStringArray = PackedStringArray()
	for t: float in [0.0, 30.0, 60.0, 120.0, 180.0, 226.0, 240.0]:
		f.rival_wait = t
		var c: float = StageEvents.rival_chance(f)
		var want: float = minf(most, base * pow(2.0, t / dbl))
		ok(absf(c - want) < 1e-12 * maxf(1.0, want), "after %s s: %s (want %s)" % [t, c, want])
		ok(c > last or c == most, "rising")
		last = c
		line.append("%ds %.4f" % [int(t), c])
	print("RIVAL chance by seconds waited: " + ", ".join(line))
	f.rival_wait = 1.0e9
	eq(StageEvents.rival_chance(f), most, "at most most")
	StageEvents.rival_comes(f, f.time())
	eq_bits(f.rival_wait, 0.0, "a rival came: the wait starts again from 0")
	eq_bits(StageEvents.rival_chance(f), base, "and the chance with it")


# A paced stage's event and rival rules alone, step by step up to its master (StageEvents.tick, without the rest of
# the fight: no foe moves or falls, so every event runs to its full time, which is the longest the checks can be
# held off). Each rival is felled after kill_after seconds (0: never). Returns [first rival's second, rivals that came].
func _rivals_only(seed32: int, peril: int, kill_after: float) -> Array[float]:
	var f: Fight = Fight.new(seed32, 0, peril, [["max", "=", 1000000000.0]])
	var first: float = INF
	var end: float = f.master_at()
	while f.time() < end:
		f.steps += 1
		f.events.clear()
		var t: float = f.time()
		StageEvents.tick(f, t)
		if f.rivals_came > 0 and is_inf(first):
			first = t
		if kill_after > 0.0:
			for e: Foe in f.rivals_up:
				if not e.dead and t - e.born >= kill_after:
					f.deal(e, 1.0e12, "test")
	return [first, float(f.rivals_came)]


func test_every_stage_gets_a_rival_before_its_master() -> void:
	var firsts: Array[float] = []
	var came: float = 0.0
	var n: int = 200
	var late: int = 0
	for i: int in n:
		var r: Array[float] = _rivals_only(1000 + i * 7919, 0, 30.0)
		firsts.append(r[0])
		came += r[1]
		if not (r[0] < 300.0):
			late += 1
	eq(late, 0, "every one of %d stages got a rival before 300 s" % n)
	# The harder timeline (Tribulation 5: more events, each holding the checks off), fewer seeds.
	var late5: int = 0
	for i: int in 40:
		var r5: Array[float] = _rivals_only(5000 + i * 104729, 5, 30.0)
		if not (r5[0] < 300.0):
			late5 += 1
	eq(late5, 0, "and every one of 40 at Tribulation 5")
	firsts.sort()
	print("RIVAL first by seed (%d stages, Tribulation 0): earliest %.1f s, median %.1f s, latest %.1f s; %.2f rivals a stage (each felled 30 s after he came)"
			% [n, firsts[0], firsts[n >> 1], firsts[n - 1], came / n])


func test_the_chance_is_paused_while_two_stand() -> void:
	var f: Fight = _fight()
	_steps(f, 60)
	StageEvents.rival_comes(f, f.time())
	_steps(f, 120)
	StageEvents.rival_comes(f, f.time())
	eq(f.rivals_alive, 2, "two stand")
	eq_bits(f.rival_wait, 0.0, "the second just came: the wait is 0")
	var came: int = f.rivals_came
	_steps(f, 60 * 60)
	eq_bits(f.rival_wait, 0.0, "a minute with two standing: the wait has not grown")
	eq(f.rivals_came, came, "and no third came")
	var e: Foe = f.rivals_up[0]
	f.deal(e, e.hp * 10.0, "test")
	_steps(f, 60)
	ok(f.rival_wait > 0.0 and f.rival_wait <= 1.0 + 1e-9, "one fell: the wait starts again from 0 (%s s after a second)" % f.rival_wait)
	ok(StageEvents.rival_chance(f) < 0.03, "so the chance is low again (%s)" % StageEvents.rival_chance(f))


func test_rivals_come_only_before_the_master() -> void:
	var f: Fight = _fight()
	_steps(f, 60)
	var before: Foe = StageEvents.rival_comes(f, f.time())
	ok(StageEvents.rival_window(f), "before the master the window is open")
	f._master_at = f.time() + f.dt
	_steps(f, 2)
	ok(f.master != null, "the master came")
	ok(not StageEvents.rival_window(f), "then it is shut")
	var w: float = f.rival_wait
	var came: int = f.rivals_came
	_steps(f, 60 * 30)
	eq(f.rivals_came, came, "no rival after the master")
	eq_bits(f.rival_wait, w, "and the wait does not grow")
	ok(not before.dead and not before.gone, "the one who came before stays")
	# Felled after the master, he still gives merit (counted as a rival, raised by time like the rest).
	f.deal(before, before.hp * 10.0, "test")
	eq(f.rivals, 1, "a rival felled")
	var run: Dictionary = RunBank.summary(f, 0, RunBank.start(SaveClean.new().fresh(), 0, 0))
	eq(run["rivals"], 1.0, "the run's result counts him")
	var mi: Dictionary = RunBank.merit_input(run)
	eq((mi["stage"] as Dictionary)["rivals"], 1.0, "and merit counts him")
	var st: Dictionary = mi["stage"]
	var none: Dictionary = st.duplicate()
	none["rivals"] = 0.0
	none["grunts"] = AccountNum.f(none["grunts"]) + 1.0
	var md: Dictionary = AccountContent.shared().gear2["merit"]
	ok(RunBank._kill_worth(md, st) > RunBank._kill_worth(md, none), "worth more than a grunt")


func test_ascent_rivals_only_in_a_floor_wave_and_the_wait_carries_over() -> void:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["dmg_mul", "=", 6.0]])
	f.ascent_mode(0)
	ok(f.rivals_on, "the rule runs in the Ascent mode")
	var seen: Dictionary = {}
	var floor_n: int = f.asc.n
	var floors: int = 0
	var prev_wait: float = f.rival_wait
	var prev_came: int = f.rivals_came
	var back: int = 0
	var carried: PackedStringArray = PackedStringArray()
	while f.time() < 420.0 and f.result == "":
		f.step()
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
		_answer(f)
		var ph: String = f.asc.phase
		var open: bool = StageEvents.rival_window(f)
		seen[ph] = open
		if ph != "wave" and open:
			ok(false, "open in phase %s" % ph)
		# The wait only goes back when a rival comes, never at a new floor.
		if f.rival_wait < prev_wait and f.rivals_came == prev_came:
			back += 1
		if f.asc.n != floor_n:
			floors += 1
			carried.append("floor %d: %.1f s" % [f.asc.n, f.rival_wait])
			floor_n = f.asc.n
		prev_wait = f.rival_wait
		prev_came = f.rivals_came
	var wave_open: bool = seen.get("wave", false)
	var guard_open: bool = seen.get("guardian", true)
	ok(wave_open, "open in a floor's wave: %s" % [seen])
	ok(seen.has("guardian") and not guard_open, "shut while the guardian stands: %s" % [seen])
	ok(floors >= 2, "floors passed: %d" % floors)
	eq(back, 0, "the wait was never set back but by a rival")
	print("RIVAL Ascent wait at each new floor: %s; %d rivals came in %.0f s" % [", ".join(carried), f.rivals_came, f.time()])


func test_a_hunter_waits_while_two_rivals_stand() -> void:
	# The review's seed: the Hunted vow and the rule's rivals together once brought a third.
	var f: Fight = _fight(11)
	f.set_vows({"hunted": 1}, 0.0)
	var most: int = 0
	var hunters: int = 0
	for s: int in 160 * 60:
		f.rival_wait = 1000000.0
		f.step()
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
		var c: int = 0
		for e: Foe in f.foes:
			if not e.dead and e.kind.ai_id == FightData.Ai.RIVAL:
				c += 1
		most = maxi(most, c)
		if f.vows.hunter[0] != null:
			hunters += 1
		# Felling the rule's rivals now and then makes a place, which the hunter or a rival takes.
		if s % (40 * 60) == 0 and not f.rivals_up.is_empty():
			f.deal(f.rivals_up[0], 1.0e12, "test")
	ok(most <= 2, "never more than two rival duelists standing (%d)" % most)
	ok(hunters > 0, "the hunter still came when there was a place")
	f.rivals_alive = 2
	ok(not FightVows._hunt_room(f), "no place while two stand")
	f.rivals_alive = 1
	ok(FightVows._hunt_room(f), "a place while one stands")
	var a: Fight = Fight.new(5, 0, 0)
	a.ascent_mode(0)
	a.rivals_alive = 0
	ok(not FightVows._hunt_room(a), "never a hunter in the Ascent mode")
	var js: Fight = Fight.new(5, 0, 0)
	js.use_js_pace()
	js.rivals_alive = 5
	ok(FightVows._hunt_room(js), "the JavaScript pace as before (no cap)")


func test_the_rage_goes_with_the_master() -> void:
	# The old climb after the master: his compounding rage must not carry over to what comes after him.
	var m: Fight = _fight(13)
	m.ascent_rules(true, 3.0, 0.0, false, false)
	m.set_master_at(1.0)
	_steps(m, 120)
	var ms: Foe = m.master
	ok(ms != null, "the master came")
	_steps(m, 150 * 60)
	ok(m.master_rage >= 4, "he raged (%d)" % m.master_rage)
	m.deal(ms, 1.0e15, "test")
	_steps(m, 5)
	eq(m.master_rage, 0, "his rage is gone with him")
	eq(m.rage_mul(true), 1.0, "a later master's hit starts calm")


func test_echo_guardians_are_the_floor_not_rivals() -> void:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
	f.ascent_mode(0)
	for e: Foe in f.foes:
		f.vanish(e)
	f.asc.n = 2
	eq(f.asc.guardian_kind(2), 1, "floor 2 is an echo floor")
	f.asc._guardian(f)
	var echoes: Array[Foe] = []
	for e: Foe in f.foes:
		if not e.dead and e.echo:
			echoes.append(e)
	ok(echoes.size() >= 2, "the echoes came (%d)" % echoes.size())
	eq(f.rivals_alive, 0, "they are not among the chasing rivals")
	var rivals: int = f.rivals
	var elites: int = f.elites
	f.deal(echoes[0], 1.0e15, "test")
	eq(f.rivals, rivals, "an echo felled is not a rival's merit")
	eq(f.elites, elites + 1, "but an elite's, as before")
	eq(f.rivals_alive, 0, "and the count stays right")


func test_a_fast_rival_does_not_pass_through_a_solid() -> void:
	var f: Fight = _fight(21)
	f.step()
	var h: FightHero = f.heroes[0]
	var rock: Terrain.Solid = null
	for s: Terrain.Solid in f.terrain.solids:
		if s.shape == 0 and s.r < 40.0 and not s.shattered:
			rock = s
			break
	ok(rock != null, "a small round solid on the field")
	if rock == null:
		return
	var e: Foe = StageEvents.rival_comes(f, f.time())
	# The hero beyond the rock, the rival just before it, all on one line; 60 units a step (six sweeps of 10).
	h.x = rock.x + 300.0
	h.y = rock.y
	e.x = rock.x - rock.r - e.r - 1.0
	e.y = rock.y
	e.born = f.time()
	e.grow = 1e-12
	e.base_speed = 60.0 * 60.0
	e.phase = Foe.Duel.CHASE
	e.phase_t = 100.0
	var x0: float = e.x
	FoeAi.move(f, e, h, 300.0 + rock.r, 1.0, f.time())
	ok(e.x < rock.x, "stopped at the rock, not through it (from %s to %s, rock at %s)" % [x0, e.x, rock.x])
	ok(not Terrain.overlap(e.x, e.y, e.r - 0.5, rock), "and not inside it")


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
	out.append("swarm@" + PortTest.bits_hex(f.swarm_at))
	for v: float in f.ev_slots:
		out.append("slot@" + PortTest.bits_hex(v))
	return out


func test_ascent_bosses_on_checkpoint_floors_only() -> void:
	var f: Fight = Fight.new(9, 2, 0, [["max", "=", 1000000000.0]])
	f.ascent_mode(0)
	var m: Dictionary = f.data.ascent["mode"]
	eq(int(FightData.num(m, "boss_every")), AscentMode.every(), "bosses on the checkpoint floors (every %d)" % AscentMode.every())
	var kinds: PackedStringArray = PackedStringArray()
	for k: int in range(1, 21):
		var g: int = f.asc.guardian_kind(k)
		kinds.append(str(g))
		eq(g == 2, k % 5 == 0, "floor %d: %s" % [k, "a boss" if g == 2 else "a guardian"])
	eq(",".join(kinds), "0,1,0,1,2,0,1,0,1,2,0,1,0,1,2,0,1,0,1,2", "wardens and echoes in turn between the bosses")
	# The old climb after a stage's master keeps its three in turn.
	var old: Fight = Fight.new(9, 2, 0)
	old.ascent_rules(true, 3.0, 0.0, false, false)
	eq(old.asc.guardian_kind(3), 2, "the old climb: a master's echo on floor 3")
	# A climb from the checkpoint after floor 4... floor 5: its boss is the look's own stage master.
	var b: Fight = Fight.new(9, 2, 0, [["max", "=", 1000000000.0]])
	b.ascent_mode(4)
	var n: int = 0
	while b.asc.phase != "wave" and n < 4000:
		b.step()
		_answer(b)
		n += 1
	eq(b.asc.n, 5, "floor 5")
	b.asc.t = b.asc.wave_secs()
	b.step()
	eq(b.asc.phase, "guardian", "its guardian phase")
	ok(b.asc.echo != null and b.asc.echo.boss, "a master-type boss")
	eq(b.asc.echo.look, b.look, "the look's own master")
	eq(b.asc.echo.name, str(b.data.masters[b.look]["name"]), "named as the stage master")
	eq(b.master, b.asc.echo, "the fight's master while it stands")
	ok(b.timed_hit(true), "its hits grow with the floor's time (boss_hits time)")
	b.deal(b.asc.echo, 1.0e12, "test")
	_steps(b, 2)
	eq(b.asc.cleared, 5, "floor 5 cleared")
	var fl: Array = b.asc.floors_summary(b)
	var last: Dictionary = fl.back()
	eq(last["floor"], 5.0, "recorded")
	eq(last["boss"], true, "as a boss floor")
	eq(last["guardian_down"], true, "its boss fell")
	# Floor 6: a floor guardian again.
	n = 0
	while b.asc.phase != "wave" and n < 4000:
		b.step()
		_answer(b)
		n += 1
	eq(b.asc.n, 6, "floor 6")
	b.asc.t = b.asc.wave_secs()
	b.step()
	ok(b.asc.echo == null and not b.asc.guards.is_empty(), "Gate Wardens, no boss")
	var fs: Array = b.asc.floors_summary(b)
	eq((fs.back() as Dictionary)["boss"], false, "a guardian floor, not felled yet")
	eq((fs.back() as Dictionary)["guardian_down"], false, "")


func test_a_boss_floor_is_worth_twice_a_guardian_floor() -> void:
	var md: Dictionary = AccountContent.shared().gear2["merit"]
	eq(AccountContent.num(md, "floor_master"), 2.0, "a boss: twice the floor's cap")
	eq(AccountContent.num(md, "floor_boss"), 1.0, "a guardian: once")
	var acc: Dictionary = SaveClean.new().fresh()
	var base: Dictionary = {"mode": "ascent", "kills": 0.0, "elites": 0.0, "rivals": 0.0, "time": 300.0, "run_seconds": 300.0,
		"stage_number": 1.0, "tribulation": 0.0, "kills_grunts": 0.0, "kills_elites": 0.0, "ascent_from": 0.0,
		"ascent_floors_cleared": 1.0}
	var guard: Dictionary = base.duplicate(true)
	guard["ascent_floors"] = [{"floor": 4.0, "guardian_down": true, "seconds": 60.0, "boss": false}]
	var boss: Dictionary = base.duplicate(true)
	boss["ascent_floors"] = [{"floor": 5.0, "guardian_down": true, "seconds": 60.0, "boss": true}]
	var old: Dictionary = base.duplicate(true)
	old["ascent_floors"] = [{"floor": 5.0, "guardian_down": true, "seconds": 60.0}]
	var fell: Dictionary = base.duplicate(true)
	fell["ascent_floors"] = [{"floor": 5.0, "guardian_down": false, "seconds": 60.0, "boss": true}]
	var cap: float = AccountContent.num(md, "floor_cap_per_s") * AccountContent.shared().floor_secs
	var pg: float = AccountNum.f(RunBank.merit(acc, guard)["points"])
	var pb: float = AccountNum.f(RunBank.merit(acc, boss)["points"])
	ok(absf(pg - cap) < 1e-6, "a guardian felled: the floor's cap (%s)" % pg)
	ok(absf(pb - 2.0 * cap) < 1e-6, "a boss felled: twice (%s)" % pb)
	eq(AccountNum.f(RunBank.merit(acc, old)["points"]), pg, "an older result without boss: a guardian")
	eq(AccountNum.f(RunBank.merit(acc, fell)["points"]), 0.0, "a boss not felled: nothing")
	eq(RunBank.merit(acc, boss)["boss"], true, "a boss felled rolls the boss's items")
	print("MERIT floor cap %s: guardian %s, boss %s" % [cap, pg, pb])


func test_ascent_foes_grow_with_the_whole_run() -> void:
	var tm: Dictionary = (FightData.shared().ascent["mode"] as Dictionary)["time"]
	var hp_secs: float = FightData.num(tm, "hp_secs")
	var lines: PackedStringArray = PackedStringArray()
	var last: float = 0.0
	for mins: float in [0.0, 1.0, 5.0, 10.0, 20.0, 30.0, 60.0]:
		var f: Fight = Fight.new(9, 0, 0, [["max", "=", 1000000000.0]])
		f.ascent_mode(0)
		var e: Foe = null
		f.steps = int(mins * 3600.0)
		e = f.spawn("bandit", false, 0.0)
		var tune: float = f.world.get_stat("foe_hp")
		var want: float = 1.0 + (180.0 + f.time()) / hp_secs
		ok(absf(e.hp - JsNum.math_ceil(13.0 * want * tune)) <= 1.0, "minute %s: health x%.2f (%s)" % [mins, want, e.hp])
		ok(e.hp > last, "more than before")
		last = e.hp
		# On a fresh floor (floor time 0): the hits by the run's minutes.
		f.asc.floor_at = f.time()
		f.asc.on = true
		var hit: float = f.asc.time_hurt(f)
		ok(absf(hit - (1.0 + FightData.num(tm, "run_k") * mins)) < 1e-9, "minute %s: hits x%.2f" % [mins, hit])
		lines.append("%s min: health x%.2f (bandit %s), hits x%.2f" % [mins, want, e.hp, hit])
	print("ASCENT foe growth by run time, floor 1's tune: " + "; ".join(lines))
	# A stage's health still stops at its length.
	var s: Fight = Fight.new(9, 0, 0)
	s.steps = 600 * 60
	var late: Foe = s.spawn("bandit", false, 0.0)
	s.steps = 300 * 60
	var at_end: Foe = s.spawn("bandit", false, 0.0)
	eq(late.hp, at_end.hp, "a stage's foes stop growing at its length")
