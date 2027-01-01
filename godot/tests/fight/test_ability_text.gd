extends PortTest
## The words on the level-up cards against the numbers the fight uses. From level 2 a card shows that level's line
## alone, so each line has to make sense without the ones before it.

# Weapons whose damage does not come from the level steps: the sword and the knives have their own, the clone's are
# shares of the daggers' damage.
const OWN_DAMAGE: Array[String] = ["sword", "knives", "shade"]


func test_every_level_has_a_full_line() -> void:
	var d: FightData = FightData.shared()
	for id: String in d.arts:
		var a: Dictionary = d.arts[id]
		var levels: Array = a["levels"]
		eq(levels.size(), int(FightData.num(a, "max")), "%s has a line for every level" % id)
		if str(a["kind"]) != "inscription":
			continue
		for i: int in levels.size():
			ok(str(levels[i]).split(" ", false).size() >= 5, "%s level %d says what it does: %s" % [id, i + 1, levels[i]])


func test_damage_lines_match_the_steps() -> void:
	var d: FightData = FightData.shared()
	var re: RegEx = RegEx.create_from_string("\\+(\\d+)% damage(?! reduction)")
	var seen: int = 0
	for id: String in d.arts:
		var a: Dictionary = d.arts[id]
		if str(a["kind"]) != "weapon" or OWN_DAMAGE.has(id):
			continue
		var g: Dictionary = d.weapons[id]
		if not g.has("steps"):
			g = d.weapons["shared"]
		var steps: Array = g["steps"]
		var levels: Array = a["levels"]
		for lv: int in range(2, levels.size() + 1):
			var was: float = steps[lv - 1]
			var now: float = steps[lv]
			var m: RegExMatch = re.search(str(levels[lv - 1]))
			var said: int = m.get_string(1).to_int() if m != null else 0
			eq(said, roundi((now - was) * 100.0), "%s level %d: the damage it promises" % [id, lv])
			seen += 1
	ok(seen > 100, "the weapons were read")


func test_inscription_lines_carry_their_numbers() -> void:
	var d: FightData = FightData.shared()
	var wide: Dictionary = d.weapons["wide"]
	var key: Dictionary = {"blood": "blood", "earth": "earth", "moon": "moon", "spiritchant": "chant", "shadow": "shadow"}
	for id: String in key:
		var a: Dictionary = d.arts[id]
		var levels: Array = a["levels"]
		var list: Array = wide[key[id]]
		for lv: int in range(1, levels.size() + 1):
			var n: float = list[lv]
			ok(str(levels[lv - 1]).contains("%d%%" % roundi(n * 100.0)), "%s level %d names its number" % [id, lv])
