class_name HeroBuild
extends RefCounted
## meta.js buildHero: the stats hero i brings into a run from a clean account (level, stars, the worn gear, the
## Meridian Chart, the hero's base and talents), with the JavaScript game's field names and the same
## numbers to the last bit; power(p), the rating the menus show; and fight_mods(p), the same hero as the stat
## changes the fight's start takes (Fight.new hero_mods, the fight's own stat names).
## The port's ranks give no stats (tests/godot/ref/account_ref.cjs): the signature art's head start and the Jade Bell
## that buildHero gave from ranks 5 and 6 come from the chart's points (account.json "ranks" "chart" "sig", "bell").
## Not here: the run perks (Ranks.apply_run_perks) and the vows, applied after this, as 'prestart' applies them.

## Fields of a built hero the fight's stat sheet holds, in the fight's names (data/fight/rules.json "hero", plus
## start_level, which the fight reads when it starts, and jade_find and hero_xp_mul, which the fight only carries:
## a blessing may raise them during the run, and the bank reads them at the run's end, as game.js reads p).
const FIGHT_STATS: Dictionary = {"max": "max", "speed": "speed", "armor": "armor", "regen": "regen", "lives": "lives",
	"damage": "damage", "dmgMul": "dmg_mul", "crit": "crit", "critDmg": "crit_dmg", "dashCd": "dash_cd",
	"dashCharges": "dash_charges", "haste": "haste", "area": "area", "count": "count", "pierce": "pierce",
	"pickup": "pickup", "xpMul": "xp_mul", "luck": "luck", "wardCd": "ward_cd", "weaponSlots": "weapon_slots",
	"passiveSlots": "passive_slots", "inscriptionSlots": "inscription_slots", "rerolls": "rerolls",
	"banishes": "banishes", "sigStart": "sig_start", "sigDmg": "start_dmg", "sigHaste": "start_haste", "startLevel": "start_level", "enemyHp": "enemy_hp",
	"jadeFind": "jade_find", "heroXpMul": "hero_xp_mul", "armorFlat": "armor_flat", "armorPen": "armor_pen"}


static func _b(key: String) -> float:
	return AccountContent.num(AccountContent.shared().build, key)


## The gear's and the chart's bonus to stat k: (gear[k] || 0) + (tree[k] || 0).
static func _bonus(gear: Dictionary, tree: Dictionary, k: String) -> float:
	return AccountNum.or0(gear.get(k, null)) + AccountNum.or0(tree.get(k, null))


## max(0, round(bonus)): a bonus counted in whole units.
static func _whole(gear: Dictionary, tree: Dictionary, k: String) -> float:
	return JsNum.math_max(0.0, JsNum.math_round(_bonus(gear, tree, k)))


static func _n(d: Dictionary, k: String) -> float:
	return AccountNum.f(d.get(k, null))


static func _w(cond: bool) -> float:
	return 1.0 if cond else 0.0


## max(0, round(tree[k])): a chart stat counted in whole units (account_ref.cjs __portWhole).
static func chart_whole(tree: Dictionary, k: String) -> float:
	return JsNum.math_max(0.0, JsNum.math_round(AccountNum.or0(tree.get(k, null))))


## meta.js metaWardCd: the fastest ward recharge owned (the Black Tortoise robe, the chart's Jade Skin), 0 for none.
static func ward_cd(u: PackedStringArray, tree: Dictionary) -> float:
	var best: float = 0.0
	var found: bool = false
	for cd: float in [_b("turtle_ward") if u.has("turtle") else 0.0, AccountNum.or0(tree.get("ward", null))]:
		if cd > 0.0:
			best = cd if not found else JsNum.math_min(best, cd)
			found = true
	return best


