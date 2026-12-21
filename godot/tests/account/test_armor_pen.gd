extends PortTest
## Armor penetration from gear (the owner, 21 December 2026): the substat armorPen rolls only on charms (the one
## attack-stat slot), an item gives at most 25%, a save keeps it on a charm and drops it anywhere else, an unknown
## substat is dropped safely, the built hero carries it as a share (at most 50%) and the fight takes it.


func _item(slot: String, rarity: float, tier: float, plus: float, affixes: Array) -> Dictionary:
	return {"id": 1.0, "slot": slot, "rarity": rarity, "tier": tier, "plus": plus, "spent": 0.0, "affixes": affixes,
		"name": "Test"}


func _pen_of(it: Dictionary) -> float:
	# The test items carry the level they are counted at (the level of the slot they would sit in).
	return AccountNum.or0(AccountGear.item_stats(it, AccountNum.f(it["plus"])).get("armorPen", null))


func test_a_it_rolls_on_charms_only() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var rng: RngStream = RngStream.new(77)
	var by_slot: Dictionary = {}
	var most: float = 0.0
	var made: int = 4000
	for i: int in made:
		var it: Dictionary = AccountRolls.make_item(acc, rng, 1.0 + float(i % 60), 1.0)
		var afx: Array = it["affixes"]
		for a: Variant in afx:
			var k: String = (a as Array)[0]
			if k == "armorPen":
				by_slot[it["slot"]] = AccountNum.or0(by_slot.get(it["slot"], null)) + 1.0
				most = maxf(most, _pen_of(it))
	eq(by_slot.keys(), ["charm"], "armor penetration only on charms")
	ok(AccountNum.or0(by_slot.get("charm", null)) > 50.0, "and on a fair share of them (%s of %d items)" % [by_slot.get("charm", 0.0), made])
	ok(most > 0.0 and most <= 25.0, "never more than 25%% an item (most seen %s%%)" % JsNum.to_fixed(most, 1))
	print("INFO armor pen: %s of %d items rolled it, the most %s%%" % [by_slot.get("charm", 0.0), made, JsNum.to_fixed(most, 1)])


func test_b_an_item_gives_at_most_25_percent() -> void:
	eq(_pen_of(_item("charm", 1.0, 1.0, 0.0, [["armorPen", 1.0]])), 3.0 * 1.3, "a Fine tier-1 charm at factor 1: 3.9%")
	var low: float = _pen_of(_item("charm", 1.0, 1.0, 0.0, [["armorPen", 0.7]]))
	var high: float = _pen_of(_item("charm", 4.0, 30.0, 10.0, [["armorPen", 1.3]]))
	ok(high < 25.0, "a Legendary tier-30 +10 charm at the best factor stays below the cap (%s%%)" % JsNum.to_fixed(high, 1))
	eq(_pen_of(_item("charm", 4.0, 99.0, 10.0, [["armorPen", 2.0]])), 25.0, "a hand-edited best charm stops at 25%")
	print("INFO armor pen rolls: Fine tier 1 from %s%%, Legendary tier 30 +10 up to %s%%" % [JsNum.to_fixed(low, 2), JsNum.to_fixed(high, 2)])
	var c: AccountContent = AccountContent.shared()
	eq(AccountContent.num(c.build, "armor_pen_max") / AccountContent.num(c.build, "pct"), FightData.shared().rule("hero_pen_cap"),
		"the built hero's cap is the fight's hero_pen_cap")


func test_c_a_save_keeps_it_on_a_charm_only() -> void:
	var cl: SaveClean = SaveClean.new()
	var charm: Variant = cl.item(_item("charm", 2.0, 5.0, 0.0, [["armorPen", 1.1], ["crit", 0.9]]))
	eq(JsJson.write((charm as Dictionary)["affixes"]), "[[\"armorPen\",1.1],[\"crit\",0.9]]", "kept on a charm")
	var robe: Variant = cl.item(_item("robe", 2.0, 5.0, 0.0, [["armorPen", 1.1], ["crit", 0.9]]))
	eq(JsJson.write((robe as Dictionary)["affixes"]), "[[\"crit\",0.9]]", "dropped from a robe")
	var odd: Variant = cl.item(_item("charm", 2.0, 5.0, 0.0, [["fooPen", 1.1], ["crit", 0.9]]))
	eq(JsJson.write((odd as Dictionary)["affixes"]), "[[\"crit\",0.9]]", "an unknown substat is dropped, the item kept")
	# Round trip: written and read again, the charm and its substat are the same.
	var acc: Dictionary = cl.fresh()
	var it: Dictionary = _item("charm", 3.0, 12.0, 2.0, [["armorPen", 1.25], ["dmg", 1.0], ["haste", 0.8]])
	it["id"] = acc["nextId"]
	acc["nextId"] = AccountNum.f(acc["nextId"]) + 1.0
	(acc["bag"] as Array).append(it)
	(acc["equip"] as Dictionary)["charm"] = it["id"]
	# Upgrades belong to the slot: the charm slot at the item's +2.
	(acc[AccountGear.SLOTS_KEY] as Dictionary)["charm"] = 2.0
	var text: String = JsJson.write(acc)
	ok(text != "", "the account writes")
	var back: SaveClean.Read = cl.read(text)
	eq(JsJson.write(back.account), JsJson.write(cl.read(JsJson.write(back.account)).account), "and reads back the same")
	var got: Dictionary = AccountGear.item_by_id(back.account, it["id"])
	eq(JsJson.write(got.get("affixes", [])), JsJson.write(it["affixes"]), "with its armor penetration")
	var p: Dictionary = HeroBuild.build(back.account, 0)
	eq(p.get("armorPen", 0.0), _pen_of(it) / 100.0, "the built hero carries it as a share")
	var mods: Array = HeroBuild.fight_mods(p)
	var f: Fight = Fight.new(3, 0, 0, mods)
	eq(f.heroes[0].stats.get_stat("armor_pen"), _pen_of(it) / 100.0, "and the fight takes it")
	eq(HeroBuild.build(cl.fresh(), 0).has("armorPen"), false, "a hero without any is built as before")
