extends PortTest
## Inscriptions, damage over time and what a kill sets off (godot/fight/afflict.gd, numbers in
## data/fight/weapons.json, group "afflict").


# A fight with no foes and no weapons; the hero cannot fall, never crits and has damage multiplier 1.
func _fight(hero_i: int = 0, stars: int = 1, seed32: int = 5) -> Fight:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0], ["dmg_mul", "=", 1.0]],
		[], hero_i, stars)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	f.heroes[0].armory.weapons.clear()
	return f


func _dummy(f: Fight, dx: float, dy: float, hp: float = 1000000000.0) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = hp
	e.max_hp = 1000000000.0
	e.speed = 0.0
	return e


func _run(f: Fight, steps: int) -> Array[Dictionary]:
	var log: Array[Dictionary] = []
	for i: int in steps:
		f.step()
		log.append_array(f.events)
	return log


func _sum(log: Array[Dictionary], source: String, type: String = "hit") -> float:
	var s: float = 0.0
	for ev: Dictionary in log:
		if ev["type"] == type and ev["source"] == source:
			var n: float = ev["amount"]
			s += n
	return s


func test_flame_burns_its_stated_total() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["flame"] = 1
	var e: Foe = _dummy(f, 300.0, 0.0)
	Arms.hit(f, h, e, 100.0, "test", 0)
	eq(e.statuses.power("burn"), 30.0, "flame 1: 30% of the hit a second")
	eq(e.statuses.secs("burn"), 2.0, "for two seconds")
	ok(e.sick and f.sick.has(e), "the foe is on the afflicted list")
	var log: Array[Dictionary] = _run(f, 3 * 60)
	# 30 x 2 seconds, paid every half second and each payout rounded: 15.5 (the half second plus the first
	# step) rounds up to 16, then 15, 15 and the 15 left when it ends; the JavaScript game pays the same.
	eq(_sum(log, "flame"), 61.0, "it deals its 60, paid in rounded payouts")
	ok(not e.statuses.has("burn") and not e.sick, "then it ends and the foe leaves the list")
	h.armory.inscriptions["flame"] = 3
	Arms.hit(f, h, e, 100.0, "test", 0)
	eq(e.statuses.secs("burn"), 3.0, "flame 3 burns for three seconds")
	Afflict.ignite(f, h, e, 5.0, 1.0, "weak")
	eq(e.statuses.power("burn"), 60.0, "a weaker burn does not replace a stronger one")
	eq(e.burn_src, "flame", "nor its source")
	eq(e.statuses.secs("burn"), 3.0, "nor shorten it")


func test_no_proc_sets_nothing_off() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	for id: String in ["flame", "frost", "venom", "gale", "volt"]:
		h.armory.inscriptions[id] = 3
	var e: Foe = _dummy(f, 300.0, 0.0)
	Arms.hit(f, h, e, 100.0, "dot", 0, false)
	ok(not e.sick and e.statuses.is_empty(), "a damage-over-time hit leaves nothing")
	eq(e.kx, 0.0, "and pushes nothing")


func test_venom_stacks_and_raises_damage_taken() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["venom"] = 1
	var e: Foe = _dummy(f, 300.0, 0.0)
	for i: int in 7:
		Arms.hit(f, h, e, 10.0, "test", 0)
	eq(e.statuses.power("venom"), 5.0, "venom 1 stacks up to 5")
	eq(e.vuln, 1.1, "each stack: 2% more damage taken")
	var log: Array[Dictionary] = _run(f, 4 * 60)
	ok(_sum(log, "venom") > 0.0, "the venom deals damage over time")
	eq(e.vuln, 1.0, "once it ends the foe takes normal damage again")
	h.armory.inscriptions["venom"] = 3
	for i: int in 20:
		Arms.hit(f, h, e, 10.0, "test", 0)
	eq(e.statuses.power("venom"), 12.0, "venom 3 stacks up to 12")
	eq(e.vuln, 1.0 + 12.0 * 0.03, "at 3% each")


func test_frost_chills_and_sometimes_freezes() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["frost"] = 3
	var frozen: int = 0
	for i: int in 120:
		var e: Foe = _dummy(f, 300.0 + i, 0.0)
		Arms.hit(f, h, e, 10.0, "test", 0)
		ok(e.statuses.has("slow") and e.statuses.secs("chill") == 2.5, "frost 3 slows and chills for 2.5 s")
		if e.statuses.has("ice"):
			frozen += 1
			ok(e.statuses.has("stun"), "a frozen foe cannot move")
			eq(e.vuln, 1.2, "and, at frost 3, takes 20% more")
	ok(frozen > 2 and frozen < 30, "about one in ten freezes (%d of 120)" % frozen)
	_run(f, 90)
	for e: Foe in f.foes:
		ok(not e.statuses.has("ice") and e.vuln == 1.0, "the ice melts and its weakness with it")
	var m: Foe = f.spawn("master", false, 0.0)
	m.hp = 1000000000.0
	for i: int in 200:
		Arms.hit(f, h, m, 10.0, "test", 0)
	ok(not m.statuses.has("ice"), "a master never freezes")


func test_gale_pushes_once_in_a_while() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["gale"] = 2
	var e: Foe = _dummy(f, 100.0, 0.0)
	Arms.hit(f, h, e, 10.0, "test", 0)
	var kx: float = e.kx
	ok(kx > 0.0, "gale pushes the foe away from the hero")
	Arms.hit(f, h, e, 10.0, "test", 0)
	eq(e.kx, kx, "but not again within 0.35 s")
	eq(f.support_by["gale"]["Knockbacks"], 1.0, "only actual pushes count")


