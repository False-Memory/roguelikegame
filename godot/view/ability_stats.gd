class_name AbilityStats
extends RefCounted
## Inspector snapshot. No rolls or kit calls. Hits are ordinary hits on an unarmored,
## unmarked target. The run tally separately records actual health removed.

static func rows(f: Fight, slot: Dictionary) -> Dictionary:
	var h: FightHero = f.heroes[0]
	var id: String = str(slot["id"])
	var lv: int = slot["level"]
	match str(slot["kind"]):
		"passive":
			return _passive(f, h, id, lv)
		"inscription":
			return _inscription(f, h, id, lv)
		"union":
			return _union(f, h, id)
	return _weapon(f, h, id, lv)


static func _num(value: float) -> String:
	return String.num(value, 3).trim_suffix(".0")


static func _pct(value: float) -> String:
	return _num(value * 100.0) + "%"


static func _secs(value: float) -> String:
	return _num(value) + " s"


static func _hit(f: Fight, h: FightHero, raw: float) -> String:
	var mul: float = ArmsWide.hit_mul(f, h) if h.armory.wide else 1.0
	return str(int(maxf(1.0, JsNum.math_round(raw * mul * h.stats.get_stat("dmg_mul") * f.world.get_stat("hero_dmg")))))


static func _weapon(f: Fight, h: FightHero, id: String, lv: int) -> Dictionary:
	var g: Dictionary = f.data.weapons[id]
	var awake: bool = h.armory.awake.has(id)
	var base: float = Arms.base(f, h, id)
	var step: float = Arms._step_mul(f, lv, id)
	var count: float = h.stats.get_stat("count")
	var dmg: float = base * AccountNum.f(g.get("mul", 1.0)) * step
	var label: String = "Normal hit"
	var cd: float = AccountNum.f(g.get("cd", 0.0))
	var rate: float = h.haste()
	var w: WeaponState = h.ws.get(id)
	var extra: Dictionary = {}
	if id in ["sword", "fan", "staff", "daggers", "guqin", "brush", "ringdao"] or id in f.data.wide_order:
		rate = Arms._haste(f, h, lv)
	if id == h.armory.start_id:
		rate *= Arms._start_fast(h)
	if awake and id in ["ribbon", "bell", "palm", "hush", "crane", "cymbals", "hooks"]:
		dmg *= FightData.num(g, "awake_mul")
	match id:
		"sword":
			dmg = base * (FightData.num(g, "dmg2") if lv >= 2 else 1.0)
			extra["Blades per volley"] = str((2 if lv >= 3 else 1) + int(count))
			if awake:
				extra["Heaven blade"] = _hit(f, h, dmg * FightData.num(g, "awake_mul"))
		"fan":
			extra["Petals per volley"] = str(int(FightData.num(g, "n")) + (1 if lv >= 3 else 0) + int(count))
			if h.flags.has("fanReturn"):
				extra["Returning petal"] = _hit(f, h, dmg * FightData.num(g, "return_mul"))
		"staff":
			dmg = (base + FightData.num(g, "add") + FightData.num(g, "per_count") * count) * step
		"daggers":
			dmg = Arms.dagger_dmg(f, h, lv)
		"guqin":
			if (w != null and w.still >= FightData.num(g, "still_secs")) or h.calm > 0.0:
				rate *= FightData.num(g, "still_fast")
		"brush":
			label = "Flick damage"
			dmg = base * FightData.num(g, "flick_mul") * step
			extra["Ink per tick"] = _hit(f, h, base * FightData.num(g, "dot_mul") * step)
			if w != null and w.still >= FightData.num(g, "still_secs"):
				cd = FightData.num(g, "cd_still")
		"ringdao":
			dmg = Arms.ring_dmg(f, h, lv)
		"spirit":
			var blades: float = FightData.num(g, "awake_n" if awake else ("n4" if lv >= 4 else "n"))
			rate *= 1.0 + FightData.num(g, "per_blade") * (blades - 1.0)
			if lv >= 3:
				cd *= FightData.num(g, "cd3")
			extra["Orbiting blades"] = _num(blades)
		"hammer":
			cd = 0.0
		"ribbon":
			if lv >= 5:
				rate *= FightData.num(g, "fast5")
		"quake":
			if lv >= 4:
				cd *= FightData.num(g, "cd4")
		"shade":
			var dagger_lv: int = h.armory.weapons.get("daggers", 1)
			dmg = Arms.dagger_dmg(f, h, dagger_lv) * step
			cd = 0.0
		"bell", "palm":
			if lv >= 5:
				cd = FightData.num(g, "cd5")
			if id == "palm" and awake:
				cd *= FightData.num(g, "awake_cd")
		"knives":
			dmg = base * FightData.num(g, "mul") * (FightData.num(g, "dmg3") if lv >= 3 else 1.0)
		"gourd":
			label = "Splash damage"
			dmg = base * step * FightData.num(g, "splash_mul")
			extra["Pool per tick"] = _hit(f, h, base * step * FightData.num(g, "pool_mul"))
		"kite":
			label = "Contact damage"
			extra["Pool per tick"] = _hit(f, h, dmg * FightData.num(g, "pool_mul"))
			dmg *= FightData.num(g, "touch_mul")
			cd = FightData.num(g, "every") * (FightData.num(g, "every3") if lv >= 3 else 1.0)
		"censer":
			label = "Smoke per tick"
			extra["Tick interval"] = _secs(FightData.num(g, "every"))
		"needle":
			label = "Plant damage"
			extra["Recall damage"] = _hit(f, h, base * step * FightData.num(g, "recall_mul"))
		"parasol", "thorn":
			if lv >= 4:
				cd = FightData.num(g, "cd4")
			if id == "parasol":
				label = "Damage per tick"
				extra["Closing strike"] = _hit(f, h, base * step * FightData.num(g, "snap_mul"))
		"lantern":
			label = "Beam per tick"
			dmg *= 1.0 + FightData.num(g, "per_count") * count
		"chord":
			label = "Full charge"
			dmg = base * (FightData.num(g, "lo") + FightData.num(g, "hi")) * step * (1.0 + FightData.num(g, "per_count") * count)
			extra["Current charge"] = _pct(w.charge if w != null else 0.0)
		"hush":
			label = "Dome per tick"
			extra["Tick interval"] = _secs(FightData.num(g, "every"))
			extra["Current radius"] = _num(w.dome_r if w != null else 0.0)
		"loop":
			label = "Single foe enclosed"
			dmg *= (1.0 + FightData.num(g, "per_n")) * (1.0 + FightData.num(g, "per_count") * count)
		"writ":
			label = "Verdict damage"
			var streak: int = mini(int(FightData.num(g, "streak_most")), w.streak) if lv >= 4 and w != null else 0
			dmg = base * FightData.num(g, "verdict") * step * (1.0 + FightData.num(g, "streak") * streak) * (1.0 + FightData.num(g, "per_count") * count)
		"ram":
			label = "Full momentum"
			dmg = (base * (FightData.num(g, "mul") + FightData.num(g, "mul_m")) + FightData.num(g, "per_count") * count) * step
			cd = 0.0
		"parry":
			extra["Guard recharge"] = _secs(ArmsHero4.parry_cd(f, h, lv))
			dmg += FightData.num(g, "per_count") * count
			cd = 0.0
	var out: Dictionary = {label: _hit(f, h, dmg)}
	if cd > 0.0 and rate > 0.0:
		out["Cooldown"] = _secs(cd / rate)
	out.merge(extra)
	return out


