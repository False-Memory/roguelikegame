extends PortTest
## Drops, pick-ups, XP and level-ups (godot/fight/loot.gd), against src/fight/game.js: kill, runRollDrops, runDrop,
## runPickups, runChestLoot, runCollect, runBossLoot, runSweepField and runLevelUp.


func _unarmed(f: Fight) -> void:
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()


## A fight with no weapons, no foes and nothing on the ground.
func _empty(seed32: int, stage_i: int = 0, peril_n: int = 1, hero_mods: Array = [], world_mods: Array = []) -> Fight:
	var f: Fight = Fight.new(seed32, stage_i, peril_n, hero_mods, world_mods)
	_unarmed(f)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	f.drops.clear()
	return f


## A copy of the fight's random stream as it stands now.
func _copy_rng(f: Fight) -> RngStream:
	var r: RngStream = RngStream.new(0)
	r.state = f.rng.state
	return r


func _put(f: Fight, type: String, x: float, y: float, value: float = 1.0) -> Drop:
	var d: Drop = Drop.new()
	d.type = type
	d.x = x
	d.y = y
	d.value = value
	f.drops.append(d)
	return d


func _count(f: Fight, type: String) -> int:
	var n: int = 0
	for d: Drop in f.drops:
		if d.type == type:
			n += 1
	return n


func _loot_count(f: Fight, type: String) -> int:
	var n: int = 0
	for l: Dictionary in f.loot:
		if str(l["type"]) == type:
			n += 1
	return n


func test_qi_orb_and_the_rolls_in_order() -> void:
	var f: Fight = _empty(21)
	var e: Foe = f.spawn("guard", false, NAN, false, 300.0, -40.0)
	var c: RngStream = _copy_rng(f)
	var before: int = f.rng.draws
	f.strike(e, e.hp)
	# What the JavaScript game draws: the orb's two spread numbers, then one roll per line of the guard's table,
	# each drop taking two more (and a shard one for whose it is).
	c.next()
	c.next()
	var want: PackedStringArray = PackedStringArray(["qi"])
	var draws: int = 2
	var base: Array = [["gear", 0.001], ["shard", 0.002], ["page", 0.0003], ["jade", 0.01], ["stone", 0.014],
		["bun", 0.002], ["vortex", 0.001], ["talisman", 0.0012]]
	for v: Variant in base:
		var row: Array = v
		var chance: float = row[1]
		draws += 1
		if c.next() < chance * 2.5:
			want.append(str(row[0]))
			c.next()
			c.next()
			draws += 2
			if str(row[0]) == "shard":
				c.next()
				draws += 1
	eq(f.rng.draws - before, draws, "the draws of a guard's kill")
	var got: PackedStringArray = PackedStringArray()
	for d: Drop in f.drops:
		got.append(d.type)
	eq(",".join(got), ",".join(want), "the drops, in order")
	var orb: Drop = f.drops[0]
	eq(orb.value, 3.0, "a guard's qi")
	eq(orb.x, 300.0, "where it fell (no spread)")
	eq(orb.y, -40.0, "where it fell (no spread)")
	var b: Foe = f.spawn("archer", false, NAN, false, 100.0, 0.0)
	f.strike(b, b.hp)
	eq(f.drops[want.size()].value, 1.0, "an archer's qi")
	var t: Foe = f.spawn("thief", false, NAN, false, 100.0, 0.0)
	var n: int = f.drops.size()
	f.strike(t, t.hp)
	eq(f.drops[n].type, "gear", "a thief has no qi; its gear comes first")
	eq(_count(f, "jade"), 4 + want.count("jade"), "four pouches")
	var far: float = 0.0
	for i: int in range(n, f.drops.size()):
		var d: Drop = f.drops[i]
		if d.type == "jade":
			eq(d.value, 8.0, "a thief's pouch holds 8")
		far = maxf(far, maxf(absf(d.x - 100.0), absf(d.y)))
		ok(absf(d.x - 100.0) <= 60.0 and absf(d.y) <= 60.0, "within 60 of the thief")
	ok(far > 22.0, "spread wider than 22 (%s)" % far)


