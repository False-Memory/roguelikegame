class_name AccountRolls
extends RefCounted
## The account's random rolls (meta.js rollRarity, makeItem, nextPage, randomShardHero, data.js pick), each drawing
## from the stream it is given (ctx.rng: the bank's or the lobby's), the same draws in the same order as the
## JavaScript game, so the same values give the same items and the same number of draws (rarity 0: 3 draws, 1: 5,
## 2: 7, 3: 9, 4: 10). makeItem writes the account's nextId, as the JavaScript game does.
##
## One known shift (docs/port/godot-by-feature.md): rollRarity compares the draw r with threshold^(1 + luck), made as
## exp((1 + luck) ln threshold) with V8's logarithms from the data file and DetMathV8.exp_v8, instead of raising r to
## 1 / (1 + luck) with Math.pow (whose last bit differs between machines, godot/status/H1.md). The two decide alike
## except for a draw within about one part in 10^15 of a threshold. With no luck the draw is compared as it is.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _r(key: String) -> float:
	return AccountContent.num(_c().rolls, key)


## data.js pick: list[floor(random * length)] (one draw).
static func pick_index(rng: RngStream, n: int) -> int:
	return int(floorf(rng.next() * float(n)))


## meta.js rollRarity(luck, min): rarity 0 to 4 (one draw).
static func roll_rarity(rng: RngStream, luck: float, rarity_min: float = 0.0) -> float:
	var r: float = rng.next()
	var l: float = JsNum.math_max(0.0, luck if AccountNum.truthy(luck) else 0.0)
	var ts: Array = _c().rolls["thresholds"]
	var lns: Array = _c().rolls["ln_thresholds"]
	var of: Array = _c().rolls["rarity_of"]
	var rarity: float = 0.0
	for i: int in ts.size():
		var bar: float = AccountNum.f(ts[i])
		if l != 0.0:
			bar = DetMathV8.exp_v8((1.0 + l) * AccountNum.f(lns[i]))
		if r > bar:
			rarity = AccountNum.f(of[i])
			break
	return JsNum.math_min(_r("rarity_max"), JsNum.math_max(rarity_min, rarity))


## meta.js makeItem(tier, luck, min): a new item with the account's next id (acc.nextId goes up by one). The slot,
## the rarity, each affix (which stat, then its factor to two decimals), the base name, and for a legendary its
## unique, in that order of draws.
static func make_item(acc: Dictionary, rng: RngStream, tier_in: float, luck: float = 0.0, rarity_min: float = 0.0) -> Dictionary:
	var c: AccountContent = _c()
	var slot: Dictionary = c.slots[pick_index(rng, c.slots.size())]
	var t: float = JsNum.math_floor(tier_in)
	var tier: float = JsNum.math_max(1.0, t if AccountNum.truthy(t) else 1.0)
	var rarity: float = roll_rarity(rng, luck + tier * _r("luck_per_tier"), rarity_min)
	var main: String = slot["main"]
	var pool: Array = []
	for k: Variant in c.stats:
		var st: Dictionary = c.stats[k]
		if AccountNum.truthy(st.get("roll", null)) and str(k) != main and AccountGear.rolls_on(st, str(slot["id"])):
			pool.append(k)
	var counts: Array = c.rolls["affix_counts"]
	var want: int = int(AccountNum.f(counts[int(rarity)]))
	var affixes: Array = []
	while affixes.size() < want:
		var k: Variant = pool.pop_at(int(floorf(rng.next() * float(pool.size()))))
		affixes.append([k, AccountNum.fixed2(_r("factor_base") + rng.next() * _r("factor_span"))])
	var id: float = AccountNum.f(acc.get("nextId", null))
	acc["nextId"] = id + 1.0
	var bases: Array = slot["bases"]
	var item: Dictionary = {"id": id, "slot": slot["id"], "rarity": rarity, "tier": tier, "plus": 0.0, "spent": 0.0,
		"affixes": affixes, "name": bases[pick_index(rng, bases.size())]}
	if rarity == _r("legend"):
		var us: Array = c.uniques[slot["id"]]
		var u: Dictionary = us[pick_index(rng, us.size())]
		item["unique"] = u["id"]
		item["name"] = u["name"]
	return item


## meta.js nextPage(pending): the manual the next found page belongs to (one draw), or "" when every manual is
## complete (no draw). Manuals already started come first.
static func next_page(acc: Dictionary, rng: RngStream, pending: Dictionary = {}) -> String:
	var c: AccountContent = _c()
	var pages: Dictionary = AccountNum.meta_obj(acc.get("pages", null))
	var open: PackedStringArray = PackedStringArray()
	var started: PackedStringArray = PackedStringArray()
	for id: String in c.manual_ids:
		var have: float = AccountNum.or0(pages.get(id, null)) + AccountNum.or0(pending.get(id, null))
		if have < c.pages_per_manual:
			open.append(id)
			if have > 0.0:
				started.append(id)
	if open.is_empty():
		return ""
	var from: PackedStringArray = started if not started.is_empty() else open
	return from[pick_index(rng, from.size())]


## meta.js randomShardHero: the hero who gets a shard. Half the time the first hero still to recruit (from the
## fourth on), else any hero (one or two draws).
static func random_shard_hero(acc: Dictionary, rng: RngStream) -> int:
	var n: int = _c().heroes.size()
	var first: int = -1
	for i: int in n:
		if float(i) >= _r("shard_locked_from") and not AccountProgress.is_unlocked(acc, i):
			first = i
			break
	if first >= 0 and rng.next() < _r("shard_locked_odds"):
		return first
	return int(floorf(rng.next() * float(n)))


## meta.js salvageValue without its half of the stones spent enhancing the item: the stones an item breaks into, by
## its rarity. Upgrades belong to the slots now, and what items had spent was refunded (SaveClean.old_gear).
static func salvage_value(it: Dictionary) -> float:
	var vals: Array = _c().actions["salvage"]
	return AccountNum.f(vals[int(AccountNum.f(it.get("rarity", null)))])


## meta.js storeItem: puts a new item in the bag marked fresh (true), or salvages it into stones when the bag is
## full (false).
static func store_item(acc: Dictionary, it: Dictionary) -> bool:
	var bag: Array = acc["bag"]
	if float(bag.size()) >= _c().bag_cap:
		acc["stones"] = AccountNum.f(acc["stones"]) + salvage_value(it)
		return false
	it["fresh"] = true
	bag.append(it)
	return true
