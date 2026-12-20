class_name Ranks
extends RefCounted
## The Renown ranks' rules (ranks.js): the perks a rank holds (rankPerk, read by the Vows and the Ascent), the run
## perks applied when a fight starts ('prestart' and 'start'), the one-time gifts and the Echoes past 1,000,000
## Renown (rankSettle). The table is data/account/account.json "ranks", written from ranks.js. Gifts that roll an
## item draw from the stream they are given. The notes say what was paid as data; the view words them.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _k(key: String) -> float:
	return AccountContent.num(_c().ranks, key)


## ranks.js rankPerk(key): the defaults, overwritten by the perks of every rank up to the account's.
static func perk(acc: Dictionary, key: String) -> Variant:
	var out: Dictionary = (_c().ranks["defaults"] as Dictionary).duplicate()
	var top: int = AccountProgress.rank_index(acc)
	for k: int in range(0, top + 1):
		var row: Dictionary = _c().rank_by_k.get(k, {})
		var p: Variant = row.get("perk", null)
		if p is Dictionary:
			out.merge(p as Dictionary, true)
	return out.get(key, null)


## The run tunes a fight starts with (game.js runTune: every key 1).
static func fresh_tune() -> Dictionary:
	return {"foeHp": 1.0, "foeSpeed": 1.0, "foeDmg": 1.0, "bossHp": 1.0, "bossDmg": 1.0, "spawn": 1.0, "elites": 1.0,
		"storm": 1.0, "heroDmg": 1.0, "heroSpeed": 1.0, "heal": 1.0, "qi": 1.0, "loot": 1.0, "jade": 1.0, "fame": 1.0,
		"heroXp": 1.0}


## ranks.js 'prestart' and 'start': for every rank up to the account's, in order, its stat changes on the built
## hero p (HeroBuild.apply, source "rank:<number>") and its run-wide tunes multiplied into tune. Returns whether
## the hero starts with a ward ('start': from rank 15 on, even without a ward's recharge time).
static func apply_run_perks(acc: Dictionary, p: Dictionary, tune: Dictionary) -> bool:
	var top: int = AccountProgress.rank_index(acc)
	for k: int in range(0, top + 1):
		var row: Dictionary = _c().rank_by_k.get(k, {})
		var mods: Variant = row.get("mods", null)
		if mods is Array:
			HeroBuild.apply(p, mods as Array, "rank:%d" % (k + 1))
		var t: Variant = row.get("tune", null)
		if t is Dictionary:
			var td: Dictionary = t
			for key: Variant in td:
				tune[key] = AccountNum.f(tune.get(key, 1.0)) * AccountNum.f(td[key])
	return float(top) >= _k("ward_at")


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
