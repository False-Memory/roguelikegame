extends PortTest
## The Vows in a fight (godot/fight/fight_vows.gd, data/fight/vows.json) and the Ascent (godot/fight/fight_ascent.gd,
## data/fight/ascent.json): each vow's rule, the master's fall opening the summit, floors and their guardians, the
## purse's record, gifts dealt and picked, the ways a climb ends, the same seed giving the same climb, and a speed
## line for an Ascent floor with vows on.

const STURDY: Array = [["max", "=", 1000000000.0]]


func _fight(seed32: int = 11, stage_i: int = 0) -> Fight:
	var f: Fight = Fight.new(seed32, stage_i, 0, STURDY)
	# The JavaScript game's 3:00 pace (data/fight/rules.json pace is the 5-minute stage).
	f.use_js_pace()
	return f


# Steps secs seconds, circling; level-ups and chests are taken (first card) as they come. Stops early when an
# Ascent choice (summit or gift) is waiting or the run ended. Returns whether it stopped for an Ascent choice.
func _run(f: Fight, secs: float) -> bool:
	var n: int = int(secs * 60.0)
	for i: int in n:
		if f.result != "":
			return false
		var h: FightHero = f.heroes[0]
		while not h.choices.is_empty() or not h.hand.is_empty():
			if h.hand.is_empty():
				var kind: String = str(h.choices[0]["kind"])
				if kind == "summit" or kind == "gift":
					return true
				f.next_choice(0)
			if not h.hand.is_empty():
				f.pick(0, 0)
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()
	var h2: FightHero = f.heroes[0]
	return not h2.choices.is_empty() and ["summit", "gift"].has(str(h2.choices[0]["kind"]))


func _count(f: Fight, kind: String, elite: bool) -> int:
	var k: int = 0
	for e: Foe in f.foes:
		if not e.dead and e.kind.name == kind and e.elite == elite:
			k += 1
	return k


# A fight whose master arrives at once and falls, with the Ascent open; the summit choice is waiting at the end.
func _to_summit(seed32: int = 11, start_gift: bool = false, vows: Dictionary = {}) -> Fight:
	var f: Fight = _fight(seed32)
	f.ascent_rules(true, 3.0, 0.25, start_gift, false)
	if not vows.is_empty():
		f.set_vows(vows, 4.0)
	f.set_master_at(1.0)
	_run(f, 1.1)
	f.strike(f.master, f.master.hp, "test")
	_run(f, 3.0)
	return f


func test_a_vow_numbers_at_the_start() -> void:
	var f: Fight = _fight()
	f.set_vows({"incense": 2}, 4.0)
	eq(f.master_at(), 120.0, "Burning Incense II: the master at 2:00")
	var g: Fight = _fight()
	g.set_vows({"incense": 1}, 2.0)
	eq(g.master_at(), 150.0, "Burning Incense I: at 2:30")
	var none: Fight = _fight()
	none.set_vows({}, 0.0)
	ok(none.vows == null, "no vows, no rules")


func test_b_twins_and_the_beggar() -> void:
	var f: Fight = _fight()
	f.set_vows({"twin": 2, "beggar": 1}, 7.0)
	var e: Foe = f.spawn("guard", true, 0.5)
	eq(_count(f, "guard", true), 3, "Twin Shadows II: an elite and two twins")
	eq(e.loot, "guard", "Beggar's Road: the elite drops no chest")
	for x: Foe in f.foes:
		if x.elite and x != e:
			eq(x.loot, "guard", "a twin drops no chest")
			ok(absf(sqrt((x.x - e.x) * (x.x - e.x) + (x.y - e.y) * (x.y - e.y)) - 55.0) < 0.001, "a twin 55 away")
	var g: Fight = _fight()
	g.set_vows({"beggar": 2}, 4.0)
	var r: Foe = g.spawn("rival", false, NAN, false, 0.0, 0.0)
	g.vows.on_rival(r)
	eq(r.loot, "guard", "the rival's event under Beggar's Road drops no chest")


