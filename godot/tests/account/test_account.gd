extends PortTest
## The account rules (godot/account/) against the JavaScript game itself. tests/godot/expect/account.cjs writes into
## gen/ every save fixture of tests/saves/fix/ (and a few odd saves), metaRestore's text of each, and the numbers the
## JavaScript game computes on it (buildHero, power, itemStats, gearTotals, the Meridian Chart, progress). This file
## cleans every save, compares text and numbers, and writes its cleaned text to gen/got/ for Node to compare again.

const GEN: String = "res://tests/account/gen/"


func _text(path: String) -> String:
	return FileAccess.get_file_as_string(GEN + path)


func _names() -> Array:
	var parsed: JsJson.Parsed = JsJson.parse(_text("list.json"))
	ok(parsed.ok and parsed.value is Array, "gen/list.json reads")
	return parsed.value if parsed.value is Array else []


## Numbers as "h:" + their 64 bits (whole numbers too), the lists as plain arrays: the shape account.cjs writes.
func _hexed(v: Variant) -> Variant:
	if v is float:
		var x: float = v
		return "h:" + bits_hex(x)
	if v is int:
		var i: int = v
		return "h:" + bits_hex(float(i))
	if v is PackedStringArray:
		var out: Array = []
		for s: String in v:
			out.append(s)
		return out
	if v is Array:
		var out: Array = []
		for x: Variant in v:
			out.append(_hexed(x))
		return out
	if v is Dictionary:
		var d: Dictionary = v
		var out: Dictionary = {}
		for k: Variant in d:
			out[k] = _hexed(d[k])
		return out
	return v


func _units(acc: Dictionary, newer: bool) -> Dictionary:
	var c: AccountContent = AccountContent.shared()
	var stages: Array = []
	for i: int in c.stages.size() + 6:
		stages.append(AccountProgress.stage_unlocked(acc, i))
	var unlocked: Array = []
	for i: int in c.heroes.size():
		unlocked.append(AccountProgress.is_unlocked(acc, i))
	var caps: Array = []
	var needs: Array = []
	var costs: Array = []
	for h: Variant in acc["heroes"]:
		var hd: Dictionary = h
		caps.append(AccountProgress.level_cap(hd))
		needs.append(AccountProgress.xp_need(AccountNum.f(hd["level"])))
		var stars: float = AccountNum.f(hd["stars"])
		costs.append(AccountProgress.star_cost(stars) if stars < 5 else null)
	var learned: Array = []
	for id: String in ["iron", "lotus", "knives", "palm", "eye", "shield"]:
		learned.append(AccountProgress.learned(acc, id))
	var items: Array = []
	for it: Dictionary in acc["bag"]:
		items.append(AccountGear.stats_in_slot(acc, it))
	var states: Array = []
	for id: String in c.chart_nodes:
		states.append(MeridianChart.state(acc, id))
	var heroes: Array = []
	for i: int in c.heroes.size():
		var p: Dictionary = HeroBuild.build(acc, i)
		p["power"] = HeroBuild.power(p)
		heroes.append(p)
	var perks: Array = []
	for k: Variant in (c.ranks["defaults"] as Dictionary):
		perks.append([k, Ranks.perk(acc, str(k))])
	# The heroes with every pillar a peak vow can leave out left out, the vows open and the Ascent's trials.
	var bare: Array = []
	for i: int in c.heroes.size():
		var p: Dictionary = HeroBuild.build(acc, i, PackedStringArray(["stars", "talents", "gear", "chart"]))
		p["power"] = HeroBuild.power(p)
		bare.append(p)
	var vows_open: Array = []
	for v: Variant in c.vow_defs:
		if Vows.is_open(acc, str((v as Dictionary)["id"])):
			vows_open.append((v as Dictionary)["id"])
	var asc: Array = []
	for i: int in c.stages.size():
		asc.append(Ranks.ascent_open(acc, i))
	# The state of every prestige point of the layer under way, branch by branch.
	var prestige: Array = []
	for bid: String in ChartPrestige.ids():
		var row: Array = []
		for p: Variant in ChartPrestige.points(bid):
			row.append(ChartPrestige.state(acc, bid, str((p as Dictionary)["id"])))
		prestige.append(row)
	return {"rank": AccountProgress.rank_index(acc), "stages": stages, "unlocked": unlocked, "levelCap": caps,
		"xpNeed": needs, "starCost": costs, "learned": learned, "items": items, "gear": AccountGear.totals(acc),
		"tree": MeridianChart.totals(acc), "spent": MeridianChart.spent(acc), "states": states, "heroes": heroes,
		"perks": perks, "bare": bare, "vowsOpen": vows_open, "ascentOpen": asc, "prestige": prestige,
		"newer": newer}