## meta.js buildHero(i) on account acc. flags and uniques are PackedStringArrays (Sets in the JavaScript game, kept
## in the order they were added); mods lists the talents' changes as {stat, op, value, source}. off: the pillars of
## growth the peak vows leave out (Vows.pillars, account_ref.cjs buildHero(i, off)): "stars" (the hero at one star),
## "talents" (none), "gear" (no worn gear: no stats, no uniques), "chart" (no chart: no stats, head starts or ward).
static func build(acc: Dictionary, i: int, off: PackedStringArray = PackedStringArray()) -> Dictionary:
	var c: AccountContent = AccountContent.shared()
	var hs: Array = acc["heroes"]
	var ah: Dictionary = hs[i]
	var hero: Dictionary = c.heroes[i]
	var base: Dictionary = AccountNum.meta_obj(hero.get("base", null))
	var gear: Dictionary = {}
	var u: PackedStringArray = PackedStringArray()
	if not off.has("gear"):
		var gt: Dictionary = AccountGear.totals(acc)
		gear = gt["t"]
		u = gt["u"]
	var tree: Dictionary = {} if off.has("chart") else MeridianChart.totals(acc)
	var level: float = AccountNum.f(ah["level"])
	var stars: float = 1.0 if off.has("stars") else AccountNum.f(ah["stars"])
	var pct: float = _b("pct")
	var p: Dictionary = {}
	p["hero"] = float(i)
	p["stars"] = stars
	p["heroLevel"] = level
	p["x"] = 0.0
	p["y"] = 0.0
	p["dx"] = 1.0
	p["dy"] = 0.0
	p["face"] = 1.0
	p["max"] = JsNum.math_max(_b("max_min"), _b("max_base") + AccountNum.or0(base.get("hp", null)) + _bonus(gear, tree, "hp")
			+ _b("hp_per_level") * (level - 1.0))
	p["armor"] = _bonus(gear, tree, "armor")
	p["regen"] = JsNum.math_max(0.0, _bonus(gear, tree, "regen")) / _b("regen_per")
	p["lives"] = _w(stars >= _b("lives_stars")) + _w(u.has("phoenix")) + _whole(gear, tree, "lives")
	p["damage"] = JsNum.math_max(_b("damage_min"), _b("damage_base") + _bonus(gear, tree, "atk"))
	p["dmgMul"] = JsNum.math_max(_b("dmg_mul_min"), 1.0 + _bonus(gear, tree, "dmg") / pct) * (1.0 + _b("dmg_per_level") * (level - 1.0)) \
			* (1.0 + _b("per_star") * (stars - 1.0))
	p["haste"] = JsNum.math_max(_b("haste_min"), 1.0 + _bonus(gear, tree, "haste") / pct)
	p["area"] = JsNum.math_max(_b("area_min"), 1.0 + _bonus(gear, tree, "area") / pct)
	p["count"] = _whole(gear, tree, "count")
	p["pierce"] = _whole(gear, tree, "pierce")
	p["crit"] = _b("crit_base") + AccountNum.or0(base.get("crit", null)) + _bonus(gear, tree, "crit") / pct
	p["critDmg"] = _b("crit_dmg_base") + _bonus(gear, tree, "critDmg") / pct
	var sp: float = AccountNum.f(base.get("speed", null)) if AccountNum.truthy(base.get("speed", null)) else 1.0
	p["speed"] = (_b("speed_base") + _bonus(gear, tree, "speed")) * sp
	p["dashCd"] = AccountContent.num(hero, "dash") * (1.0 - JsNum.math_min(_b("dash_cap"), _bonus(gear, tree, "dash")) / pct) \
			* (_b("swallow") if u.has("swallow") else 1.0)
	p["dashCharges"] = _b("dash_charges") + _whole(gear, tree, "dashCharges")
	p["pickup"] = _b("pickup_base") + _bonus(gear, tree, "pickup")
	p["xpMul"] = 1.0 + _bonus(gear, tree, "xp") / pct
	p["jadeFind"] = JsNum.math_min(_b("jade_cap"), JsNum.math_max(0.0, _bonus(gear, tree, "jade") / pct))
	p["luck"] = _bonus(gear, tree, "luck") / pct
	p["heroXpMul"] = 1.0 + _bonus(gear, tree, "heroXp") / pct
	p["rerolls"] = _whole(gear, tree, "rerolls")
	p["banishes"] = _whole(gear, tree, "banishes")
	p["weaponSlots"] = _b("weapon_slots") + _whole(gear, tree, "weaponSlots")
	p["passiveSlots"] = _b("passive_slots") + _whole(gear, tree, "passiveSlots")
	p["inscriptionSlots"] = _b("inscription_slots") + _whole(gear, tree, "inscriptionSlots")
	p["startLevel"] = _whole(gear, tree, "startLevel")
	p["wardCd"] = ward_cd(u, tree)
	p["enemyHp"] = JsNum.math_max(_b("enemy_hp_min"), 1.0 + _bonus(gear, tree, "enemyHp") / pct)
	var chart: Dictionary = c.ranks["chart"]
	p["sigStart"] = _b("sig_start") + _w(stars >= _b("sig_stars"))
	var start_with: PackedStringArray = PackedStringArray()
	p["startWith"] = start_with
	p["flags"] = PackedStringArray()
	p["uniques"] = u
	p["mods"] = []
	var talents: Array = [] if off.has("talents") else hero["talents"]
	for t: Variant in talents:
		var tal: Dictionary = t
		if level >= AccountContent.num(tal, "level"):
			var mods: Array = tal["mods"]
			apply(p, mods, "talent:" + str(tal["name"]))
	p["dashCd"] = JsNum.math_max(_b("dash_min"), AccountNum.f(p["dashCd"]))
	# Crit chance before a run stops at gear.json crit_start_cap (75%: the owner, 21 December 2026), after the
	# talents; inside the run the fight's crit_cap (100%) is the limit (Eagle Eye's +25% can reach it).
	p["crit"] = JsNum.math_min(AccountContent.num(c.gear2, "crit_start_cap"), AccountNum.f(p["crit"]))
	# Attack speed before a run stops at gear.json haste_start_cap (x1.75: the owner, 22 December 2026), the same way;
	# the items keep their substats, only the built hero is capped. In a run: data/fight/rules.json haste_cap.
	p["haste"] = JsNum.math_min(AccountContent.num(c.gear2, "haste_start_cap"), AccountNum.f(p["haste"]))
	p["max"] = JsNum.math_round(AccountNum.f(p["max"]) * (1.0 + _b("per_star") * (stars - 1.0)))
	p["hp"] = p["max"]
	# The starting weapon's rank (account.json rules.start: one more at 2 and at 4 stars, rank_cap at most); Signature
	# Drills (the chart's sig points) give it damage and attack speed instead, only when owned (account_ref.cjs).
	var st: Dictionary = c.start
	var rank: float = 1.0
	for at: Variant in st["rank_at"]:
		if stars >= AccountNum.f(at):
			rank += 1.0
	p["sigStart"] = JsNum.math_min(AccountContent.num(st, "rank_cap"), rank)
	var drills: float = chart_whole(tree, str(chart["sig"]))
	if drills > 0.0:
		p["sigDmg"] = AccountContent.num(st, "sig_dmg") * drills
		p["sigHaste"] = AccountContent.num(st, "sig_haste") * drills
	if chart_whole(tree, str(chart["bell"])) > 0.0:
		var sw: Array = c.build["start_with"]
		for id: Variant in sw:
			start_with.append(str(id))
		p["startWith"] = start_with
	# Armor (the chart's prestige layers): only on a hero who has some, last, so every other hero is built as before.
	var flat: float = _bonus(gear, tree, "armorFlat")
	if flat > 0.0:
		p["armorFlat"] = flat
	# Armor penetration (a charm's roll and Blade's major points), the same way: a share, at most armor_pen_max %.
	var pen: float = _bonus(gear, tree, "armorPen")
	if pen > 0.0:
		p["armorPen"] = JsNum.math_min(_b("armor_pen_max"), pen) / _b("pct")
	return p


