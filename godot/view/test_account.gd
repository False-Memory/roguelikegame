class_name TestAccount
extends RefCounted
## Stand-in for the account slice in the test build: the heroes and stages the menu shows (data/account/roster.json)
## and the stat changes a fresh account's hero brings into a fight (level 1, one star, no gear, no Meridian Chart:
## the JavaScript game's buildHero for such an account). Everything is open; unlocks come with the account slice.

const ROSTER: String = "res://data/account/roster.json"

static var _roster: Dictionary = {}


static func roster() -> Dictionary:
	if _roster.is_empty():
		var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(ROSTER))
		if parsed.ok and parsed.value is Dictionary:
			_roster = parsed.value
	return _roster


static func heroes() -> Array:
	return roster().get("heroes", [])


static func stages() -> Array:
	return roster().get("stages", [])


static func hero(i: int) -> Dictionary:
	var all: Array = heroes()
	return all[i] if i >= 0 and i < all.size() else {}


static func hero_name(i: int) -> String:
	return str(hero(i).get("name", "Hero %d" % (i + 1)))


static func hero_color(i: int) -> Color:
	return Color.html(str(hero(i).get("color", "#ffffff")))


static func stage_name(i: int) -> String:
	var all: Array = stages()
	if i < 0 or i >= all.size():
		return "Stage %d" % (i + 1)
	var s: Dictionary = all[i]
	return str(s.get("name", ""))


static func stage_info(i: int) -> String:
	var all: Array = stages()
	if i < 0 or i >= all.size():
		return ""
	var s: Dictionary = all[i]
	return str(s.get("info", ""))


## The stat changes for hero i of a fresh account, in the fight's stat names (buildHero: max 100 + hp, speed
## 195 x speed, crit 0.05 + crit, the hero's own Wind Step recharge).
static func hero_mods(i: int) -> Array:
	var h: Dictionary = hero(i)
	var base: Dictionary = h.get("base", {})
	var mods: Array = []
	if h.has("dash"):
		mods.append(["dash_cd", "=", FightData.num(h, "dash")])
	if base.has("hp"):
		mods.append(["max", "+", FightData.num(base, "hp")])
	if base.has("speed"):
		mods.append(["speed", "*", FightData.num(base, "speed")])
	if base.has("crit"):
		mods.append(["crit", "+", FightData.num(base, "crit")])
	return mods