func test_c_wrath() -> void:
	var f: Fight = _fight()
	f.set_vows({"wrath": 2}, 4.0)
	f.set_master_at(0.5)
	_run(f, 0.6)
	var m: Foe = f.master
	ok(m != null, "the master came")
	var base: Dictionary = f.data.masters[0]
	eq(FightData.num(m.spec, "every"), FightData.num(base, "every") / 1.7, "Wrathful Master II: casts 1.7 times as often")
	eq(FightData.num(m.spec, "enrage"), 0.85, "and more below half")
	eq(FightData.num(base, "enrage"), 1.0, "the master's own numbers are untouched")
	var g: Fight = _fight()
	g.set_vows({"wrath": 1}, 2.0)
	g.set_master_at(0.5)
	_run(g, 0.6)
	eq(FightData.num(g.master.spec, "enrage"), 0.5, "Wrathful Master I: twice as often below half")
	eq(FightData.num(g.master.spec, "every"), FightData.num(base, "every"), "and no faster above")


func test_d_rain() -> void:
	var f: Fight = _fight()
	f.set_vows({"rain": 1}, 2.0)
	var archers: Array[float] = []
	for i: int in 25 * 60:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "spawn" and (ev["foe"] as Foe).kind.name == "archer" and f.time() < 30.0:
				archers.append(f.time())
	ok(archers.size() >= 6, "Night Rain: archers came (%d)" % archers.size())
	var at10: int = 0
	var at22: int = 0
	for t: float in archers:
		if absf(t - 10.0) < 0.01:
			at10 += 1
		if absf(t - 22.0) < 0.01:
			at22 += 1
	eq(at10, 3, "three archers at 0:10")
	eq(at22, 3, "three more 12 s later")


func test_e_hunted() -> void:
	var f: Fight = _fight()
	f.set_vows({"hunted": 1}, 2.0)
	var h0: Foe = null
	for i: int in 31 * 60:
		f.step()
		if f.vows.hunter[0] != null:
			h0 = f.vows.hunter[0]
			break
	ok(h0 != null, "a hunter came")
	ok(absf(f.time() - 30.0) < 0.02, "at 0:30")
	ok(h0.elite and h0.ev and h0.loot == "guard" and h0.name != "", "an elite duelist with a name and no chest")
	var said: bool = false
	for ev: Dictionary in f.events:
		if ev["type"] == "announce" and str(ev["source"]).ends_with("hunts you"):
			said = true
	ok(said, "announced")
	var hp0: float = h0.max_hp
	f.strike(h0, h0.hp, "test")
	var t_kill: float = f.time()
	f.step()
	eq(f.vows.beaten, 1, "one beaten")
	ok(f.vows.hunter[0] == null, "none out")
	ok(f.vows.hunt_next[0] > t_kill + 19.99 and f.vows.hunt_next[0] <= f.time() + 20.0, "the next in 20 s")
	var h1: Foe = null
	for i: int in 21 * 60:
		f.step()
		if f.vows.hunter[0] != null:
			h1 = f.vows.hunter[0]
			break
	ok(h1 != null, "the next hunter came")
	ok(h1.max_hp >= JsNum.math_ceil(hp0 * 1.0) and h1.max_hp > hp0, "stronger than the first (%f > %f)" % [h1.max_hp, hp0])


func test_f_breath_and_pond() -> void:
	var f: Fight = _fight()
	f.set_vows({"breath": 1, "pond": 2}, 7.0)
	var h: FightHero = f.heroes[0]
	h.lives = 2
	h.ward = true
	h.charges = 2
	f.step()
	eq(h.lives, 0, "Single Breath: no revive")
	ok(not h.ward, "and no ward")
	eq(h.stats.get_stat("ward_cd"), 0.0, "the ward never comes back")
	eq(h.charges, 0, "Still Pond II: no Wind Step")
	eq(h.stats.get_stat("dash_charges"), 0.0, "and no charge to come")