func test_kill_jade() -> void:
	var f: Fight = _empty(22)
	var gains: Array[float] = []
	for i: int in 6:
		var e: Foe = f.spawn("bandit", false, NAN, false, 200.0, 0.0)
		var j: float = f.jade
		f.strike(e, e.hp)
		gains.append(f.jade - j)
	eq(str(gains), str([1.0, 0.0, 0.0, 0.0, 1.0, 0.0]), "Jade on kills 1 and 5")
	var g: Foe = f.spawn("guard", false, NAN, false, 200.0, 0.0)
	var before: float = f.jade
	f.strike(g, g.hp)
	eq(f.jade - before, 1.0, "a guard always pays")
	ok(f.drops.size() >= 7, "and each kill left its qi")


func test_elite_chest_and_choice() -> void:
	var f: Fight = _empty(23)
	var e: Foe = f.spawn("bandit", true, NAN, false, 200.0, 0.0)
	eq(e.loot, "elite", "an elite rolls the elite table")
	f.strike(e, e.hp)
	eq(f.elites, 1, "counted")
	eq(f.jade, 7.0, "the first kill's Jade and 6 more")
	eq(_count(f, "chest"), 1, "a certain chest")
	var chest: Drop = null
	for d: Drop in f.drops:
		if d.type == "chest":
			chest = d
	var h: FightHero = f.heroes[0]
	var c: RngStream = _copy_rng(f)
	Loot.pick(f, h, chest)
	var n: float = 1.0 + floorf(c.next() * 2.0 + 1.0 / 4.0)
	var own: bool = c.next() < 0.6
	var page: bool = c.next() < 0.35
	eq(f.loot.size(), 3 if page else 2, "a gear piece, shards and maybe a page")
	eq(str(f.loot[0]), str({"type": "gear", "tier": 2.0, "luck": 0.0, "min": 1.0}), "gear of the run's tier, rarity 1 up")
	eq(str(f.loot[1]), str({"type": "shard", "n": n, "own": own}), "1 or 2 shards")
	eq(h.choices.size(), 1, "a choice waits")
	eq(str(h.choices[0]), str({"kind": "chest", "title": "Treasure chest", "kicker": "A FREE ART FROM THE ELITE’S HOARD"}), "the chest's")
	var dealt: Dictionary = f.next_choice(0)
	eq(str(dealt["kind"]), "chest", "taken")
	eq(h.hand.size(), 3, "and dealt")
	ok(h.choices.is_empty(), "none left")
	ok(f.pick(0, 0), "and picked")
	# Over many chests at Tribulation 1: pages at 35%, two shards half the time (1 + floor(roll x 2 + 1/4)).
	var pages: int = 0
	var twos: int = 0
	var owns: int = 0
	for i: int in 20000:
		f.loot.clear()
		Loot.chest_loot(f, h)
		if f.loot.size() == 3:
			pages += 1
		var s: Dictionary = f.loot[1]
		var sn: float = s["n"]
		if sn == 2.0:
			twos += 1
		if s["own"] == true:
			owns += 1
	ok(absf(pages - 7000) < 300, "pages at 35%% (%d of 20000)" % pages)
	ok(absf(twos - 10000) < 320, "two shards when the roll x 2 + 1/4 is from 1 to 2 (%d)" % twos)
	ok(absf(owns - 12000) < 320, "the hero's own shards 60%% of the time (%d)" % owns)


func test_level_up() -> void:
	var f: Fight = _empty(24)
	var h: FightHero = f.heroes[0]
	eq(h.level, 1, "level 1")
	eq(h.goal, 5.0, "5 qi to the next")
	h.hp = 50.0
	_put(f, "qi", h.x, h.y, 5.0)
	f.step()
	eq(h.level, 2, "a level")
	eq(h.goal, 10.0, "the goal grows by 5")
	eq(h.xp, 0.0, "the qi is spent")
	eq(h.hp, 55.0, "heals 5")
	eq(h.choices.size(), 1, "a choice waits")
	eq(str(h.choices[0]), str({"kind": "level", "title": "Choose an art", "kicker": "LEVEL 2 · THIS RUN ONLY"}), "the level's")
	eq(h.hand.size(), 0, "nothing dealt until asked")
	f.step()
	eq(h.choices.size(), 1, "the fight does not take it itself")
	_put(f, "qi", h.x, h.y, 25.0)
	f.step()
	eq(h.level, 3, "one level a step")
	eq(h.xp, 15.0, "the rest is kept")
	f.step()
	eq(h.level, 4, "the next step, the next")
	eq(h.xp, 0.0, "15 spent")
	eq(h.goal, 20.0, "goal 20")
	eq(h.choices.size(), 3, "three choices wait")
	eq(str(h.choices.back()["kicker"]), "LEVEL 4 · THIS RUN ONLY", "in order")
	var g: Fight = _empty(24, 0, 1, [["xp_mul", "*", 1.25]], [["qi", "*", 2.0]])
	var gh: FightHero = g.heroes[0]
	_put(g, "qi", gh.x, gh.y, 1.0)
	g.step()
	eq(gh.xp, 2.5, "qi times xp_mul times the qi tune")
	var s: Fight = Fight.new(25, 0, 0, [["start_level", "=", 2.0]])
	eq(s.heroes[0].level, 3, "start_level levels at the start")
	eq(s.heroes[0].choices.size(), 2, "each with its choice")


