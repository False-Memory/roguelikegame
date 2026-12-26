extends PortTest
## The gear rules of 21 December 2026 (the owner; data/account/gear.json, AccountGear, AccountRolls, RunBank.merit,
## SaveClean.item and restore): rarities give a number of substats, each rolled once in its own range with a skew
## that rises with rarity; the main stat comes from the slot, the tier and the slot's level, and rarity raises it a little; tiers rise every
## five stages; merit from the run decides the rarity odds of the items (1 to 6 by level) rolled at the end; old items are
## converted once with nothing lost; crit chance stops at 75% before a run and 100% in it. The JavaScript twin is
## tests/godot/ref/account_ref.cjs portGear; the account and bank suites compare both.


func _g() -> Dictionary:
	return AccountContent.shared().gear2


func _merit() -> Dictionary:
	return _g()["merit"]


func test_a_the_tables_hold_the_owners_limits() -> void:
	var c: AccountContent = AccountContent.shared()
	var names: PackedStringArray = PackedStringArray()
	for r: Variant in c.rarities:
		names.append(str((r as Dictionary)["name"]))
	eq(",".join(names), "Common,Uncommon,Rare,Epic,Legendary,Mythic,Prismatic", "seven rarities, Mythic and Prismatic last")
	var odds: Array = _merit()["odds"]
	eq(odds.size(), (_merit()["levels"] as Array).size(), "a row of odds for every merit level")
	eq(JsJson.write(odds[0]), "[100,0,0,0,0,0,0]", "level 1: every item Common")
	eq(JsJson.write(odds[1]), "[75,25,0,0,0,0,0]", "level 2: 75% Common, 25% Uncommon")
	for i: int in odds.size():
		var row: Array = odds[i]
		var sum: float = 0.0
		for p: Variant in row:
			sum += AccountNum.f(p)
		ok(absf(sum - 100.0) < 1e-9, "level %d's row adds up to 100 (%s)" % [i + 1, JsNum.num_text(sum)])
		ok(AccountNum.f(row[5]) <= 3.0 and AccountNum.f(row[6]) <= 1.0, "level %d: Mythic at most 3%%, Prismatic at most 1%%" % [i + 1])
		# The owner, 24 December 2026: Mythic from level 9, Prismatic from level 11, the low rarities gone from the top.
		eq(AccountNum.f(row[4]) > 0.0, i + 1 >= 7, "level %d: Legendary from level 7" % [i + 1])
		eq(AccountNum.f(row[5]) > 0.0, i + 1 >= 9, "level %d: Mythic from level 9" % [i + 1])
		eq(AccountNum.f(row[6]) > 0.0, i + 1 >= 11, "level %d: Prismatic from level 11" % [i + 1])
		eq(AccountNum.f(row[0]) > 0.0, i + 1 < 9, "level %d: Common below level 9" % [i + 1])
		eq(AccountNum.f(row[1]) > 0.0, i + 1 > 1 and i + 1 < 11, "level %d: Uncommon on levels 2 to 10" % [i + 1])
	eq(JsJson.write(_merit()["items"]), "[1,1,1,1,2,2,2,2,3,3,3,3]", "what a level just reached gives")
	var levels: Array = _merit()["levels"]
	for i: int in range(1, levels.size()):
		ok(AccountNum.f(levels[i]) > AccountNum.f(levels[i - 1]), "the thresholds rise (%d)" % i)
	# Every slot rolls from at least 7 stats; armor penetration on the charm only.
	for s: Dictionary in c.slots:
		var n: int = 0
		for k: Variant in _g()["subs"]:
			if str(k) != str(s["main"]) and AccountGear.rolls_on(c.stats[k] as Dictionary, str(s["id"])):
				n += 1
		ok(n >= 7, "%s rolls from %d stats" % [s["id"], n])
	eq(str(c.slot_by_id["pendant"]["main"]), "critDmg", "the pendant's main stat is crit damage")
	eq(JsJson.write((_g()["subs"] as Dictionary)["crit"]), "[6,15]", "crit chance rolls 6 to 15% on any slot")
	eq(JsJson.write((_g()["subs"] as Dictionary)["armorPen"]), "[8,25]", "armor penetration at most 25%")
	eq(c.bag_cap, 120.0, "the bag holds 120")


func test_b_rarity_gives_the_substats() -> void:
	var c: AccountContent = AccountContent.shared()
	var acc: Dictionary = SaveClean.new().fresh()
	var rng: RngStream = RngStream.new(4242)
	var ranges: Dictionary = _g()["subs"]
	var seen: Dictionary = {}
	var bad: PackedStringArray = PackedStringArray()
	for i: int in 24000:
		var level: float = 1.0 + float(i % 12)
		var it: Dictionary = AccountRolls.make_item(acc, rng, 1.0 + float(i % 40), level)
		var r: int = int(AccountNum.f(it["rarity"]))
		seen[r] = int(AccountNum.f(seen.get(r, 0))) + 1
		var span: Array = (c.rarities[r] as Dictionary)["subs"]
		var subs: Array = it["subs"]
		if subs.size() < int(AccountNum.f(span[0])) or subs.size() > int(AccountNum.f(span[1])):
			bad.append("%s with %d substats" % [r, subs.size()])
		var keys: Dictionary = {}
		for e: Variant in subs:
			var k: String = (e as Array)[0]
			var v: float = (e as Array)[1]
			var rg: Array = ranges[k]
			if keys.has(k) or k == str(c.slot_by_id[it["slot"]]["main"]) or v < AccountNum.f(rg[0]) or v > AccountNum.f(rg[1]):
				bad.append("%s %s" % [k, JsNum.num_text(v)])
			if r == 6 and v != AccountNum.f(rg[1]):
				bad.append("a Prismatic %s below its best" % k)
			keys[k] = true
		if level == 1.0 and r != 0:
			bad.append("level 1 rolled rarity %d" % r)
	eq(bad.size(), 0, "every item's substats fit its rarity and the ranges (%s)" % ", ".join(bad.slice(0, 5)))
	for r: int in 7:
		ok(int(AccountNum.f(seen.get(r, 0))) > 0, "rarity %d is seen (%d)" % [r, int(AccountNum.f(seen.get(r, 0)))])