func test_g_vows_from_the_account() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	acc["fame"] = 2000000.0
	(acc["peril"] as Array)[0] = 1.0
	(acc["vows"] as Dictionary)["on"] = {"iron": 2.0, "blade": 2.0, "breath": 1.0, "pond": 1.0}
	var st: Dictionary = RunBank.start(acc, 0, 0)
	var vows: Dictionary = st["vows"]
	ok(not (vows["deg"] as Dictionary).has("breath"), "Single Breath sleeps: this hero has no revive or ward to give up")
	eq(vows["pts"], Vows.sum(vows["deg"] as Dictionary), "the points of the vows in force")
	var p: Dictionary = st["p"]
	eq(p["weaponSlots"], 1.0, "One Blade II: one slot")
	ok(p["startWith"] is PackedStringArray and (p["startWith"] as PackedStringArray).is_empty(), "and nothing given at the start")
	var tune: Dictionary = st["tune"]
	eq(tune["foeHp"], 1.5, "Iron Tide II on foe health")
	var mods: Array = RunBank.world_mods(tune)
	ok(mods.has(["foe_hp", "*", 1.5]) and mods.has(["master_hp", "*", 1.3]), "as world changes")
	ok(mods.has(["loot", "*", tune["loot"]]) and AccountNum.f(tune["loot"]) > 1.0, "the loot bonus too")
	var f: Fight = Fight.new(3, 0, 0, HeroBuild.fight_mods(p), mods, 0, 1, p["startWith"] as PackedStringArray)
	f.set_vows(vows["deg"] as Dictionary, 9.0)
	eq(f.world.get_stat("foe_hp"), 1.5, "the fight's foes have 50% more health")
	(acc["peril"] as Array)[0] = 0.0
	eq(RunBank.start(acc, 0, 0)["vows"], {}, "the vows sleep where the master never fell")


# A rank-30 account whose hero 0 has every pillar a peak vow can leave out: level 27 (its talents), three stars,
# a worn Black Tortoise robe (gear stats and a unique ward) and chart points (stats, the signature head start, the
# Jade Bell and the standing ward).
func _peak_acc(on: Dictionary) -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	acc["fame"] = 2000000.0
	(acc["peril"] as Array)[0] = 1.0
	var h: Dictionary = (acc["heroes"] as Array)[0]
	h["level"] = 27.0
	h["stars"] = 3.0
	acc["bag"] = [{"id": 1.0, "slot": "robe", "rarity": 3.0, "tier": 2.0, "plus": 0.0, "spent": 0.0,
		"affixes": [], "subs": [["crit", 8.0]], "unique": "turtle", "name": "Robe", "fresh": false, "locked": false}]
	acc["equip"] = {"robe": 1.0}
	acc["tree"] = ["blade_t2_1", "rank_ward", "rank_sig", "rank_bell"]
	(acc["vows"] as Dictionary)["on"] = on
	return acc


func _p(on: Dictionary) -> Dictionary:
	return RunBank.start(_peak_acc(on), 0, 0)


func _talents(p: Variant) -> int:
	var n: int = 0
	for m: Variant in (p as Dictionary)["mods"] as Array:
		if str((m as Dictionary)["source"]).begins_with("talent:"):
			n += 1
	return n


