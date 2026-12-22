extends PortTest
## Gear upgrades belong to the equipment slot (the owner, 21 December 2026; AccountGear, AccountActions.enhance_slot,
## SaveClean.old_gear): a save from before the move gets each slot's level from its best item and the rest paid back,
## once; the slot's level goes with the slot when items are swapped; and an account whose worn items carried their
## slot's highest upgrade builds the same heroes, with the same Power, as before the move. The JavaScript twin is
## tests/godot/ref/account_ref.cjs portSlots; the suite's save cases (gear-move, gear-tie, gear-saved...) compare
## both, text and units, in test_account.gd.


func _item(id: float, slot: String, rarity: float, tier: float, plus: float, affixes: Array = []) -> Dictionary:
	return {"id": id, "slot": slot, "rarity": rarity, "tier": tier, "plus": plus, "spent": 0.0, "affixes": affixes,
		"name": "Test %s" % JsNum.num_text(id)}


## A save of the JavaScript game (version 1, no slotPlus) with this bag and these worn items.
func _old_save(bag: Array, equip: Dictionary) -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	acc.erase("slotPlus")
	acc["v"] = 1.0
	acc["bag"] = bag
	acc["equip"] = equip
	acc["nextId"] = float(bag.size() + 1)
	return acc


func _restore(acc: Dictionary) -> Dictionary:
	return SaveClean.new().read(JsJson.write(acc)).account


func test_a_the_owners_example() -> void:
	# Three Rare tier-3 charms at +3 (worn), +7 and +10.
	var old: Dictionary = _old_save([_item(1.0, "charm", 2.0, 3.0, 3.0), _item(2.0, "charm", 2.0, 3.0, 7.0),
		_item(3.0, "charm", 2.0, 3.0, 10.0)], {"charm": 1.0})
	old["stones"] = 5.0
	old["jade"] = 7.0
	var a: Dictionary = _restore(old)
	eq(JsJson.write(a["slotPlus"]), "{\"charm\":10,\"robe\":0,\"boots\":0,\"pendant\":0}", "the charm slot takes +10")
	# +3 cost 12 x (1 + 2 + 3) stones and 15 x 6 Jade; +7 cost 12 x 28 and 15 x 28.
	eq(JsJson.write(a["slotRefund"]), "{\"stones\":408,\"jade\":510}", "the +3 and +7 charms are paid back")
	eq(a["stones"], 413.0, "into the stones")
	eq(a["jade"], 517.0, "and the Jade")
	eq(a["slotNotice"], 1.0, "the lobby will tell")
	eq(a["v"], AccountContent.shared().meta_v, "the save is the newest version")
	var bag: Array = a["bag"]
	eq((bag[1] as Dictionary)["plus"], 7.0, "an item keeps its own plus in the save")
	# The worn +3 charm now counts at +10.
	var worn: Dictionary = bag[0]
	eq_bits(AccountNum.f(AccountGear.totals(a)["t"]["dmg"]), AccountNum.f(AccountGear.item_stats(worn, 10.0)["dmg"]),
			"the worn charm counts at the slot's +10")


