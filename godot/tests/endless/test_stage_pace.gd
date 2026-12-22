extends PortTest
## The 5-minute stage (data/fight/rules.json pace; Fight.paced): the master at 5:00, the director's schedule stretched
## to it, foe health growing until 5:00 and fixed at a foe's spawn, getting hit growing with the minutes at the moment
## of the hit; use_js_pace brings back the JavaScript game's 3:00 for the tests that compare with it.


func _pace() -> Dictionary:
	return FightData.shared().rules["pace"]


func test_the_master_comes_at_five_minutes() -> void:
	var f: Fight = Fight.new(5, 0, 0)
	ok(f.paced, "paced by default")
	eq(f.master_at(), 300.0, "the master at 5:00")
	eq(f.run_length(), 300.0, "a 5-minute stage")
	eq(FightData.shared().stage_seconds(), 300.0, "the lobby reads the same length")
	ok(absf(f.pace_stretch() - 300.0 / 180.0) < 1e-12, "the schedule stretched by 5/3")
	# The paced stage has its own event timeline (events.json paced, test_swarm_rivals); use_js_pace brings back
	# the JavaScript game's.
	var first: float = 0.0
	var rows: Array = FightData.shared().events["timeline"]
	for v: Variant in rows:
		var row: Dictionary = v
		if int(FightData.num(row, "from_peril")) <= 0:
			var at: Array = row["at"]
			first = at[0]
			break
	var paced_rows: Array = (FightData.shared().events["paced"] as Dictionary)["timeline"]
	var paced_first: Array = (paced_rows.back() as Dictionary)["at"]
	var p0: float = paced_first[0]
	eq(f.ev_slots[0], p0, "the paced stage's first event slot")
	f.use_js_pace()
	ok(not f.paced, "the JavaScript game's pace")
	eq(f.master_at(), 180.0, "the master back at 3:00")
	eq(f.pace_stretch(), 1.0, "no stretch")
	eq(f.ev_slots[0], first, "the event timeline unstretched")


func test_burning_incense_is_stretched_too() -> void:
	var f: Fight = Fight.new(5, 0, 0)
	f.set_vows({"incense": 1}, 0.0)
	var inc: Array = FightData.shared().vows["incense_at"]
	var at1: float = inc[0]
	ok(absf(f.master_at() - at1 * 300.0 / 180.0) < 1e-9, "the incense brings the master to %s s" % f.master_at())


## Health grows from 1 to 1 + 300 / growth_hp_secs over the 5 minutes and is fixed at spawn; the hits grow by
## dmg_per_min a minute at the moment they land.
func test_health_and_hits_grow_over_the_five_minutes() -> void:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
	var base: Foe = f.spawn("bandit")
	var hp0: float = base.max_hp
	var per: float = FightData.shared().rule("growth_hp_secs")
	var k: float = FightData.num(_pace(), "dmg_per_min")
	var lines: PackedStringArray = PackedStringArray()
	for m: int in [1, 2, 3, 4, 5, 6]:
		f.steps = m * 3600 - 1
		f.step()
		var e: Foe = f.spawn("bandit")
		var hp_x: float = 1.0 + minf(60.0 * m, 300.0) / per
		ok(absf(e.max_hp - JsNum.math_ceil(13.0 * hp_x)) < 1e-9, "minute %d: health x%.3f (%s)" % [m, hp_x, e.max_hp])
		ok(absf(f.hurt_time - (1.0 + k * m)) < 1e-9, "minute %d: hits x%.2f (%s)" % [m, 1.0 + k * m, f.hurt_time])
		lines.append("m%d hp x%.3f hit x%.2f" % [m, hp_x, f.hurt_time])
	eq(hp0, 13.0, "a bandit at 0:00 has its base health")
	print("PACE ", ", ".join(lines))


func test_a_foe_keeps_its_health_but_hits_harder_later() -> void:
	for asc_mode: bool in [false, true]:
		var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
		if asc_mode:
			f.ascent_rules(true, 3.0, 0.0, false, false)
			f.ascent_mode(0)
			# Through the interlude to floor 1's wave (the clock is then moved on by hand).
			for i: int in 60 * 3:
				f.step()
				_answer(f)
			ok(f.asc.on and f.asc.phase == "wave", "on floor 1's wave")
		var where: String = "the Ascent" if asc_mode else "a stage"
		f.steps = 3600 - 1
		f.step()
		var e: Foe = f.spawn("bandit")
		var hp1: float = e.max_hp
		var hit1: float = _hit(f, e)
		f.steps = 4 * 3600 - 1
		f.step()
		eq(e.max_hp, hp1, where + ": the foe from minute 1 keeps its health at minute 4")
		var hit4: float = _hit(f, e)
		ok(hit4 > hit1 * 1.2, "%s: but hits harder (%s, then %s)" % [where, hit1, hit4])