func test_pickup_drift_and_far_qi() -> void:
	var f: Fight = _empty(26)
	var h: FightHero = f.heroes[0]
	var near: Drop = _put(f, "qi", 23.5, 0.0)
	var edge: Drop = _put(f, "qi", 24.0, 0.0)
	var mid: Drop = _put(f, "qi", 0.0, -99.0)
	var out: Drop = _put(f, "qi", 101.0, 0.0)
	var keep: Drop = _put(f, "qi", 2099.0, 0.0)
	var lost: Drop = _put(f, "qi", 2100.0, 0.0)
	var stone: Drop = _put(f, "stone", 0.0, 5000.0)
	f.step()
	eq(h.x, 0.0, "the hero stood still")
	ok(not f.drops.has(near), "picked up under 24")
	eq(h.xp, 1.0, "its qi counted")
	ok(f.drops.has(edge), "not at 24")
	eq(edge.x, 24.0 - minf(24.0, 460.0 * (1.0 / 60.0)), "drifts inside the pickup range")
	eq(mid.y, -99.0 + 460.0 * (1.0 / 60.0), "at 460 a second")
	eq(out.x, 101.0, "not outside it")
	ok(f.drops.has(keep), "qi under 2100 away stays")
	ok(not f.drops.has(lost), "qi 2100 away is dropped")
	ok(f.drops.has(stone), "other drops stay however far")
	eq(stone.y, 5000.0, "unmoved")
	var g: Fight = _empty(26, 0, 1, [["pickup", "+", 60.0]])
	var o: Drop = _put(g, "jade", 150.0, 0.0)
	g.step()
	eq(o.x, 150.0 - 460.0 * (1.0 / 60.0), "a wider pickup range")


func test_qi_cap_folds_into_the_last_orb() -> void:
	var f: Fight = _empty(27)
	_put(f, "qi", 500.0, 0.0, 1.0)
	for i: int in 378:
		_put(f, "stone", 500.0, 0.0)
	var last: Drop = f.drops[200]
	last.type = "qi"
	last.value = 2.0
	_put(f, "stone", 500.0, 0.0)
	eq(f.drops.size(), 380, "at the cap")
	var draws: int = f.rng.draws
	var got: Drop = Loot.drop(f, "qi", 0.0, 0.0, 5.0)
	ok(got == last, "the last qi orb takes it")
	eq(last.value, 7.0, "its qi added")
	eq(f.drops.size(), 380, "no new orb")
	eq(f.rng.draws, draws, "nothing drawn")
	Loot.drop(f, "jade", 0.0, 0.0)
	eq(f.drops.size(), 381, "other drops still fall")
	f.drops.resize(379)
	Loot.drop(f, "qi", 0.0, 0.0, 5.0)
	eq(f.drops.size(), 380, "under the cap a new orb")
	var g: Fight = _empty(27)
	for i: int in 380:
		_put(g, "stone", 500.0, 0.0)
	Loot.drop(g, "qi", 0.0, 0.0, 5.0)
	eq(g.drops.size(), 381, "with no orb to fold into, a new one")


func test_vortex_and_qi_pull() -> void:
	var f: Fight = _empty(28)
	var h: FightHero = f.heroes[0]
	var qi: Drop = _put(f, "qi", 1000.0, 0.0)
	var stone: Drop = _put(f, "stone", 0.0, 3000.0)
	var bun: Drop = _put(f, "bun", 600.0, 0.0)
	_put(f, "vortex", 0.0, 0.0)
	f.step()
	ok(qi.pull and stone.pull, "valuables are pulled")
	ok(not bun.pull, "a bun is not")
	f.step()
	eq(qi.x, 1000.0 - 460.0 * (1.0 / 60.0), "pulled from anywhere at 460 a second")
	eq(stone.y, 3000.0 - 460.0 * (1.0 / 60.0), "a stone too")
	eq(bun.x, 600.0, "the bun stays")
	var g: Fight = _empty(28)
	var a: Drop = _put(g, "qi", 449.0, -449.0)
	var b: Drop = _put(g, "qi", 451.0, 0.0)
	var c: Drop = _put(g, "jade", 10.0, 0.0)
	Loot.pull_qi(g, g.heroes[0], 450.0)
	ok(a.pull and not b.pull and not c.pull, "the bell pulls qi within 450 each way only")