func test_c_higher_rarity_rolls_better_but_any_can_roll_badly() -> void:
	var rng: RngStream = RngStream.new(99)
	var means: PackedFloat64Array = PackedFloat64Array()
	var lows: PackedFloat64Array = PackedFloat64Array()
	var n: int = 20000
	for r: int in 7:
		var sum: float = 0.0
		var low: float = 1.0
		for i: int in n:
			var x: float = AccountRolls.sub_roll(rng, float(r))
			sum += x
			low = minf(low, x)
		means.append(sum / float(n))
		lows.append(low)
	for r: int in range(2, 6):
		ok(means[r] > means[r - 1], "rarity %d rolls higher on average than %d (%s > %s)" % [r, r - 1, JsNum.to_fixed(means[r], 3), JsNum.to_fixed(means[r - 1], 3)])
	for r: int in range(1, 6):
		ok(lows[r] < 0.15, "rarity %d can still roll near the bottom (lowest %s)" % [r, JsNum.to_fixed(lows[r], 4)])
	eq(means[6], 1.0, "Prismatic is always perfect")
	print("INFO substat roll average by rarity (0 = bottom of the range, 1 = top): %s" % ", ".join(Array(means).map(func(x: float) -> String: return JsNum.to_fixed(x, 2))))


func test_d_main_stat_from_tier_and_slot_level() -> void:
	var c: AccountContent = AccountContent.shared()
	eq(AccountGear.tier_factor(1.0), 1.0, "tier 1 is the base")
	eq(AccountGear.tier_factor(2.0), 1.25, "each tier 1.25 times the one before")
	eq_bits(AccountGear.tier_factor(5.0), 1.25 * 1.25 * 1.25 * 1.25, "tier 5")
	var it: Dictionary = {"id": 1.0, "slot": "charm", "rarity": 0.0, "tier": 2.0, "subs": [["crit", 10.0]]}
	eq(AccountGear.item_stats(it, 0.0)["dmg"], 8.0 * 1.25, "a tier 2 charm: 10% damage")
	eq(AccountGear.item_stats(it, 5.0)["dmg"], 8.0 * 1.25 * 1.5, "+5: each level adds 10% of the base")
	eq(AccountGear.item_stats(it, 10.0)["crit"], 10.0, "a substat never grows")
	var rare: Dictionary = it.duplicate()
	rare["rarity"] = 6.0
	var rm: Array = c.gear2["rarity_main"]
	eq(rm.size(), c.rarities.size(), "a main stat factor for every rarity")
	for r: int in range(1, rm.size()):
		ok(AccountNum.f(rm[r]) > AccountNum.f(rm[r - 1]), "rarity %d raises the main stat more than %d" % [r, r - 1])
	eq(rm[0], 1.0, "Common: the base")
	ok(AccountNum.f(rm[rm.size() - 1]) <= 1.3, "Prismatic: at most 1.3 times")
	ok(absf(AccountNum.f(AccountGear.item_stats(rare, 3.0)["dmg"]) - AccountNum.f(AccountGear.item_stats(it, 3.0)["dmg"]) * AccountNum.f(rm[6])) < 1e-9,
			"a Prismatic main stat is its factor times the Common one")
	print("INFO main stat factor by rarity: " + ", ".join(rm.map(func(x: Variant) -> String: return JsNum.num_text(AccountNum.f(x)))))
	var lines: PackedStringArray = PackedStringArray()
	for s: Dictionary in c.slots:
		var row: PackedStringArray = PackedStringArray()
		for t: float in [1.0, 2.0, 5.0, 10.0]:
			var x: Dictionary = {"slot": s["id"], "tier": t}
			row.append("T%s %s/%s/%s" % [JsNum.num_text(t), JsNum.to_fixed(AccountNum.f(AccountGear.item_stats(x, 0.0)[s["main"]]), 2),
				JsNum.to_fixed(AccountNum.f(AccountGear.item_stats(x, 5.0)[s["main"]]), 2), JsNum.to_fixed(AccountNum.f(AccountGear.item_stats(x, 10.0)[s["main"]]), 2)])
		lines.append("%s %s: %s" % [s["id"], s["main"], ", ".join(row)])
	print("INFO main stat at +0/+5/+10: " + " | ".join(lines))


func test_e_tiers_by_stage_never_by_tribulation() -> void:
	var want: Array = [1.0, 1.0, 1.0, 1.0, 1.0, 2.0, 2.0, 2.0, 2.0, 2.0, 3.0]
	for n: int in want.size():
		eq(AccountGear.stage_tier(float(n + 1)), want[n], "stage %d is tier %s" % [n + 1, JsNum.num_text(AccountNum.f(want[n]))])
	eq(AccountGear.stage_tier(1000.0), 200.0, "no limit (stage 1000: tier 200)")
	var acc: Dictionary = SaveClean.new().fresh()
	var calm: Dictionary = RunBank.merit(acc, {"stage": 3, "kills": 400.0, "elites": 2.0, "time": 60.0, "won": false, "peril": 0})
	var hard: Dictionary = RunBank.merit(acc, {"stage": 3, "kills": 400.0, "elites": 2.0, "time": 60.0, "won": false, "peril": 6})
	eq(hard["tier"], calm["tier"], "Tribulation never changes the tier")
	eq(hard["points"], AccountNum.f(calm["points"]) * 1.6, "it raises the merit earned, 10% a level")
	var vowed: Dictionary = RunBank.merit(acc, {"stage": 3, "kills": 400.0, "elites": 2.0, "time": 60.0, "won": false, "peril": 0,
		"vows": {"pts": 10.0}})
	eq(vowed["points"], AccountNum.f(calm["points"]) * 1.1, "a vow point raises it 1%")
	eq(vowed["tier"], calm["tier"], "and never the tier")
	# Together they add up, and the master's merit is raised too; a run that earned nothing gets nothing.
	var won: Dictionary = {"stage": 0, "kills": 100000.0, "elites": 0.0, "time": 1800.0, "won": true, "peril": 0}
	var plain: float = AccountNum.f(RunBank.merit(acc, won)["points"])
	won["peril"] = 10
	won["vows"] = {"pts": 78.0}
	var both: Dictionary = RunBank.merit(acc, won)
	ok(absf(AccountNum.f(both["points"]) - plain * 2.78) < 0.001, "Tribulation 10 and 78 vow points: x2.78 (%s)" % JsNum.num_text(AccountNum.f(both["points"])))
	eq(both["level"], 7.0, "the best stage 1 win is level 7")
	var idle: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 0.0, "elites": 0.0, "time": 5.0, "won": false, "peril": 10, "vows": {"pts": 78.0}})
	eq(idle["points"], 0.0, "no kills: no merit, whatever was sworn")
	eq(idle["items"], 0.0, "and no gear")
	eq(LobbyText.peril_line({}, 0, 6).get_slice("\n", 1), "Foes ×7.5 health, ×3.3 damage · +60% merit · gear tier 1", "the Courtyard says so, with the stage's tier")