func test_b_it_runs_once() -> void:
	var old: Dictionary = _old_save([_item(1.0, "robe", 4.0, 8.0, 4.0), _item(2.0, "robe", 1.0, 2.0, 2.0)], {"robe": 1.0})
	var a: Dictionary = _restore(old)
	var text: String = JsJson.write(a)
	eq(JsJson.write(_restore(a)), text, "restoring the moved account again changes nothing (no second refund)")
	ok(not SaveClean.moves_gear(a), "the store sees nothing to move")
	ok(SaveClean.moves_gear(old), "but sees the old save's move")
	# Losing the notice or the record of the refund does not run it again: slotPlus is the record.
	var b: Dictionary = a.duplicate(true)
	b.erase("slotRefund")
	b.erase("slotNotice")
	eq(AccountNum.f(_restore(b)["stones"]), AccountNum.f(a["stones"]), "no refund without slotPlus missing")
	# Nor does losing slotPlus itself (review, 21 December 2026): the refund belongs to the save step 2->3, so a save
	# of version 3 or more gets its slot levels made again from its items and is paid nothing twice.
	for bad: Variant in [null, "all", [3, 3], 7.0]:
		var d: Dictionary = a.duplicate(true)
		if bad == null:
			d.erase("slotPlus")
		else:
			d["slotPlus"] = bad
		var r: Dictionary = _restore(d)
		eq(AccountNum.f(r["stones"]), AccountNum.f(a["stones"]), "slotPlus %s: no second refund of stones" % JsJson.write(bad))
		eq(AccountNum.f(r["jade"]), AccountNum.f(a["jade"]), "slotPlus %s: nor of Jade" % JsJson.write(bad))
		eq(JsJson.write(r["slotPlus"]), JsJson.write(a["slotPlus"]), "slotPlus %s: the slot levels made again" % JsJson.write(bad))
	# A fresh account has its slots from the start: nothing to move, no notice.
	var f: Dictionary = SaveClean.new().read("").account
	ok(f.get("slotPlus", null) is Dictionary and not f.has("slotNotice"), "a fresh account has slot levels and no notice")
	eq(JsJson.write(_restore(f)), JsJson.write(f), "and restores as it is")


func test_c_hostile_values() -> void:
	var a: Dictionary = SaveClean.new().fresh()
	a["slotPlus"] = {"robe": 12.0, "charm": 2.5, "boots": -1.0, "ring": 4.0, "pendant": "3"}
	a["bag"] = [_item(1.0, "charm", 3.0, 5.0, 9.0)]
	a["nextId"] = 2.0
	var r: Dictionary = _restore(a)
	eq(JsJson.write(r["slotPlus"]), "{\"charm\":2,\"robe\":10,\"boots\":0,\"pendant\":0}", "levels cleaned, unknown slots dropped")
	eq(r["stones"], 0.0, "a saved slotPlus is never moved again")
	for bad: Variant in ["all", [3.0, 3.0], null, 7.0]:
		var o: Dictionary = _old_save([_item(1.0, "boots", 0.0, 1.0, 2.0)], {})
		o["slotPlus"] = bad
		var m: Dictionary = _restore(o)
		eq(AccountGear.slot_level(m, "boots"), 2.0, "slotPlus %s is moved as if missing" % JsJson.write(bad))
	eq(AccountGear.slot_level({"slotPlus": "x"}, "charm"), 0.0, "a slot level of a field that is not an object is 0")
	eq(AccountGear.slot_level({}, "nowhere"), 0.0, "an unknown slot is 0")


func test_d_upgrading_and_swapping() -> void:
	var a: Dictionary = SaveClean.new().fresh()
	a["stones"] = 1000.0
	a["jade"] = 1000.0
	a["bag"] = [_item(1.0, "boots", 1.0, 2.0, 0.0), _item(2.0, "boots", 4.0, 9.0, 0.0)]
	a["nextId"] = 3.0
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(1), "2026-12-21", 0.0)
	var r: AccountActions.Result = AccountActions.enhance_slot(a, ctx, "boots")
	ok(r.ok and AccountNum.f(r.value) == 1.0, "the slot goes to +1")
	eq(AccountNum.f(r.account["stones"]), 980.0, "for 20 stones")
	eq(AccountNum.f(r.account["jade"]), 975.0, "and 25 Jade")
	r = AccountActions.enhance_slot(r.account, ctx, "boots")
	eq(AccountNum.f(r.account["stones"]), 940.0, "+2 costs 40 stones")
	eq(AccountNum.f(r.account["jade"]), 925.0, "and 50 Jade")
	ok(not AccountActions.enhance_slot(r.account, ctx, "nowhere").ok, "an unknown slot is refused")
	var acc: Dictionary = AccountActions.equip(r.account, ctx, 1.0).account
	var low: float = AccountNum.f(AccountGear.totals(acc)["t"]["speed"])
	acc = AccountActions.equip(acc, ctx, 2.0).account
	eq(AccountGear.slot_level(acc, "boots"), 2.0, "a swap keeps the slot at +2")
	eq_bits(AccountNum.f(AccountGear.totals(acc)["t"]["speed"]), AccountNum.f(AccountGear.item_stats(AccountGear.item_by_id(acc, 2.0), 2.0)["speed"]),
			"the better boots count at +2")
	ok(AccountNum.f(AccountGear.totals(acc)["t"]["speed"]) > low, "and give more")
	var full: Dictionary = acc.duplicate(true)
	(full["slotPlus"] as Dictionary)["boots"] = 10.0
	eq(AccountActions.enhance_slot(full, ctx, "boots").reason, "cannot", "a slot at +10 is full")
	eq(AccountRolls.salvage_value(_item(9.0, "boots", 3.0, 5.0, 6.0)), 30.0, "salvage pays the rarity's stones only")
	var told: AccountActions.Result = AccountActions.slot_notice_ack({"slotNotice": 1.0, "slotRefund": {"stones": 4.0, "jade": 9.0}}, ctx)
	ok(told.ok and JsJson.write(told.value) == "{\"stones\":4,\"jade\":9}", "the notice is told with what was paid back")
	ok(not AccountActions.slot_notice_ack(told.account, ctx).ok, "once")


