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


func test_zone_timing_and_ward_state() -> void:
	var f: Fight = Fight.new(17, 0, 0)
	var h: FightHero = f.heroes[0]
	h.stats.values["damage"] = 20.0
	h.stats.values["dmg_mul"] = 1.0
	f.world.values["hero_dmg"] = 1.0
	for id: String in ["ashseal", "u_brush_talisman"]:
		var zone: Dictionary = AbilityStats.rows(f, {"kind": "union", "id": id, "level": 0})
		eq(zone["Damage per tick"], "12" if id == "ashseal" else "10", id + " field damage")
		eq(zone["Tick interval"], "0.5 s", id + " keeps fractional seconds")
		ok(not zone.has("Fires per bond"), id + " avoids treating a duration as a count")
	var slot: Dictionary = {"kind": "passive", "id": "shield", "level": 1}
	h.ward = true
	h.ward_t = 15.0
	var ward: Dictionary = AbilityStats.rows(f, slot)
	eq(ward["Ward"], "Active", "initial ward is active despite a full timer")
	ok(not ward.has("Ready in"), "active ward hides timer")
	h.ward = false
	h.ward_t = 2.75
	ward = AbilityStats.rows(f, slot)
	eq(ward["Ready in"], "2.75 s", "spent ward shows remaining cooldown")
	ok(not ward.has("Ward"), "spent ward no longer shows active")


func test_conditional_bonuses() -> void:
	var f: Fight = Fight.new(17, 0, 0)
	var banner: Dictionary = AbilityStats.rows(f, {"kind": "passive", "id": "banner", "level": 2})
	eq(banner["Move speed after roar"], "+6%", "banner speed scales with rank")
	var calm: Dictionary = AbilityStats.rows(f, {"kind": "passive", "id": "calm", "level": 3})
	eq(calm["Linger after moving"], "0.75 s", "quiet mind linger scales with rank")
	var dew: Dictionary = AbilityStats.rows(f, {"kind": "passive", "id": "dew", "level": 2})
	eq(dew["Base heal per rank"], "45", "heal is paid on each pick")
	for lv: int in [2, 3]:
		var frost: Dictionary = AbilityStats.rows(f, {"kind": "inscription", "id": "frost", "level": lv})
		eq(frost.get("Damage vs frozen", ""), "+20%" if lv == 3 else "", "vulnerability unlocks at rank three")
	var parry: Dictionary = AbilityStats.rows(f, {"kind": "weapon", "id": "parry", "level": 4})
	eq(parry["Guard recharge"], AbilityStats._secs(ArmsHero4.parry_cd(f, f.heroes[0], 4)), "guard uses its own recharge rule")