## How many items m's merit gives.
func _items_at(m: Dictionary) -> float:
	return RunBank._item_count(_merit(), AccountNum.f(m["level"]), AccountNum.f(m["points"]))


## How far into its level the merit is decides how many items drop (the owner, 25 December 2026).
func test_e_the_way_through_a_level_gives_the_items() -> void:
	var md: Dictionary = _merit()
	for row: Array in [[749.0, 1.0], [750.0, 2.0], [1125.0, 3.0], [1499.0, 3.0], [1500.0, 1.0], [2499.0, 1.0], [2500.0, 2.0],
			[3000.0, 3.0], [11000.0, 2.0], [14250.0, 3.0], [15875.0, 4.0], [17500.0, 2.0], [72000.0, 3.0], [114999.0, 5.0],
			[280000.0, 3.0], [330000.0, 4.0], [355000.0, 5.0], [9000000.0, 5.0]]:
		var p: float = row[0]
		eq(RunBank._item_count(md, RunBank._merit_level(md, p), p), row[1], "%s merit" % JsNum.num_text(p))
	eq(RunBank._item_count(md, 3.0, 3000.0), 1.0, "a level the master lifted to, above the merit: its first count")


## Stage 1's kill cap and an Ascent floor's (merit's caps are made from the fight's run lengths).
func _cap() -> float:
	return AccountContent.num(_merit(), "cap_per_s") * AccountContent.shared().stage_secs


func _floor_cap() -> float:
	return AccountContent.num(_merit(), "floor_cap_per_s") * AccountContent.shared().floor_secs


## A stage run of minutes minutes by an active hero (8 kills a second, an elite every 40 s).
func _stage_run(minutes: float, won: bool) -> Dictionary:
	return {"stage": 0, "kills": 480.0 * minutes, "elites": floorf(minutes * 1.5), "time": minutes * 60.0, "won": won,
		"peril": 0}


## An Ascent-mode run (the fields RunBank.summary writes, RunBank.merit_input reads) from checkpoint floor start:
## floors cleared (each secs long, with kills and elites each, its guardian felled), then, unless it ends there, one
## more floor fought for last_secs with last_kills and last_elites. The result has the climb's kills, not each floor's.
func _climb(start: float, floors: int, secs: float, kills: float, elites: float, last: bool = false,
		last_secs: float = 0.0, last_kills: float = 0.0, last_elites: float = 0.0) -> Dictionary:
	var list: Array = []
	var tot_s: float = 0.0
	var tot_k: float = 0.0
	var tot_e: float = 0.0
	for i: int in floors:
		list.append({"floor": start + float(i), "guardian_down": true, "seconds": secs})
		tot_s += secs
		tot_k += kills
		tot_e += elites
	if last:
		list.append({"floor": start + float(floors), "guardian_down": false, "seconds": last_secs})
		tot_s += last_secs
		tot_k += last_kills
		tot_e += last_elites
	var bosses: float = float(floors)
	return {"stage": 0, "kills": tot_k + bosses, "elites": tot_e, "rivals": 0.0, "time": tot_s, "won": false,
		"master_fell": false, "peril": 0, "mode": "ascent", "run_seconds": tot_s, "stage_number": 1.0, "tribulation": 0.0,
		"kills_grunts": tot_k - tot_e, "kills_elites": tot_e, "kills_bosses": bosses, "ascent_from": start - 1.0,
		"ascent_top": start - 1.0 + float(floors), "ascent_floors_cleared": float(floors), "ascent_floors": list}


## The share of one floor's kill cap a hero fills fighting minutes minutes there at kps kills a second and epm elites a
## minute (the floor where the hero fell: it counts, its guardian does not).
func _floor_share(minutes: float, kps: float, epm: float) -> float:
	var acc: Dictionary = SaveClean.new().fresh()
	var m: Dictionary = RunBank.merit(acc, _climb(1.0, 0, 0.0, 0.0, 0.0, true, minutes * 60.0, kps * 60.0 * minutes, floorf(epm * minutes)))
	return AccountNum.f(m["kills"]) / _floor_cap()


