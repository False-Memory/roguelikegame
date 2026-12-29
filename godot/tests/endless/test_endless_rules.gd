extends PortTest
## The endless stages' rules (FightData.stage_rules, endless.json), their opening (AccountProgress), their save
## (SaveClean) and their rewards (RunBank): stages 1 to 6 as before, the stages past them growing.


func _fresh() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	return acc


func test_the_first_six_stages_are_the_data_rows_themselves() -> void:
	var d: FightData = FightData.shared()
	eq(d.errors.size(), 0, "the fight's data reads: " + ", ".join(d.errors))
	for i: int in d.stages.size():
		ok(d.stage_rules(i) == d.stages[i], "stage %d is stages.json's row itself" % (i + 1))
		eq(d.look_of(i), i, "stage %d wears its own look" % (i + 1))


func test_stages_past_the_sixth_beat_the_one_before_at_tribulation_1() -> void:
	var d: FightData = FightData.shared()
	var six: FightData.StageRules = d.stages[5]
	# [stage number, health, damage, Armor depth]: stage 6's times (1.4 x 1.05) and (1.22 x 1.05) a stage, +0.25 Armor.
	var want: Array = [[7, 2.646, 1.4091, 1.5], [10, 8.405079858, 2.962028304, 2.25], [20, 396.018242048, 35.243619318, 4.75],
		[50, 41422397.6975, 59368.2700298, 12.25]]
	for w: Variant in want:
		var row: Array = w
		var n: int = row[0]
		var st: FightData.StageRules = d.stage_rules(n - 1)
		var hp: float = row[1]
		var dmg: float = row[2]
		var armor: float = row[3]
		ok(absf(st.hp / hp - 1.0) < 1e-9, "stage %d: foe health x%s (got %s)" % [n, hp, st.hp])
		ok(absf(st.dmg / dmg - 1.0) < 1e-9, "stage %d: foe damage x%s (got %s)" % [n, dmg, st.dmg])
		ok(absf(st.armor - armor) < 1e-9, "stage %d: Armor depth %s (got %s)" % [n, armor, st.armor])
		var look: FightData.StageRules = d.stages[(n - 1) % 6]
		ok(st.speed == look.speed and st.mix == look.mix and st.archer_after == look.archer_after
				and st.storm == look.storm and st.gust == look.gust, "stage %d keeps its look's pace, mix, storm and wind" % n)
	ok(d.stage_rules(6).hp > six.hp and d.stage_rules(7).hp > d.stage_rules(6).hp, "every stage is harder than the one before")
	# The owner's rule: a stage past the sixth at Tribulation 0 is a little harder than the one before at Tribulation 1.
	var worse: int = 0
	for i: int in range(6, 200):
		var a: FightData.StageRules = d.stage_rules(i - 1)
		var b: FightData.StageRules = d.stage_rules(i)
		if not (b.hp > a.hp * d.rule("peril_hp") and b.dmg > a.dmg * d.rule("peril_dmg")
				and b.armor > a.armor + d.rule("foe_armor_peril")):
			worse += 1
	eq(worse, 0, "stages 7 to 200: each beats the stage before at Tribulation 1 in health, damage and Armor")
	eq(d.look_of(6), 0, "stage 7 looks like stage 1")
	eq(d.look_of(11), 5, "stage 12 looks like stage 6")
	eq(d.look_of(12), 0, "stage 13 looks like stage 1 again")
	eq(TestAccount.stage_name(6), TestAccount.stage_name(0) + " II", "stage 7's name: " + TestAccount.stage_name(6))
	eq(TestAccount.stage_name(12), TestAccount.stage_name(0) + " III", "stage 13's name")
	eq(TestAccount.stage_name(49), TestAccount.stage_name(1) + " IX", "stage 50's name")
	ok(TestAccount.stage_info(6).contains("×2.6 health, ×1.4 damage") and TestAccount.stage_info(6).contains("+175% Jade"),
			"stage 7's line: " + TestAccount.stage_info(6))
	eq(FightData.roman(1994), "MCMXCIV", "Roman numerals")