func test_g2_peak_vows() -> void:
	var full: Dictionary = _p({})
	var fp: Dictionary = full["p"]
	ok(_talents(fp) > 0 and (fp["uniques"] as PackedStringArray).has("turtle") and AccountNum.f(fp["wardCd"]) > 0.0,
		"without peak vows: talents, the robe's unique and its ward")
	ok((fp["startWith"] as PackedStringArray).size() > 0 and AccountNum.truthy(full["ward"]), "and the chart's Jade Bell and standing ward")
	var acc: Dictionary = _peak_acc({})
	for id: String in ["stars", "heart", "robe", "sealed"]:
		ok(Vows.is_open(acc, id), id + " is open at rank 30")
	# Unlit Stars: the hero at one star.
	var st: Dictionary = _p({"stars": 1.0})
	eq(st["vows"]["pts"], 5.0, "Unlit Stars is worth 5 points")
	ok(AccountNum.f(st["p"]["max"]) < AccountNum.f(fp["max"]), "Unlit Stars: less health than at three stars")
	eq(st["p"]["max"], HeroBuild.build(acc, 0, PackedStringArray(["stars"]))["max"], "the health of a one-star hero")
	eq(_talents(st["p"]), _talents(fp), "and keeps the talents")
	# Unlearned Heart: no level talents.
	var he: Dictionary = _p({"heart": 1.0})
	eq(he["vows"]["pts"], 6.0, "Unlearned Heart is worth 6 points")
	eq(_talents(he["p"]), 0, "Unlearned Heart: no talents")
	eq(he["p"]["pierce"], AccountNum.f(fp["pierce"]) - 1.0, "Wind Blade's pierce is gone")
	eq(he["p"]["max"], fp["max"], "and the stars still count")
	# Plain Robe: worn gear gives nothing.
	var ro: Dictionary = _p({"robe": 1.0})
	eq(ro["vows"]["pts"], 7.0, "Plain Robe is worth 7 points")
	ok((ro["p"]["uniques"] as PackedStringArray).is_empty(), "Plain Robe: no unique powers")
	eq(ro["p"]["wardCd"], 0.0, "so no robe ward")
	ok(AccountNum.f(ro["p"]["crit"]) < AccountNum.f(fp["crit"]), "and no gear stats")
	ok(AccountNum.truthy(ro["ward"]) and (ro["p"]["startWith"] as PackedStringArray).size() > 0, "the chart still gives its ward and bell")
	# Sealed Meridians: the chart gives nothing.
	var se: Dictionary = _p({"sealed": 1.0})
	eq(se["vows"]["pts"], 8.0, "Sealed Meridians is worth 8 points")
	ok((se["p"]["startWith"] as PackedStringArray).is_empty(), "Sealed Meridians: no Jade Bell")
	ok(not AccountNum.truthy(se["ward"]), "no standing ward")
	var sp: Dictionary = se["p"]
	eq(AccountNum.f(sp.get("sigDmg", 0.0)), 0.0, "no Signature Drills")
	ok(AccountNum.f(se["p"]["dmgMul"]) < AccountNum.f(fp["dmgMul"]), "no chart damage")
	ok((se["p"]["uniques"] as PackedStringArray).has("turtle"), "the robe still counts")
	# All four: the bare hero the account suite compares with the JavaScript game, and 26 points.
	var all: Dictionary = _p({"stars": 1.0, "heart": 1.0, "robe": 1.0, "sealed": 1.0})
	eq(all["vows"]["pts"], 26.0, "all four: 26 points")
	var bare: Dictionary = HeroBuild.build(acc, 0, PackedStringArray(["stars", "talents", "gear", "chart"]))
	for k: String in ["max", "dmgMul", "crit", "pierce", "sigStart", "wardCd", "weaponSlots"]:
		eq(all["p"][k], bare[k], "all four: " + k + " of the bare hero")
	# The vows sleep where the master never fell, the peak vows with them.
	var asleep: Dictionary = _peak_acc({"sealed": 1.0})
	(asleep["peril"] as Array)[0] = 0.0
	eq(RunBank.start(asleep, 0, 0)["p"]["startWith"], fp["startWith"], "asleep, Sealed Meridians takes nothing")
	# The same run start, the same fight.
	eq(_peak_fight(all), _peak_fight(_p({"stars": 1.0, "heart": 1.0, "robe": 1.0, "sealed": 1.0})),
		"the same peak vows and seed make the same fight")


# An account at rank index k (its Renown the rank's need), the first trial's master fallen, no gear and no chart.
func _at_rank(k: int) -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	acc["fame"] = AccountNum.f((AccountContent.shared().realms[k] as Dictionary)["need"])
	(acc["peril"] as Array)[0] = 1.0
	return acc