func test_f_merit_levels_with_and_without_the_master() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var md: Dictionary = _merit()
	eq(AccountContent.num(md, "elite") / AccountContent.num(md, "grunt"), 250.0, "an elite is worth 250 grunts")
	# A rival duelist: more than an elite, less than a master; in the kill cap and raised by time like the others.
	ok(AccountContent.num(md, "rival") > AccountContent.num(md, "elite"), "a rival is worth more than an elite")
	ok(AccountContent.num(md, "rival") < AccountContent.num(md, "boss") * _cap(), "and less than a master")
	# Kill worth before the cap (RunBank._kill_worth): 400 kills, 4 elites, 2 of the kills rivals.
	var gain: float = RunBank._kill_worth(md, {"grunts": 394.0, "elites": 4.0, "rivals": 2.0, "secs": 120.0}) \
			- RunBank._kill_worth(md, {"grunts": 396.0, "elites": 4.0, "rivals": 0.0, "secs": 120.0})
	var gain_late: float = RunBank._kill_worth(md, {"grunts": 394.0, "elites": 4.0, "rivals": 2.0, "secs": 600.0}) \
			- RunBank._kill_worth(md, {"grunts": 396.0, "elites": 4.0, "rivals": 0.0, "secs": 600.0})
	ok(absf(gain - 2.0 * (AccountContent.num(md, "rival") - AccountContent.num(md, "grunt")) * 1.1) < 1e-6,
			"two rivals (counted among the kills) add their worth over two grunts', raised by time (%s)" % JsNum.num_text(gain))
	ok(gain_late > gain, "later in a run a rival is worth more (%s > %s)" % [JsNum.num_text(gain_late), JsNum.num_text(gain)])
	var capped: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 100000.0, "elites": 0.0, "rivals": 50.0, "time": 900.0, "won": false, "peril": 0})
	ok(AccountNum.f(capped["kills"]) <= _cap() + 1e-6, "rivals count toward the kill cap")
	var none: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 30.0, "elites": 0.0, "time": 30.0, "won": false, "peril": 0})
	eq(none["items"], 0.0, "a run with almost nothing done rolls no gear")
	var idle: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 0.0, "elites": 0.0, "time": 3600.0, "won": false, "peril": 0})
	eq(idle["points"], 0.0, "time alone gives nothing")
	var lost: Dictionary = RunBank.merit(acc, _stage_run(10.0, false))
	var won: Dictionary = RunBank.merit(acc, _stage_run(10.0, true))
	ok(AccountNum.f(lost["kills"]) < _cap(), "ten active minutes on a stage stay under its cap")
	eq(lost["items"], _items_at(lost), "a lost run rolls what its level gives")
	eq(won["items"], _items_at(won), "so does a won one")
	ok(absf(AccountNum.f(won["points"]) - AccountNum.f(lost["points"]) - 2.0 * _cap()) < 1e-6, "the master adds twice the cap, whatever the time")
	ok(AccountNum.f(won["level"]) >= AccountNum.f(lost["level"]) + 1.0, "the master lifts the level at least one (%s -> %s)"
			% [JsNum.num_text(AccountNum.f(lost["level"])), JsNum.num_text(AccountNum.f(won["level"]))])
	var late: Dictionary = RunBank.merit(acc, {"stage": 5, "kills": 4800.0, "elites": 15.0, "time": 600.0, "won": true, "peril": 0})
	eq(late["tier"], 2.0, "stage 6 rolls tier 2")
	var seals: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 100.0, "elites": 0.0, "time": 0.0, "won": false, "peril": 0,
		"loot": [{"type": "merit", "n": 1.0}, {"type": "merit", "n": 1.0}]})
	eq(seals["points"], 100.0 + 2.0 * AccountContent.num(md, "seal"), "each merit seal picked up counts")
	# Seals count in full, outside the kill caps, on a stage and on a floor alike.
	var full_run: Dictionary = {"stage": 0, "kills": 100000.0, "elites": 0.0, "time": 900.0, "won": false, "peril": 0}
	var full_pts: float = AccountNum.f(RunBank.merit(acc, full_run)["points"])
	full_run["loot"] = [{"type": "merit", "n": 3.0}]
	eq(AccountNum.f(RunBank.merit(acc, full_run)["points"]), full_pts + 3.0 * AccountContent.num(md, "seal"), "seals add past a full kill cap")
	var floor_run: Dictionary = _climb(1.0, 0, 0.0, 0.0, 0.0, true, 900.0, 100000.0, 0.0)
	var floor_pts: float = AccountNum.f(RunBank.merit(acc, floor_run)["points"])
	floor_run["loot"] = [{"type": "merit", "n": 3.0}]
	eq(AccountNum.f(RunBank.merit(acc, floor_run)["points"]), floor_pts + 3.0 * AccountContent.num(md, "seal"), "and past a full floor cap")
	# The boost holds at every level: a master felled always lifts the level.
	for p: int in 11:
		var r: Dictionary = _stage_run(1.0 + float(p) * 1.5, false)
		r["peril"] = p
		var a: Dictionary = RunBank.merit(acc, r)
		r["won"] = true
		var b: Dictionary = RunBank.merit(acc, r)
		ok(AccountNum.f(b["level"]) > AccountNum.f(a["level"]) or AccountNum.f(a["level"]) == float((md["levels"] as Array).size()),
				"Tribulation %d: the master lifts %s" % [p, JsNum.num_text(AccountNum.f(a["level"]))])
	# Stage 1 never reaches a Mythic: its kills at the cap, the master, Tribulation 10, every vow and 20 seals.
	var best: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": 100000.0, "elites": 50.0, "time": 1800.0, "won": true, "peril": 10,
		"vows": {"pts": 78.0}, "loot": [{"type": "merit", "n": 20.0}]})
	ok(AccountNum.f(best["level"]) < 9.0, "the best stage 1 run stays under level 9 (%s points, level %s)"
			% [JsNum.num_text(AccountNum.f(best["points"])), JsNum.num_text(AccountNum.f(best["level"]))])
	var stage_lines: PackedStringArray = PackedStringArray()
	var full: float = AccountContent.shared().stage_secs / 60.0
	var share: float = AccountNum.f(RunBank.merit(acc, _stage_run(full, false))["kills"]) / _cap()
	ok(share > 0.3 and share < 0.4, "a stage fought up to its master (%s s) fills about 35%% of its cap (%s%%)"
			% [JsNum.num_text(AccountContent.shared().stage_secs), JsNum.to_fixed(100.0 * share, 1)])
	for t: float in [1.0, 3.0, 5.0, 10.0, 15.0]:
		var x: Dictionary = RunBank.merit(acc, _stage_run(t, false))
		var y: Dictionary = RunBank.merit(acc, _stage_run(t, true))
		stage_lines.append("%s min: %s%% of the cap, level %s (with the master %s, level %s)" % [JsNum.num_text(t),
			JsNum.to_fixed(100.0 * AccountNum.f(x["kills"]) / _cap(), 0), JsNum.num_text(AccountNum.f(x["level"])),
			JsNum.num_text(JsNum.math_floor(AccountNum.f(y["points"]))), JsNum.num_text(AccountNum.f(y["level"]))])
	print("INFO merit, stage 1, active hero: " + "; ".join(stage_lines))


