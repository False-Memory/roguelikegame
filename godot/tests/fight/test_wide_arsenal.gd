extends PortTest
## The wider arsenal (godot/fight/arms_wide.gd, data/fight/arts_wide.json): off by default and changing nothing; on,
## its weapons, passives, inscriptions, awakenings and unions act.

const WEAPONS: Array[String] = ["whip", "ropedart", "crane", "cymbals", "censer", "hooks", "sealstamp", "kite", "drum",
	"needles"]


# A fight with no foes yet, the hero (hero_i) holding nothing; she cannot fall and never crits.
func _fight(hero_i: int = 0, wide: bool = true) -> Fight:
	var f: Fight = Fight.new(5, 0, 0, [["max", "=", 1000000000.0], ["crit", "=", 0.0]], [], hero_i, 1)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	f.use_wide_arsenal(wide)
	f.heroes[0].armory.weapons.clear()
	return f


func _ring(f: Fight, n: int, hp: float = 1000000000.0) -> Array[Foe]:
	var h: FightHero = f.heroes[0]
	var out: Array[Foe] = []
	for i: int in n:
		var a: float = i * TAU / n
		var e: Foe = f.spawn("guard", false, NAN, false, h.x + cos(a) * (60.0 + 15.0 * i), h.y + sin(a) * (60.0 + 15.0 * i))
		e.hp = hp
		e.max_hp = maxf(hp, 1000.0)
		e.speed = 0.0
		out.append(e)
	return out


func _hits(f: Fight, steps: int, source: String) -> int:
	var c: int = 0
	for i: int in steps:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "hit" and ev["source"] == source:
				c += 1
	return c


func test_off_by_default_changes_nothing() -> void:
	var data: FightData = FightData.shared()
	eq(data.rules.get("wide_arsenal", -1.0), 0.0, "the switch is off in rules.json")
	var f: Fight = Fight.new(5, 0, 0, [], [], 0, 1)
	var a: Armory = f.heroes[0].armory
	ok(not a.wide, "a new fight's armory is not wide")
	for id: String in data.wide_order:
		ok(not a.can_gain(id), "%s cannot be gained with the switch off" % id)
		ok(not data.art_order.has(id), "%s is not in the first arts list" % id)
	eq(a.union_list().size(), data.unions.size(), "only the first unions")
	var rng: RngStream = RngStream.new(77)
	for i: int in 200:
		for c: Dictionary in a.choices(rng, 4):
			ok(not data.wide_order.has(str(c.get("id", ""))), "no wide card dealt")


func test_on_deals_wide_cards_and_no_unheld_hero_weapons() -> void:
	var data: FightData = FightData.shared()
	var f: Fight = Fight.new(5, 0, 0, [], [], 1, 5)
	f.use_wide_arsenal(true)
	var a: Armory = f.heroes[0].armory
	var seen: Dictionary = {}
	var rng: RngStream = RngStream.new(91)
	for i: int in 400:
		for c: Dictionary in a.choices(rng, 4):
			var id: String = str(c.get("id", ""))
			seen[id] = true
			var def: Dictionary = data.arts.get(id, {})
			if def.has("hero") and str(def.get("kind", "")) == "weapon":
				ok(a.level(id) > 0, "hero weapon %s is dealt only when held" % id)
	var wide_seen: int = 0
	for id: String in data.wide_order:
		if seen.has(id):
			wide_seen += 1
	ok(wide_seen >= 15, "most wide arts are dealt (%d of %d)" % [wide_seen, data.wide_order.size()])
	ok(a.union_list().size() > data.unions.size(), "the wide unions are forgeable")
	f.use_js_pace()
	ok(not a.wide, "use_js_pace turns the wider arsenal off")


func test_each_weapon_deals_damage_plain_and_awake() -> void:
	for awake: bool in [false, true]:
		for id: String in WEAPONS:
			var f: Fight = _fight()
			var h: FightHero = f.heroes[0]
			h.armory.weapons[id] = 5
			if awake:
				h.armory.awake[id] = true
			_ring(f, 8)
			var n: int = _hits(f, 360, id)
			ok(n > 0, "%s%s hits in six seconds (%d)" % [id, " awake" if awake else "", n])


func test_awakening_pairs_exist() -> void:
	var data: FightData = FightData.shared()
	for id: String in WEAPONS:
		var def: Dictionary = data.arts[id]
		ok(def.has("awaken"), "%s can awaken" % id)
		var aw: Dictionary = def.get("awaken", {})
		var need: String = str(aw.get("needs", ""))
		var pdef: Dictionary = data.arts.get(need, {})
		ok(str(pdef.get("kind", "")) == "passive", "%s awakens with passive %s" % [id, need])