func test_a_stage_past_the_sixth_fights_in_its_look() -> void:
	var f: Fight = Fight.new(5, 6, 0, [["max", "=", 1000000000.0]])
	eq(f.stage_index, 6, "stage 7")
	eq(f.look, 0, "in stage 1's look")
	var g: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0]])
	for i: int in 60 * 40:
		f.step()
		g.step()
	ok(not f.foes.is_empty() and not g.foes.is_empty(), "foes come in both")
	var fe: Foe = null
	var ge: Foe = null
	for e: Foe in f.foes:
		if e.kind.name == "bandit" and fe == null:
			fe = e
	for e: Foe in g.foes:
		if e.kind.name == "bandit" and ge == null:
			ge = e
	ok(fe != null and ge != null and fe.max_hp > ge.max_hp * 1.9, "stage 7's foes have about twice stage 1's health")
	ok(fe != null and fe.armor > 0.0, "and Armor, which stage 1's have not")
	eq(AccountGear.stage_tier(float(f.stage_index + 1)), 2.0, "gear from stage 7 is tier 2 (one tier every 5 stages)")
	f.strike(f.spawn("bandit", true), 1.0e12, "test")
	var run: Dictionary = RunBank.summary(f, 0, RunBank.start(_fresh(), 0, 6))
	eq(run["stage_number"], 7.0, "the summary names stage 7")
	eq(run["tribulation"], 0.0, "and its Tribulation")
	ok(AccountNum.f(run["kills_elites"]) >= 1.0 and AccountNum.f(run["kills_grunts"]) > 0.0, "kills by kind: grunts and the elite")
	eq(AccountNum.f(run["kills_grunts"]) + AccountNum.f(run["kills_elites"]) + AccountNum.f(run["kills_bosses"]), run["kills"],
			"grunts, elites and bosses make the kills")
	ok(not run.has("ascent_from"), "a stage run has no climb")


func test_every_stage_needs_the_one_before_it_cleared() -> void:
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	ok(AccountProgress.stage_unlocked(acc, 0), "stage 1 is always open")
	ok(not AccountProgress.stage_unlocked(acc, 1), "stage 2 needs stage 1 cleared, even at the highest rank")
	var p: Array = acc["peril"]
	p[0] = 1.0
	ok(AccountProgress.stage_unlocked(acc, 1), "stage 1 cleared opens stage 2")
	ok(not AccountProgress.stage_unlocked(acc, 2), "but not stage 3")
	for i: int in 6:
		p[i] = 1.0
	ok(AccountProgress.stage_unlocked(acc, 6), "stage 6 cleared opens stage 7")
	ok(not AccountProgress.stage_unlocked(acc, 7), "stage 8 waits for stage 7")
	eq(AccountProgress.stage_count(acc), 7, "the lobby names seven stages")
	eq(AccountProgress.top_stage(acc), 6, "the highest open is stage 7")
	p.append(2.0)
	ok(AccountProgress.stage_unlocked(acc, 7), "stage 7 cleared opens stage 8")
	eq(AccountProgress.stage_count(acc), 8, "eight stages named")
	# The ranks still open the first six: a low rank keeps stage 3 shut even with stage 2 cleared.
	var low: Dictionary = _fresh()
	(low["peril"] as Array)[0] = 1.0
	(low["peril"] as Array)[1] = 1.0
	ok(not AccountProgress.stage_unlocked(low, 2), "stage 3 needs its rank as before")
	# A stage whose master fell stays open (a save from before the rule).
	var old: Dictionary = _fresh()
	old["fame"] = 2000000.0
	(old["peril"] as Array)[2] = 3.0
	ok(AccountProgress.stage_unlocked(old, 2), "stage 3 cleared before stays open without stage 2 cleared")
	ok(not AccountProgress.stage_unlocked(old, 1), "stage 2, never cleared, waits for stage 1")


