extends PortTest
## The armory and the card deal (godot/fight/armory.gd): starting weapons, levels, slots, passives' changes, the
## ward, awakenings, unions, and hands drawn exactly as the JavaScript game's artChoices draws them.


func _armory(hero_i: int, stars: int, sig: float) -> Armory:
	var d: FightData = FightData.shared()
	var s: StatSheet = StatSheet.new(d.hero)
	s.apply([["sig_start", "=", sig]], "test")
	var a: Armory = Armory.new(d, s, hero_i, stars)
	# These hands are the JavaScript game's, which has no wider arsenal (rules.json wide_arsenal is on for play).
	a.wide = false
	a.start()
	return a


func _hand(a: Armory, rng: RngStream) -> String:
	var parts: PackedStringArray = PackedStringArray()
	for c: Dictionary in a.choices(rng, 3):
		parts.append("%s:%s:%d" % [c["kind"], c["id"], c["level"]])
	return ",".join(parts)


func _types(a: Armory) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for ev: Dictionary in a.events:
		out.append(str(ev["type"]) + ":" + str(ev["id"]))
	return out


func test_arts_file_matches_the_game() -> void:
	var d: FightData = FightData.shared()
	eq(d.art_order.size(), 53, "53 weapons, passives and inscriptions")
	eq(d.unions.size(), 18, "18 unions")
	eq(d.art_order[0], "sword", "the card pool starts with the Jade Sword")
	eq(d.art_order[52], "banner", "and ends with the last hero passive")


## Hands from tests/godot/ref (the JavaScript artChoices with Math.random replaced by the same mulberry32 stream):
## the same seed, hero, stars, starting level and grants give the same four hands, card for card.
func test_hands_match_the_javascript_game() -> void:
	var cases: Array = [
		[1, 0, 1, 1.0, [], ["passive:seal:1,weapon:sword:2,passive:giant:1",
			"weapon:needle:1,inscription:gale:1,weapon:talisman:1",
			"passive:seal:1,inscription:flame:1,passive:thunder:1",
			"weapon:needle:1,passive:dew:1,passive:giant:1"]],
		[77, 3, 2, 2.0, ["fang", "rain", "bell"], ["passive:rain:2,weapon:daggers:3,passive:seal:1",
			"passive:dew:1,weapon:bell:2,inscription:frost:1",
			"inscription:volt:1,passive:seal:1,weapon:daggers:3",
			"weapon:bell:2,inscription:venom:1,passive:mist:1"]],
		[12345, 5, 5, 3.0, ["brush", "brush", "seal", "gourd", "talisman", "flame", "frost"],
			["passive:inkstone:1,passive:fang:1,passive:mist:1",
			"inscription:flame:2,passive:dew:1,passive:fang:1",
			"weapon:gourd:2,inscription:flame:2,passive:inkstone:1",
			"inscription:flame:2,passive:dew:1,passive:inkstone:1"]],
		[9, 6, 3, 1.0, ["shield", "shield", "thread", "thread", "dew"],
			["weapon:spear:1,inscription:gale:1,weapon:gourd:1",
			"inscription:venom:1,inscription:flame:1,passive:seal:1",
			"weapon:hammer:1,weapon:parry:1,weapon:gourd:1"]],
	]
	for c: Variant in cases:
		var cs: Array = c
		var seed32: int = cs[0]
		var hero_i: int = cs[1]
		var stars: int = cs[2]
		var sig: float = cs[3]
		var a: Armory = _armory(hero_i, stars, sig)
		var grants: Array = cs[4]
		for g: Variant in grants:
			a.grant(str(g))
		var rng: RngStream = RngStream.new(seed32)
		var want: Array = cs[5]
		for k: int in want.size():
			eq(_hand(a, rng), str(want[k]), "seed %d hand %d" % [seed32, k + 1])


func test_start_and_levels() -> void:
	var a: Armory = _armory(3, 2, 2.0)
	eq(a.weapons, {"daggers": 2}, "Gu Feng starts with Twin Daggers at the starting level")
	ok(a.grant("fang") and a.stats.get_stat("damage") == 15.0, "Tiger Fang adds 2 damage")
	ok(not a.grant("sword"), "another hero's signature cannot be gained")
	ok(a.grant("bell") and a.grant("gourd"), "two more weapons fill three slots")
	ok(not a.can_gain("spear"), "a fourth weapon needs a free slot")
	ok(a.can_gain("bell"), "a held one can still level")
	var b: Armory = _armory(6, 3, 1.0)
	b.grant("shield")
	eq(b.stats.get_stat("ward_cd"), 15.0, "Golden Shield: a ward every 15 s")
	b.grant("shield")
	eq(b.stats.get_stat("ward_cd"), 12.8, "then 15 x 0.85 rounded to a tenth, as the JavaScript game gives")