func test_talisman_strikes_the_view() -> void:
	var f: Fight = _empty(29, 0, 1, [["crit", "=", 0.0]])
	var h: FightHero = f.heroes[0]
	var spots: Array = [[639.0, 0.0], [641.0, 0.0], [0.0, -359.0], [0.0, 361.0], [-600.0, 300.0]]
	var es: Array[Foe] = []
	for v: Variant in spots:
		var p: Array = v
		var px: float = p[0]
		var py: float = p[1]
		var e: Foe = f.spawn("bandit", false, NAN, false, px, py)
		e.hp = 10000.0
		es.append(e)
	var t: Drop = _put(f, "talisman", 0.0, 0.0)
	Loot.pick(f, h, t)
	var lost: Array[float] = []
	for e: Foe in es:
		lost.append(10000.0 - e.hp)
	eq(str(lost), str([66.0, 0.0, 66.0, 0.0, 66.0]), "40 + 2 x damage to every foe in the view, none outside")
	eq(f.damage_by.get("item", 0.0), 198.0, "as item damage")


func test_bun_heals() -> void:
	var f: Fight = _empty(30)
	var h: FightHero = f.heroes[0]
	h.hp = 50.0
	Loot.pick(f, h, _put(f, "bun", 0.0, 0.0))
	eq(h.hp, 80.0, "30 health")
	var g: Fight = _empty(30, 0, 1, [], [["heal", "*", 0.5]])
	g.heroes[0].hp = 50.0
	Loot.pick(g, g.heroes[0], _put(g, "bun", 0.0, 0.0))
	eq(g.heroes[0].hp, 65.0, "times the heal tune")


func test_stones_by_stage_and_peril() -> void:
	var cases: Array = [[0, 0, 1], [1, 0, 1], [2, 0, 2], [3, 1, 2], [3, 2, 3], [3, 3, 3], [5, 7, 5], [5, 10, 6], [0, 5, 2], [0, 2, 1], [0, 3, 2], [2, 6, 4]]
	for v: Variant in cases:
		var c: Array = v
		var st: int = c[0]
		var pe: int = c[1]
		var want: int = c[2]
		var f: Fight = _empty(31, st, pe)
		Loot.pick(f, f.heroes[0], _put(f, "stone", 0.0, 0.0))
		eq(f.stones, want, "stage %d, Tribulation %d" % [st + 1, pe])
	var j: Fight = _empty(31)
	Loot.pick(j, j.heroes[0], _put(j, "jade", 0.0, 0.0, 8.0))
	eq(j.jade, 8.0, "a pouch's Jade")
	Loot.pick(j, j.heroes[0], _put(j, "page", 0.0, 0.0))
	eq(str(j.loot), str([{"type": "page", "ground": true}]), "a page picked up is recorded as found on the ground")


func _buns_at(f: Fight, x: float, y: float) -> int:
	var n: int = 0
	for d: Drop in f.drops:
		if d.type == "bun" and d.x == x and d.y == y:
			n += 1
	return n


func test_mercy_bun() -> void:
	var f: Fight = _empty(32, 0, 0)
	var h: FightHero = f.heroes[0]
	h.hp = 41.0
	var e: Foe = f.spawn("bandit", false, NAN, false, 150.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 150.0, 7.0), 0, "none at 41% health")
	h.hp = 40.0
	e = f.spawn("bandit", false, NAN, false, 151.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 151.0, 7.0), 0, "none at 40%")
	h.hp = 39.0
	e = f.spawn("bandit", false, NAN, false, 152.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 152.0, 7.0), 1, "a bun under 40%")
	var last: Drop = f.drops.back()
	ok(last.type == "bun" and last.x == 152.0, "dropped after the qi and the rolls")
	eq(f.mercy_t, f.time(), "its time kept")
	e = f.spawn("bandit", false, NAN, false, 153.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 153.0, 7.0), 0, "not again at once")
	f.steps += 20 * 60 - 1
	e = f.spawn("bandit", false, NAN, false, 154.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 154.0, 7.0), 0, "not before 20 s")
	f.steps += 1
	e = f.spawn("bandit", false, NAN, false, 155.0, 7.0)
	f.strike(e, e.hp)
	eq(_buns_at(f, 155.0, 7.0), 1, "again after 20 s")
	var g: Fight = _empty(32, 0, 1)
	g.heroes[0].hp = 10.0
	var o: Foe = g.spawn("bandit", false, NAN, false, 150.0, 7.0)
	g.strike(o, o.hp)
	eq(_buns_at(g, 150.0, 7.0), 0, "never above Tribulation 0")