static func _union(f: Fight, h: FightHero, id: String) -> Dictionary:
	if f.data.wide_union_by_id.has(id):
		var u: Dictionary = f.data.wide_union_by_id[id]
		var bond: Dictionary = u["bond"]
		var damage: String = _hit(f, h, Arms.base(f, h, id) * FightData.num(bond, "mul"))
		var component: String = "×" + _num(FightData.num(u, "part_mul"))
		if bond["type"] == "zone":
			return {"Damage per tick": damage, "Tick interval": _secs(FightData.num(bond, "every")),
				"Field duration": _secs(FightData.num(bond, "life")), "Component damage": component}
		return {"Bond hit": damage, "Fires per bond": _num(FightData.num(bond, "every")), "Component damage": component}
	var g: Dictionary = f.data.weapons[id]
	var base: float = h.stats.get_stat("damage") if id in ["tribulation", "wildfire", "halberd", "tempest"] else ArmsUnion._hero_dmg(f, h)
	var key: String = str({"wildfire": "pool_mul", "briar": "burst_mul", "inksea": "sea_mul", "ledger": "blast", "gallop": "cleave"}.get(id, "mul"))
	var label: String = str({"wildfire": "Pool per tick", "briar": "Burst blade", "inksea": "Sea per tick", "ledger": "Blast damage",
		"gallop": "Cleave damage", "echo": "Dome per tick", "dawn": "Beam per tick", "gate": "Base cleave"}.get(id, "Normal hit"))
	if id == "dawn":
		base += FightData.num(g, "flat") + FightData.num(g, "per_count") * h.stats.get_stat("count")
	return {label: _hit(f, h, base * FightData.num(g, key))}