func test_f2_the_floor_cap_takes_long_active_fighting() -> void:
	var active: PackedStringArray = PackedStringArray()
	var passive: PackedStringArray = PackedStringArray()
	var wave: float = AccountContent.shared().floor_secs / 60.0
	for t: float in [wave, 1.0, 3.0, 5.0, 10.0, 12.5, 15.0]:
		active.append("%s min %s%%" % [JsNum.to_fixed(t, 2), JsNum.to_fixed(100.0 * _floor_share(t, 10.0, 1.5), 0)])
		passive.append("%s min %s%%" % [JsNum.to_fixed(t, 2), JsNum.to_fixed(100.0 * _floor_share(t, 1.0, 0.2), 0)])
	var one: float = _floor_share(wave, 10.0, 1.5)
	ok(one > 0.15 and one < 0.25, "a normal floor up to its guardian (%s s) fills about 20%% of its cap (%s%%)"
			% [JsNum.num_text(AccountContent.shared().floor_secs), JsNum.to_fixed(100.0 * one, 1)])
	ok(_floor_share(10.0, 10.0, 1.5) < 1.0, "an active hero is still under the cap at 10 minutes")
	eq(_floor_share(15.0, 10.0, 1.5), 1.0, "and at the cap by 15")
	ok(_floor_share(15.0, 1.0, 0.2) < 0.5, "a hero who kills little stays far under it after 15 minutes")
	print("INFO floor kill cap filled, active hero (10 kills/s, 1.5 elites/min): " + ", ".join(active))
	print("INFO floor kill cap filled, passive hero (1 kill/s, 0.2 elites/min): " + ", ".join(passive))
	# When the active hero first fills the floor's cap (to the quarter minute), and a stage's cap by the same minutes.
	var full: float = -1.0
	for q: int in 121:
		if _floor_share(float(q) / 4.0, 10.0, 1.5) >= 1.0:
			full = float(q) / 4.0
			break
	print("INFO floor kill cap reached by the active hero at %s min" % JsNum.num_text(full))
	var acc: Dictionary = SaveClean.new().fresh()
	for who: Array in [["active", 10.0, 1.5], ["passive", 1.0, 0.2]]:
		var st: PackedStringArray = PackedStringArray()
		for t: float in [1.0, 3.0, 5.0, 10.0, 15.0]:
			var kps: float = who[1]
			var epm: float = who[2]
			var m: Dictionary = RunBank.merit(acc, {"stage": 0, "kills": kps * 60.0 * t, "elites": floorf(epm * t),
				"time": t * 60.0, "won": false, "peril": 0})
			st.append("%s min %s%%" % [JsNum.num_text(t), JsNum.to_fixed(100.0 * AccountNum.f(m["kills"]) / _cap(), 0)])
		print("INFO stage kill cap filled, %s hero: %s" % [str(who[0]), ", ".join(st)])


func test_f25_the_time_factor_stops_at_twice() -> void:
	var md: Dictionary = _merit()
	eq(AccountContent.num(md, "time_cap"), 2.0, "a kill is never worth more than twice its base")
	var g: float = AccountContent.num(md, "time_growth")
	# The average over m minutes of 1 + g x minute, each kill at most time_cap.
	for m: float in [0.0, 1.0, 5.0, 10.0, 15.0, 30.0, 120.0]:
		var want: float = 0.0
		var n: int = 6000
		for i: int in n:
			want += minf(2.0, 1.0 + g * (m * (float(i) + 0.5) / n))
		want /= n
		ok(absf(RunBank.time_factor(md, m) - want) < 1e-6, "%s min: x%s (want %s)" % [m, RunBank.time_factor(md, m), want])
		ok(RunBank.time_factor(md, m) <= 2.0, "never past x2")
	eq(RunBank.time_factor(md, 10.0), 1.5, "10 minutes: the last kill x2, the average x1.5")
	ok(absf(RunBank.time_factor(md, 15.0) - (2.0 - 5.0 / 15.0)) < 1e-12, "15 minutes: x1.67, not x1.75")
	# Grunts, elites and rivals alike.
	for key: String in ["grunts", "elites", "rivals"]:
		var k: Dictionary = {"grunts": 0.0, "elites": 0.0, "rivals": 0.0, "secs": 3600.0}
		k[key] = 1.0
		var one: float = AccountContent.num(md, key.substr(0, key.length() - 1))
		ok(RunBank._kill_worth(md, k) < 2.0 * one, "%s: under twice the base after an hour" % key)


func test_f3_the_floor_the_hero_fell_on_counts() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var long: Dictionary = RunBank.merit(acc, _climb(1.0, 0, 0.0, 0.0, 0.0, true, 720.0, 7200.0, 18.0))
	var short: Dictionary = RunBank.merit(acc, _climb(1.0, 0, 0.0, 0.0, 0.0, true, 60.0, 600.0, 1.0))
	ok(AccountNum.f(long["kills"]) >= 0.75 * _floor_cap(), "12 minutes against a guardian end near the floor's cap (%s of %s)"
			% [JsNum.num_text(JsNum.math_floor(AccountNum.f(long["kills"]))), JsNum.num_text(_floor_cap())])
	ok(AccountNum.f(long["level"]) >= AccountNum.f(short["level"]) + 2.0, "a clearly better roll than falling after 1 minute (level %s against %s)"
			% [JsNum.num_text(AccountNum.f(long["level"])), JsNum.num_text(AccountNum.f(short["level"]))])
	eq(long["boss"], false, "no guardian bonus for a floor lost")
	eq(long["items"], _items_at(long), "its level's items")
	print("INFO fell on a floor: after 1 min %s points level %s, after 12 min %s points level %s" % [JsNum.num_text(JsNum.math_floor(AccountNum.f(short["points"]))),
			JsNum.num_text(AccountNum.f(short["level"])), JsNum.num_text(JsNum.math_floor(AccountNum.f(long["points"]))), JsNum.num_text(AccountNum.f(long["level"]))])


