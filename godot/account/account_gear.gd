class_name AccountGear
extends RefCounted
## Gear without randomness (meta.js tierMul, metaPlusMain, metaPlusAffix, itemById, equippedItems, gearTotals, and
## the port's own item stats, tiers and conversion of old items: data/account/gear.json). Rolling items is
## AccountRolls. tier_mul, plus_main and plus_affix are the JavaScript game's, kept to read items from before.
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


## Item it's stats at slot level plus (0: the item's base stats), main stat first, then its substats in order (the
## owner, 21 December 2026, data/account/gear.json): the main stat is main_base x tier_growth^(tier - 1) x (1 +
## slot_step x plus) x rarity_main[rarity] (rarity raises it a little: the owner, 21 December 2026); substats are the values the item rolled (or kept from before: convert_old)
## and never grow with upgrades. A stat with a "cap" stops there (armor penetration: 25% an item).
static func item_stats(it: Dictionary, plus: float) -> Dictionary:
	var c: AccountContent = _c()
	var g: Dictionary = c.gear2
	var out: Dictionary = {}
	var slot: Dictionary = c.slot_by_id[it["slot"]]
	var main: String = slot["main"]
	var rm: Array = g["rarity_main"]
	out[main] = main_base(str(it["slot"])) * tier_factor(AccountNum.f(it["tier"])) * (1.0 + AccountContent.num(g, "slot_step") * plus) \
			* AccountNum.f(rm[clampi(int(AccountNum.f(it.get("rarity", null))), 0, rm.size() - 1)])
	var subs: Variant = it.get("subs", null)
	if subs is Array:
		for e: Variant in subs:
			var a: Array = e
			var k: String = AccountNum.prop_key(a[0])
			out[k] = AccountNum.or0(out.get(k, null)) + AccountNum.f(a[1])
	for k: Variant in out:
		var cs: Dictionary = c.stats[k]
		if cs.has("cap"):
			out[k] = JsNum.math_min(AccountContent.num(cs, "cap"), AccountNum.f(out[k]))
	return out


## A slot's main stat at tier 1, +0 (gear.json main).
static func main_base(slot_id: String) -> float:
	var m: Array = (_c().gear2["main"] as Dictionary)[slot_id]
	return AccountNum.f(m[1])


## Tier t's main stat factor: tier_growth^(t - 1) (t from 1 to gear.json tier_max).
static func tier_factor(t: float) -> float:
	var tu: PackedFloat64Array = _c().tier_up
	return tu[clampi(int(t) - 1, 0, tu.size() - 1)]


## The tier of stage number n (1 for the first stage): 1 + floor((n - 1) / stages_per_tier). Tribulation and vows
## never change it (they add merit).
static func stage_tier(n: float) -> float:
	var per: float = AccountContent.num(_c().gear2, "stages_per_tier")
	return 1.0 + JsNum.math_floor(JsNum.math_max(0.0, n - 1.0) / per)


## The tier of the highest stage open on account acc (endless stages included, AccountProgress.top_stage): what the
## Ascent, rank gifts and the daily bonus give.
static func best_tier(acc: Dictionary) -> float:
	return stage_tier(float(AccountProgress.top_stage(acc) + 1))


## Whether item it follows the gear rules of 21 December 2026 (a list of substats); items from before are converted
## once, when the save is read (SaveClean.restore, convert_old).
static func is_new(it: Dictionary) -> bool:
	return it.get("subs", null) is Array


## An item from before the gear rules of 21 December 2026, made new in place, nothing lost (gear.json old.about):
## each affix becomes a substat of the value it had at slot level plus (meta.js itemStats, at that level), frozen;
## the tier becomes the lowest whose main stat at +0 is at least the old one's (old rarity x old tier multiplier),
## and the old tier is kept as oldTier. The affixes list is emptied.
static func convert_old(it: Dictionary, plus: float) -> void:
	var c: AccountContent = _c()
	var old: Dictionary = c.gear2["old"]
	var muls: Array = old["rarity_mul"]
	var m: float = AccountNum.f(muls[clampi(int(AccountNum.f(it["rarity"])), 0, muls.size() - 1)]) * tier_mul(JsNum.math_min(AccountNum.f(it["tier"]), float(c.tier_mul.size())))
	var subs: Array = []
	var affixes: Array = it.get("affixes", [])
	for e: Variant in affixes:
		var a: Array = e
		var k: String = AccountNum.prop_key(a[0])
		var stat: Dictionary = c.stats[k]
		subs.append([k, AccountContent.num(stat, "roll") * m * AccountNum.f(a[1]) * plus_affix(plus)])
	# A slot whose main stat changed keeps the old one as a substat (gear.json old.main_moved; meta.js itemStats: the
	# main stat was roll x 2 x m x plus_main(plus)).
	var moved: Dictionary = old.get("main_moved", {})
	if moved.has(it["slot"]):
		var mk: String = str(moved[it["slot"]])
		var mv: float = AccountContent.num(c.stats[mk] as Dictionary, "roll") * 2.0 * m * plus_main(plus)
		var merged: bool = false
		for e: Variant in subs:
			var a: Array = e
			if str(a[0]) == mk:
				a[1] = AccountNum.f(a[1]) + mv
				merged = true
		if not merged:
			subs.push_front([mk, mv])
	var t: float = 1.0
	while tier_factor(t) < m and t < float(c.tier_up.size()):
		t += 1.0
	it["oldTier"] = it["tier"]
	it["tier"] = t
	it["affixes"] = []
	it["subs"] = subs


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