## The vows in force are picked once, on the hero built whole: what the Courtyard shows for that hero is what the run
## uses and pays for, a peak vow that takes away the revive does not drop Single Breath, and a raise counts every open
## vow saved, so switching heroes never lets the total pass the limit.
func test_g3_one_pick_and_the_limit() -> void:
	# Hero 0 at four stars has a revive; Unlit Stars takes it away, and Single Breath still counts.
	var acc: Dictionary = _at_rank(29)
	((acc["heroes"] as Array)[0] as Dictionary)["stars"] = 4.0
	ok(AccountNum.f(HeroBuild.build(acc, 0)["lives"]) > 0.0, "hero 0 at four stars has a revive")
	ok(AccountNum.f(HeroBuild.build(acc, 0, PackedStringArray(["stars"]))["lives"]) == 0.0, "and none at one star")
	(acc["vows"] as Dictionary)["on"] = {"stars": 1.0, "breath": 1.0}
	var st: Dictionary = RunBank.start(acc, 0, 0)
	eq(st["vows"]["deg"], {"breath": 1.0, "stars": 1.0}, "both vows are in force")
	eq(st["vows"]["pts"], 8.0, "and paid for: 3 + 5 points")
	eq(st["vows"]["pts"], Vows.sum(Vows.sworn(acc, HeroBuild.build(acc, 0))), "as the Courtyard counts them")
	# At rank 18 (limit 30) Single Breath is sworn by hero 0; hero 1 (one star, no revive, no ward) cannot swear it,
	# but its points still count against the limit when hero 1 raises a vow.
	var r18: Dictionary = _at_rank(17)
	((r18["heroes"] as Array)[0] as Dictionary)["stars"] = 4.0
	(r18["vows"] as Dictionary)["on"] = {"iron": 3.0, "silk": 3.0, "thunder": 2.0, "swift": 2.0, "beggar": 2.0, "twin": 2.0,
		"bowl": 2.0, "breath": 1.0}
	eq(Vows.sum(Vows.saved(r18)), 29.0, "29 points saved")
	eq(Vows.sum(Vows.sworn(r18, HeroBuild.build(r18, 1))), 26.0, "26 of them in force for hero 1")
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(1), "2026-12-21", 0.0)
	ok(not Vows.vow_step(r18, ctx, 1, "rain", 1.0).ok, "hero 1 may not raise Night Rain past the limit")
	ok(not Vows.vow_step(r18, ctx, 0, "rain", 1.0).ok, "nor may hero 0")
	var lower: AccountActions.Result = Vows.vow_step(r18, ctx, 1, "bowl", -1.0)
	ok(lower.ok and Vows.vow_step(lower.account, ctx, 1, "rain", 1.0).ok, "with Empty Bowl lowered, it may")
	# A save already past the limit (sworn before this rule): each hero's run trims it the same way the Courtyard does.
	var over: Dictionary = r18.duplicate(true)
	((over["vows"] as Dictionary)["on"] as Dictionary)["rain"] = 2.0
	for hero: int in 2:
		var s2: Dictionary = RunBank.start(over, hero, 0)
		var shown: Dictionary = Vows.sworn(over, HeroBuild.build(over, hero))
		eq(s2["vows"]["deg"], shown, "hero %d: the run's vows are the Courtyard's" % hero)
		ok(AccountNum.f(s2["vows"]["pts"]) <= 30.0, "hero %d: within the limit (%s points)" % [hero, s2["vows"]["pts"]])
	eq(RunBank.start(over, 0, 0)["vows"]["deg"], RunBank.start(over, 0, 0)["vows"]["deg"], "the trim is the same every time")