static func _inscription(f: Fight, h: FightHero, id: String, lv: int) -> Dictionary:
	var d: float = h.stats.get_stat("damage")
	match id:
		"flame":
			return {"Burn per second": _pct(Afflict._at(f, "flame", lv)) + " of hit", "Burn duration": _secs(Afflict._n(f, "flame_secs3" if lv >= 3 else "flame_secs"))}
		"frost":
			var frost: Dictionary = {"Chill": _secs(Afflict._n(f, "frost_slow") + Afflict._n(f, "frost_per") * lv), "Freeze chance": _pct(Afflict._at(f, "freeze", lv)),
				"Freeze duration": _secs(Afflict._n(f, "ice_secs"))}
			if lv >= 3:
				frost["Damage vs frozen"] = "+" + _pct(Afflict._n(f, "ice_vuln"))
			return frost
		"volt":
			return {"Arc chance": _pct(Afflict._at(f, "volt", lv)), "Arc damage": _pct(Afflict._n(f, "volt_mul3" if lv >= 3 else "volt_mul")) + " of hit", "Max jumps": str(lv + 1)}
		"venom":
			return {"Base poison / stack / s": _num(d * Afflict._n(f, "venom_tick")), "Max stacks": _num(Afflict._at(f, "venom_most", lv)),
				"Vulnerability per stack": _pct(Afflict._n(f, "venom_vuln3" if lv >= 3 else "venom_vuln"))}
		"gale":
			return {"Knockback": _num(Afflict._n(f, "gale_push") + Afflict._n(f, "gale_per") * lv), "Shot speed & size": "+" + _pct(Arms._sh(f, "gale") * lv)}
		"blood":
			return {"Bleed per second": _pct(ArmsWide._wat(f, "blood", lv)) + " of hit", "Duration": _secs(ArmsWide._w(f, "blood_secs")),
				"Base heal per bleeding kill": _num(ArmsWide._wat(f, "blood_heal", lv))}
		"earth":
			return {"Root chance": _pct(ArmsWide._wat(f, "earth", lv)), "Root duration": _secs(ArmsWide._w(f, "earth_secs")), "Per-foe cooldown": _secs(ArmsWide._w(f, "earth_cd"))}
		"moon":
			return {"Moonlight damage": _pct(ArmsWide._wat(f, "moon", lv)) + " of critical hit", "Reach": _num(ArmsWide._w(f, "moon_reach"))}
		"spiritchant":
			return {"Blade chance": _pct(ArmsWide._wat(f, "chant", lv)), "Blade damage": _pct(ArmsWide._w(f, "chant_mul")) + " of hit"}
		"shadow":
			return {"Death burst": _hit(f, h, d * ArmsWide._wat(f, "shadow", lv)), "Mark duration": _secs(ArmsWide._w(f, "shadow_secs"))}
	return {}