func _store(path: String, text: String) -> void:
	var f: FileAccess = FileAccess.open(GEN + path, FileAccess.WRITE)
	f.store_string(text)
	f.close()


## Every save: the cleaned text equals metaRestore's, cleaning the clean account again changes nothing, the text
## read is left as it was, and every number the rules give on the account equals the JavaScript game's.
func test_a_every_save() -> void:
	var names: Array = _names()
	var cleaner: SaveClean = SaveClean.new()
	for n: Variant in names:
		var name: String = n
		var text: String = _text("in/" + name + ".json")
		var before: String = text
		var r: SaveClean.Read = cleaner.read(text)
		var got: String = JsJson.write(r.account)
		_store("got/" + name + ".json", got)
		eq(got, _text("want/" + name + ".json"), name + ": cleaned text")
		var want_tree: JsJson.Parsed = JsJson.parse(_text("want/" + name + ".json"))
		var want_value: Variant = want_tree.value
		var same_tree: bool = want_tree.ok and want_value is Dictionary and r.account == want_value
		ok(same_tree, name + ": cleaned tree")
		eq(text, before, name + ": the text read is unchanged")
		var reread: Dictionary = JsJson.parse(got).value
		var again: Dictionary = cleaner.restore(reread)
		eq(JsJson.write(again), got, name + ": cleaning twice changes nothing")
		var units: String = JsJson.write(_hexed(_units(r.account, r.status == "newer")))
		var want_units: String = _text("want/" + name + ".units.json")
		if units != want_units:
			var at: int = 0
			while at < units.length() and at < want_units.length() and units[at] == want_units[at]:
				at += 1
			ok(false, "%s: numbers differ from the JavaScript game near ...%s... (expected ...%s...)" % [name,
				units.substr(maxi(0, at - 120), 200), want_units.substr(maxi(0, at - 120), 200)])
		else:
			ok(true, name + ": numbers")
	check("saves", str(names.size()))


## A save from a newer version is read as "newer", and nothing of the stored text changes.
func test_b_newer_refused() -> void:
	var cleaner: SaveClean = SaveClean.new()
	for name: String in ["future", "today-future"]:
		var text: String = _text("in/" + name + ".json")
		var r: SaveClean.Read = cleaner.read(text)
		eq(r.status, "newer", name + ": read as newer")
		ok(r.version > AccountContent.shared().meta_v, name + ": version above this code's")
	eq(cleaner.read("").status, "fresh", "no text: fresh")
	eq(cleaner.read("[1]").status, "unreadable", "a list: unreadable")
	eq(cleaner.read("{").status, "unreadable", "broken text: unreadable")
	eq(cleaner.read("{\"v\":0}").status, "ok", "an older save: ok")
	eq(cleaner.read("{\"v\":1}").status, "ok", "a save of the JavaScript game's version: ok")
	eq(cleaner.read("{\"v\":2}").status, "ok", "a save of this version: ok")
	eq(cleaner.read("{\"v\":%s}" % JsNum.num_text(AccountContent.shared().meta_v + 1.0)).status, "newer", "a save one version on: newer")


## The numbers docs/port/inventory/account.md section K measured.
func test_c_section_k_numbers() -> void:
	var cleaner: SaveClean = SaveClean.new()
	var fresh: Dictionary = cleaner.read(_text("in/empty.json")).account
	var p: Dictionary = HeroBuild.build(fresh, 0)
	check("fresh_max", bits_hex(AccountNum.f(p["max"])))
	check("fresh_damage", bits_hex(AccountNum.f(p["damage"])))
	check("fresh_speed", bits_hex(AccountNum.f(p["speed"])))
	check("fresh_dash_cd", bits_hex(AccountNum.f(p["dashCd"])))
	for i: int in 7:
		check("fresh_power_%d" % i, bits_hex(HeroBuild.power(HeroBuild.build(fresh, i))))
	var now: Dictionary = cleaner.read(_text("in/now.json")).account
	var q: Dictionary = HeroBuild.build(now, 0)
	check("now_dmg_mul", bits_hex(AccountNum.f(q["dmgMul"])))
	check("now_max", bits_hex(AccountNum.f(q["max"])))
	var bag: Array = now["bag"]
	var first: Dictionary = bag[0]
	var st: Dictionary = AccountGear.stats_in_slot(now, first)
	for k: String in ["dmg", "pickup", "crit", "dash"]:
		check("now_item0_" + k, bits_hex(AccountNum.f(st[k])))
	eq(", ".join(PackedStringArray(st.keys())), "dmg, pickup, crit, dash", "itemStats keys in order")


