extends PortTest
## Co-op (fight/coop.gd, coop_run.gd, account/coop_loadout.gd): the party joins, foes scale, the Sworn Bond, rescues,
## shared qi, players leaving, and above all that two games fed the same turns run the same fight.


func _loadout(hero: int, more: Array = []) -> Dictionary:
	var acc: Dictionary = {}
	var st: Dictionary = {}
	acc = SaveClean.new().fresh()
	st = RunBank.start(acc, hero, 0, -1, false)
	var d: Dictionary = CoopLoadout.make(acc, hero, st, PackedStringArray(), PackedStringArray())
	(d["mods"] as Array).append_array(more)
	return d


func _setup(n: int, more: Array = [], bond: bool = true, stage: int = 0) -> Dictionary:
	var party: Array = []
	for i: int in n:
		party.append(_loadout(i, more))
	# Through text, as the server passes it on.
	var text: String = JsJson.write({"seed": 77.0, "stage": float(stage), "peril": 0.0, "bond": bond, "party": party})
	return JsJson.parse(text).value


func _sturdy() -> Array:
	return [["max", "=", 1000000.0]]


# What seat's player presses at turn t: a walk in circles, Wind Steps, and any card on the table.
func _press(run: CoopRun, t: int) -> Array:
	var out: Array = []
	for h: FightHero in run.fight.heroes:
		var d: Dictionary = {"s": float(h.seat)}
		if t % 10 == h.seat:
			var a: float = float(t) / 40.0 + float(h.seat)
			d["m"] = [roundf(100.0 * DetMathV8.cos_v8(a)), roundf(100.0 * DetMathV8.sin_v8(a))]
		if t % 57 == h.seat:
			d["d"] = 1.0
		if not h.hand.is_empty() and (t + h.seat) % 5 == 0:
			d["a"] = ["pick", float(h.hand_n), float(t % h.hand.size())]
		if d.size() > 1:
			out.append(d)
	return out


func test_same_turns_same_fight() -> void:
	for n: int in [2, 4]:
		var a: CoopRun = CoopRun.new(_setup(n, _sturdy(), true, 2))
		var b: CoopRun = CoopRun.new(_setup(n, _sturdy(), true, 2))
		eq(a.error, "", "%d heroes begin" % n)
		eq(a.fight.heroes.size(), n, "all seats filled")
		var same: bool = true
		for t: int in 1600:
			var inputs: Array = _press(a, t)
			a.turn(inputs)
			# The other game reads the turn from text.
			b.turn(JsJson.parse(JsJson.write(inputs)).value as Array)
			if a.checksum() != b.checksum():
				same = false
				break
		ok(same, "%d heroes: two games run the same fight" % n)
		ok(a.fight.kills > 20, "%d heroes: foes fell" % n)
		ok(a.fight.heroes[n - 1].dealt > 0.0, "the last hero fights too")
		ok(a.fight.heroes[0].level > 1, "levels were gained")
		var b_level: int = a.fight.heroes[1].level
		eq(b_level, a.fight.heroes[0].level, "a shared level")


func test_checksum_sees_a_difference() -> void:
	var a: CoopRun = CoopRun.new(_setup(2))
	var b: CoopRun = CoopRun.new(_setup(2))
	a.turn([{"s": 1.0, "m": [100.0, 0.0]}])
	b.turn([])
	ok(a.checksum() != b.checksum(), "one missed input shows")


func test_scaling() -> void:
	var solo: Fight = Fight.new(5)
	eq(solo.coop, null, "alone: no co-op rules")
	solo.begin_coop(true)
	eq(solo.coop, null, "one hero never begins co-op")
	var hp: float = solo.foes[0].hp
	var last: float = 0.0
	for n: int in [2, 3, 4]:
		var f: Fight = CoopRun.new(_setup(n)).fight
		var mul: float = f.coop.scale("foe_hp", n)
		eq(f.foes[0].hp, ceilf(hp * mul), "%d heroes: the first bandit's health" % n)
		ok(f.coop.master_mul > last, "%d heroes: a tougher master" % n)
		last = f.coop.master_mul
		for h: FightHero in f.heroes:
			eq(h.goal, floorf(solo.heroes[0].goal * f.coop.scale("goal", n)), "%d heroes: more qi for a level" % n)
	eq(CoopRun.new(_setup(5)).error, "a party is 2 to 4 players", "five do not fit")
	ok(CoopRun.new(_setup(1)).error != "", "one is no party")


