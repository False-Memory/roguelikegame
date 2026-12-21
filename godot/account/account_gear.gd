class_name AccountGear
extends RefCounted
## Gear without randomness (meta.js tierMul, metaPlusMain, metaPlusAffix, itemStats, itemById, equippedItems,
## gearTotals). Rolling items is AccountRolls.
## Upgrades belong to the equipment slot, not to the item (the owner, 21 December 2026): the account's optional field
## slotPlus ({slot id: level 0 to plus_max}) holds each slot's level, and whatever item sits in a slot counts at that
## level, so a better item put in swaps in with the levels. An item's own "plus" and "spent" stay in the save but
## nothing reads them (SaveClean.old_gear moved them to the slots and refunded the rest).
## tests/godot/ref/account_ref.cjs portSlots is the JavaScript twin.

## The account's field of slot levels.
const SLOTS_KEY: String = "slotPlus"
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


## The highest level a slot reaches.
static func plus_max() -> float:
	return AccountContent.num(_c().clean, "plus_max")


## Slot slot_id's level on account acc: a whole number 0 to plus_max (0 without the field or the slot).
static func slot_level(acc: Dictionary, slot_id: String) -> float:
	var v: Variant = acc.get(SLOTS_KEY, null)
	if not (v is Dictionary):
		return 0.0
	return AccountNum.meta_int((v as Dictionary).get(slot_id, null), 0.0, 0.0, plus_max())


## A clean slotPlus from any value: every slot in slot order, each a whole number 0 to plus_max; other keys dropped.
static func slot_clean(raw: Variant) -> Dictionary:
	var o: Dictionary = AccountNum.meta_obj(raw)
	var out: Dictionary = {}
	for s: String in _c().slot_ids:
		out[s] = AccountNum.meta_int(o.get(s, null), 0.0, 0.0, plus_max())
	return out


## The price of slot level L to L + 1: {stones, jade}, the same for every slot and every item worn there.
static func slot_cost(level: float) -> Dictionary:
	var a: Dictionary = _c().actions
	return {"stones": AccountContent.num(a, "slot_stones") * (level + 1.0),
		"jade": AccountContent.num(a, "slot_jade") * (level + 1.0)}


## What enhancing item it from +0 to its own plus cost when upgrades were the item's (meta.js enhanceCost, summed):
## {stones, jade}. SaveClean.old_gear refunds it.
static func item_spent(it: Dictionary) -> Dictionary:
	var a: Dictionary = _c().actions
	var rarity1: float = AccountNum.f(it.get("rarity", null)) + 1.0
	var t: float = JsNum.math_floor(AccountNum.f(it.get("tier", null)))
	var tier: float = JsNum.math_max(1.0, t if AccountNum.truthy(t) else 1.0)
	var stones: float = 0.0
	var jade: float = 0.0
	var p: float = 0.0
	while p < AccountNum.f(it.get("plus", null)):
		stones += AccountContent.num(a, "enhance_stones") * (p + 1.0) * rarity1
		jade += AccountContent.num(a, "enhance_jade") * (p + 1.0) * tier
		p += 1.0
	return {"stones": stones, "jade": jade}


## Item it's stats in its slot on account acc: at the slot's level (meta.js itemStats as the port has it).
static func stats_in_slot(acc: Dictionary, it: Dictionary) -> Dictionary:
	return item_stats(it, slot_level(acc, str(it.get("slot", ""))))


## meta.js itemStats at upgrade level plus (0: the item's base stats): the item's stat values, main stat first, then
## its affixes in order. A stat with a "cap" stops there (armor penetration: 25% an item).
static func item_stats(it: Dictionary, plus: float) -> Dictionary:
	var c: AccountContent = _c()
	var out: Dictionary = {}
	var rar: Dictionary = c.rarities[int(AccountNum.f(it["rarity"]))]
	var m: float = AccountContent.num(rar, "mul") * tier_mul(AccountNum.f(it["tier"]))
	var slot: Dictionary = c.slot_by_id[it["slot"]]
	var main: String = slot["main"]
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


## meta.js gearTotals: {t: summed stats of the worn gear, each at its slot's level, u: the worn legendaries' ids in
## slot order}.
static func totals(acc: Dictionary) -> Dictionary:
	var t: Dictionary = {}
	var u: PackedStringArray = PackedStringArray()
	for it: Dictionary in equipped(acc):
		var st: Dictionary = stats_in_slot(acc, it)
		for k: Variant in st:
			t[k] = AccountNum.or0(t.get(k, null)) + AccountNum.f(st[k])
		var un: Variant = it.get("unique", null)
		if AccountNum.truthy(un) and not u.has(str(un)):
			u.append(str(un))
	return {"t": t, "u": u}