## fixed2 (+x.toFixed(2)) on 10,000 numbers against the JavaScript engine.
func test_d_fixed2() -> void:
	var parsed: JsJson.Parsed = JsJson.parse(_text("fixed2.json"))
	var rows: Array = parsed.value
	var bad: int = 0
	for row: Variant in rows:
		var r: Array = row
		var x_hex: String = r[0]
		var want: String = r[1]
		var x: float = float_of_hex(x_hex)
		var got: String = bits_hex(AccountNum.fixed2(x))
		if got != want and bad < 5:
			bad += 1
			ok(false, "fixed2 of %s gives %s, expected %s" % [r[0], got, r[1]])
	ok(bad == 0, "fixed2 on every number")
	check("fixed2", str(rows.size()))


## The fight's stat changes from a built hero: every stat the fight knows, set to the built value.
func test_e_fight_mods() -> void:
	var fresh: Dictionary = SaveClean.new().fresh()
	var mods: Array = HeroBuild.fight_mods(HeroBuild.build(fresh, 0))
	var seen: Dictionary = {}
	for m: Variant in mods:
		var row: Array = m
		seen[row[0]] = row[2]
	eq(seen.get("max"), 100.0, "max")
	eq(seen.get("dash_cd"), HeroBuild.build(fresh, 0)["dashCd"], "dash_cd")
	ok(seen.has("start_level") and seen.has("ward_cd") and seen.has("dmg_mul"), "names the fight uses")


## What the fight does with the account's foe health (enemyHp) and starting arts (startWith): every foe and the
## master get the factor before the master's raise toward the heroes' damage, and the starting arts are held at once.
func test_g_fight_takes_enemy_hp_and_start_with() -> void:
	var plain: Fight = Fight.new(7, 0, 0, [], [], 0, 1)
	var wager: Fight = Fight.new(7, 0, 0, [["enemy_hp", "=", 1.25]], [], 0, 1, PackedStringArray(["bell"]))
	var a: Foe = plain.spawn("bandit", false, 0.0)
	var b: Foe = wager.spawn("bandit", false, 0.0)
	eq(a.hp, 13.0, "a bandit's health at the start")
	eq(b.hp, 17.0, "times enemyHp, rounded up as the JavaScript game does (13 x 1.25 = 16.25)")
	var ma: Foe = plain.spawn("master", false, 0.0)
	var mb: Foe = wager.spawn("master", false, 0.0)
	eq(mb.hp, ma.hp * 1.25, "the master's health times enemyHp")
	eq(wager.heroes[0].armory.weapons.get("bell", 0), 1, "the Jade Bell held from the start")
	eq(plain.heroes[0].armory.weapons.has("bell"), false, "no bell without startWith")
	# The ranks give no stats now: the fourth weapon slot and the signature art's head start are chart points.
	var high: Dictionary = SaveClean.new().fresh()
	high["fame"] = 2000000
	# Nothing an account can have gives a second weapon at the start (the owner, 24 December 2026).
	high["tree"] = AccountContent.shared().chart_nodes.keys()
	for i: int in AccountContent.shared().heroes.size():
		var all: PackedStringArray = HeroBuild.build(high, i)["startWith"]
		eq(all.size(), 0, "the whole chart gives hero %d no extra weapon" % i)
	high["tree"] = []
	var built: Dictionary = HeroBuild.build(high, 0)
	eq((built["startWith"] as PackedStringArray).size(), 0, "the highest rank alone gives no bell")
	eq(built["weaponSlots"], 3.0, "nor a weapon slot")
	eq(built["sigStart"], 1.0, "nor a signature head start")
	high["tree"] = ["rank_bell", "rank_sig"]
	built = HeroBuild.build(high, 0)
	eq((built["startWith"] as PackedStringArray).size(), 0, "Fourth Scabbard gives no weapon at the start")
	eq(built["weaponSlots"], 4.0, "but a fourth weapon slot")
	eq(built["armorPen"], 0.05, "and armor penetration")
	eq(built["sigStart"], 1.0, "Signature Drills no longer raises the starting rank")
	eq(built["sigDmg"], 8.0, "Signature Drills: 8% more damage with the starting weapon")
	eq(built["sigHaste"], 5.0, "and 5% more attack speed")
	# The starting rank comes from the stars (account.json rules.start): one more at 2 and at 4, at most 3.
	var hs: Array = high["heroes"]
	var h0: Dictionary = hs[0]
	for pair: Array in [[2.0, 2.0], [3.0, 2.0], [4.0, 3.0], [5.0, 3.0]]:
		var st_n: float = pair[0]
		var rank_n: float = pair[1]
		h0["stars"] = st_n
		eq(HeroBuild.build(high, 0)["sigStart"], rank_n, "at %d stars the starting weapon starts at rank %d" % [int(st_n), int(rank_n)])