static func _answer(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	for k: int in 40:
		if h.hand.is_empty():
			if h.choices.is_empty():
				return
			var c: Dictionary = h.choices[0]
			if str(c.get("kind", "")) == "gift" or str(c.get("kind", "")) == "summit":
				return
			f.next_choice(0)
		if h.hand.is_empty() or not f.pick(0, 0):
			h.hand = []


## What the foe's touch takes from the hero now (as _touch: its damage times the world's foe damage, through hurt).
func _hit(f: Fight, e: Foe) -> float:
	var h: FightHero = f.heroes[0]
	h.inv = 0.0
	h.ward = false
	h.hp = h.stats.get_stat("max")
	var before: float = h.hp
	f.hurt(h, e.dmg * f.world.get_stat("foe_dmg"), "test")
	return before - h.hp


## The stage master takes no hit growth from the clock; it rages instead: one rage for every rage_every seconds it
## lives; its damage is (1 + rage_step) ^ rages (rage_mode compound). With the JavaScript game's pace there is none.
func test_the_master_rages_instead_of_growing_with_the_clock() -> void:
	var js: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
	js.use_js_pace()
	js.steps = 180 * 60 - 1
	js.step()
	ok(js.master != null, "the 3:00 master came")
	var js_hit: float = _master_touch(js)
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
	f.steps = 300 * 60 - 1
	f.step()
	ok(f.master != null, "the 5:00 master came")
	ok(f.hurt_time > 1.7, "the clock's growth is up (x%s)" % f.hurt_time)
	var base: float = _master_touch(f)
	eq(base, js_hit, "but the master's touch is the 3:00 master's")
	var every: float = FightData.num(_pace(), "rage_every")
	var step: float = FightData.num(_pace(), "rage_step")
	var lines: PackedStringArray = PackedStringArray(["0 s %s" % base])
	for secs: int in [29, 30, 60, 120, 300]:
		f.steps = (300 + secs) * 60 - 1
		f.step()
		var rage: int = floori(secs / every)
		eq(f.master_rage, rage, "%d s alive: %d rage" % [secs, rage])
		var hit: float = _master_touch(f)
		var mul: float = Fight._power(1.0 + step, rage)
		ok(absf(hit - JsNum.math_round(js_hit * mul)) <= 1.0, "%d s: the touch x%.4f (%s)" % [secs, mul, hit])
		if secs != 29:
			lines.append("%d s %s (x%.4f)" % [secs, hit, mul])
	print("RAGE master touch on the hero: ", ", ".join(lines))
	# Its moves too: what a cast carries is multiplied by the rage and never by the clock.
	eq(FightData.num(_pace(), "rage_step"), 0.25, "a quarter more each rage")
	eq(str(_pace()["rage_mode"]), "compound", "compounding")
	eq(f.rage_mul(true), Fight._power(1.0 + step, f.master_rage), "the cast multiplier")
	ok(absf(Fight._power(1.25, 2) - 1.5625) < 1e-12 and absf(Fight._power(1.25, 10) - 9.313225746154785) < 1e-9,
		"x1.5625 after 60 s, about x9.31 after 300 s")
	ok(not f.timed_hit(true) and f.timed_hit(false), "the master's hits are not timed, the others are")
	js.steps = 480 * 60 - 1
	js.step()
	eq(js.master_rage, 0, "the JavaScript game's master never rages")


## What the master's touch takes from the hero now (the step's touch, with only the master on the field).
func _master_touch(f: Fight) -> float:
	var h: FightHero = f.heroes[0]
	for e: Foe in f.foes:
		if e != f.master and not e.dead:
			f.vanish(e)
	f.master.x = h.x
	f.master.y = h.y
	h.inv = 0.0
	h.ward = false
	h.hp = h.stats.get_stat("max")
	var before: float = h.hp
	f._touch()
	return before - h.hp
