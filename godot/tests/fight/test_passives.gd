extends PortTest
## The passives that act during the fight rather than change a stat: Dancer's Rhythm and Golden Bell Body
## (Arms._rhythm and Arms._gold_bell, numbers in data/fight/weapons.json).


# A fight with no foes yet and Lin Yue holding no weapon, only passive id at level lv; she cannot fall and never crits.
func _fight(id: String, lv: int) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], 0, 1)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	h.armory.passives[id] = lv
	return f


func _dummy(f: Fight, dx: float, dy: float) -> Foe:
	var h: FightHero = f.heroes[0]
	var e: Foe = f.spawn("guard", false, NAN, false, h.x + dx, h.y + dy)
	e.hp = 1000000000.0
	e.max_hp = e.hp
	e.speed = 0.0
	e.dmg = 0.0
	return e


# Steps the fight, keeping the foes where they stand beside her; returns the "hit" events of source on each foe as
# the step numbers they came in.
func _run(f: Fight, steps: int, hold: Array[Foe], source: String) -> Array[PackedInt32Array]:
	var h: FightHero = f.heroes[0]
	var off: PackedFloat64Array = PackedFloat64Array()
	var out: Array[PackedInt32Array] = []
	for e: Foe in hold:
		off.append(e.x - h.x)
		off.append(e.y - h.y)
		out.append(PackedInt32Array())
	for i: int in steps:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] != "hit" or ev["source"] != source:
				continue
			var struck: Foe = ev["foe"]
			var j: int = hold.find(struck)
			if j >= 0:
				out[j].append(i)
		for j: int in hold.size():
			hold[j].x = h.x + off[2 * j]
			hold[j].y = h.y + off[2 * j + 1]
			hold[j].kx = 0.0
			hold[j].ky = 0.0
	return out


func test_rhythm_builds_while_moving_and_fades_standing() -> void:
	var f: Fight = _fight("rhythm", 2)
	var h: FightHero = f.heroes[0]
	var base: float = h.stats.get_stat("haste")
	f.set_move(0, 1.0, 0.0)
	var half: int = int(ceilf(0.75 / f.dt))
	for i: int in half:
		f.step()
	var want: float = minf(1.0, half * f.dt / 1.5)
	ok(absf(h.flow - want) < 0.000001, "the flow builds over 1.5 s of movement")
	ok(absf(h.stats.get_stat("haste") - (base + 0.12 * want)) < 0.000001, "6% haste a level at full flow, in part")
	for i: int in int(ceilf(1.0 / f.dt)):
		f.step()
	eq(h.flow, 1.0, "full after 1.5 s")
	ok(absf(h.stats.get_stat("haste") - (base + 0.12)) < 0.000001, "+12% haste at level 2")
	f.set_move(0, 0.0, 0.0)
	var steps: int = int(ceilf(0.5 / f.dt))
	for i: int in steps:
		f.step()
	ok(absf(h.flow - maxf(0.0, 1.0 - steps * f.dt)) < 0.000001, "standing still, it fades over 1 s")
	for i: int in int(ceilf(0.6 / f.dt)):
		f.step()
	eq(h.flow, 0.0, "gone after 1 s")
	ok(absf(h.stats.get_stat("haste") - base) < 0.000000001, "and the haste is back where it was")
	Arms.on_dash(f, h)
	eq(h.flow, 1.0, "Wind Step fills the flow at once")



