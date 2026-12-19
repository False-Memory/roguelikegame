class_name FightData
extends RefCounted
## All the numbers the fight needs, loaded from the JSON files in res://data/. The fight never reads files itself,
## so a server can load this once and share it between many fights.

const HEROES_PATH: String = "res://data/heroes.json"
const FOES_PATH: String = "res://data/foes.json"

var heroes: Array[HeroDef] = []
var dash_speed: float = 0.0
var dash_time: float = 0.0
var foes: Array[FoeDef] = []
var foe_rules: FoeRules = FoeRules.new()


static func load_default() -> FightData:
	var d: FightData = FightData.new()
	var root: Dictionary = read_json(HEROES_PATH)
	var base: Dictionary = root.get("base", {})
	var base_speed: float = num(base, "speed", 0.0)
	var radius: float = num(base, "radius", 0.0)
	d.dash_speed = num(base, "dash_speed", 0.0)
	d.dash_time = num(base, "dash_time", 0.0)
	var base_hp: float = num(base, "hp", 100.0)
	var list: Array = root.get("heroes", [])
	for item: Variant in list:
		var h: Dictionary = item
		var def: HeroDef = HeroDef.new()
		def.id = str(h.get("id", ""))
		def.display_name = str(h.get("name", ""))
		def.weapon_id = str(h.get("weapon_id", ""))
		def.color = Color.html(str(h.get("color", "#ffffff")))
		def.speed = base_speed * num(h, "speed_mul", 1.0)
		def.radius = radius
		def.dash_cd = num(h, "dash_cd", 0.0)
		def.max_hp = maxf(10.0, base_hp + num(h, "hp_bonus", 0.0))   # meta.js buildHero: Math.max(10, 100+base.hp+...)
		d.heroes.append(def)
	if d.heroes.is_empty() or base_speed <= 0.0:
		push_error("FightData: %s is missing heroes or base.speed" % HEROES_PATH)
	_load_foes(d)
	return d


static func _load_foes(d: FightData) -> void:
	var root: Dictionary = read_json(FOES_PATH)
	var rules: Dictionary = root.get("rules", {})
	d.foe_rules = FoeRules.from_dict(rules)
	var list: Array = root.get("kinds", [])
	for item: Variant in list:
		var k: Dictionary = item
		var def: FoeDef = FoeDef.new()
		def.id = str(k.get("id", ""))
		def.display_name = str(k.get("name", ""))
		def.hp = num(k, "hp", 1.0)
		def.radius = num(k, "r", 16.0)
		def.speed = num(k, "speed", 0.0)
		def.growth = num(k, "growth", 0.0)
		def.dmg = num(k, "dmg", 0.0)
		def.qi = num(k, "qi", 0.0)
		def.solid = k.get("solid", false) == true
		def.color = Color.html(str(k.get("color", "#ffffff")))
		def.height = num(k, "height", 40.0)
		d.foes.append(def)
	if d.foes.is_empty():
		push_error("FightData: %s has no foe kinds" % FOES_PATH)


## Index of a foe kind by id ("bandit", "scout", "guard"), or -1.
func foe_index(id: String) -> int:
	for i: int in foes.size():
		if foes[i].id == id:
			return i
	return -1


## A number from a JSON object (JSON numbers arrive as float). `float(d.get(k))` is refused by this project's
## strict warning settings (Variant passed to float()), so use this helper instead.
static func num(d: Dictionary, key: String, fallback: float) -> float:
	var v: Variant = d.get(key, fallback)
	if v is float or v is int:
		return v
	push_error("FightData: '%s' is not a number" % key)
	return fallback


## Reads one JSON file that holds an object. Reports an error and returns {} when the file is missing or broken.
static func read_json(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		push_error("FightData: missing data file %s" % path)
		return {}
	var parsed: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if parsed is Dictionary:
		return parsed
	push_error("FightData: %s is not a JSON object" % path)
	return {}