## Under Sealed Meridians the chart gives nothing for the run: not its run tunes, its Standing Ward or its Ascent
## perks (rests heal, the share of the purse kept after a fall, the peak's revive).
func test_g4_sealed_meridians_takes_the_whole_chart() -> void:
	var acc: Dictionary = _at_rank(29)
	acc["tree"] = ["rank_elder", "rank_loot", "rank_ward", "rank_rest", "rank_fall", "rank_revive"]
	var open: Dictionary = RunBank.start(acc, 0, 0)
	ok(AccountNum.f(open["tune"]["jade"]) > 1.0 and AccountNum.f(open["tune"]["loot"]) > 1.0, "the chart raises the run's Jade and loot")
	ok(AccountNum.truthy(open["ward"]), "starts the run under a ward")
	ok(AccountNum.f(open["ascent"]["rest_heal"]) > 0.25 and AccountNum.truthy(open["ascent"]["life"]), "and raises the Ascent's perks")
	(acc["vows"] as Dictionary)["on"] = {"sealed": 1.0}
	var st: Dictionary = RunBank.start(acc, 0, 0)
	var b: Array = Vows.bonus(8.0, false)
	eq(st["tune"]["jade"], b[0], "Sealed Meridians: the run's Jade is the vow's alone")
	eq(st["tune"]["loot"], b[3], "and its loot")
	ok(not AccountNum.truthy(st["ward"]), "no ward")
	eq(st["ascent"]["rest_heal"], 0.25, "rests heal as with no chart")
	ok(not AccountNum.truthy(st["ascent"]["life"]), "no revive at the peak")
	eq(Ranks.perk(acc, "fallKeep", false), 0.5, "the share kept after a fall without the chart")
	ok(AccountNum.f(Ranks.perk(acc, "fallKeep")) > 0.5, "and more with it")
	# A fall on the climb keeps half the purse under Sealed Meridians, more without it.
	for sealed: bool in [true, false]:
		(acc["vows"] as Dictionary)["on"] = {"sealed": 1.0} if sealed else {"iron": 1.0}
		var s2: Dictionary = RunBank.start(acc, 0, 0)
		var run: Dictionary = {"hero": 0, "stage": 0, "peril": 0, "won": true, "time": 200.0, "kills": 300.0,
			"elites": 2.0, "events": 0.0, "jade": 120.0, "stones": 0.0, "loot": [], "level": 8.0, "awakens": 0.0,
			"unions": 0.0, "seen": [], "master_fell": true,
			"sealed": {"kills": 280.0, "elites": 2.0, "time": 180.0, "jade": 160.0},
			"ascent": {"pay": [[1.0, 0.0, 0.0], [2.0, 0.0, 0.0]], "descended": false, "cleared": 2.0, "at": 3.0}}
		RunBank.fill(run, s2)
		var got: Dictionary = RunBank.bank(acc, AccountCtx.new(RngStream.new(5), "2026-12-21", 0.0), run).value["ascent"]
		var purse: float = AccountNum.f(got["purse"]["jade"])
		var kept: float = AccountNum.f(got["kept"]["jade"])
		ok(purse > 10.0, "a purse to keep (%s Jade)" % purse)
		if sealed:
			ok(absf(kept - purse * 0.5) <= 1.0, "Sealed Meridians: half the purse kept (%s of %s)" % [kept, purse])
		else:
			ok(kept > purse * 0.5 + 1.0, "without it the chart's share too (%s of %s)" % [kept, purse])

func _peak_fight(st: Dictionary) -> String:
	var p: Dictionary = st["p"]
	var f: Fight = Fight.new(5, 0, 0, HeroBuild.fight_mods(p), RunBank.world_mods(st["tune"] as Dictionary), 0, 1,
		p["startWith"] as PackedStringArray)
	f.set_vows(st["vows"]["deg"] as Dictionary, AccountNum.f(st["vows"]["pts"]))
	_run(f, 20.0)
	var h: FightHero = f.heroes[0]
	return JsJson.write({"steps": float(f.steps), "kills": float(f.kills), "hp": h.hp, "x": h.x, "y": h.y,
		"draws": float(f.rng.draws)})


func test_h_master_fall_opens_the_summit() -> void:
	var f: Fight = _to_summit()
	eq(f.result, "", "the run goes on")
	ok(f.master_fell, "the master fell")
	ok(f.asc.began and not f.asc.on, "the gate opened, the climb not yet begun")
	eq(f.asc.phase, "summit", "the summit")
	eq(f.master_at(), INF, "no other master comes")
	var sj: float = f.asc.sealed["jade"]
	ok(sj >= 40.0 and sj <= f.jade + 40.0, "the trial sealed with the win's Jade")
	var h: FightHero = f.heroes[0]
	f.next_choice(0)
	eq(h.hand.size(), 2, "bank or ascend")
	ok(not f.reroll(0), "no reroll at the summit")
	ok(f.pick(0, 1), "ascend")
	ok(f.asc.on, "the climb began")
	eq(f.asc.n, 1, "floor 1")
	eq(f.asc.phase, "wave", "its wave")
	ok(absf(f.world.get_stat("foe_hp") - 1.2) < 1e-12, "foes 20% tougher")
	ok(absf(f.world.get_stat("qi") - 0.6) < 1e-12, "qi worth less")