func test_volt_arcs_at_most_six_times_a_step() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["volt"] = 3
	var first: Foe = _dummy(f, 300.0, 0.0)
	for i: int in 6:
		_dummy(f, 300.0 + 40.0 * (i + 1), 0.0)
	f.volts = 6
	var hits: int = 0
	var arcs: int = 0
	f.events.clear()
	for i: int in 300:
		Arms.hit(f, h, first, 10.0, "test", 0)
	for ev: Dictionary in f.events:
		if ev["source"] == "volt" and ev["type"] == "hit":
			arcs += 1
			var struck: Foe = ev["foe"]
			ok(struck != first, "an arc leaps to other foes")
		if ev["source"] == "volt" and ev["type"] == "crit":
			hits += 1
	eq(f.volts, 0, "300 hits use up the six arcs of a step")
	eq(arcs, 24, "each arc strikes four foes at volt 3")
	eq(hits, 0, "arcs are never critical")
	f.volts = 6
	var arced: bool = false
	for i: int in 100:
		var left: int = f.volts
		Arms.hit(f, h, first, 10.0, "test", 1)
		ok(f.last_crit, "a critical hit stays critical for Ring Song even when it arcs")
		arced = arced or f.volts < left
	ok(arced, "(and some of those hits arced)")


func test_viper_venom_on_gu_feng_crits() -> void:
	var f: Fight = _fight(3, 3)
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 300.0, 0.0)
	Arms.hit(f, h, e, 100.0, "test", 0)
	ok(not e.statuses.has("daggers"), "a plain hit poisons nothing")
	Arms.hit(f, h, e, 100.0, "test", 1)
	ok(e.statuses.has("daggers"), "a critical hit lays Viper Venom")
	var log: Array[Dictionary] = _run(f, 3 * 60)
	ok(_sum(log, "daggers") > 0.0, "which deals damage over two seconds")
	var g: Fight = _fight(3, 2)
	var o: Foe = _dummy(g, 300.0, 0.0)
	Arms.hit(g, g.heroes[0], o, 100.0, "test", 1)
	ok(not o.statuses.has("daggers"), "not below three stars")


func test_burning_foe_spreads_dragon_fire() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	var e: Foe = _dummy(f, 300.0, 0.0, 50.0)
	Afflict.ignite(f, h, e, 10.0, 2.0, "gourd", "dragon")
	var zones: int = f.hero_zones.size()
	Arms.hit(f, h, e, 1000.0, "test", 0)
	ok(e.dead, "the burning foe falls")
	eq(f.hero_zones.size(), zones + 1, "and leaves fire where it fell")
	eq(f.hero_zones[zones].look, "dragonfire", "dragon fire")
	var o: Foe = _dummy(f, 600.0, 0.0, 50.0)
	Afflict.ignite(f, h, o, 10.0, 2.0, "flame")
	Arms.hit(f, h, o, 1000.0, "test", 0)
	eq(f.hero_zones.size(), zones + 1, "plain fire does not spread")


func test_lotus_heals_on_kills() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.passives["lotus"] = 5
	h.hp = 10.0
	var heals: int = 0
	for i: int in 100:
		var e: Foe = _dummy(f, 300.0 + i, 0.0, 5.0)
		f.events.clear()
		Arms.hit(f, h, e, 100.0, "test", 0)
		for ev: Dictionary in f.events:
			if ev["type"] == "heal":
				heals += 1
	ok(heals > 10 and heals < 45, "Blood Lotus 5 heals on about a quarter of kills (%d of 100)" % heals)
	eq(f.support_by["lotus"]["HP restored"], h.hp - 10.0, "all effective healing is credited")


func test_afflicted_list_has_a_cap() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.inscriptions["flame"] = 1
	var most: int = int(Afflict._n(f, "most_sick"))
	for i: int in most + 20:
		var e: Foe = Foe.new()
		e.hp = 100.0
		e.max_hp = 100.0
		e.statuses = StatusList.new({}, f.data.status_own_clock)
		Afflict.on_hit(f, h, e, 10.0, false)
	eq(f.sick.size(), most, "at most %d foes are afflicted at once" % most)


func test_inscriptions_repeatable_and_fast() -> void:
	var a: Fight = Fight.new(43, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 20.0]], 0, 5)
	var b: Fight = Fight.new(43, 0, 0, [["max", "=", 1000000000.0]], [["foe_hp", "*", 20.0]], 0, 5)
	for f: Fight in [a, b]:
		var h: FightHero = f.heroes[0]
		for id: String in ["flame", "frost", "venom", "gale", "volt"]:
			h.armory.inscriptions[id] = 3
		h.armory.passives["lotus"] = 5
		for id: String in ["knives", "palm", "gourd", "bell"]:
			h.armory.weapons[id] = 5
			h.armory.awake[id] = true
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	var sick: int = 0
	for k: int in 120 * 60:
		var mx: float = 1.0 if k % 480 < 240 else -1.0
		a.set_move(0, mx, 0.3)
		b.set_move(0, mx, 0.3)
		a.step()
		b.step()
		most = maxi(most, a.foes.size())
		sick = maxi(sick, a.sick.size())
	var us: int = Time.get_ticks_usec() - t0
	eq(a.damage_total, b.damage_total, "same seed, same damage with every inscription")
	eq(a.kills, b.kills, "and the same kills")
	var fl: float = a.damage_by.get("flame", 0.0)
	var ve: float = a.damage_by.get("venom", 0.0)
	var vo: float = a.damage_by.get("volt", 0.0)
	ok(fl > 0.0 and ve > 0.0 and vo > 0.0, "flame, venom and volt all deal damage")
	print("INFO afflict: 120 s with five inscriptions at 3 and four weapons, two fights side by side, took %.2f s (%.3f ms a step each, up to %d foes, %d afflicted)"
		% [us / 1e6, us / 2000.0 / a.steps, most, sick])
