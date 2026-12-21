class_name AccountGear
extends RefCounted
## Gear without randomness (meta.js tierMul, metaPlusMain, metaPlusAffix, itemStats, itemById, equippedItems,
## gearTotals). Rolling items (makeItem, rollRarity) waits for the slice with the random users.
## The tier multiplier 1 + 0.2 ln(tier) is a table written from V8 (data/account/account.json, tiers 1 to 999), so
## no logarithm of the engine's own is used.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _g(key: String) -> float:
	return AccountContent.num(_c().gear, key)


## meta.js tierMul(t) for a whole tier (below 1 counts as 1). NaN past the table.
static func tier_mul(t: float) -> float:
	var tm: PackedFloat64Array = _c().tier_mul
	var i: int = int(JsNum.math_max(1.0, t)) - 1
	if float(i + 1) != JsNum.math_max(1.0, t) or i >= tm.size():
		push_error("AccountGear: no tier multiplier for tier %s" % JsNum.num_text(t))
		return NAN
	return tm[i]


## 1 + a min(knee, plus) + b max(0, plus - knee), as metaPlusMain and metaPlusAffix.
static func _plus(ab: Array, plus: float) -> float:
	var knee: float = _g("plus_knee")
	return 1.0 + AccountNum.f(ab[0]) * JsNum.math_min(knee, plus) + AccountNum.f(ab[1]) * JsNum.math_max(0.0, plus - knee)


static func plus_main(plus: float) -> float:
	var ab: Array = _c().gear["plus_main"]
	return _plus(ab, plus)


static func plus_affix(plus: float) -> float:
	var ab: Array = _c().gear["plus_affix"]
	return _plus(ab, plus)


## Whether a gear stat may be on an item of slot slot_id: a stat with a "slots" list (armor penetration: the charm,
## the one attack-stat slot) only on those, every other stat on any (account.json stats).
static func rolls_on(stat: Dictionary, slot_id: String) -> bool:
	if not stat.has("slots"):
		return true
	var on: Array = stat["slots"]
	return on.has(slot_id)


## meta.js itemStats: the item's stat values, main stat first, then its affixes in order. A stat with a "cap" stops
## there (armor penetration: 25% an item).
static func item_stats(it: Dictionary) -> Dictionary:
	var c: AccountContent = _c()
	var out: Dictionary = {}
	var rar: Dictionary = c.rarities[int(AccountNum.f(it["rarity"]))]
	var m: float = AccountContent.num(rar, "mul") * tier_mul(AccountNum.f(it["tier"]))
	var slot: Dictionary = c.slot_by_id[it["slot"]]
	var main: String = slot["main"]
	var plus: float = AccountNum.f(it["plus"])
	var main_stat: Dictionary = c.stats[main]
	out[main] = AccountContent.num(main_stat, "roll") * _g("main_mul") * m * plus_main(plus)
	var affixes: Array = it["affixes"]
	for e: Variant in affixes:
		var a: Array = e
		var k: String = AccountNum.prop_key(a[0])
		var stat: Dictionary = c.stats[k]
		var add: float = AccountContent.num(stat, "roll") * m * AccountNum.f(a[1]) * plus_affix(plus)
		out[k] = AccountNum.or0(out.get(k, null)) + add
	for k: Variant in out:
		var cs: Dictionary = c.stats[k]
		if cs.has("cap"):
			out[k] = JsNum.math_min(AccountContent.num(cs, "cap"), AccountNum.f(out[k]))
	return out


## meta.js itemById: the bag's first item with this id, or an empty Dictionary.
static func item_by_id(acc: Dictionary, id: Variant) -> Dictionary:
	var bag: Array = acc.get("bag", [])
	for e: Variant in bag:
		var it: Dictionary = e
		if AccountNum.same(it.get("id", null), id):
			return it
	return {}


## meta.js equippedItems: the worn items in slot order.
static func equipped(acc: Dictionary) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var equip: Dictionary = AccountNum.meta_obj(acc.get("equip", null))
	for s: String in _c().slot_ids:
		var it: Dictionary = item_by_id(acc, equip.get(s, null))
		if not it.is_empty():
			out.append(it)
	return out


## meta.js gearTotals: {t: summed stats of the worn gear, u: the worn legendaries' ids in slot order}.
static func totals(acc: Dictionary) -> Dictionary:
	var t: Dictionary = {}
	var u: PackedStringArray = PackedStringArray()
	for it: Dictionary in equipped(acc):
		var st: Dictionary = item_stats(it)
		for k: Variant in st:
			t[k] = AccountNum.or0(t.get(k, null)) + AccountNum.f(st[k])
		var un: Variant = it.get("unique", null)
		if AccountNum.truthy(un) and not u.has(str(un)):
			u.append(str(un))
	return {"t": t, "u": u}