func test_master_loot_and_field_sweep() -> void:
	var f: Fight = _empty(33, 1, 3)
	_put(f, "jade", 900.0, 0.0, 3.0)
	_put(f, "stone", 900.0, 0.0)
	_put(f, "qi", 900.0, 0.0, 50.0)
	_put(f, "bun", 900.0, 0.0)
	var gear: Drop = _put(f, "gear", 900.0, 0.0)
	gear.item = {"type": "gear", "tier": 6.0, "luck": 0.0, "min": 0.0}
	_put(f, "chest", 900.0, 0.0)
	f.master = f.spawn("master", false, 0.0)
	f.strike(f.master, f.master.hp)
	eq(f.drops.size(), 6, "a master drops nothing")
	eq(f.jade, 1.0, "but its kill pays the first kill's Jade")
	# No ordinary foe this step, so the chest's draws come right after the copy.
	f._spawn_in = 1000000.0
	var c: RngStream = _copy_rng(f)
	f.step()
	eq(f.result, "won", "won")
	eq(f.jade, 1.0 + 40.0 + 3.0, "40 for the win and the pouch on the field")
	eq(f.stones, 20 + 3 * 5 + 2, "35 from the master and a stone of 2")
	ok(f.drops.is_empty(), "the field is cleared")
	eq(f.heroes[0].xp, 0.0, "loose qi is not gathered")
	var want: Array = []
	for i: int in 3:
		want.append({"type": "gear", "tier": 7.0, "luck": 0.0, "min": 2.0})
	want.append({"type": "shard", "n": 8.0, "own": true})
	want.append({"type": "page"})
	want.append({"type": "gear", "tier": 6.0, "luck": 0.0, "min": 0.0})
	want.append({"type": "gear", "tier": 6.0, "luck": 0.0, "min": 1.0})
	var n: float = 1.0 + floorf(c.next() * 2.0 + 3.0 / 4.0)
	want.append({"type": "shard", "n": n, "own": c.next() < 0.6})
	if c.next() < 0.35:
		want.append({"type": "page"})
	eq(str(f.loot), str(want), "the master's loot, then the field's, then the chest's goods")
	ok(f.heroes[0].choices.is_empty(), "a swept chest gives no art")
	var g: Fight = _empty(33, 0, 6)
	Loot.boss_loot(g)
	eq(_loot_count(g, "gear"), 3, "three pieces from Tribulation 3")
	var first: Dictionary = g.loot[0]
	eq(first["min"], 3.0, "rarity 3 up from Tribulation 6")
	var k: Fight = _empty(33, 0, 2)
	Loot.boss_loot(k)
	eq(_loot_count(k, "gear"), 2, "two below Tribulation 3")
	eq(k.stones, 30, "20 + 5 per Tribulation")


## Counts each drop type over many rolls of one table.
func _roll_many(f: Fight, loot: String, n: int) -> Dictionary:
	var e: Foe = Foe.new()
	e.kind = f.data.kind("bandit")
	e.loot = loot
	var out: Dictionary = {}
	for i: int in n:
		f.drops.clear()
		Loot.roll_drops(f, e, f.heroes[0])
		for d: Drop in f.drops:
			var had: int = out.get(d.type, 0)
			out[d.type] = had + 1
	return out


func _near(got: Dictionary, type: String, n: int, p: float, what: String) -> void:
	var mean: float = n * p
	var sd: float = sqrt(n * p * (1.0 - p))
	var k: int = got.get(type, 0)
	ok(absf(k - mean) <= 4.5 * sd + 0.5, "%s: %s %d, expected about %.1f" % [what, type, k, mean])