func test_i_bank_at_the_summit() -> void:
	var f: Fight = _to_summit()
	ok(f.ascent_act("bank"), "bank the trial")
	eq(f.result, "won", "an ordinary victory")
	ok(not f.ascent_act("ascend"), "nothing after")
	var run: Dictionary = RunBank.summary(f, 0, RunBank.start(SaveClean.new().fresh(), 0, 0))
	ok(run.has("sealed") and not run.has("ascent"), "the bank reads the sealed trial and no climb")


func test_j_a_floor_its_guardians_and_a_rest() -> void:
	var f: Fight = _to_summit()
	f.ascent_act("ascend")
	ok(not _run(f, 49.9), "the wave")
	eq(f.asc.phase, "wave", "still the wave at 49.9 s")
	_run(f, 0.2)
	eq(f.asc.phase, "guardian", "then the guardian")
	eq(f.asc.guards.size(), 2, "two Gate Wardens on floor 1")
	for e: Foe in f.asc.guards:
		ok(e.elite and e.ev, "elite and never culled")
	eq(f.asc.guards[0].loot, "guard", "only the last drops a chest")
	eq(f.asc.guards[1].loot, "elite", "the last one's chest")
	var loot0: int = f.loot.size()
	for e: Foe in f.asc.guards:
		f.strike(e, e.hp, "test")
	_run(f, 0.05)
	eq(f.asc.phase, "cleared", "floor 1 cleared")
	eq(f.asc.cleared, 1, "cleared 1")
	eq(f.asc.pay, [[1.0, 0.0, 0.0]], "the purse's record")
	ok(f.loot.size() >= loot0 + 1, "shards (gear comes from the run's merit at the end)")
	ok(_run(f, 2.0), "the rest opens")
	var h: FightHero = f.heroes[0]
	f.next_choice(0)
	eq(h.hand.size(), 3, "three gifts")
	for c: Dictionary in h.hand:
		eq(c["kind"], "gift", "a gift")
		if c["gift"] == "peak":
			ok(str(c["boon"]) != "", "the Spirit of the Peak's blessing drawn at the deal")
	ok(not f.reroll(0), "no reroll at a rest")
	var first: String = h.hand[0]["gift"]
	var dmg0: float = h.stats.get_stat("dmg_mul")
	ok(f.pick(0, 0), "a gift picked")
	eq(f.asc.picked(first), 1, "counted")
	if first == "whet":
		ok(absf(h.stats.get_stat("dmg_mul") - dmg0 * 1.12) < 1e-12, "the whetstone's damage")
	eq(f.asc.n, 2, "floor 2")
	ok(absf(f.world.get_stat("foe_hp") - 1.44) < 1e-9, "the floor's tune replaces the last one's")


func test_k_descend_and_fall() -> void:
	var f: Fight = _to_summit(11, true)
	f.ascent_act("ascend")
	eq(f.asc.phase, "rest", "a gift before floor 1 (the rank perk)")
	ok(not f.ascent_act("descend"), "no descent before floor 1")
	f.next_choice(0)
	f.pick(0, 0)
	eq(f.asc.n, 1, "then floor 1")
	_run(f, 50.1)
	for e: Foe in f.asc.guards:
		f.strike(e, e.hp, "test")
	ok(_run(f, 3.0), "the rest")
	ok(f.ascent_act("descend"), "descend")
	eq(f.result, "won", "a victory")
	var rec: Dictionary = f.asc.record()
	eq(rec["descended"], true, "descended")
	eq(rec["cleared"], 1.0, "after floor 1")
	var g: Fight = _to_summit(12)
	g.ascent_act("ascend")
	_run(g, 5.0)
	g.heroes[0].hp = 0.0
	g.heroes[0].lives = 0
	g.step()
	eq(g.result, "won", "a fall on the climb still wins the trial")
	eq(g.asc.record()["descended"], false, "a fall")


