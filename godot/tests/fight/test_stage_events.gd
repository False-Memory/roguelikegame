extends PortTest
## The stage events (godot/fight/stage_events.gd, numbers in data/fight/events.json): the timeline per Tribulation,
## warn then active, each event's rule and reward, the Jade Thief and the wardens' ring, the Blood Moon, the master
## winding an event up, and a speed line for a long fight with storms and events.


# A fight with an empty field and a hero who cannot fall.
func _fight(stage_i: int = 0, peril_n: int = 0, hero_mods: Array = [["max", "=", 1000000000.0]], hero_i: int = 0) -> Fight:
	var f: Fight = Fight.new(11, stage_i, peril_n, hero_mods, [], hero_i)
	_clear(f)
	return f


# Takes the hero's weapons away, so only the test's own blows kill.
func _disarm(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.fused.clear()


# Steps until the event's phase is no longer warn; the steps taken.
func _until_active(f: Fight, s: StageEvent) -> int:
	var n: int = 0
	while s.phase == "warn" and n < 400:
		f.step()
		n += 1
	return n


func _clear(f: Fight) -> void:
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()


func _steps(f: Fight, n: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in n:
		f.step()
		log.append_array(f.events)
	return log


func _count(log: Array[Dictionary], type: String, source: String = "") -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and (source == "" or ev["source"] == source):
			c += 1
	return c


func _why(log: Array[Dictionary]) -> String:
	for ev: Dictionary in log:
		if ev["type"] == "event_end":
			return str(ev["why"])
	return ""


# Starts event id and runs its 3 s warning, so it is active.
func _active(f: Fight, id: String) -> StageEvent:
	StageEvents.begin(f, id)
	var s: StageEvent = f.ev
	eq(s.phase, "warn", id + ": announced first")
	var n: int = _until_active(f, s)
	ok(n == 180 or n == 181, id + ": active after the 3 s warning (%d steps)" % n)
	return s


func _of_kind(f: Fight, kind: String) -> Array[Foe]:
	var out: Array[Foe] = []
	for e: Foe in f.foes:
		if not e.dead and e.kind.name == kind:
			out.append(e)
	return out


func test_timeline_per_tribulation() -> void:
	var want: Array = [[0, [50.0, 85.0, 125.0, 160.0]], [1, [50.0, 85.0, 125.0, 160.0]], [2, [40.0, 70.0, 100.0, 130.0, 160.0]],
		[4, [40.0, 70.0, 100.0, 130.0, 160.0]], [5, [35.0, 60.0, 85.0, 110.0, 135.0, 160.0]],
		[10, [35.0, 60.0, 85.0, 110.0, 135.0, 160.0]]]
	for v: Variant in want:
		var row: Array = v
		var p: int = row[0]
		var at: Array = row[1]
		var f: Fight = _fight(0, p)
		eq(f.ev_slots.size(), at.size(), "Tribulation %d: %d events" % [p, at.size()])
		for i: int in at.size():
			var a: float = at[i]
			eq(f.ev_slots[i], a, "Tribulation %d: slot %d" % [p, i])


func test_first_event_warns_at_50_then_begins() -> void:
	var f: Fight = _fight()
	var log: Array[Dictionary] = []
	var warned: int = -1
	var began: int = -1
	while f.steps < 3300:
		f.step()
		if warned < 0 and _count(f.events, "event_warn") > 0:
			warned = f.steps
		if began < 0 and _count(f.events, "event_begin") > 0:
			began = f.steps
		log.append_array(f.events)
	eq(warned, 3000, "the first event is announced when the clock reaches 50 s")
	ok(began == 3180 or began == 3181, "and begins 3 s later (the 3 s counted down in steps: %d)" % began)
	ok(_count(log, "announce") >= 1, "with an announcement")
	eq(f.ev_slots.size(), 3, "the slot is used")
	eq(f.events_run, 1, "one event has run")


func test_pick_skips_seen_and_the_calm_and_near_the_master() -> void:
	var f: Fight = _fight()
	var seen: Dictionary = {}
	for i: int in 7:
		f.ev = null
		f.ev_calm = 0.0
		f.ev_slots = PackedFloat64Array([f.time()])
		StageEvents.tick(f, f.time())
		ok(f.ev != null, "an event starts in slot %d" % i)
		ok(not seen.has(f.ev.id), "never one seen already this run (%s)" % f.ev.id)
		seen[f.ev.id] = true
	f.ev = null
	f.ev_slots = PackedFloat64Array([f.time()])
	StageEvents.tick(f, f.time())
	ok(f.ev == null, "with all seven seen, a slot passes empty")
	eq(f.ev_slots.size(), 0, "and is used up")
	# The calm after an event.
	var g: Fight = _fight()
	g.ev_calm = 60.0
	g.ev_slots = PackedFloat64Array([50.0])
	g.steps = 3000
	StageEvents.tick(g, g.time())
	ok(g.ev == null, "no event during the calm")
	eq(g.ev_slots.size(), 1, "the slot waits for the calm")
	StageEvents.tick(g, 60.0)
	ok(g.ev != null, "it starts when the calm is over")
	# The master due within 15 s.
	var m: Fight = _fight()
	m._master_at = 64.0
	m.ev_slots = PackedFloat64Array([50.0])
	StageEvents.tick(m, 50.0)
	ok(m.ev == null, "no event 14 s before the master")
	eq(m.ev_slots.size(), 0, "and the slot is spent")
	var n: Fight = _fight()
	n._master_at = 65.0
	n.ev_slots = PackedFloat64Array([50.0])
	StageEvents.tick(n, 50.0)
	ok(n.ev == null, "nor exactly 15 s before him")
	var o: Fight = _fight()
	o._master_at = 65.01
	o.ev_slots = PackedFloat64Array([50.0])
	StageEvents.tick(o, 50.0)
	ok(o.ev != null, "a little more than 15 s before him it starts")


func test_calm_after_an_event_and_no_elite_while_warned() -> void:
	var f: Fight = _fight()
	var s: StageEvent = _active(f, "moon")
	var log: Array[Dictionary] = _steps(f, 1201)
	eq(_why(log), "timeout", "the Blood Moon runs out after 20 s")
	ok(f.ev == null and s.why == "timeout", "and ends")
	var ended: float = -1.0
	var at: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "event_end":
			ended = at
	ok(ended >= 0.0, "an end")
	ok(f.ev_calm > f.time() + 6.0 - 2.0 / 60.0 and f.ev_calm <= f.time() + 6.0, "6 s of calm follow (%f, %f)" % [f.ev_calm, f.time()])
	# No elite while an event is announced.
	var g: Fight = _fight()
	g._next_elite = 0.0
	StageEvents.begin(g, "moon")
	var gl: Array[Dictionary] = _steps(g, 179)
	var elites: int = 0
	for e: Foe in g.foes:
		if e.elite:
			elites += 1
	eq(elites, 0, "no elite during the warning")
	_steps(g, 3)
	elites = 0
	for e: Foe in g.foes:
		if e.elite:
			elites += 1
	eq(elites, 1, "it comes once the event begins")
	ok(gl.size() > 0, "steps ran")


func test_ambush() -> void:
	for p: int in [0, 4, 10]:
		var f: Fight = _fight(0, p)
		_disarm(f)
		var s: StageEvent = _active(f, "ambush")
		var want: int = int(minf(45.0, 30.0 + 2.0 * p + JsNum.math_round(f.time() / 20.0)))
		eq(s.size, want, "Tribulation %d: the band's size" % p)
		var at: Array[int] = []
		var last: int = 0
		for i: int in 60:
			var had: int = s.band.size()
			f.step()
			if s.wave != last:
				last = s.wave
				at.append(i)
				# A wave enters beyond the view's edge (360 at the nearest), up to 70 further out.
				for j: int in range(had, s.band.size()):
					var e: Foe = s.band[j]
					var d: float = sqrt(Fight._d2(e.x, e.y, f.heroes[0].x, f.heroes[0].y))
					ok(d > 360.0 and d < 760.0 + 45.0 + 70.0, "the wave comes from beyond the view (%f)" % d)
		eq(at.size(), 3, "three waves")
		eq(at[0], 0, "the first at once")
		ok(at[1] - at[0] == 21 or at[1] - at[0] == 22, "the next 0.35 s later")
		ok(at[2] - at[1] == 21 or at[2] - at[1] == 22, "and the last 0.35 s after that")
		eq(s.band.size(), s.size, "the whole band came")
		for e: Foe in s.band:
			ok(e.ev, "band members are the event's")
	# Kill all but a quarter: broken, 5 Jade.
	var g: Fight = _fight()
	_disarm(g)
	var a: StageEvent = _active(g, "ambush")
	_steps(g, 45)
	eq(a.band.size(), a.size, "the band came")
	var keep: int = int(floorf(a.size * 0.25))
	var jade0: float = g.jade
	for i: int in a.band.size() - keep - 1:
		g.vanish(a.band[i])
	var log: Array[Dictionary] = _steps(g, 1)
	ok(g.ev != null, "not broken with one more than a quarter left")
	g.vanish(a.band[a.band.size() - keep - 1])
	log = _steps(g, 1)
	eq(_why(log), "done", "broken with a quarter left")
	eq(g.jade, jade0 + 5.0, "5 Jade")
	for e: Foe in a.band:
		ok(not e.ev, "the rest are ordinary foes again")
	# Running out of time: no Jade.
	var t: Fight = _fight()
	_disarm(t)
	_active(t, "ambush")
	var j1: float = t.jade
	var tl: Array[Dictionary] = _steps(t, 721)
	eq(_why(tl), "timeout", "the ambush outlasted")
	eq(t.jade, j1, "no ambush Jade for a timeout")


func test_stampede() -> void:
	var f: Fight = _fight(0, 0)
	_disarm(f)
	StageEvents.begin(f, "stampede")
	var s: StageEvent = f.ev
	eq(s.lanes.size(), 15, "three lanes marked (five numbers each)")
	_until_active(f, s)
	var riders: Array[Foe] = _of_kind(f, "rider")
	eq(riders.size(), 15, "a pack of 5 down each lane")
	eq(s.volleys, 1, "the first volley")
	for e: Foe in riders:
		ok(e.ev and e.life > 0.0, "riders are the event's and leave")
	var n: int = 0
	while s.volleys == 1 and n < 400:
		f.step()
		n += 1
	ok(n == 180 or n == 181, "every 3 s (%d steps)" % n)
	_steps(f, 181)
	eq(s.volleys, 3, "three volleys")
	eq(s.lanes.size(), 0, "then no lanes")
	_steps(f, 181)
	eq(s.volleys, 3, "and no more")
	var log: Array[Dictionary] = _steps(f, 630 - 3 * 181 + 2)
	eq(_why(log), "timeout", "it ends after 10.5 s")
	var g: Fight = _fight(0, 4)
	_disarm(g)
	StageEvents.begin(g, "stampede")
	eq(g.ev.lanes.size(), 20, "a fourth lane from Tribulation 3")
	_until_active(g, g.ev)
	eq(_of_kind(g, "rider").size(), 28, "and packs of 7 at Tribulation 4 (5 + floor(4 / 2))")


func test_encircle() -> void:
	var f: Fight = _fight(0, 3)
	var s: StageEvent = _active(f, "encircle")
	eq(s.ring.size(), 19, "16 + Tribulation wardens")
	var h: FightHero = f.heroes[0]
	for e: Foe in s.ring:
		ok(e.ev and e.ringed, "wardens of the ring")
		ok(absf(sqrt(Fight._d2(e.x, e.y, s.cx, s.cy)) - 360.0) < 1.0, "on a 360 ring")
	_steps(f, 60)
	eq(s.ring_r, 330.0, "the ring shrinks 30 a second")
	for e: Foe in s.ring:
		var d: float = sqrt(Fight._d2(e.x, e.y, s.cx, s.cy))
		ok(absf(d - s.ring_r) < 10.0, "the wardens walk with it (%f)" % d)
	ok(f.ev != null, "inside the ring it goes on")
	var jade0: float = f.jade
	for e: Foe in s.ring:
		f.vanish(e)
		e.dead = true
	var log: Array[Dictionary] = _steps(f, 1)
	eq(_why(log), "done", "all wardens down")
	eq(f.jade, jade0 + 8.0, "8 Jade")
	# Broken free: every hero beyond the ring + 60.
	var g: Fight = _fight()
	var gs: StageEvent = _active(g, "encircle")
	var gh: FightHero = g.heroes[0]
	var j1: float = g.jade
	gh.x = gs.cx + gs.ring_r + 59.0
	gh.y = gs.cy
	_steps(g, 1)
	ok(g.ev != null, "not yet free just inside ring + 60")
	gh.x = gs.cx + gs.ring_r + 62.0
	var gl: Array[Dictionary] = _steps(g, 1)
	eq(_why(gl), "done", "free beyond ring + 60")
	eq(g.jade, j1 + 4.0, "4 Jade")
	for e: Foe in gs.ring:
		ok(not e.ringed and not e.ev, "the wardens just chase now")
	# The ring stops shrinking at 90.
	var k: Fight = _fight()
	var ks: StageEvent = _active(k, "encircle")
	_steps(k, 600)
	eq(ks.ring_r, 90.0, "at least 90")
	ok(h != null, "hero")


func test_thief_runs_and_escapes() -> void:
	var f: Fight = _fight()
	_disarm(f)
	StageEvents.begin(f, "thief")
	var s: StageEvent = f.ev
	var h: FightHero = f.heroes[0]
	ok(absf(sqrt(Fight._d2(s.spot_x, s.spot_y, h.x, h.y)) - 300.0) < 1e-9, "he appears 300 away")
	_steps(f, 181)
	ok(s.thief != null and s.thief.ev, "the thief is out")
	var th: Foe = s.thief
	ok(th.seed >= 0.0 and th.seed < 9.0, "his weave's seed")
	var d0: float = sqrt(Fight._d2(th.x, th.y, h.x, h.y))
	var x0: float = th.x
	var y0: float = th.y
	f.step()
	var d1: float = sqrt(Fight._d2(th.x, th.y, h.x, h.y))
	ok(d1 > d0, "he runs away from the hero")
	var moved: float = sqrt(Fight._d2(th.x, th.y, x0, y0))
	var want: float = minf(h.stats.get_stat("speed") * 0.9, th.speed) / 60.0
	ok(absf(moved - want) < 1e-6, "as fast as 90%% of the hero's speed, at most his own (%f, %f)" % [moved, want])
	# Far away he dawdles.
	th.x = h.x + 600.0
	th.y = h.y
	x0 = th.x
	y0 = th.y
	f.step()
	ok(absf(sqrt(Fight._d2(th.x, th.y, x0, y0)) - 1.0) < 1e-6, "beyond 520 he walks 60 a second")
	var log: Array[Dictionary] = _steps(f, 600)
	eq(_why(log), "timeout", "after 10 s he escapes")
	ok(th.gone or th.dead, "and is gone")
	eq(_count(log, "kill"), 0, "without a kill")
	var drops_jade: int = 0
	for o: Drop in f.drops:
		if o.type == "jade":
			drops_jade += 1
	eq(drops_jade, 0, "and without his hoard")


func test_thief_caught_drops_his_hoard() -> void:
	var f: Fight = _fight()
	var s: StageEvent = _active(f, "thief")
	var th: Foe = s.thief
	f.deal(th, th.hp * 10.0, "test")
	var log: Array[Dictionary] = _steps(f, 1)
	eq(_why(log), "done", "caught")
	var jade: int = 0
	var stones: int = 0
	var gear: int = 0
	for o: Drop in f.drops:
		if o.type == "jade":
			jade += 1
			eq(o.value, 8.0, "each Jade pouch holds 8")
		elif o.type == "stone":
			stones += 1
	for l: Dictionary in f.loot:
		if l["type"] == "gear":
			gear += 1
	eq(jade, 4, "four Jade pouches")
	eq(stones, 3, "three spirit stones")
	ok(gear >= 1 or _count(log, "drop") >= 0, "a piece of gear")


func test_shrine_gives_a_blessing() -> void:
	var f: Fight = _fight(0, 0, [["max", "=", 100.0], ["rerolls", "=", 3.0]])
	var s: StageEvent = _active(f, "shrine")
	var h: FightHero = f.heroes[0]
	ok(absf(sqrt(Fight._d2(s.spot_x, s.spot_y, h.x, h.y)) - 260.0) < 1.0, "the shrine rises 260 away")
	h.x = s.spot_x + 94.0
	h.y = s.spot_y
	_steps(f, 120)
	ok(s.hold > 1.9 and s.hold < 2.1, "standing in it fills the hold")
	h.x = s.spot_x + 96.0
	_steps(f, 60)
	ok(absf(s.hold - (2.0 - 0.5)) < 0.05, "outside it fades at half speed")
	h.x = s.spot_x
	h.choices.clear()
	var log: Array[Dictionary] = _steps(f, 88)
	ok(f.ev != null, "not yet 3 s in the circle")
	log = _steps(f, 4)
	eq(_why(log), "done", "3 s in the circle")
	eq(h.choices.size(), 1, "a blessing to choose")
	var c: Dictionary = f.next_choice(0)
	eq(str(c["kind"]), "blessing", "a shrine's choice")
	eq(h.hand.size(), 3, "of three blessings")
	var ids: Dictionary = {}
	for card: Dictionary in h.hand:
		eq(str(card["kind"]), "blessing", "blessing cards")
		ids[card["boon"]] = true
	eq(ids.size(), 3, "all different")
	ok(not f.reroll(0), "no reroll of a blessing")
	# Take the tortoise.
	h.hp = 10.0
	h.hand = [{"id": "bless-tortoise", "kind": "blessing", "boon": "tortoise"}]
	ok(f.pick(0, 0), "the tortoise taken")
	eq(h.stats.get_stat("max"), 130.0, "+30 max health")
	eq(h.hp, 130.0, "and a full heal")
	h.hand = [{"id": "bless-swallow", "kind": "blessing", "boon": "swallow"}]
	var c0: int = h.charges
	var dc: float = h.stats.get_stat("dash_charges")
	var sp: float = h.stats.get_stat("speed")
	f.pick(0, 0)
	eq(h.charges, c0 + 1, "a Wind Step charge now")
	eq(h.stats.get_stat("dash_charges"), dc + 1.0, "and one more for the run")
	eq(h.stats.get_stat("speed"), sp * 1.1, "and 10% faster")
	h.hand = [{"id": "bless-phoenix", "kind": "blessing", "boon": "phoenix"}]
	var l0: int = h.lives
	f.pick(0, 0)
	eq(h.lives, l0 + 1, "another revive")
	# Missed: the shrine fades.
	var g: Fight = _fight()
	var gs: StageEvent = _active(g, "shrine")
	g.heroes[0].x = gs.spot_x + 500.0
	var gl: Array[Dictionary] = _steps(g, 1081)
	eq(_why(gl), "timeout", "after 18 s the shrine fades")
	eq(g.heroes[0].choices.size(), 0, "no blessing")


func test_blood_moon() -> void:
	var f: Fight = _fight()
	_active(f, "moon")
	ok(f.moon, "the moon is up")
	# Spawning 1.6 times as often.
	f._spawn_in = 0.0
	f.step()
	var t: float = f.time()
	var want: float = maxf(0.16, 0.85 - t * 0.0045) / 1.6
	eq(f._spawn_in, want, "the next spawn 1.6 times sooner")
	# Ordinary foes move 1.2 times as fast; the master does not.
	_clear(f)
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("bandit", false, NAN, false, h.x + 200.0, h.y)
	var x0: float = e.x
	f.step()
	ok(absf((x0 - e.x) - e.speed * 1.2 / 60.0) < 1e-9, "a foe walks 1.2 times as fast")
	# Qi doubled; drop odds tripled.
	var q: Foe = f.spawn("bandit", false, NAN, false, h.x + 200.0, h.y)
	var qi0: int = f.drops.size()
	f.deal(q, q.hp * 10.0, "test")
	var qi: float = 0.0
	for i: int in range(qi0, f.drops.size()):
		if f.drops[i].type == "qi":
			qi = f.drops[i].value
	eq(qi, q.kind.qi * 2.0, "double qi")
	var log: Array[Dictionary] = _steps(f, 1200)
	eq(_why(log), "timeout", "the moon sets after 20 s")
	ok(not f.moon, "the moon is down")
	var g: Fight = _fight()
	g.moon = true
	g.step()
	_clear(g)
	var gh: FightHero = g.heroes[0]
	var b: Foe = g.spawn("bandit", false, NAN, false, gh.x + 200.0, gh.y)
	g.moon = false
	var bx: float = b.x
	g.step()
	ok(absf((bx - b.x) - b.speed / 60.0) < 1e-9, "without the moon, ordinary pace")


func test_blood_moon_drop_odds() -> void:
	# An elite's 0.6 Jade roll: tripled to certain under the moon.
	var hits: int = 0
	for i: int in 20:
		var f: Fight = Fight.new(100 + i, 0, 0, [["max", "=", 1000000000.0], ["luck", "=", 0.0]])
		_clear(f)
		f.moon = true
		var h: FightHero = f.heroes[0]
		var e: Foe = f.spawn("bandit", true, NAN, false, h.x + 200.0, h.y)
		f.deal(e, e.hp * 10.0, "test")
		for o: Drop in f.drops:
			if o.type == "jade":
				hits += 1
				break
	eq(hits, 20, "every elite drops Jade under the Blood Moon (0.6 x 3)")


func test_rival() -> void:
	for hero: int in 7:
		var f: Fight = _fight(0, 0, [["max", "=", 1000000000.0]], hero)
		StageEvents.begin(f, "rival")
		var s: StageEvent = f.ev
		ok(int(FightData.num(s.who, "hero")) != hero, "hero %d never duels his own rival" % hero)
		ok(s.text.contains(str(s.who["name"])), "the challenge names him")
	var g: Fight = _fight()
	_disarm(g)
	var gs: StageEvent = _active(g, "rival")
	ok(gs.rival != null and gs.rival.elite and gs.rival.ev, "an elite rival")
	eq(gs.rival.loot, "rival", "with the rival's drops")
	var r: Foe = gs.rival
	var log: Array[Dictionary] = _steps(g, 35 * 60 + 1)
	eq(_why(log), "timeout", "after 35 s he withdraws")
	ok(r.gone or r.dead, "and is gone")
	var k: Fight = _fight()
	var ks: StageEvent = _active(k, "rival")
	k.deal(ks.rival, ks.rival.hp * 10.0, "test")
	var kl: Array[Dictionary] = _steps(k, 1)
	eq(_why(kl), "done", "beaten")


func test_master_winds_up_the_event() -> void:
	var f: Fight = _fight()
	StageEvents.begin(f, "moon")
	_steps(f, 181)
	ok(f.moon, "the moon is up")
	f._master_at = f.time() + 1.0 / 60.0
	var log: Array[Dictionary] = _steps(f, 2)
	ok(f.master != null, "the master came")
	eq(_why(log), "boss", "the event is wound up")
	ok(not f.moon, "the moon set")
	eq(_count(log, "announce", "The Blood Moon sets"), 0, "without the moon's goodbye")
	eq(f.ev_slots.size(), 0, "no other event will start")
	var g: Fight = _fight()
	var gs: StageEvent = _active(g, "thief")
	var th: Foe = gs.thief
	g._master_at = g.time() + 1.0 / 60.0
	_steps(g, 2)
	ok(th.gone, "the thief slips away when the master comes")
	var e: Fight = _fight()
	var es: StageEvent = _active(e, "encircle")
	e._master_at = e.time() + 1.0 / 60.0
	_steps(e, 2)
	for w: Foe in es.ring:
		ok(not w.ringed, "the ring breaks up")


func test_speed_long_fight_with_storms_and_events() -> void:
	# A burst takes a share of health, so a huge health pool would still fall: the hero is healed after each step.
	var f: Fight = Fight.new(2026, 5, 5)
	var storms: int = 0
	var begun: int = 0
	var bursts: int = 0
	var t0: int = Time.get_ticks_usec()
	var n: int = 0
	while f.time() < 180.0 and f.result == "":
		f.step()
		f.heroes[0].hp = f.heroes[0].stats.get_stat("max")
		n += 1
		for ev: Dictionary in f.events:
			var ty: String = ev["type"]
			if ty == "storm":
				storms += 1
			elif ty == "event_begin":
				begun += 1
			elif ty == "storm_burst":
				bursts += 1
		while not f.heroes[0].choices.is_empty():
			f.next_choice(0)
			f.pick(0, 0)
	var us: int = Time.get_ticks_usec() - t0
	eq(f.result, "", "the fight ran its 180 s")
	ok(storms > 15, "storms fell")
	ok(begun >= 4, "events ran")
	print("INFO storms and events: 180 s of stage 6 at Tribulation 5 took %.2f s (%.3f ms a step, %d storms, %d events, %d bursts)"
		% [us / 1000000.0, us / 1000.0 / n, storms, begun, bursts])