func test_f4_full_climbs_beat_checkpoints() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	# Each floor: its wave up to the guardian and 20 s against it, 10 kills a second, two elites.
	var secs: float = AccountContent.shared().floor_secs + 20.0
	var full: Dictionary = RunBank.merit(acc, _climb(1.0, 10, secs, 10.0 * secs, 2.0))
	var check: Dictionary = RunBank.merit(acc, _climb(10.0, 1, secs, 10.0 * secs, 2.0))
	var check_on: Dictionary = RunBank.merit(acc, _climb(10.0, 1, secs, 10.0 * secs, 2.0, true, 40.0, 400.0, 1.0))
	var check_none: Dictionary = RunBank.merit(acc, _climb(10.0, 0, 0.0, 0.0, 0.0, true, 40.0, 400.0, 1.0))
	eq(full["floors"], 10.0, "ten floors played")
	ok(AccountNum.f(full["points"]) > AccountNum.f(check_on["points"]), "floors 1 to 10 in one run give more than a checkpoint run")
	ok(AccountNum.f(check["points"]) > AccountNum.f(check_none["points"]) + 8.0 * _floor_cap() * AccountContent.num(_merit(), "skip_credit"),
			"clearing the checkpoint floor credits the floors below it")
	eq(check_none["items"], 1.0, "a checkpoint run that clears nothing still rolls, on its kills")
	eq(full["tier"], AccountGear.best_tier(acc), "the Ascent rolls the tier of the best open stage")
	eq(full["boss"], true, "the guardians felled are bosses")
	var far: Dictionary = SaveClean.new().fresh()
	var per: Array = far["peril"]
	for i: int in 13:
		if i < per.size():
			per[i] = 1.0
		else:
			per.append(1.0)
	far["fame"] = 1.0e12
	var top: int = AccountProgress.top_stage(far)
	eq(RunBank.merit(far, _climb(1.0, 1, secs, 10.0 * secs, 2.0))["tier"], AccountGear.stage_tier(float(top + 1)),
			"and follows the highest stage open, endless ones included (stage %d)" % (top + 1))
	print("INFO merit, Ascent: floors 1-10 in one run %s points level %s; checkpoint 10, clears floor 10 %s level %s; and fights on 11 %s level %s; checkpoint 10, falls on it %s level %s"
			% [JsNum.num_text(JsNum.math_floor(AccountNum.f(full["points"]))), JsNum.num_text(AccountNum.f(full["level"])),
			JsNum.num_text(JsNum.math_floor(AccountNum.f(check["points"]))), JsNum.num_text(AccountNum.f(check["level"])),
			JsNum.num_text(JsNum.math_floor(AccountNum.f(check_on["points"]))), JsNum.num_text(AccountNum.f(check_on["level"])),
			JsNum.num_text(JsNum.math_floor(AccountNum.f(check_none["points"]))), JsNum.num_text(AccountNum.f(check_none["level"]))])


func test_g_old_items_lose_nothing() -> void:
	var c: AccountContent = AccountContent.shared()
	var rng: RngStream = RngStream.new(31)
	var muls: Array = (_g()["old"] as Dictionary)["rarity_mul"]
	var worse: PackedStringArray = PackedStringArray()
	for n: int in 3000:
		var slot: Dictionary = c.slots[int(rng.next() * 4.0)]
		var rarity: float = floorf(rng.next() * 5.0)
		var tier: float = 1.0 + floorf(rng.next() * 40.0)
		var plus: float = floorf(rng.next() * 11.0)
		var afx: Array = []
		if rarity > 0.0:
			afx.append(["haste", 0.7 + rng.next() * 0.6])
		var it: Dictionary = {"id": 1.0, "slot": slot["id"], "rarity": rarity, "tier": tier, "plus": 0.0, "affixes": afx}
		var m: float = AccountNum.f(muls[int(rarity)]) * AccountGear.tier_mul(tier)
		# The old main stat as a share of its old base, the new one as a share of its new base.
		var old_share: float = m * AccountGear.plus_main(plus)
		var old_haste: float = 0.0
		if not afx.is_empty():
			old_haste = AccountContent.num(c.stats["haste"] as Dictionary, "roll") * m * AccountNum.f((afx[0] as Array)[1]) * AccountGear.plus_affix(plus)
		AccountGear.convert_old(it, plus)
		var st: Dictionary = AccountGear.item_stats(it, plus)
		var new_share: float = AccountNum.f(st[slot["main"]]) / AccountGear.main_base(str(slot["id"]))
		if new_share < old_share - 1e-9:
			worse.append("%s r%s T%s +%s: %s < %s" % [slot["id"], rarity, tier, plus, new_share, old_share])
		if absf(AccountNum.or0(st.get("haste", null)) - old_haste) > 1e-9:
			worse.append("haste %s != %s" % [st.get("haste", 0.0), old_haste])
		if n == 0:
			eq(it["oldTier"], tier, "the old tier is kept")
	eq(worse.size(), 0, "no converted item gives less than before (%s)" % ", ".join(worse.slice(0, 4)))
	# Through the save: converted once, then kept as it is.
	var acc: Dictionary = SaveClean.new().fresh()
	acc["v"] = 3.0
	acc["bag"] = [{"id": 1.0, "slot": "pendant", "rarity": 4.0, "tier": 21.0, "plus": 0.0, "affixes": [["dmg", 1.0]]}]
	(acc["slotPlus"] as Dictionary)["pendant"] = 6.0
	ok(SaveClean.moves_gear(acc), "the store sees an item to convert")
	var a: Dictionary = SaveClean.new().read(JsJson.write(acc)).account
	var got: Dictionary = (a["bag"] as Array)[0]
	ok(AccountGear.is_new(got), "the old pendant is converted")
	eq(got["tier"], 9.0, "an old Legendary tier 21 becomes tier 9")
	eq(a["slotNotice"], 1.0, "the lobby will tell")
	var text: String = JsJson.write(a)
	eq(JsJson.write(SaveClean.new().read(text).account), text, "and reading it again changes nothing")
	ok(not SaveClean.moves_gear(a), "nothing left to convert")


