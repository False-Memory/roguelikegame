class_name Ranks
extends RefCounted
## The Renown ranks' rules (ranks.js): the unlocks a rank holds (rankPerk, read by the Vows and the Ascent), the
## run perks applied when a fight starts ('prestart' and 'start'), the one-time gifts and the Echoes past 1,000,000
## Renown (rankSettle). The table is data/account/account.json "ranks", written from ranks.js as the port changes it
## (tests/godot/ref/account_ref.cjs): the ranks give unlocks and gifts only, and the stat bonuses they gave are
## points of the Meridian Chart, whose stats this file reads where the ranks' bonuses were read ("ranks" "chart").
## The Ascent opens one trial at a time (ascentMaps) and the vows a few at a time along "ranks" "vow_order"
## (vowOpen); the last rank lifts the vow cap to every vow at its highest degree. A save older than this table keeps
## what the old one gave at the rank it had then (the save's legacyRank, "ranks" "legacy"). Gifts that roll an item
## draw from the stream they are given. The notes say what was paid as data; the view words them.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _k(key: String) -> float:
	return AccountContent.num(_c().ranks, key)


static func _chart() -> Dictionary:
	return _c().ranks["chart"]


## ranks.js rankPerk(key): the defaults, overwritten by the perks of every rank up to the account's. A perk the
## chart gives (restHeal, fallKeep, ascLife) adds the chart's stat: a number by stat / 100, true or false by stat > 0
## (not when chart is false: a run under Sealed Meridians).
## Then the old table's perks up to the account's legacyRank (account.json ranks.legacy: an account upgraded from the
## JavaScript game keeps the Ascent and vows it had): true wins, and a number takes the higher.
static func perk(acc: Dictionary, key: String, chart: bool = true) -> Variant:
	var defaults: Dictionary = _c().ranks["defaults"]
	var out: Dictionary = defaults.duplicate()
	var top: int = AccountProgress.rank_index(acc)
	for k: int in range(0, top + 1):
		var row: Dictionary = _c().rank_by_k.get(k, {})
		var p: Variant = row.get("perk", null)
		if p is Dictionary:
			out.merge(p as Dictionary, true)
	var v: Variant = out.get(key, null)
	if chart and (_chart()["perks"] as Array).has(key):
		var t: float = AccountNum.or0(MeridianChart.totals(acc).get(key, null))
		if defaults.get(key, null) is bool:
			v = AccountNum.truthy(v) or t > 0.0
		else:
			v = AccountNum.f(v) + t / AccountContent.num(_c().build, "pct")
	var lr: float = legacy_rank(acc)
	for r: Variant in _c().ranks.get("legacy", []):
		var row: Dictionary = r
		var lp: Dictionary = row["perk"]
		if AccountContent.num(row, "k") <= lr and lp.has(key):
			var o: Variant = lp[key]
			if o is bool:
				v = AccountNum.truthy(v) or (o as bool)
			else:
				v = JsNum.math_max(AccountNum.f(v), AccountNum.f(o))
	return v


## The rank (index) an account upgraded from the JavaScript game had then (save step 1->2: legacyRank), or -1.
static func legacy_rank(acc: Dictionary) -> float:
	var v: Variant = acc.get("legacyRank", null)
	return JsNum.math_floor(AccountNum.f(v)) if AccountNum.is_num(v) else -1.0


