extends PortTest
## The in-run level curve (Loot.goal_at, data/fight/loot.json level_curve; the owner, 22 December 2026: steeper, so
## that a 5-minute stage gives at least two awakened weapons but does not fill and max every slot). With
## Fight.use_js_pace the JavaScript game's line stays: 5 more qi for every level.

const Bot: GDScript = preload("res://tests/levels/support_bot.gd")


func _curve() -> Dictionary:
	return FightData.shared().loot["level_curve"]


## The curve's formula worked out here from the data: floor((base + step x (level - 1)) x growth^(level - 1)).
func _want(level: int) -> float:
	var c: Dictionary = _curve()
	var m: float = 1.0
	for i: int in level - 1:
		m *= FightData.num(c, "growth")
	return floorf((FightData.num(c, "base") + FightData.num(c, "step") * float(level - 1)) * m)


func test_the_paced_curve_comes_from_the_data() -> void:
	var f: Fight = Fight.new(3, 0, 0)
	ok(f.paced, "a 5-minute stage")
	ok(FightData.num(_curve(), "on") > 0.0, "the curve is on")
	ok(FightData.num(_curve(), "growth") > 1.0, "it grows faster than a line")
	var table: PackedStringArray = PackedStringArray()
	var last: float = 0.0
	for lv: int in range(1, 101):
		var g: float = Loot.goal_at(f, lv)
		eq(g, _want(lv), "level %d needs %s" % [lv, g])
		ok(g > last, "level %d needs more than level %d" % [lv, lv - 1])
		ok(g >= 5.0 * float(lv), "level %d needs at least the old line's %d" % [lv, 5 * lv])
		last = g
		if [5, 10, 20, 30, 40, 50].has(lv):
			table.append("L%d %d (was %d)" % [lv, int(g), 5 * lv])
	eq(f.heroes[0].goal, _want(1), "a hero starts with level 1's goal")
	print("CURVE ", ", ".join(table))


func test_a_level_up_takes_the_next_goal() -> void:
	var f: Fight = Fight.new(3, 0, 0)
	var h: FightHero = f.heroes[0]
	for i: int in 30:
		Loot.level_up(f, h)
		eq(h.goal, _want(h.level), "level %d's goal" % h.level)
	# Qi enough for several levels is taken one level a step, each at its own goal.
	var g: Fight = Fight.new(3, 0, 0)
	var k: FightHero = g.heroes[0]
	k.xp = _want(1) + _want(2) + _want(3)
	for i: int in 3:
		Loot.check_levels(g)
	eq(k.level, 4, "three levels from their qi")
	eq(k.xp, 0.0, "none left over")


func test_the_javascript_pace_keeps_the_line() -> void:
	var f: Fight = Fight.new(3, 0, 0)
	f.use_js_pace()
	var h: FightHero = f.heroes[0]
	eq(h.goal, 5.0, "level 1 needs 5")
	for i: int in 60:
		Loot.level_up(f, h)
		eq(h.goal, 5.0 * float(h.level), "level %d needs %d, as in the JavaScript game" % [h.level, 5 * h.level])
	# Levels a hero starts with (start_level) are taken before use_js_pace: the goal is set back to the line.
	var s: Fight = Fight.new(3, 0, 0, [["start_level", "=", 4.0]])
	eq(s.heroes[0].level, 5, "four levels at the start")
	eq(s.heroes[0].goal, _want(5), "the paced curve's goal")
	s.use_js_pace()
	eq(s.heroes[0].goal, 25.0, "the line's goal after use_js_pace")
	# The incremental line of the JavaScript game (goal += goal_step from goal) gives the same bits.
	var line: float = FightData.num(FightData.shared().loot, "goal")
	for lv: int in range(1, 201):
		eq_bits(Loot.goal_at(f, lv), line, "level %d on the line" % lv)
		line += FightData.num(FightData.shared().loot, "goal_step")


## A stage-1 run of the stand-in player (support_bot.gd: walks to the qi, takes the card nearest an awakening,
## kept alive) reaches two awakened weapons by 5:00 and does not fill and max every slot.
func test_a_five_minute_stage_gives_two_awakenings_but_not_everything() -> void:
	var lines: PackedStringArray = PackedStringArray()
	for hero_i: int in [0, 4]:
		var r: Dictionary = Bot.call("run", 1, 0, hero_i, 300.0)
		var awk: int = r["awk300"]
		var maxed: float = r["maxed"]
		ok(awk >= 2, "hero %d: %d weapons awakened by 5:00" % [hero_i, awk])
		ok(maxed < 0.0, "hero %d: not every slot filled and maxed by 5:00 (maxed at %s s)" % [hero_i, maxed])
		lines.append("hero %d: level %s at 5:00, %d awakened (%s)" % [hero_i, str(r["l300"]), awk, str(r["awk_at"])])
	print("RUN ", "; ".join(lines))