## The fight takes the built hero; the built hero takes AccountGear.totals. For random accounts whose worn items carry
## their slot's highest plus, the moved account builds every hero exactly as the old rule (each worn item at its own
## plus) built it: same numbers, same Power.
func test_e_same_heroes_when_the_worn_items_had_the_best_upgrades() -> void:
	var rng: RngStream = RngStream.new(2112)
	var cases: int = 60
	var same: int = 0
	for n: int in cases:
		var acc: Dictionary = SaveClean.new().fresh()
		acc.erase("slotPlus")
		var bag: Array = []
		for i: int in 3 + int(rng.next() * 10.0):
			var it: Dictionary = AccountRolls.make_item(acc, rng, 1.0 + floorf(rng.next() * 30.0), rng.next())
			it["plus"] = floorf(rng.next() * 8.0)
			bag.append(it)
		acc["bag"] = bag
		# Wear the item with the highest plus of each slot that has one (the first such in the bag).
		var equip: Dictionary = acc["equip"]
		for v: Variant in bag:
			var it: Dictionary = v
			var cur: Dictionary = AccountGear.item_by_id(acc, equip.get(it["slot"], null))
			if cur.is_empty() or AccountNum.f(it["plus"]) > AccountNum.f(cur["plus"]):
				equip[it["slot"]] = it["id"]
		var heroes: Array = acc["heroes"]
		for h: Variant in heroes:
			(h as Dictionary)["level"] = 1.0 + floorf(rng.next() * 10.0)
		# The old rule: each worn item at its own plus.
		var before: Dictionary = {}
		for it: Dictionary in AccountGear.equipped(acc):
			var st: Dictionary = AccountGear.item_stats(it, AccountNum.f(it["plus"]))
			for k: Variant in st:
				before[k] = AccountNum.or0(before.get(k, null)) + AccountNum.f(st[k])
		# The old rule again, as an account: every slot at the level of the item worn in it.
		var old: Dictionary = acc.duplicate(true)
		var lv: Dictionary = AccountGear.slot_clean({})
		for it: Dictionary in AccountGear.equipped(old):
			lv[it["slot"]] = it["plus"]
		old["slotPlus"] = lv
		var moved: Dictionary = acc.duplicate(true)
		SaveClean.old_gear(moved)
		var after: Dictionary = AccountGear.totals(moved)["t"]
		var ok_all: bool = JsJson.write(before) == JsJson.write(after)
		for i: int in AccountContent.shared().heroes.size():
			var p: Dictionary = HeroBuild.build(moved, i)
			var q: Dictionary = HeroBuild.build(old, i)
			ok_all = ok_all and p == q and HeroBuild.power(p) == HeroBuild.power(q)
		if ok_all:
			same += 1
	eq(same, cases, "every random account builds the same heroes after the move")