func test_thread_and_unlocks() -> void:
	var a: Armory = _armory(0, 1, 1.0)
	ok(a.grant("thread"), "Lin Yue's own passive")
	eq(a.stats.get_stat("pierce"), 1.0, "Thread level 1: pierce one more")
	a.grant("thread")
	eq(a.stats.get_stat("dmg_mul"), 1.08, "level 2: 8% more damage")
	a.grant("thread")
	eq(a.stats.get_stat("pierce"), 2.0, "level 3: pierce again")
	var b: Armory = _armory(0, 1, 1.0)
	b.all_unlocked = false
	ok(not b.offerable("spirit"), "an art that needs hero level 3 waits for it")
	b.hero_level = 3
	ok(b.offerable("spirit"), "and is offered at level 3")
	ok(not b.offerable("needle"), "one that needs two stars waits for them")
	b.keep.append("needle")
	ok(b.offerable("needle"), "unless the account keeps it unlocked")
	ok(not b.take({"id": "nothing", "kind": "union", "level": 1}), "an unknown union is refused")


func test_awakening_and_union() -> void:
	var a: Armory = _armory(0, 1, 1.0)
	for i: int in 4:
		a.grant("sword")
	ok(not a.awake.has("sword"), "level 5 alone does not awaken")
	a.events.clear()
	a.grant("seal")
	ok(a.awake.has("sword"), "level 5 and its passive awaken the sword")
	ok(_types(a).has("awaken:sword"), "and say so")
	var five: Armory = _armory(0, 5, 1.0)
	for i: int in 3:
		five.grant("sword")
	five.grant("seal")
	ok(five.awake.has("sword"), "at five stars the signature awakens at level 4")
	# Tribulation Bell: Bell and Palm, both awake.
	var u: Armory = _armory(1, 1, 1.0)
	u.learned.append("palm")
	for id: String in ["bell", "palm"]:
		for i: int in 5:
			u.grant(id)
	var bell_needs: Dictionary = u.data.arts["bell"]["awaken"]
	var palm_needs: Dictionary = u.data.arts["palm"]["awaken"]
	u.grant(str(bell_needs["needs"]))
	u.grant(str(palm_needs["needs"]))
	ok(u.awake.has("bell") and u.awake.has("palm"), "both parts awake")
	ok(_types(u).has("union_ready:tribulation"), "the union is announced as ready")
	var hand: Array[Dictionary] = u.choices(RngStream.new(3), 3)
	eq(hand[0]["kind"], "union", "a ready union is the first card")
	ok(u.take(hand[0]), "taking it forges the union")
	ok(u.fused.has("tribulation") and not u.weapons.has("bell") and not u.weapons.has("palm"), "the parts are used up")
	ok(not u.can_gain("bell"), "and cannot come back")


func test_manuals_banish_and_boons() -> void:
	var a: Armory = _armory(0, 1, 1.0)
	ok(not a.offerable("palm"), "a manual is not offered before it is learned")
	a.learned.append("palm")
	ok(a.offerable("palm"), "and is once learned")
	a.banish("palm")
	ok(not a.offerable("palm"), "a banished art is not offered again")
	# Fill every weapon and passive slot at the top level, take every inscription: only boons are left.
	var full: Armory = _armory(0, 1, 5.0)
	for id: String in ["bell", "gourd"]:
		for i: int in 5:
			full.grant(id)
	for id: String in ["fang", "giant", "iron", "eye"]:
		for i: int in 5:
			full.grant(id)
	for id: String in ["flame", "frost"]:
		for i: int in 3:
			full.grant(id)
	var hand: Array[Dictionary] = full.choices(RngStream.new(5), 3)
	var kinds: PackedStringArray = PackedStringArray()
	for c: Dictionary in hand:
		kinds.append(str(c["kind"]) + ":" + str(c["id"]))
	eq(",".join(kinds), "boon:ginseng,boon:pouch,boon:stone", "nothing left to learn: the three boons")