static func _passive(f: Fight, h: FightHero, id: String, lv: int) -> Dictionary:
	var fx: Dictionary = f.data.passive_fx[id]
	var d: float = h.stats.get_stat("damage")
	var out: Dictionary = {}
	# Accumulate earned effects only. A floor (e.g. Wind Step) applies to the
	# combined stat, so report its actual value below instead of multiplying rates.
	var labels: Dictionary = {"damage": "Base damage", "haste": "Attack speed bonus", "count": "Extra projectiles", "max": "Max health",
		"pickup": "Pickup range", "area": "Area", "speed": "Move speed", "xp_mul": "Qi gain", "armor": "Reduction bonus",
		"crit": "Crit chance bonus", "crit_dmg": "Crit damage bonus", "pierce": "Extra pierce", "dash_charges": "Extra Wind Steps", "dmg_mul": "Damage multiplier"}
	var gains: Dictionary = {}
	var levels: Array = fx.get("levels", [])
	for rank: int in lv:
		var mods: Array = levels[rank] if rank < levels.size() else fx.get("each", [])
		for mod: Array in mods:
			var stat: String = str(mod[0])
			if stat == "dash_cd":
				out["Wind Step cooldown"] = _secs(h.stats.get_stat(stat))
			elif mod[1] == "+":
				gains[stat] = AccountNum.f(gains.get(stat, 0.0)) + AccountNum.f(mod[2])
			elif mod[1] == "*":
				gains[stat] = AccountNum.f(gains.get(stat, 1.0)) * AccountNum.f(mod[2])
	for stat: String in gains:
		var val: float = gains[stat]
		var label: String = str(labels.get(stat, stat.capitalize()))
		if stat == "dmg_mul":
			out[label] = "×" + _num(val)
		elif stat in ["haste", "area", "xp_mul", "crit", "crit_dmg"]:
			out[label] = "+" + _pct(val)
		else:
			out[label] = "+" + _num(val) + ("%" if stat == "armor" else "")
	match id:
		"dew":
			out["Base heal per rank"] = _num(FightData.num(fx, "heal"))
		"lotus":
			out["Heal chance per kill"] = _pct(Afflict._n(f, "lotus") * lv)
			out["Base healing"] = _num(Afflict._n(f, "lotus_heal"))
		"shield":
			out["Ward cooldown"] = _secs(h.stats.get_stat("ward_cd"))
			if h.ward:
				out["Ward"] = "Active"
			else:
				out["Ready in"] = _secs(maxf(0.0, h.ward_t))
		"rhythm":
			out["Current haste bonus"] = _pct(h.flow_haste)
			out["At full flow"] = _pct(Arms._n(f, "rhythm", "per_lv") * lv)
		"goldbell":
			out["Reflected damage"] = _hit(f, h, d * (Arms._n(f, "goldbell", "base") + Arms._n(f, "goldbell", "per_lv") * lv))
		"mark":
			out["Marked target bonus"] = _pct(Arms._sh(f, "mark") * lv)
			out["Ordinary foe HP threshold"] = _pct(Arms._sh(f, "mark_hp"))
		"calm":
			out["Current bonus"] = _pct(h.calm_mul - 1.0)
			out["While still"] = _pct(Arms._n(f, "stillness", "calm") * lv)
			out["Linger after moving"] = _secs(Arms._n(f, "stillness", "linger") * lv)
		"inkstone":
			out["Damage vs slowed"] = _pct(Arms._n(f, "inkstone", "slowed") * lv)
		"banner":
			out["Current damage bonus"] = _pct(h.banner_mul - 1.0)
			out["Move speed after roar"] = "+" + _pct(Arms._n(f, "banner", "speed") * lv)
			out["Damage after roar"] = _pct(Arms._n(f, "banner", "dmg") * lv)
			out["Duration"] = _secs(Arms._n(f, "banner", "secs"))
		"tortoise":
			out["Base healing per second"] = _num(FightData.num(fx, "per") * lv)
			out["Delay after hit"] = _secs(FightData.num(fx, "wait"))
		"pineroot":
			out["Current reduction bonus"] = _num(ArmsWide.armor_add(f, h)) + "%"
			out["While still"] = _num(FightData.num(fx, "per") * lv) + "%"
		"wolf":
			out["Current haste bonus"] = _pct(h.wolf_haste)
			out["Stacks"] = "%d / %d" % [h.wolf_n, int(FightData.num(fx, "most"))]
		"meridian":
			out["Current damage bonus"] = _pct(ArmsWide.hit_mul(f, h) - 1.0)
			out["Below %s HP" % _pct(FightData.num(fx, "below"))] = _pct(FightData.num(fx, "per") * lv)
		"cranestep":
			out["Feather burst"] = _hit(f, h, d * (FightData.num(fx, "mul") + FightData.num(fx, "per") * lv))
	return out