func test_h_crit_caps() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var bag: Array = acc["bag"]
	var id: float = 1.0
	for s: String in ["charm", "robe", "boots", "pendant"]:
		bag.append({"id": id, "slot": s, "rarity": 6.0, "tier": 1.0, "plus": 0.0, "spent": 0.0, "affixes": [],
			"subs": [["crit", 15.0], ["crit", 15.0]], "name": "Crit"})
		(acc["equip"] as Dictionary)[s] = id
		id += 1.0
	acc["nextId"] = id
	var p: Dictionary = HeroBuild.build(acc, 3)
	eq(p["crit"], 0.75, "crit chance before a run stops at 75%")
	eq(FightData.shared().rule("crit_cap"), 1.0, "and at 100% in the fight")
	var base: Dictionary = HeroBuild.build(SaveClean.new().fresh(), 0)
	eq_bits(AccountNum.f(base["crit"]), 0.05, "a hero with nothing starts at 5%")



## Attack speed before a run stops at gear.json haste_start_cap (x1.75: the owner, 22 December 2026), however much the
## items and the chart give; the items keep their substats. The whole chart alone stays below it, so gear is needed to
## reach it, and new items' substats (four slots at most 8% each) with the chart reach it.
func test_h2_haste_caps() -> void:
	var c: AccountContent = AccountContent.shared()
	var cap: float = AccountContent.num(c.gear2, "haste_start_cap")
	eq(cap, 1.75, "the cap is +75%")
	var acc: Dictionary = SaveClean.new().fresh()
	var bag: Array = acc["bag"]
	var id: float = 1.0
	for s: String in ["charm", "robe", "boots", "pendant"]:
		bag.append({"id": id, "slot": s, "rarity": 6.0, "tier": 1.0, "plus": 0.0, "spent": 0.0, "affixes": [],
			"subs": [["haste", 40.0]], "name": "Haste"})
		(acc["equip"] as Dictionary)[s] = id
		id += 1.0
	acc["nextId"] = id
	var all_chart: Array = []
	for n: Variant in c.chart_nodes:
		all_chart.append(n)
	acc["tree"] = all_chart
	var p: Dictionary = HeroBuild.build(acc, 0)
	eq(p["haste"], cap, "160% from items and the whole chart: stopped at +75%")
	eq(AccountGear.totals(acc)["t"]["haste"], 160.0, "the items keep their substats")
	var chart_only: Dictionary = acc.duplicate(true)
	chart_only["equip"] = {}
	var hc: float = AccountNum.f(HeroBuild.build(chart_only, 0)["haste"])
	ok(hc > 1.3 and hc < cap, "the whole chart alone gives about +35%% (%s), below the cap" % JsNum.num_text(hc))
	var sub: Array = c.gear2["subs"]["haste"]
	ok(hc + 4.0 * AccountNum.f(sub[1]) / 100.0 >= cap - 0.1, "the chart and four best new substats come near or reach it")
	var most: float = 0.0
	for n: Variant in c.chart_nodes:
		most = maxf(most, AccountNum.or0((c.chart_nodes[n]["stats"] as Dictionary).get("haste", null)))
	ok(most <= 1.6, "no point of the chart gives more than 1.6%% attack speed (%s)" % JsNum.num_text(most))
	eq(FightData.shared().rule("haste_cap"), 2.5, "in a run it stops at x2.5 (data/fight/rules.json haste_cap)")

func test_i_hostile_items_are_cleaned() -> void:
	var cl: SaveClean = SaveClean.new()
	var it: Dictionary = cl.item({"id": 1.0, "slot": "robe", "rarity": 99.0, "tier": 5000.0,
		"subs": [["armorPen", 9.0], ["nope", 3.0], ["hp", "many"], ["speed", -4.0], ["regen", 1e300], "x", ["luck"]]})
	eq(it["rarity"], 6.0, "rarity at most Prismatic")
	eq(it["tier"], AccountContent.num(_g(), "tier_max"), "tier at most tier_max")
	eq(JsJson.write(it["subs"]), "[[\"speed\",0],[\"regen\",1000000]]", "only known substats of the slot, as numbers in bounds")
	var many: Array = []
	for k: String in ["dmg", "hp", "speed", "crit", "critDmg", "haste", "armor", "regen", "pickup"]:
		many.append([k, 1.0])
	eq((cl.item({"id": 2.0, "slot": "boots", "subs": many})["subs"] as Array).size(), int(AccountContent.num(_g(), "subs_most")), "at most 7 substats")
	eq(AccountRolls.salvage_value({"rarity": 6.0}), 500.0, "a Prismatic salvages for 500 stones")


## Gear's crit chance and crit damage (percent) worn on account raw as the JavaScript game read it: each worn item at
## its own plus, by meta.js itemStats (main stat roll x 2 x m x plus_main, affixes roll x m x f x plus_affix).
func _old_crit(raw: Dictionary) -> Dictionary:
	var c: AccountContent = AccountContent.shared()
	var old: Dictionary = c.gear2["old"]
	var muls: Array = old["rarity_mul"]
	var moved: Dictionary = old["main_moved"]
	var out: Dictionary = {"crit": 0.0, "critDmg": 0.0}
	var equip: Dictionary = AccountNum.meta_obj(raw.get("equip", null))
	var bag: Array = raw.get("bag", []) if raw.get("bag", null) is Array else []
	for s: String in c.slot_ids:
		for v: Variant in bag:
			if not (v is Dictionary) or not AccountNum.same((v as Dictionary).get("id", null), equip.get(s, null)):
				continue
			var it: Dictionary = v
			var plus: float = AccountNum.or0(it.get("plus", null))
			var m: float = AccountNum.f(muls[clampi(int(AccountNum.or0(it.get("rarity", null))), 0, muls.size() - 1)]) \
					* AccountGear.tier_mul(JsNum.math_min(AccountNum.or0(it.get("tier", null)), float(c.tier_mul.size())))
			var main: String = str(moved.get(s, (c.slot_by_id[s] as Dictionary)["main"]))
			if out.has(main):
				out[main] = AccountNum.f(out[main]) + AccountContent.num(c.stats[main] as Dictionary, "roll") * 2.0 * m * AccountGear.plus_main(plus)
			var afx: Variant = it.get("affixes", null)
			if afx is Array:
				for e: Variant in afx:
					var k: String = AccountNum.prop_key((e as Array)[0])
					if out.has(k):
						out[k] = AccountNum.f(out[k]) + AccountContent.num(c.stats[k] as Dictionary, "roll") * m * AccountNum.f((e as Array)[1]) * AccountGear.plus_affix(plus)
			break
	return out