func test_bigger_swarm() -> void:
	var last: int = 0
	for n: int in [1, 2, 3, 4]:
		var f: Fight = Fight.new(5) if n == 1 else CoopRun.new(_setup(n, _sturdy())).fight
		_quiet(f)
		for h: FightHero in f.heroes:
			h.hp = 1000000.0
		StageEvents.begin(f, "swarm")
		var most: int = 0
		for i: int in 60 * 12:
			if f.ev == null:
				break
			f.step()
			most = maxi(most, f.alive_count())
		ok(f.ev != null, "%d heroes: the swarm is on" % n)
		var mul: float = 1.0 if f.coop == null else f.coop.swarm
		eq(f.ev.size, int(360.0 * mul), "%d heroes: the swarm's size" % n)
		ok(f.ev.size > last, "%d heroes: more in all than with fewer" % n)
		ok(most <= f.most_foes("foe_cap"), "%d heroes: within the limit (%d of %d)" % [n, most, f.most_foes("foe_cap")])
		last = f.ev.size


func test_a_rival_for_each() -> void:
	for n: int in [2, 3, 4]:
		var f: Fight = CoopRun.new(_setup(n)).fight
		_quiet(f)
		f.rivals_on = true
		f.rival_next = 0.0
		f.rival_wait = 10000.0
		StageEvents.tick(f, 60.0)
		eq(f.rivals_alive, n, "%d heroes: one rival each" % n)
		var names: Dictionary = {}
		for e: Foe in f.rivals_up:
			names[e.name] = true
		eq(names.size(), n, "%d heroes: all different" % n)
		# No more while they stand; when one has fallen, one place.
		f.rival_wait = 10000.0
		StageEvents.tick(f, 80.0)
		eq(f.rivals_alive, n, "%d heroes: no more while they stand" % n)
		f.vanish(f.rivals_up[0])
		StageEvents.tick(f, 100.0)
		eq(f.rivals_alive, n, "%d heroes: the empty place is filled" % n)
	var g: Fight = CoopRun.new(_setup(3)).fight
	_quiet(g)
	g.coop.leave(g, 1)
	g.rivals_on = true
	g.rival_next = 0.0
	g.rival_wait = 10000.0
	StageEvents.tick(g, 60.0)
	eq(g.rivals_alive, 2, "none for a player who left")


func _quiet(f: Fight) -> void:
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	f.terrain.set_on(false)
	f.use_js_pace()
	f._spawn_in = INF
	f._next_elite = INF
	f._master_at = INF
	f.storm_next = INF
	f.ev_slots.clear()


func test_bond() -> void:
	for on: bool in [true, false]:
		var f: Fight = CoopRun.new(_setup(3, [], on)).fight
		_quiet(f)
		var h: FightHero = f.heroes[2]
		h.x = 2000.0
		var full: float = h.hp
		for i: int in 60 * 2:
			f.step()
		eq(h.hp, full, "bond %s: the grace costs nothing" % on)
		for i: int in 60 * 3:
			f.step()
		ok(h.hp < full if on else h.hp == full, "bond %s: straying" % on)
		eq(f.coop.broken(h), on, "bond %s: broken" % on)
		eq(f.coop.hurt_mul(h), 2.0 if on else 1.0, "bond %s: hits" % on)
		eq(f.heroes[0].hp, f.heroes[0].stats.get_stat("max"), "the two together are fine")
		var low: float = h.hp
		f.heal(h, 5.0)
		if on:
			eq(h.hp, low, "no healing")
			h.x = f.heroes[0].x + 100.0
			f.step()
			eq(f.coop.broken(h), false, "back together")
			h.x = 2000.0
			for i: int in 60 * 40:
				f.step()
			eq(h.alive(), false, "nobody lasts alone")


