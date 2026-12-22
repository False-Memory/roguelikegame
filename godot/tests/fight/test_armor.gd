extends PortTest
## Armor both ways and penetration (the owner, 21 December 2026): ArmorMath.share and its caps, the foes' Armor by
## depth (stage, Tribulation, Ascent floor, elites, masters), a hero's hit cut by it and by less with penetration,
## the foes' penetration and ignoreArmor on a hero's Armor, and that a fight with foe_armor off plays exactly as the
## fight did before foes had Armor (the digests below were taken from the code before this change, origin/port
## 74b1586, with the same inputs).

## Fight digests of the code before foes had Armor (measured on origin/port 74b1586 with this file's _digest).
## [stage index, Tribulation, seconds, the hero's damage and attack speed multiplier, digest].
const BEFORE: Array = [
	[5, 4, 150.0, 1.0, "82976daff2ced72ecd860c22 k50 d40bda40000000000"],
	[2, 0, 150.0, 1.0, "12d494e7497a770ec84c9e2f k187 d40b6680000000000"],
	[4, 10, 100.0, 1.0, "555b18b38c2cc7c18fcd9f5a k1 d40b1290000000000"],
	[5, 4, 150.0, 6.0, "e36693fcbb953b562f9e8d26 k491 d40f6c26000000000"],
	[3, 2, 150.0, 3.0, "c55ffce34bbc0a6dc3bb58c5 k373 d40d9e50000000000"],
]


func _unarmed(f: Fight) -> void:
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()
		h.ws.clear()


func _clear(f: Fight) -> void:
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()


func _near(f: Fight, kind: String, elite: bool = false) -> Foe:
	var h: FightHero = f.heroes[0]
	return f.spawn(kind, elite, NAN, false, h.x + 300.0, h.y)


## The same digest as the code before the change was measured with (the hero walks a slow circle).
func _digest(stage_i: int, peril_n: int, secs: float, mul: float = 1.0) -> String:
	var f: Fight = Fight.new(21, stage_i, peril_n, [["max", "=", 1000000000.0], ["dmg_mul", "=", mul], ["haste", "=", mul]])
	f.use_js_pace()
	f.foe_armor = false
	var n: int = int(secs * 60.0)
	for i: int in n:
		var a: float = float(f.steps) / 240.0
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		f.step()
	var nums: PackedFloat64Array = PackedFloat64Array()
	for h: FightHero in f.heroes:
		nums.append_array([h.x, h.y, h.hp, h.inv])
	nums.append_array([f.damage_total, float(f.kills), float(f.spawned), f.jade])
	for e: Foe in f.foes:
		nums.append_array([e.x, e.y, e.hp, e.speed, e.dmg, float(e.id)])
	var ctx: HashingContext = HashingContext.new()
	ctx.start(HashingContext.HASH_SHA256)
	ctx.update(nums.to_byte_array())
	return "%s k%d d%s" % [ctx.finish().hex_encode().substr(0, 24), f.kills, PortTest.bits_hex(f.damage_total)]


func test_a_share_caps_penetration_and_ignore() -> void:
	eq(ArmorMath.share(20.0, 30.0, 0.0, 0.8, 5.0, 0.6), 30.0 / 130.0, "30 armor against a hit of 20, k 5")
	eq(ArmorMath.share(20.0, 1e9, 0.0, 0.8, 5.0, 0.6), 0.6, "never more than the cap")
	eq(ArmorMath.share(20.0, 30.0, 0.5, 0.8, 5.0, 0.6), 15.0 / 115.0, "penetration 0.5 takes half the armor first")
	eq(ArmorMath.share(20.0, 30.0, 3.0, 0.5, 5.0, 0.6), 15.0 / 115.0, "penetration stops at its cap")
	eq(ArmorMath.share(20.0, 30.0, -2.0, 0.5, 5.0, 0.6), 30.0 / 130.0, "and below 0 counts as 0: armor never grows")
	eq(ArmorMath.share(20.0, 30.0, 1.0, 1.0, 5.0, 0.6), 0.0, "all of the armor taken away: nothing off, never below 0")
	eq(ArmorMath.share(20.0, 30.0, 0.0, 0.8, 5.0, 0.6, true), 0.0, "ignoreArmor: nothing off")
	eq(ArmorMath.share(0.0, 30.0, 0.0, 0.8, 5.0, 0.6), 0.0, "no hit: nothing off")
	eq(ArmorMath.share(20.0, -5.0, 0.0, 0.8, 5.0, 0.6), 0.0, "negative armor: nothing off (never more damage)")
	var d: FightData = FightData.shared()
	ok(d.rule("hero_pen_cap") <= 0.5 and d.rule("pen_cap") < 1.0, "both penetration caps below 100%")
	ok(d.rule("foe_armor_cap") < 1.0 and d.rule("armor_flat_cap") < 1.0, "both armor caps below 100%")


