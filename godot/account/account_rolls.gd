class_name AccountRolls
extends RefCounted
## The account's random rolls (the port's item rolls of data/account/gear.json, meta.js nextPage, randomShardHero,
## data.js pick), each drawing from the stream it is given (ctx.rng: the bank's or the lobby's), the same draws in
## the same order as the JavaScript twin (tests/godot/ref/account_ref.cjs portGear). make_item writes the account's
## nextId, as the JavaScript game does. No pow and no logarithm: rarities roll on a row of percentages and substats
## take the lowest or highest of a few draws.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _r(key: String) -> float:
	return AccountContent.num(_c().rolls, key)


## data.js pick: list[floor(random * length)] (one draw).
static func pick_index(rng: RngStream, n: int) -> int:
	return int(floorf(rng.next() * float(n)))


## The rarity of an item rolled at merit level level (1 up; one draw): the level's row of odds (gear.json merit.odds,
## percent, Common to Prismatic) walked in order, the draw times 100 against the running sum.
static func roll_rarity(rng: RngStream, level: float) -> float:
	var odds: Array = (_c().gear2["merit"] as Dictionary)["odds"]
	var row: Array = odds[clampi(int(level) - 1, 0, odds.size() - 1)]
	var r: float = rng.next() * 100.0
	var sum: float = 0.0
	var top: int = 0
	for i: int in row.size():
		var p: float = AccountNum.f(row[i])
		if p > 0.0:
			top = i
		sum += p
		if r < sum:
			return float(i)
	return float(top)


## Where a substat lands in its range (0 to 1) at rarity rarity: gear.json rarities' skew (-n: the lowest of n draws,
## 1: one draw, n: the highest of n draws, 0: always 1, no draw).
static func sub_roll(rng: RngStream, rarity: float) -> float:
	var rar: Dictionary = _c().rarities[int(rarity)]
	var skew: int = int(AccountContent.num(rar, "skew"))
	if skew == 0:
		return 1.0
	var x: float = rng.next()
	for i: int in absi(skew) - 1:
		var y: float = rng.next()
		x = JsNum.math_max(x, y) if skew > 0 else JsNum.math_min(x, y)
	return x


## A new item of tier tier_in at merit level level, at least rarity rarity_min, with the account's next id (acc.nextId
## goes up by one; the owner, 21 December 2026, data/account/gear.json). Draws, in order: the slot; the rarity; how
## many substats (when the rarity allows more than one count); for each substat its stat (from the slot's pool:
## every stat with a range but the slot's main stat, armor penetration on the charm only) and where it lands in its
## range (sub_roll), kept to two decimals; the base name; for a Legendary or better its unique.
static func make_item(acc: Dictionary, rng: RngStream, tier_in: float, level: float = 1.0, rarity_min: float = 0.0) -> Dictionary:
	var c: AccountContent = _c()
	var g: Dictionary = c.gear2
	var slot: Dictionary = c.slots[pick_index(rng, c.slots.size())]
	var t: float = JsNum.math_floor(tier_in)
	var tier: float = JsNum.math_min(AccountContent.num(g, "tier_max"), JsNum.math_max(1.0, t if AccountNum.truthy(t) else 1.0))
	var rarity: float = JsNum.math_min(float(c.rarities.size() - 1), JsNum.math_max(rarity_min, roll_rarity(rng, level)))
	var rar: Dictionary = c.rarities[int(rarity)]
	var span: Array = rar["subs"]
	var lo: float = AccountNum.f(span[0])
	var hi: float = AccountNum.f(span[1])
	var want: float = lo
	if hi > lo:
		want = lo + floorf(rng.next() * (hi - lo + 1.0))
	var main: String = slot["main"]
	var ranges: Dictionary = g["subs"]
	var pool: Array = []
	for k: Variant in ranges:
		if str(k) != main and AccountGear.rolls_on(c.stats[k] as Dictionary, str(slot["id"])):
			pool.append(k)
	var subs: Array = []
	while float(subs.size()) < want and not pool.is_empty():
		var k: Variant = pool.pop_at(int(floorf(rng.next() * float(pool.size()))))
		var rg: Array = ranges[k]
		var a: float = AccountNum.f(rg[0])
		var b: float = AccountNum.f(rg[1])
		subs.append([k, AccountNum.fixed2(a + (b - a) * sub_roll(rng, rarity))])
	var id: float = AccountNum.f(acc.get("nextId", null))
	acc["nextId"] = id + 1.0
	var bases: Array = slot["bases"]
	var item: Dictionary = {"id": id, "slot": slot["id"], "rarity": rarity, "tier": tier, "plus": 0.0, "spent": 0.0,
		"affixes": [], "subs": subs, "name": bases[pick_index(rng, bases.size())]}
	if rarity >= AccountContent.num(g, "unique_from"):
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


## The stones an item breaks into, by its rarity (gear.json rarities' salvage). Upgrades belong to the slots, and
## what items had spent upgrading was refunded (SaveClean.old_gear).
static func salvage_value(it: Dictionary) -> float:
	var rs: Array = _c().rarities
	var rar: Dictionary = rs[clampi(int(AccountNum.f(it.get("rarity", null))), 0, rs.size() - 1)]
	return AccountContent.num(rar, "salvage")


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