func test_fall_and_rescue() -> void:
	var f: Fight = CoopRun.new(_setup(2)).fight
	_quiet(f)
	var h: FightHero = f.heroes[1]
	h.lives = 0
	h.x = 400.0
	f.drain(h, 1000000.0, "test")
	eq(h.alive(), false, "down")
	for i: int in 60 * 10:
		f.step()
	eq(h.alive(), false, "nobody near")
	eq(f.result, "", "the fight goes on")
	f.heroes[0].x = 390.0
	f.heroes[0].y = h.y
	for i: int in 60 * 3:
		f.step()
	eq(h.alive(), false, "not yet")
	for i: int in 70:
		f.step()
	ok(h.alive(), "raised")
	eq(f.heroes[0].rescues, 1, "the rescue counts")
	eq(h.falls, 1, "the fall counts")
	eq(f.coop.rescue_secs(h), 4.0, "the first rescue's time")
	f.drain(h, 1000000.0, "test")
	f.drain(f.heroes[0], 1000000.0, "test")
	f.step()
	eq(f.result, "lost", "both down: lost")


func test_leaving_and_late_cards() -> void:
	var run: CoopRun = CoopRun.new(_setup(2, _sturdy()))
	Loot.queue_choice(run.fight, run.fight.heroes[0], "level")
	Loot.queue_choice(run.fight, run.fight.heroes[1], "level")
	run.turn([])
	eq(run.choosing.size(), 2, "both choose at once")
	var stood: int = run.fight.steps
	run.turn([{"s": 0.0, "a": ["pick", 99.0, 0.0]}])
	eq(run.choosing.size(), 2, "a card of another hand is not taken")
	run.turn([{"s": 0.0, "a": ["pick", float(run.fight.heroes[0].hand_n), 0.0]}])
	eq(run.choosing.size(), 1, "one has chosen")
	eq(run.fight.steps, stood, "the fight waits")
	for i: int in 401:
		run.turn([])
	eq(run.choosing.size(), 0, "the clock chose for the other")
	run.turn([{"s": 1.0, "q": 1.0}])
	ok(run.fight.coop.mates[1].gone, "left")
	for i: int in 200:
		run.turn([])
	eq(run.fight.heroes[1].alive(), false, "a player who left is not raised")
	ok(not run.fight.coop.broken(run.fight.heroes[0]), "the last one is not punished for being alone")


func test_bad_setups_are_refused() -> void:
	var s: Dictionary = _setup(2)
	var d: Dictionary = (s["party"] as Array)[1]
	d["mods"] = [["nonsense", "*", 5.0]]
	ok(CoopRun.new(s).error != "", "an unknown stat")
	d["mods"] = "x"
	ok(CoopRun.new(s).error != "", "no list")
	ok(CoopRun.new({}).error != "", "nothing at all")
	var good: CoopRun = CoopRun.new(_setup(2))
	good.turn([null, 5.0, {}, {"s": 9.0}, {"s": 0.0, "m": "x"}, {"s": 0.0, "m": [1e300, 2.0]}, {"s": 0.0, "a": []}])
	eq(good.fight.steps, 3, "nonsense from the network is passed over")


func test_each_banks_the_party_run() -> void:
	var run: CoopRun = CoopRun.new(_setup(2, _sturdy()))
	for t: int in 400:
		run.turn(_press(run, t))
	var acc: Dictionary = SaveClean.new().fresh()
	var st: Dictionary = RunBank.start(acc, 1, 0, -1, false)
	eq((st["vows"] as Dictionary).size(), 0, "no Vows")
	var sum: Dictionary = RunBank.summary(run.fight, 1, st, 1)
	eq(sum["kills"], float(run.fight.kills), "the party's kills")
	eq(sum["hero"], 1, "for the hero played")


func test_rolled_names() -> void:
	var allowed: RegEx = RegEx.create_from_string("^[A-Za-z]+( [A-Za-z]+)+$")
	var seen: Dictionary = {}
	for i: int in 400:
		var n: String = Online.roll_name()
		seen[n] = true
		if n.length() > 16 or allowed.search(n) == null:
			ok(false, "the server would refuse " + n)
			return
	ok(seen.size() > 200, "many different names (%d of 400)" % seen.size())