## Reviewed 21 December 2026: converting a pendant must never lower a hero's expected crit output,
## 1 + crit x (crit damage - 1), on any save fixture (crit chance taken at most 75% on both sides, the cap before a run).
func test_j_converted_pendants_keep_crit_output() -> void:
	var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string("res://tests/account/gen/list.json"))
	var names: Array = parsed.value if parsed.ok and parsed.value is Array else []
	var cap: float = AccountContent.num(AccountContent.shared().gear2, "crit_start_cap")
	var checked: int = 0
	var worse: PackedStringArray = PackedStringArray()
	var info: PackedStringArray = PackedStringArray()
	for nv: Variant in names:
		var name: String = str(nv)
		if name.begins_with("odd-") or name.begins_with("chart-") or name.begins_with("gear-"):
			continue
		var text: String = FileAccess.get_file_as_string("res://tests/account/gen/in/" + name + ".json")
		var rp: JsJson.Parsed = JsJson.parse(text)
		if not rp.ok or not (rp.value is Dictionary) or ((rp.value as Dictionary).get("bag", null) is Array
				and not ((rp.value as Dictionary)["bag"] as Array).is_empty() and (((rp.value as Dictionary)["bag"] as Array)[0] as Dictionary).get("subs", null) is Array):
			continue
		var before_g: Dictionary = _old_crit(rp.value as Dictionary)
		var a: Dictionary = SaveClean.new().read(text).account
		var t: Dictionary = AccountGear.totals(a)["t"]
		for h: int in mini((a["heroes"] as Array).size(), AccountContent.shared().heroes.size()):
			var p: Dictionary = HeroBuild.build(a, h)
			var crit_a: float = JsNum.math_min(cap, AccountNum.f(p["crit"]))
			var cd_a: float = AccountNum.f(p["critDmg"])
			var crit_b: float = JsNum.math_min(cap, AccountNum.f(p["crit"]) + (AccountNum.f(before_g["crit"]) - AccountNum.or0(t.get("crit", null))) / 100.0)
			var cd_b: float = cd_a + (AccountNum.f(before_g["critDmg"]) - AccountNum.or0(t.get("critDmg", null))) / 100.0
			var after: float = 1.0 + crit_a * (cd_a - 1.0)
			var before: float = 1.0 + crit_b * (cd_b - 1.0)
			checked += 1
			if after < before - 1e-9:
				worse.append("%s hero %d: %s -> %s" % [name, h, JsNum.to_fixed(before, 4), JsNum.to_fixed(after, 4)])
			if h == 0 and (name == "old-v2" or name == "old-v3pre" or name == "old-v5pre"):
				info.append("%s %s -> %s" % [name, JsNum.to_fixed(before, 4), JsNum.to_fixed(after, 4)])
	ok(checked > 50, "heroes checked on the fixtures (%d)" % checked)
	eq(worse.size(), 0, "no hero's crit output falls (%s)" % ", ".join(worse.slice(0, 4)))
	print("INFO crit output of hero 0, before and after the conversion: " + "; ".join(info))


## Stages go up to clean.stage_max (1000): the tier there fits the save's limit and the main stat table, its stats are
## finite numbers, and the item reads back from a save with the same stats.
func test_k_the_highest_stage_tier_fits() -> void:
	var c: AccountContent = AccountContent.shared()
	var top: float = AccountContent.num(c.clean, "stage_max")
	var tier: float = AccountGear.stage_tier(top)
	ok(tier <= AccountContent.num(_g(), "tier_max") and tier <= float(c.tier_up.size()),
			"stage %s rolls tier %s, within tier_max %s" % [JsNum.num_text(top), JsNum.num_text(tier), JsNum.num_text(AccountContent.num(_g(), "tier_max"))])
	var acc: Dictionary = SaveClean.new().fresh()
	var rng: RngStream = RngStream.new(1000)
	var bag: Array = acc["bag"]
	for i: int in 40:
		var it: Dictionary = AccountRolls.make_item(acc, rng, tier, 12.0, 0.0)
		eq(it["tier"], tier, "item %d keeps the tier" % i)
		bag.append(it)
	var slots: Dictionary = acc[AccountGear.SLOTS_KEY]
	for s: String in c.slot_ids:
		slots[s] = 10.0
	var back: Dictionary = SaveClean.new().read(JsJson.write(acc)).account
	var bag2: Array = back["bag"]
	eq(bag2.size(), bag.size(), "every item reads back")
	var biggest: float = 0.0
	for i: int in bag.size():
		var a: Dictionary = bag[i]
		var b: Dictionary = bag2[i]
		var sa: Dictionary = AccountGear.item_stats(a, 10.0)
		var sb: Dictionary = AccountGear.item_stats(b, 10.0)
		eq(JsJson.write(sb), JsJson.write(sa), "item %d has the same stats after a reload" % i)
		for k: Variant in sa:
			var v: float = AccountNum.f(sa[k])
			ok(not is_nan(v) and not is_inf(v), "item %d %s is a finite number" % [i, str(k)])
			biggest = maxf(biggest, v)
	print("INFO stage %s: tier %s, main stat factor %s, the largest stat on 40 items at +10 %s" % [JsNum.num_text(top),
			JsNum.num_text(tier), JsNum.num_text(AccountGear.tier_factor(tier)), JsNum.num_text(biggest)])