## The test build's account (TestAccount.load_account): a save named on the command line is read and cleaned, the
## file left as it was; without one the account is fresh.
func test_f_test_build_account() -> void:
	var path: String = ProjectSettings.globalize_path(GEN + "in/now.json")
	var before: String = FileAccess.get_file_as_string(path)
	var acc: Dictionary = TestAccount.load_account(PackedStringArray(["--smoke", "--account=" + path]))
	eq(JsJson.write(acc), _text("want/now.json"), "the named save, cleaned")
	eq(FileAccess.get_file_as_string(path), before, "the save file is unchanged")
	eq(JsJson.write(TestAccount.load_account(PackedStringArray())), JsJson.write(SaveClean.new().fresh()), "no save: fresh")


## The rank table opens the Ascent one trial at a time and the vows a few at a time, each rank's words name what it
## opens, and the last rank lifts the vow limit to every vow at its highest degree.
func test_h_what_each_rank_opens() -> void:
	var c: AccountContent = AccountContent.shared()
	var last: int = -1
	for s: int in c.stages.size():
		var k: int = Ranks.ascent_rank(s)
		ok(k > last, "the Ascent of trial %d opens after the one before it" % s)
		last = k
		var words: String = str((c.realms[k] as Dictionary)["reward"])
		ok(words.contains(str((c.stages[s] as Dictionary)["name"])), "rank %d's words name the trial it opens: %s" % [k + 1, words])
	var order: Array = c.ranks["vow_order"]
	eq(order.size(), c.vow_defs.size(), "every vow is in the opening order once")
	var at: Dictionary = {}
	for id: Variant in order:
		var k: int = Vows.open_rank(str(id))
		ok(k >= 0, str(id) + " opens at some rank")
		var seen: int = at.get(k, 0)
		at[k] = seen + 1
		var name: String = str((c.vow_by_id[id] as Dictionary)["name"])
		var words: String = str((c.realms[k] as Dictionary)["reward"])
		ok(words.contains(name), "rank %d's words name the vow it opens (%s): %s" % [k + 1, name, words])
	for k: int in at:
		var n: int = at[k]
		ok(n >= 1 and n <= 3, "one to three vows open at rank %d" % (k + 1))
	var top: int = c.realms.size() - 1
	eq(Vows.full_total(), 78.0, "every vow at its highest degree is 78 points")
	eq(Ranks.reaches_at("vowCap", Vows.full_total()), top, "only the last rank lifts the vow limit")
	eq(Ranks.reaches_at("vowCap", 30.0), 16, "the cap reaches 30 at rank 17")
	ok(str((c.realms[top] as Dictionary)["reward"]).contains("No vow limit"), "and its words say so")
	var acc: Dictionary = SaveClean.new().fresh()
	acc["fame"] = AccountNum.f((c.realms[top] as Dictionary)["need"])
	ok(Vows.no_limit(acc), "an account at the last rank has no vow limit")
	var b: Array = Vows.bonus(Vows.full_total(), true)
	for x: Variant in b:
		ok(is_finite(AccountNum.f(x)) and AccountNum.f(x) >= 1.0 and AccountNum.f(x) < 5.0, "the reward factors at 78 points are finite and below 5")