func test_fight_hand_commands() -> void:
	var f: Fight = Fight.new(4, 0, 0, [["rerolls", "=", 1.0], ["banishes", "=", 1.0], ["max", "=", 1000.0]], [], 0, 1)
	var h: FightHero = f.heroes[0]
	eq(h.armory.weapons, {"sword": 1}, "the fight gives the hero its signature")
	var hand: Array[Dictionary] = f.offer(0)
	eq(hand.size(), 3, "three cards")
	ok(f.reroll(0) and h.rerolls == 0, "one reroll")
	ok(not f.reroll(0), "and no more")
	var gone: String = str(h.hand[1]["id"])
	ok(f.banish_card(0, 1), "banish the middle card")
	eq(h.hand.size(), 3, "a new card takes its place")
	ok(str(h.hand[1]["id"]) != gone and h.armory.banned.has(gone), "a different one; the old one is banished")
	var id: String = str(h.hand[0]["id"])
	var before: int = h.armory.level(id)
	ok(f.pick(0, 0), "take the first card")
	ok(h.hand.is_empty() and h.armory.level(id) == before + 1, "it gained a level and the hand is gone")
	# The ward and a heal from a passive.
	var g: Fight = Fight.new(4, 0, 0, [["max", "=", 1000.0]], [], 6, 1)
	var gh: FightHero = g.heroes[0]
	gh.hand = [{"id": "shield", "kind": "passive", "level": 1}]
	g.pick(0, 0)
	eq(gh.stats.get_stat("ward_cd"), 15.0, "Golden Shield: a ward every 15 s")
	gh.inv = 1.0
	g.step()
	ok(gh.ward, "the first is up on the next step, as in the JavaScript game (its wait starts at 0)")
	gh.inv = 0.0
	var hp: float = gh.hp
	g.hurt(gh, 50.0)
	ok(gh.hp == hp and not gh.ward, "it takes one hit")
	g.hurt(gh, 50.0)
	gh.inv = 0.0
	g.hurt(gh, 50.0)
	ok(gh.hp < hp, "and the next hurts")
	var lost: float = gh.hp
	gh.hand = [{"id": "dew", "kind": "passive", "level": 1}]
	g.pick(0, 0)
	eq(gh.hp, lost + 45.0, "Dew heals 45")


## A starting weapon the player chose is dealt again in the run (to level up and awaken) even when its old unlock
## rule asks for a hero level the hero has not bought yet; and the endless count of upgrades left sees the wider
## arsenal's arts and unions.
func test_a_chosen_start_weapon_keeps_levelling_and_the_wider_arsenal_counts() -> void:
	var d: FightData = FightData.shared()
	var pick: String = ""
	var hero: int = -1
	for id: String in d.art_order:
		var a: Dictionary = d.arts[id]
		if str(a.get("kind", "")) == "weapon" and a.has("hero") and a.get("signature", false) != true and a.has("unlock"):
			var u: Dictionary = a["unlock"]
			var need: float = u.get("level", 1.0)
			if need > 1.0:
				pick = id
				var hf: float = a["hero"]
				hero = int(hf)
				break
	ok(pick != "", "a hero weapon with a level rule exists")
	if pick == "":
		return
	var s: StatSheet = StatSheet.new(d.hero)
	var ar: Armory = Armory.new(d, s, hero, 5)
	ar.wide = true
	ar.all_unlocked = false
	ar.hero_level = 1
	ar.start(PackedStringArray(), pick)
	eq(ar.start_id, pick, "the chosen weapon starts")
	ok(ar.offerable(pick), "the chosen weapon is still dealt at hero level 1")
	var wide_n: int = 0
	for id: String in d.wide_order:
		if ar.offerable(id):
			wide_n += 1
	ok(wide_n > 0, "the wider arsenal deals arts")
	var picks: Dictionary = {"weapon": 0.0, "passive": 0.0, "inscription": 0.0}
	var with_wide: int = ar.upgrades_left(picks)
	var pdef: Dictionary = d.arts[pick]
	var top: float = pdef.get("max", 0.0)
	var own: int = int(top) - ar.level(pick)
	ok(with_wide >= own, "the chosen weapon's levels are counted: %d >= %d" % [with_wide, own])
	var gained: int = -1
	for id: String in d.wide_order:
		var wdef: Dictionary = d.arts[id]
		if ar.offerable(id) and str(wdef.get("kind", "")) == "weapon":
			ar.grant(id)
			var wmax: float = wdef.get("max", 0.0)
			gained = int(wmax) - ar.level(id)
			break
	ok(gained > 0, "a wider-arsenal weapon taken")
	eq(ar.upgrades_left(picks), with_wide + gained, "a wider-arsenal weapon held adds its levels to the count")