## stats.js statApply on a built hero: each [stat, op, value] in order, recorded in p.mods under source.
static func apply(p: Dictionary, mods: Array, source: String) -> void:
	for e: Variant in mods:
		var m: Array = e
		var stat: String = m[0]
		var op: String = m[1]
		var value: Variant = m[2]
		match op:
			"+":
				p[stat] = AccountNum.or0(p.get(stat, null)) + AccountNum.f(value)
			"*":
				p[stat] = AccountNum.f(p.get(stat, null)) * AccountNum.f(value)
			"/":
				p[stat] = AccountNum.f(p.get(stat, null)) / AccountNum.f(value)
			"=":
				p[stat] = value
			"min":
				p[stat] = JsNum.math_min(AccountNum.f(p.get(stat, null)), AccountNum.f(value))
			"max":
				p[stat] = JsNum.math_max(AccountNum.f(p.get(stat, null)), AccountNum.f(value))
			"copy":
				p[stat] = p.get(str(value), null)
			"flag":
				var flags: PackedStringArray = p["flags"]
				if not flags.has(str(value)):
					flags.append(str(value))
				p["flags"] = flags
			_:
				push_error("HeroBuild: unknown op " + op)
				continue
		var rec: Array = p["mods"]
		rec.append({"stat": stat, "op": op, "value": value, "source": source})


