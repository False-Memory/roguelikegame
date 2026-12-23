extends PortTest


func test_all_arts_have_stats() -> void:
	var f: Fight = Fight.new(13, 0, 0)
	var h: FightHero = f.heroes[0]
	for id: String in f.data.arts:
		var art: Dictionary = f.data.arts[id]
		var cap: int = int(FightData.num(art, "max"))
		for lv: int in range(1, cap + 1):
			if lv == cap and art["kind"] == "weapon":
				h.armory.awake[id] = true
			var rows: Dictionary = AbilityStats.rows(f, {"kind": art["kind"], "id": id, "level": lv})
			ok(not rows.is_empty(), "%s level %d has live stats" % [id, lv])
	for u: Dictionary in f.data.all_unions():
		var rows: Dictionary = AbilityStats.rows(f, {"kind": "union", "id": u["id"], "level": 0})
		ok(not rows.is_empty(), "%s has live stats" % u["id"])


func test_hit_modifiers_and_effect_conditions() -> void:
	var f: Fight = Fight.new(17, 0, 0)
	var h: FightHero = f.heroes[0]
	h.stats.values["damage"] = 20.0
	h.stats.values["start_dmg"] = 50.0
	h.stats.values["dmg_mul"] = 1.25
	f.world.values["hero_dmg"] = 0.8
	var sword: Dictionary = AbilityStats.rows(f, {"kind": "weapon", "id": "sword", "level": 2})
	eq(sword["Normal hit"], "36", "sword includes starting bonus, level, hero and world multipliers")
	var dome: Dictionary = AbilityStats.rows(f, {"kind": "weapon", "id": "hush", "level": 5})
	eq(dome["Dome per tick"], "6", "dome damage uses its own level scaling")
	h.armory.awake["hush"] = true
	dome = AbilityStats.rows(f, {"kind": "weapon", "id": "hush", "level": 5})
	eq(dome["Dome per tick"], "10", "awakened dome rounds once at the hit")
	var volt: Dictionary = AbilityStats.rows(f, {"kind": "inscription", "id": "volt", "level": 3})
	eq(volt["Arc chance"], "20%", "arc chance at third rank")
	eq(volt["Arc damage"], "70% of hit", "arcs depend on the triggering hit")
	var thread: Dictionary = AbilityStats.rows(f, {"kind": "passive", "id": "thread", "level": 3})
	eq(thread["Extra pierce"], "+2", "only earned flat effects")
	eq(thread["Damage multiplier"], "×1.08", "only earned multipliers")