func test_l_echoes_and_the_masters_echo() -> void:
	var f: Fight = _to_summit(13)
	f.ascent_act("ascend")
	var guards: Array[int] = []
	var echo_ok: bool = false
	for floor_i: int in 3:
		_run(f, 50.1)
		guards.append(f.asc.guards.size())
		if f.asc.n == 3:
			echo_ok = f.asc.echo != null and f.master == f.asc.echo and f.asc.echo.name.begins_with("Echo of ")
			f.strike(f.asc.echo, f.asc.echo.hp, "test")
		else:
			if f.asc.n == 2:
				for e: Foe in f.asc.guards:
					ok(e.kind.name == "rival" and e.name.begins_with("Echo of "), "an echo of a rival")
			for e: Foe in f.asc.guards:
				f.strike(e, e.hp, "test")
		if _run(f, 3.0):
			f.next_choice(0)
			f.pick(0, 0)
	eq(guards, [2, 2, 0], "two wardens, two echoes, then the master's echo")
	ok(echo_ok, "the master's echo is the floor's master")
	eq(f.asc.cleared, 3, "three floors cleared")
	ok(f.master == null, "the echo fell")
	eq(f.result, "", "the climb goes on")


# Plays a climb with the same choices: everything recorded must match.
func _climb(seed32: int) -> String:
	var f: Fight = _to_summit(seed32, false, {"iron": 1, "twin": 1, "rain": 1, "hunted": 1})
	f.ascent_act("ascend")
	for k: int in 4:
		_run(f, 52.0)
		for e: Foe in f.asc.guards:
			f.strike(e, e.hp, "test")
		if f.asc.echo != null:
			f.strike(f.asc.echo, f.asc.echo.hp, "test")
		if _run(f, 3.0):
			f.next_choice(0)
			f.pick(0, f.heroes[0].hand.size() - 1)
	var h: FightHero = f.heroes[0]
	return JsJson.write({"steps": float(f.steps), "kills": float(f.kills), "n": float(f.asc.n), "pay": f.asc.pay,
		"picks": f.asc.picks, "hp": h.hp, "x": h.x, "y": h.y, "loot": f.loot, "jade": f.jade, "draws": float(f.rng.draws)})


func test_m_same_seed_same_climb() -> void:
	var a: String = _climb(21)
	var b: String = _climb(21)
	eq(a, b, "the same seed and choices make the same climb")
	ok(a != _climb(22), "another seed another climb")


func test_n_speed_on_an_ascent_floor_with_vows() -> void:
	var f: Fight = _to_summit(31, false, {"iron": 2, "silk": 2, "twin": 2, "rain": 2, "hunted": 2, "swift": 2})
	f.ascent_act("ascend")
	# Floor 1 and 2 quickly, then time floor 3's wave (foes 1.2^3 tougher, more and faster).
	for k: int in 2:
		_run(f, 50.1)
		for e: Foe in f.asc.guards:
			f.strike(e, e.hp, "test")
		if _run(f, 3.0):
			f.next_choice(0)
			f.pick(0, 0)
	var s0: int = f.steps
	var t0s: float = f.time()
	var t0: int = Time.get_ticks_usec()
	var most: int = 0
	for i: int in 40:
		_run(f, 1.0)
		most = maxi(most, f.alive_count())
	var us: int = Time.get_ticks_usec() - t0
	var n: int = f.steps - s0
	ok(n > 0, "the floor ran")
	print("INFO vows_ascent: floor %d with 6 vows, %.0f s took %.2f s (%.3f ms a step, up to %d foes)" % [f.asc.n,
		f.time() - t0s, us / 1e6, us / 1000.0 / n, most])