## Shards drop at a fifth, and what a fifth leaves over is kept on the hero (shardPart) for the next drop: five drops of
## one shard give one whole shard, and a bad saved remainder counts as none.
func test_i_shard_cut_keeps_the_remainder() -> void:
	var h: Dictionary = {"shards": 0.0}
	var got: float = 0.0
	for k: int in 5:
		got += AccountActions.shard_give(h, 1.0)
	eq(got, 1.0, "five single shards give one")
	eq(AccountNum.f(h["shardPart"]), 0.0, "and leave nothing over")
	eq(AccountActions.shard_give(h, 13.0), 2.0, "thirteen give two")
	eq(AccountNum.f(h["shardPart"]), 3.0, "and keep three")
	eq(AccountActions.shard_give(h, 2.0), 1.0, "two more make the next one")
	var bad: Dictionary = {"shardPart": 99.0}
	eq(AccountActions.shard_give(bad, 1.0), 1.0, "a remainder above four counts as four")
	var text: Dictionary = {"shardPart": "x"}
	eq(AccountActions.shard_give(text, 4.0), 0.0, "and one that is not a number as none")


## A hero at five stars has no use for shards (the owner, 23 December 2026): its shards become two pills each, when
## it reaches the fifth star, when shards are given to it, and when an old save is converted (save step 6->7).
func test_j_five_star_shards_become_pills() -> void:
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(5), "2026-12-23", 1797529479998.0)
	var acc: Dictionary = SaveClean.new().fresh()
	acc["jade"] = 5000.0
	acc["pills"] = 0.0
	var h0: Dictionary = (acc["heroes"] as Array)[0]
	h0["stars"] = 4.0
	h0["shards"] = 100.0
	var r: AccountActions.Result = AccountActions.ascend(acc, ctx, 0)
	ok(r.ok, "hero 0 reaches five stars")
	var h: Dictionary = (r.account["heroes"] as Array)[0]
	eq(AccountNum.f(h["stars"]), 5.0, "at five stars")
	eq(AccountNum.f(h["shards"]), 0.0, "the 20 shards left over are gone")
	eq(AccountNum.f(r.account["pills"]), 40.0, "and paid as 40 pills")
	eq(str(LobbyText.hero_action(r.account, 0)["note"]), "Shards for this hero become 2 Bone-Tempering Pills each", "the hero page says so")
	var given: Dictionary = r.account.duplicate(true)
	Ranks.give_shards(given, 10.0, 0)
	eq(AccountNum.f(((given["heroes"] as Array)[0] as Dictionary)["shards"]), 0.0, "a rank's shards to a five-star hero are not kept")
	eq(AccountNum.f(given["pills"]), 60.0, "but paid as 20 pills")
	var low: Dictionary = {"stars": 4.0, "shards": 7.0}
	eq(AccountActions.spill_hero(low), 0.0, "a hero below five stars keeps its shards")
	eq(AccountNum.f(low["shards"]), 7.0, "all of them")
	var old: Dictionary = SaveClean.new().fresh()
	old["v"] = 6.0
	old["pills"] = 0.0
	var hs: Array = old["heroes"]
	(hs[0] as Dictionary)["stars"] = 5.0
	(hs[0] as Dictionary)["shards"] = 50.0
	(hs[1] as Dictionary)["stars"] = 2.0
	(hs[1] as Dictionary)["shards"] = 50.0
	var up: Dictionary = SaveClean.new().read(JsJson.write(old)).account
	eq(AccountNum.f(((up["heroes"] as Array)[0] as Dictionary)["shards"]), 0.0, "the converted tenth of a five-star hero is not kept")
	eq(AccountNum.f(((up["heroes"] as Array)[1] as Dictionary)["shards"]), 5.0, "another hero keeps its tenth")
	eq(AccountNum.f(up["pills"]), 20.0 + 20.0 + 10.0, "two fifths of each, and two pills for each of the five-star hero's 5")
	var paid: Dictionary = up["shardRefund"]
	eq(AccountNum.f(paid["shards"]), 5.0, "the notice counts only the shards kept")
	eq(AccountNum.f(paid["pills"]), 50.0, "and every pill paid")
