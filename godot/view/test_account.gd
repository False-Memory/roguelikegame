class_name TestAccount
extends RefCounted
## The test build's roster: the heroes and stages the menu shows (data/account/roster.json), and the account read from
## a save file named on the command line (only read, never written). The saved account itself is GameMain's, kept by
## SaveStore.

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
	if i < 0 or all.is_empty():
		return "Stage %d" % (i + 1)
	if i >= all.size():
		# The endless stages past the sixth: their look's name and the round (FightData.stage_name, endless.json).
		var look: Dictionary = all[posmod(i, all.size())]
		return FightData.shared().stage_name(i, str(look.get("name", "")))
	var s: Dictionary = all[i]
	return str(s.get("name", ""))


static func stage_info(i: int) -> String:
	var all: Array = stages()
	if i < 0 or all.is_empty():
		return ""
	if i >= all.size():
		# endless.json info: the look's name, foe health and damage against the first stage's, the Jade bonus.
		var fd: FightData = FightData.shared()
		var st: FightData.StageRules = fd.stage_rules(i)
		return str(fd.endless.get("info", "")).replace("{look}", str((all[posmod(i, all.size())] as Dictionary).get("name", ""))) \
				.replace("{hp}", times_text(st.hp)).replace("{dmg}", times_text(st.dmg)) \
				.replace("{jade}", str(roundi(RunBank.stage_jade(i) * 100.0)))
	var s: Dictionary = all[i]
	return str(s.get("info", ""))


## A multiplier for the stage line: 2.6, 396.1, 37.5M; past a trillion as 1.2e15.
static func times_text(v: float) -> String:
	if v < 10000.0:
		return "%.1f" % v
	var units: Array = ["k", "M", "B", "T"]
	var x: float = v
	for u: Variant in units:
		x /= 1000.0
		if x < 1000.0:
			return "%.1f%s" % [x, str(u)]
	var e: int = floori(log(v) / log(10.0))
	return "%.1fe%d" % [v / pow(10.0, e), e]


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