func test_b_foe_armor_by_depth() -> void:
	var s1: Fight = Fight.new(3, 0)
	_unarmed(s1)
	for e: Foe in s1.foes:
		eq(e.armor, 0.0, "stage 1, no Tribulation: the opening bandits have no Armor")
	eq(_near(s1, "guard").armor, 0.0, "nor a guard")
	eq(_near(s1, "master").armor, 0.0, "nor the master")
	var s1p: Fight = Fight.new(3, 0, 10)
	eq(_near(s1p, "bandit").armor, 6.0, "stage 1 at Tribulation 10: depth 1, a bandit's 6")
	eq(_near(s1p, "master").armor, 60.0, "the master's 60")
	var s6: Fight = Fight.new(3, 5)
	eq(_near(s6, "bandit").armor, 7.5, "stage 6: depth 1.25")
	eq(_near(s6, "guard", true).armor, 18.0 * 1.25 * 1.5, "an elite guard: 1.5 times a guard's")
	eq(_near(s6, "master").armor, 75.0, "the master")
	eq(_near(s6, "scout").armor, 0.0, "scouts never have Armor")
	var asc: Fight = Fight.new(3, 5)
	asc.asc = FightAscent.new(asc)
	asc.asc.n = 20
	eq(_near(asc, "master").armor, 60.0 * (1.25 + 2.0), "Ascent floor 20 of stage 6: depth 3.25")


func test_c_a_heros_hit_is_cut_and_penetration_helps() -> void:
	var f: Fight = Fight.new(4, 5)
	_unarmed(f)
	_clear(f)
	var g: Foe = _near(f, "guard")
	var hp: float = g.hp
	eq(f.deal(g, 20.0, "test", 0, 0), 16.0, "20 against 22.5 Armor: 22.5 / (22.5 + 100) off, 16.3 rounds to 16")
	eq(g.hp, hp - 16.0, "and the guard loses 16")
	var p: Fight = Fight.new(4, 5, 0, [["armor_pen", "=", 0.5]])
	_unarmed(p)
	_clear(p)
	eq(p.deal(_near(p, "guard"), 20.0, "test", 0, 0), 18.0, "50% penetration: 11.25 / 111.25 off, 18.0 rounds to 18")
	var q: Fight = Fight.new(4, 5, 0, [["armor_pen", "=", 3.0]])
	_unarmed(q)
	_clear(q)
	eq(q.deal(_near(q, "guard"), 20.0, "test", 0, 0), 18.0, "penetration stops at hero_pen_cap (50%)")
	var off: Fight = Fight.new(4, 5)
	off.foe_armor = false
	_unarmed(off)
	_clear(off)
	eq(off.deal(_near(off, "guard"), 20.0, "test", 0, 0), 20.0, "foe_armor off: the whole hit")
	var big: Foe = _near(f, "master")
	eq(f.deal(big, 200.0, "test", 0, 0), JsNum.math_round(200.0 * (1.0 - 75.0 / 1075.0)), "a big hit is cut less")
	eq(f.deal(big, 1.0, "test", 0, 0), 1.0, "a hit still takes at least 1")