## meta.js power(p): one rating for a built hero (the menus show it).
static func power(p: Dictionary) -> float:
	var w: Dictionary = AccountContent.shared().power
	var crit: float = 1.0 + JsNum.math_min(_n(w, "crit_cap"), _n(p, "crit")) * (_n(p, "critDmg") - 1.0)
	var volley: float = 1.0 + _n(w, "count") * _n(p, "count") + _n(w, "pierce") * _n(p, "pierce")
	var start_with: PackedStringArray = p["startWith"]
	var b: Dictionary = AccountContent.shared().build
	var arsenal: float = 1.0 + _n(w, "weapon_slot") * (_n(p, "weaponSlots") - AccountContent.num(b, "weapon_slots")) \
			+ _n(w, "passive_slot") * (_n(p, "passiveSlots") - AccountContent.num(b, "passive_slots")) \
			+ _n(w, "inscription_slot") * (_n(p, "inscriptionSlots") - AccountContent.num(b, "inscription_slots")) \
			+ _n(w, "sig") * (_n(p, "sigStart") - 1.0) + _n(w, "start_level") * _n(p, "startLevel") \
			+ _n(w, "start_with") * float(start_with.size())
	var offence: float = _n(p, "damage") * _n(p, "dmgMul") * crit * _n(p, "haste") * volley * sqrt(_n(p, "area")) \
			* arsenal / _n(p, "enemyHp")
	var ward: float = _n(p, "wardCd")
	# Armor counts as more health: max / (1 - its share of a hit of armor_flat_hit, as the fight takes it).
	var mx: float = _n(p, "max")
	var flat: float = _n(p, "armorFlat")
	if flat > 0.0:
		mx = mx / (1.0 - JsNum.math_min(_n(w, "armor_flat_cap"), flat / (flat + _n(w, "armor_flat_k") * _n(w, "armor_flat_hit"))))
	var toughness: float = mx * (1.0 + _n(w, "lives") * _n(p, "lives")) \
			/ (1.0 - JsNum.math_min(_n(w, "armor_cap"), _n(p, "armor")) / AccountContent.num(b, "pct")) \
			+ _n(p, "regen") * _n(w, "regen") + (_n(w, "ward") / ward if AccountNum.truthy(ward) else 0.0)
	var mobility: float = _n(p, "speed") * _n(w, "speed") + _n(w, "charge") * (_n(p, "dashCharges") - 1.0)
	return JsNum.math_round(offence * _n(w, "offence") + toughness * _n(w, "toughness") + mobility)


## The built hero as the fight's start takes it: "=" for every stat the fight's sheet holds, then the flags.
static func fight_mods(p: Dictionary) -> Array:
	var out: Array = []
	for key: Variant in p:
		if FIGHT_STATS.has(key):
			out.append([FIGHT_STATS[key], "=", AccountNum.f(p[key])])
	var flags: PackedStringArray = p["flags"]
	for fl: String in flags:
		out.append(["flags", "flag", fl])
	return out