func test_every_wide_union_fires_its_bond() -> void:
	var data: FightData = FightData.shared()
	eq(data.wide_unions.size(), 20, "6 shared and 14 starting-weapon unions")
	for u: Dictionary in data.wide_unions:
		var id: String = str(u["id"])
		var hero_i: int = int(FightData.num(u, "hero")) if u.has("hero") else 0
		var f: Fight = _fight(hero_i)
		var h: FightHero = f.heroes[0]
		h.armory.fused[id] = true
		_ring(f, 8)
		var n: int = _hits(f, 900, id)
		ok(n > 0, "union %s's bond strikes land in fifteen seconds (%d)" % [id, n])
		var part: String = str((u["needs"] as Array)[0])
		eq(h.part_mul.get(part, 0.0), FightData.num(u, "part_mul"), "union %s's parts are stronger" % id)


func test_union_forges_from_cards() -> void:
	var data: FightData = FightData.shared()
	var f: Fight = _fight(0)
	var a: Armory = f.heroes[0].armory
	var u: Dictionary = data.wide_union_by_id["bindcord"]
	for need: Variant in u["needs"]:
		var id: String = str(need)
		var def: Dictionary = data.arts[id]
		a.weapons[id] = int(FightData.num(def, "max"))
		a.awake[id] = true
	ok(a.forgeable(u), "Bind-cord is forgeable with both weapons maxed and awake")
	ok(a.forge(u), "and forges")
	ok(a.fused.has("bindcord"), "the union is held")


func test_passives_act() -> void:
	# Burning Meridian and Wolf Hunger raise hits; Crane Step strikes on a dash; Tortoise Breath heals; Pine Root armors.
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.passives["wolf"] = 5
	h.armory.weapons["whip"] = 5
	_ring(f, 6, 1.0)
	for i: int in 120:
		f.step()
	ok(h.wolf_n > 0, "Wolf Hunger stacks on kills (%d)" % h.wolf_n)
	var g: Fight = _fight()
	var gh: FightHero = g.heroes[0]
	gh.armory.passives["cranestep"] = 3
	_ring(g, 4)
	ArmsWide.on_dash(g, gh)
	var c: int = 0
	for ev: Dictionary in g.events:
		if ev["type"] == "hit" and ev["source"] == "cranestep":
			c += 1
	g.step()
	for ev: Dictionary in g.events:
		if ev["type"] == "hit" and ev["source"] == "cranestep":
			c += 1
	ok(c > 0, "Crane Step strikes around a dash (%d)" % c)
	var t: Fight = _fight()
	var th: FightHero = t.heroes[0]
	th.armory.passives["tortoise"] = 5
	th.hp = 100.0
	var healed: float = 0.0
	for i: int in 600:
		t.step()
		for ev: Dictionary in t.events:
			if ev["type"] == "heal":
				healed += FightData.num(ev, "amount")
	ok(healed > 0.0, "Tortoise Breath heals out of a fight (%f)" % healed)
	var p: Fight = _fight()
	var ph: FightHero = p.heroes[0]
	ph.armory.passives["pineroot"] = 5
	for i: int in 180:
		p.step()
	ok(ArmsWide.armor_add(p, ph) > 0.0, "Pine Root armors a hero standing still")


func test_inscriptions_act() -> void:
	var f: Fight = _fight()
	var h: FightHero = f.heroes[0]
	h.armory.weapons["whip"] = 5
	h.armory.inscriptions["blood"] = 3
	h.armory.inscriptions["shadow"] = 3
	var foes: Array[Foe] = _ring(f, 6)
	var bleeding: bool = false
	var marked: bool = false
	for i: int in 300:
		f.step()
		for e: Foe in foes:
			if e.statuses.has("daggers"):
				bleeding = true
			if e.cds.has("shadowMark"):
				marked = true
	ok(bleeding, "Blood Scripture bleeds the foes hit")
	ok(marked, "Shadow Mantra marks the foes hit")
	var g: Fight = _fight()
	var gh: FightHero = g.heroes[0]
	gh.armory.weapons["whip"] = 5
	gh.armory.inscriptions["shadow"] = 3
	_ring(g, 8, 30.0)
	ok(_hits(g, 600, "shadow") > 0, "a marked foe's death bursts")