func test_d_foe_penetration_and_ignore_armor_on_a_hero() -> void:
	var f: Fight = Fight.new(6, 1, 0, [["armor_flat", "=", 100.0]])
	_unarmed(f)
	_clear(f)
	var h: FightHero = f.heroes[0]
	f.hurt(h, 50.0, "test", 0.5)
	eq(h.hp, 55.0, "pen 0.5 against 100 Armor: 50 / (50 + 500) off, 45.5 rounds to 45")
	h.hp = 100.0
	h.inv = 0.0
	f.hurt(h, 50.0, "test", 0.0, true)
	eq(h.hp, 50.0, "ignoreArmor: the whole hit")
	var dr: Fight = Fight.new(6, 1, 0, [["armor", "=", 50.0], ["armor_flat", "=", 100.0]])
	_unarmed(dr)
	dr.hurt(dr.heroes[0], 50.0, "test", 0.0, true)
	eq(dr.heroes[0].hp, 75.0, "ignoreArmor leaves damage reduction alone")
	eq(f.foe_pen(_near(f, "bandit")), 0.0, "a bandit has no penetration")
	eq(f.foe_pen(_near(f, "archer")), 0.3, "an archer's arrows 30%")
	eq(f.foe_pen(_near(f, "rival")), 0.7, "a rival duelist 70%")
	eq(f.foe_pen(_near(f, "master")), 0.4, "stage 2's master (masters.json) 40%")
	var rider: Foe = _near(f, "rider")
	ok(rider.ignore_armor, "the cavalry's riders skip Armor")
	var shot: Attack = f.shoot(0.0, 0.0, 0.0, 100.0, 10.0, "arrow")
	f.arm_attack(shot, _near(f, "archer"))
	eq([shot.pen, shot.ignore_armor], [0.3, false], "an archer's arrow carries its penetration")
	var q: Attack = Attack.new()
	f.arm_attack(q, f.master if f.master != null else _near(f, "master"), FightData.shared().moves["quake"] as Dictionary)
	eq(q.ignore_armor, true, "the quake ring skips Armor (masters.json moves quake ignoreArmor)")
	# A rider's touch: it reaches the hero and its hit skips the 100 Armor.
	var t: Fight = Fight.new(6, 1, 0, [["armor_flat", "=", 100.0]])
	_unarmed(t)
	_clear(t)
	t.terrain.set_on(false)
	var th: FightHero = t.heroes[0]
	var r: Foe = t.spawn("rider", false, NAN, false, th.x + 5.0, th.y)
	r.lane_dx = 0.0
	r.lane_dy = 0.0
	r.life = 10.0
	t.step()
	eq(th.hp, 100.0 - JsNum.math_round(r.dmg), "a rider's touch lands whole on an armored hero")


func test_e_with_foe_armor_off_the_fight_plays_as_before() -> void:
	for row: Variant in BEFORE:
		var b: Array = row
		var st: int = b[0]
		var pe: int = b[1]
		var secs: float = b[2]
		var mul: float = b[3]
		var want: String = b[4]
		eq(_digest(st, pe, secs, mul), want, "stage %d, Tribulation %d, %d s: the same fight as before foes had Armor" % [st + 1, pe, int(secs)])


## And with foe Armor on, the stage-6 fight is another (the heroes deal less).
func test_e2_with_foe_armor_on_the_heroes_deal_less() -> void:
	var on: Fight = Fight.new(21, 5, 4, [["max", "=", 1000000000.0], ["dmg_mul", "=", 6.0], ["haste", "=", 6.0]])
	var off: Fight = Fight.new(21, 5, 4, [["max", "=", 1000000000.0], ["dmg_mul", "=", 6.0], ["haste", "=", 6.0]])
	off.foe_armor = false
	# Attack speed x6 to fill the field with hits, past the game's limit (rules.json haste_cap): the limit is off.
	for f: Fight in [on, off]:
		f.heroes[0].haste_cap = 0.0
	for i: int in 60 * 60:
		for f: Fight in [on, off]:
			var a: float = float(f.steps) / 240.0
			f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
			f.step()
	ok(on.damage_total < off.damage_total, "armor on: %s damage dealt in 60 s, off: %s (%s kills against %s)" % [
		JsNum.num_text(on.damage_total), JsNum.num_text(off.damage_total), on.kills, off.kills])
	print("INFO armor: stage 6 Tribulation 4, 60 s, damage x6: dealt %s with foe Armor, %s without; kills %d and %d" % [
		JsNum.num_text(on.damage_total), JsNum.num_text(off.damage_total), on.kills, off.kills])


func test_f_what_armor_takes_off() -> void:
	# For the report: a hero's hit of 20 and of 80 against foes of stage 1, stage 6 and Ascent floor 20 of stage 6.
	var rows: PackedStringArray = PackedStringArray()
	for spec: Array in [[0, 0, "stage 1"], [5, 0, "stage 6"], [5, 20, "stage 6 floor 20"]]:
		var st: int = spec[0]
		var fl: int = spec[1]
		var label: String = spec[2]
		var f: Fight = Fight.new(5, st)
		if fl > 0:
			f.asc = FightAscent.new(f)
			f.asc.n = fl
		for kind: Array in [["bandit", false], ["guard", true], ["master", false]]:
			var kn: String = kind[0]
			var el: bool = kind[1]
			var e: Foe = _near(f, kn, el)
			var cuts: PackedStringArray = PackedStringArray()
			for hit: float in [20.0, 80.0]:
				for pen: float in [0.0, 0.5]:
					cuts.append("%d%%" % roundi(100.0 * f.foe_armor_cut(hit, e.armor, pen)))
			rows.append("%s %s%s armor %s: hit 20 -%s (pen 50%% -%s), hit 80 -%s (pen 50%% -%s)" % [label,
				"elite " if el else "", kn, JsNum.num_text(e.armor), cuts[0], cuts[1], cuts[2], cuts[3]])
	print("INFO armor: " + " | ".join(rows))
	ok(rows.size() == 9, "nine rows")