## What the old table gave at the account's legacyRank that the new one does not give yet at its rank: {maps: the
## Ascent on every stage, vows: the ids open by the old sets only, cap: the old vow limit when it is higher}.
static func legacy_keeps(acc: Dictionary) -> Dictionary:
	var out: Dictionary = {"maps": false, "vows": PackedStringArray(), "cap": 0.0}
	var lr: float = legacy_rank(acc)
	if lr < 0.0:
		return out
	var defaults: Dictionary = _c().ranks["defaults"]
	var now: Dictionary = defaults.duplicate()
	var old: Dictionary = defaults.duplicate()
	for k: int in range(0, AccountProgress.rank_index(acc) + 1):
		var p: Variant = (_c().rank_by_k.get(k, {}) as Dictionary).get("perk", null)
		if p is Dictionary:
			now.merge(p as Dictionary, true)
	for r: Variant in _c().ranks.get("legacy", []):
		if AccountContent.num(r as Dictionary, "k") <= lr:
			old.merge((r as Dictionary)["perk"] as Dictionary, true)
	out["maps"] = AccountNum.f(old["ascentMaps"]) > AccountNum.f(now["ascentMaps"])
	var order: Array = _c().ranks["vow_order"]
	var kept: PackedStringArray = PackedStringArray()
	for v: Variant in _c().vow_defs:
		var def: Dictionary = v
		if AccountNum.f(def["set"]) <= AccountNum.f(old["vowSets"]) \
				and not (float(order.find(def["id"])) < AccountNum.f(now["vowOpen"])):
			kept.append(str(def["id"]))
	out["vows"] = kept
	if AccountNum.f(old["vowCap"]) > AccountNum.f(now["vowCap"]):
		out["cap"] = AccountNum.f(old["vowCap"])
	return out


## The first rank index whose unlocks set key to a true value (the Ascent: "ascent"), or -1 when none does.
static func opens_at(key: String) -> int:
	for k: int in _c().realms.size():
		var p: Variant = (_c().rank_by_k.get(k, {}) as Dictionary).get("perk", null)
		if p is Dictionary and AccountNum.truthy((p as Dictionary).get(key, null)):
			return k
	return -1


## The first rank index whose perk key reaches at least n (the Ascent of stage s: "ascentMaps", s + 1; vow number i
## in ranks.vow_order: "vowOpen", i + 1), or -1 when none does.
static func reaches_at(key: String, n: float) -> int:
	for k: int in _c().realms.size():
		var p: Variant = (_c().rank_by_k.get(k, {}) as Dictionary).get("perk", null)
		if p is Dictionary and AccountNum.is_num((p as Dictionary).get(key, null)) \
				and AccountNum.f((p as Dictionary)[key]) >= n:
			return k
	return -1


## The Ascent is open in stage s (ascent.js ascOpen as the port has it): the first ascentMaps stages.
static func ascent_open(acc: Dictionary, s: int) -> bool:
	return float(s) < AccountNum.or0(perk(acc, "ascentMaps"))


## The rank index that opens the Ascent of stage s, or -1.
static func ascent_rank(s: int) -> int:
	return reaches_at("ascentMaps", float(s + 1))


## The run tunes a fight starts with (game.js runTune: every key 1).
static func fresh_tune() -> Dictionary:
	return {"foeHp": 1.0, "foeSpeed": 1.0, "foeDmg": 1.0, "bossHp": 1.0, "bossDmg": 1.0, "spawn": 1.0, "elites": 1.0,
		"storm": 1.0, "heroDmg": 1.0, "heroSpeed": 1.0, "heal": 1.0, "qi": 1.0, "loot": 1.0, "jade": 1.0, "fame": 1.0,
		"heroXp": 1.0}


## The ranks' 'prestart' and 'start' as the port has them (account_ref.cjs __portPrestart, __portStart): the
## chart's run stats raise the run-wide tunes (tune *= 1 + stat / 100, "ranks" "chart" "tunes"). Returns whether the
## hero starts with a ward (the chart's Standing Ward, even without a ward's recharge time).
static func apply_run_perks(acc: Dictionary, tune: Dictionary) -> bool:
	var tree: Dictionary = MeridianChart.totals(acc)
	var pct: float = AccountContent.num(_c().build, "pct")
	var tunes: Dictionary = _chart()["tunes"]
	for stat: Variant in tunes:
		var v: float = AccountNum.or0(tree.get(stat, null))
		if v != 0.0:
			var key: String = tunes[stat]
			tune[key] = AccountNum.f(tune.get(key, 1.0)) * (1.0 + v / pct)
	return HeroBuild.chart_whole(tree, str(_chart()["ward"])) > 0.0


## ranks.js rankEchoes: one Echo for every 100,000 Renown past 1,000,000.
static func echoes(acc: Dictionary) -> float:
	var fame: float = AccountNum.f(acc.get("fame", null))
	var at: float = _k("echo_at")
	return JsNum.math_floor((fame - at) / _k("echo_step")) if fame >= at else 0.0