func test_the_save_keeps_stages_past_the_sixth_and_refuses_bad_ones() -> void:
	var sc: SaveClean = SaveClean.new()
	var cases: Array = [
		['[1,1,1,1,1,1,3,2,1]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 3.0, 2.0, 1.0], "three stages past the sixth kept"],
		['[1,1,1,1,1,1,3,0,4]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 3.0], "a stage not cleared ends the list"],
		['[1,1,1,1,1,1,null,4]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0], "a hole ends it"],
		['[1,1,1,1,1,1,"3",4]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0], "a text ends it"],
		['[1,1,1,1,1,1,99,-2]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 10.0], "past 10 is 10, below 0 ends it"],
		['[1,1,1,1,1,1,2.5,{}]', [1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 2.0], "a fraction is cut, an object ends it"],
		['[2,1]', [2.0, 1.0, 0.0, 0.0, 0.0, 0.0], "a short list is six"],
		['{"0":1,"6":3}', [1.0, 0.0, 0.0, 0.0, 0.0, 0.0], "a peril that is not a list keeps six"],
		['"abc"', [0.0, 0.0, 0.0, 0.0, 0.0, 0.0], "a text is six zeros"]]
	for cv: Variant in cases:
		var c: Array = cv
		var a: Dictionary = sc.read('{"v":2,"peril":%s}' % c[0]).account
		eq(a["peril"], c[1], str(c[2]))
	var long: PackedStringArray = PackedStringArray()
	for i: int in 1500:
		long.append("1")
	var a2: Dictionary = sc.read('{"v":2,"peril":[%s]}' % ",".join(long)).account
	eq((a2["peril"] as Array).size(), 1000, "at most a thousand stages are kept")
	# A JavaScript save (version 1) loads with its clears and Ascent records as they were.
	var js: Dictionary = sc.read('{"v":1,"fame":30000,"peril":[3,2,1,0,0,0],"ascent":{"best":[7,5,0,0,0,0],"hero":[7],"climbs":4,"floors":19}}').account
	eq(js["peril"], [3.0, 2.0, 1.0, 0.0, 0.0, 0.0], "the stage clears are kept")
	var rec: Dictionary = js["ascent"]
	eq((rec["best"] as Array).slice(0, 2), [7.0, 5.0], "the Ascent's bests are kept")
	eq(rec["climbs"], 4.0, "and its climbs")
	eq(AscentMode.top_checkpoint(js, 0), 5, "floor 7 in stage 1's look reached the checkpoint 5")
	eq(AscentMode.top_checkpoint(js, 1), 5, "floor 5 in stage 2's look is the checkpoint 5")


func test_rewards_past_the_sixth_stage() -> void:
	eq(RunBank.past_factor(5, "fame_past"), 1.0, "stage 6: Renown as before")
	eq(RunBank.past_factor(0, "xp_past"), 1.0, "stage 1: experience as before")
	ok(absf(RunBank.past_factor(6, "fame_past") - 1.1) < 1e-12, "stage 7: Renown x1.1")
	# Jade: the first six stages as today (+25% a stage), then +50% of stage 1's a stage (the owner, 21 December 2026).
	var jade: Array = [[0, 0.0], [1, 0.25], [5, 1.25], [6, 1.75], [9, 3.25], [19, 8.25], [49, 23.25]]
	for w: Variant in jade:
		var row: Array = w
		var i: int = row[0]
		var share: float = row[1]
		ok(absf(RunBank.stage_jade(i) - share) < 1e-12, "stage %d: Jade x%s (got x%s)" % [i + 1, 1.0 + share, 1.0 + RunBank.stage_jade(i)])
	ok(absf(RunBank.past_factor(49, "xp_past") - 5.4) < 1e-12, "stage 50: experience x5.4")
	# A won run on stage 7 opens stage 8 and pays more than the same run on stage 6.
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	for i: int in 6:
		(acc["peril"] as Array)[i] = 1.0
	var st: Dictionary = RunBank.start(acc, 0, 6)
	ok(not AccountNum.truthy((st["ascent"] as Dictionary)["open"]), "a stage run offers no Ascent any more")
	var run: Dictionary = {"hero": 0, "stage": 6, "peril": 0, "won": true, "time": 200.0, "kills": 900.0, "elites": 6.0,
		"events": 2.0, "jade": 100.0, "stones": 10.0, "loot": [], "level": 20.0, "awakens": 0.0, "unions": 0.0, "seen": []}
	RunBank.fill(run, st)
	var r7: AccountActions.Result = RunBank.bank(acc, AccountCtx.new(RngStream.new(3), "2026-12-21", 0.0), run)
	var six: Dictionary = run.duplicate(true)
	six["stage"] = 5
	var r6: AccountActions.Result = RunBank.bank(acc, AccountCtx.new(RngStream.new(3), "2026-12-21", 0.0), six)
	var v7: Dictionary = r7.value
	var v6: Dictionary = r6.value
	eq(v7["fame"], JsNum.math_round(AccountNum.f(v6["fame"]) * 1.1), "stage 7 pays 10% more Renown")
	ok(AccountNum.f(v7["jade"]) > AccountNum.f(v6["jade"]), "and more Jade")
	ok(AccountNum.f(v7["xp"]) > AccountNum.f(v6["xp"]), "and more experience")
	eq((r7.account["peril"] as Array).size(), 7, "the save now holds stage 7's Tribulation")
	eq((r7.account["peril"] as Array)[6], 1.0, "stage 7 cleared")
	ok(AccountProgress.stage_unlocked(r7.account, 7), "stage 8 is open")
	ok((v7["trialsOpened"] as Array).has(7), "and the results say so")
	var again: Dictionary = SaveClean.new().read(JsJson.write(r7.account)).account
	eq(again["peril"], r7.account["peril"], "the save keeps it through a write and a read")