## In a run attack speed counts for at most data/fight/rules.json haste_cap (x2.5 the base: the owner, 22 December
## 2026, no "machine gun"); the stat keeps every change, so Dancer's Rhythm fading over the cap takes off exactly what
## it added. Fight.use_js_pace (the tests that compare with the JavaScript game) has no limit.
func test_haste_stops_at_the_cap_in_a_run() -> void:
	var cap: float = FightData.shared().rule("haste_cap")
	eq(cap, 2.5, "x2.5")
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000.0], ["haste", "=", 2.45]], [], 0, 1)
	var h: FightHero = f.heroes[0]
	h.armory.passives["rhythm"] = 5
	eq(h.haste(), 2.45, "under the cap it counts whole")
	f.set_move(0, 1.0, 0.0)
	for i: int in 120:
		f.step()
	ok(absf(h.stats.get_stat("haste") - 2.75) < 0.000001, "the stat holds the full flow (+30%)")
	eq(h.haste(), cap, "what the weapons use stops at x2.5")
	f.set_move(0, 0.0, 0.0)
	for i: int in 90:
		f.step()
	ok(absf(h.haste() - 2.45) < 0.000001, "the flow faded: back to x2.45")
	var js: Fight = Fight.new(5, 0, 0, [["haste", "=", 4.0]], [], 0, 1)
	js.use_js_pace()
	eq(js.heroes[0].haste(), 4.0, "with the JavaScript game's pace there is no limit")
	var game: Fight = Fight.new(5, 0, 0, [["haste", "=", 4.0]], [], 0, 1)
	eq(game.heroes[0].haste(), cap, "in the game's own pace there is")

func test_rhythm_does_nothing_without_the_passive() -> void:
	var f: Fight = _fight("eye", 1)
	var h: FightHero = f.heroes[0]
	var base: float = h.stats.get_stat("haste")
	f.set_move(0, 1.0, 0.0)
	for i: int in 120:
		f.step()
	Arms.on_dash(f, h)
	eq(h.flow, 0.0, "no flow")
	eq(h.stats.get_stat("haste"), base, "no haste")


func test_gold_bell_strikes_pressing_foes_twice_a_second() -> void:
	var f: Fight = _fight("goldbell", 1)
	var near: Foe = _dummy(f, 10.0, 0.0)
	var far: Foe = _dummy(f, 200.0, 0.0)
	var hold: Array[Foe] = [near, far]
	var log: Array[PackedInt32Array] = _run(f, int(ceilf(2.0 / f.dt)) + 1, hold, "goldbell")
	eq(log[1].size(), 0, "a foe not touching her is not struck")
	ok(log[0].size() >= 4, "a foe pressing against her is struck again and again")
	var gap: int = log[0][1] - log[0][0]
	ok(gap * f.dt >= 0.5 - 0.000001 and (gap - 1) * f.dt < 0.5, "at most twice a second")
	for k: int in range(1, log[0].size()):
		eq(log[0][k] - log[0][k - 1], gap, "on a steady beat")


func test_gold_bell_damage_grows_with_level() -> void:
	var lost: Array[float] = []
	for lv: int in [1, 3]:
		var f: Fight = _fight("goldbell", lv)
		var e: Foe = _dummy(f, 10.0, 0.0)
		var hold: Array[Foe] = [e]
		var hp: float = e.hp
		var log: Array[PackedInt32Array] = _run(f, 3, hold, "goldbell")
		eq(log[0].size(), 1, "one strike at level %d" % lv)
		var h: FightHero = f.heroes[0]
		lost.append((hp - e.hp) / h.stats.get_stat("damage"))
	# 0.6 + 0.3 a level of her damage (before the world's tune and rounding): 0.9 at level 1, 1.5 at level 3.
	ok(absf(lost[1] / lost[0] - 1.5 / 0.9) < 0.05, "level 3 strikes 1.5/0.9 as hard as level 1 (%f)" % (lost[1] / lost[0]))


func test_regeneration_heals_whole_points() -> void:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 100.0], ["regen", "=", 2.5]], [], 0, 1)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.hp = 50.0
	var heals: Array[float] = []
	# 2 s and a few steps: 120 additions of 2.5/60 come to just under 5 in floating point (in JS too).
	for i: int in 123:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "heal":
				var n: float = ev["amount"]
				heals.append(n)
	eq(heals.size(), 5, "2.5 a second pays out 5 whole points in about 2 s")
	for n: float in heals:
		eq(n, 1.0, "one point at a time")
	eq(h.hp, 55.0, "55 health after about 2 s")