## ranks.js rankGiveShards(n, only): n shards to every unlocked hero (only < 0), or to hero `only` if unlocked.
## Returns how many heroes got them.
static func give_shards(acc: Dictionary, n: float, only: int = -1) -> int:
	var who: int = 0
	var hs: Array = acc["heroes"]
	for i: int in _c().heroes.size():
		if (only < 0 or only == i) and i < hs.size() and hs[i] is Dictionary and AccountProgress.is_unlocked(acc, i):
			var h: Dictionary = hs[i]
			h["shards"] = AccountNum.f(h["shards"]) + n
			who += 1
	return who


## ranks.js rankGiveItem(min): an item of the best tier of the stages open (1 + 2 x stage + Tribulation reached),
## at least rarity min, into the bag (or salvaged when it is full).
static func give_item(acc: Dictionary, rng: RngStream, rarity_min: float) -> Dictionary:
	var best: float = 1.0
	var peril: Array = acc["peril"]
	# The six original stages (a rank's gift does not follow the endless stages past them).
	for k: int in _c().stages.size():
		if AccountProgress.stage_unlocked(acc, k):
			best = JsNum.math_max(best, 1.0 + 2.0 * float(k) + AccountNum.or0(AccountNum.item(peril, k)))
	var it: Dictionary = AccountRolls.make_item(acc, rng, best, 0.0, rarity_min)
	var kept: bool = AccountRolls.store_item(acc, it)
	return {"type": "item", "item": it.duplicate(true), "kept": kept}


## ranks.js rankSettle(hero): pays every rank gift and Echo the account is owed, once, and returns the notes:
## {rank, name, reward, gifts: [{type: jade|stones|shards|item, n, ...}]} per rank, then {echo, from, jade, stones,
## shards, hero} when Echoes were paid. hero: who gets the Echoes' shards.
static func settle(acc: Dictionary, hero: int, rng: RngStream) -> Array:
	var a: Dictionary = acc["renown"]
	var top: float = float(AccountProgress.rank_index(acc))
	var notes: Array = []
	var cap: float = JsNum.math_max(_k("first_paid"), top)
	if AccountNum.f(a["paid"]) > cap:
		a["paid"] = cap
	while AccountNum.f(a["paid"]) < top:
		var k: float = AccountNum.f(a["paid"]) + 1.0
		a["paid"] = k
		var realm: Dictionary = _c().realms[int(k)]
		var row: Dictionary = _c().rank_by_k.get(int(k), {})
		var gifts: Array = []
		for g: Variant in row.get("gifts", []):
			var gd: Dictionary = g
			var n: float = AccountContent.num(gd, "n")
			match str(gd["type"]):
				"jade":
					acc["jade"] = AccountNum.f(acc["jade"]) + n
					gifts.append({"type": "jade", "n": n})
				"stones":
					acc["stones"] = AccountNum.f(acc["stones"]) + n
					gifts.append({"type": "stones", "n": n})
				"shards":
					gifts.append({"type": "shards", "n": n, "heroes": give_shards(acc, n)})
				"item":
					var got: Dictionary = give_item(acc, rng, n)
					got["n"] = n
					gifts.append(got)
		notes.append({"rank": k, "name": realm["name"], "reward": realm["reward"], "gifts": gifts})
	var e: float = echoes(acc)
	if AccountNum.f(a["echo"]) > e:
		a["echo"] = e
	if AccountNum.f(a["echo"]) < e:
		var n: float = e - AccountNum.f(a["echo"])
		var from: float = AccountNum.f(a["echo"]) + 1.0
		a["echo"] = e
		var pay: Dictionary = _c().ranks["echo_pay"]
		acc["jade"] = AccountNum.f(acc["jade"]) + AccountContent.num(pay, "jade") * n
		acc["stones"] = AccountNum.f(acc["stones"]) + AccountContent.num(pay, "stones") * n
		var who: int = maxi(0, mini(_c().heroes.size() - 1, hero))
		var shards: float = AccountContent.num(pay, "shards") * n
		give_shards(acc, shards, who)
		notes.append({"echo": e, "from": from, "jade": AccountContent.num(pay, "jade") * n,
			"stones": AccountContent.num(pay, "stones") * n, "shards": shards, "hero": who})
	return notes