func test_drop_odds() -> void:
	var f: Fight = _empty(34)
	var n: int = 100000
	var g: Dictionary = _roll_many(f, "guard", n)
	var base: Dictionary = {"gear": 0.001, "shard": 0.002, "page": 0.0003, "jade": 0.01, "stone": 0.014, "bun": 0.002,
		"vortex": 0.001, "talisman": 0.0012}
	for t: String in base:
		var p: float = base[t]
		_near(g, t, n, p * 2.5, "guard")
	var s: Dictionary = _roll_many(f, "scout", n)
	_near(s, "stone", n, 0.014 * 0.9, "scout")
	_near(s, "jade", n, 0.01 * 0.9, "scout")
	var el: Dictionary = _roll_many(f, "elite", 20000)
	eq(el.get("chest", 0), 20000, "elite: a chest every time")
	_near(el, "jade", 20000, 0.6, "elite")
	_near(el, "stone", 20000, 0.5, "elite")
	_near(el, "shard", 20000, 0.15, "elite")
	_near(el, "gear", 20000, 0.04, "elite")
	var rv: Dictionary = _roll_many(f, "rival", 5000)
	eq(rv.get("jade", 0), 10000, "rival: two pouches every time")
	_near(rv, "gear", 5000, 0.3, "rival")
	# Luck 1 doubles the odds; a loot tune of 0.5 halves gear, chests, shards and pages but not Jade.
	var l: Fight = _empty(34, 0, 1, [["luck", "=", 1.0]], [["loot", "*", 0.5]])
	var le: Dictionary = _roll_many(l, "elite", 20000)
	_near(le, "chest", 20000, 0.5, "loot 0.5")
	eq(le.get("jade", 0), 20000, "jade 0.6 x 2 is certain")
	eq(le.get("stone", 0), 20000, "stone 0.5 x 2 is certain")
	_near(le, "shard", 20000, 0.15, "luck 1, loot 0.5")
	_near(le, "gear", 20000, 0.04, "luck 1, loot 0.5")
	# The Blood Moon triples the odds (the events slice will set it).
	var m: Fight = _empty(34)
	m.moon = true
	var mb: Dictionary = _roll_many(m, "bandit", n)
	_near(mb, "stone", n, 0.042, "Blood Moon")
	_near(mb, "jade", n, 0.03, "Blood Moon")
	var me: Foe = m.spawn("bandit", false, NAN, false, 200.0, 0.0)
	m.drops.clear()
	m.strike(me, me.hp)
	eq(m.drops[0].value, 2.0, "and doubles qi")
	eq(_roll_many(f, "master", 10).size(), 0, "the master's table is empty")


func _play(seed32: int, secs: float) -> Dictionary:
	var f: Fight = Fight.new(seed32, 0, 0, [["max", "=", 1000000000.0]])
	f.use_js_pace()
	var h: FightHero = f.heroes[0]
	var most: int = 0
	var levels: int = 0
	for i: int in int(secs * 60.0):
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()
		most = maxi(most, f.drops.size())
		while not h.choices.is_empty():
			f.next_choice(0)
			f.pick(0, 0)
			levels += 1
	var sum: float = 0.0
	for d: Drop in f.drops:
		sum += d.x * 3.0 + d.y + d.value
	return {"kills": f.kills, "level": h.level, "xp": h.xp, "jade": f.jade, "stones": f.stones, "loot": f.loot.size(),
		"drops": f.drops.size(), "sum": sum, "most": most, "choices": levels, "steps": f.steps}


func test_long_fight_with_drops() -> void:
	var t0: int = Time.get_ticks_usec()
	var a: Dictionary = _play(35, 150.0)
	var us: int = Time.get_ticks_usec() - t0
	var b: Dictionary = _play(35, 150.0)
	eq(str(a), str(b), "same seed, same drops, levels and loot")
	var level: int = a["level"]
	var picks: int = a["choices"]
	var most: int = a["most"]
	var steps: int = a["steps"]
	ok(level >= 5, "levels gained (%d)" % level)
	eq(picks, level - 1, "a choice for each level")
	ok(most > 20, "drops lay about (up to %d)" % most)
	var jade: float = a["jade"]
	var kills: int = a["kills"]
	ok(jade >= kills / 4.0, "kill Jade paid")
	print("INFO loot: 150 s with the signature weapon, drops, pick-ups and level-up picks took %.2f s (%.3f ms a step, %d kills, level %d, up to %d drops)"
		% [us / 1e6, us / 1000.0 / steps, kills, level, most])
