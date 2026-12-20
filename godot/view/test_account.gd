class_name TestAccount
extends RefCounted
## The test build's account: the heroes and stages the menu shows (data/account/roster.json), and the account a fight's
## hero is built from (godot/account/: SaveClean, HeroBuild). The account is fresh, or read from a save file named
## on the command line; it is only read, never written. Everything stays open in the menu: unlocks come with the menus.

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


## The account for the test build: the save file named by --account=<path> among the user arguments (Godot ... --
## --account=C:/saves/mine.json), cleaned as the JavaScript game cleans it, else a fresh account. Only read: a save
## from a newer version is played as read, and nothing is ever written back.
static func load_account(args: PackedStringArray) -> Dictionary:
	var cleaner: SaveClean = SaveClean.new()
	for a: String in args:
		if a.begins_with("--account="):
			var path: String = a.substr("--account=".length())
			if not FileAccess.file_exists(path):
				print("ACCOUNT %s not found: playing a fresh account" % path)
				return cleaner.fresh()
			var r: SaveClean.Read = cleaner.read(FileAccess.get_file_as_string(path))
			print("ACCOUNT %s read as %s (version %d)" % [path, r.status, int(r.version)])
			return r.account
	return cleaner.fresh()
