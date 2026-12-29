class_name LobbyScene
extends RefCounted
## The lobby scene's data (data/view/lobby_scene.json): the sect hall picture behind the Courtyard (LobbyScenery)
## and the hero's turning figure beside the menu (HeroShowcase). Read once.

const PATH: String = "res://data/view/lobby_scene.json"

static var _data: Dictionary = {}
static var _read: bool = false


## The data as read, once (empty when the file is missing or broken; the error is told once).
static func data() -> Dictionary:
	if not _read:
		_read = true
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(PATH))
		if p.ok and p.value is Dictionary:
			_data = p.value
		else:
			push_error("LobbyScene: %s could not be read" % PATH)
	return _data


## A part of the data by name (of the top, or of d).
static func part(name: String, d: Dictionary = {}) -> Dictionary:
	var v: Variant = (d if not d.is_empty() else data()).get(name, null)
	return v if v is Dictionary else {}


static func num(d: Dictionary, key: String, fallback: float) -> float:
	var v: Variant = d.get(key, null)
	if v is float:
		return v
	if v is int:
		return float(v as int)
	return fallback


static func _f(v: Variant) -> float:
	return num({"v": v}, "v", 0.0)


static func col(d: Dictionary, key: String, fallback: Color) -> Color:
	var v: String = str(d.get(key, ""))
	return Color.html(v) if Color.html_is_valid(v) else fallback


static func cols(d: Dictionary, key: String) -> Array[Color]:
	var out: Array[Color] = []
	var a: Variant = d.get(key, null)
	if a is Array:
		for v: Variant in a as Array:
			var s: String = str(v)
			out.append(Color.html(s) if Color.html_is_valid(s) else Color.MAGENTA)
	return out


static func vec3(d: Dictionary, key: String, fallback: Vector3) -> Vector3:
	var a: Variant = d.get(key, null)
	if a is Array and (a as Array).size() == 3:
		var v: Array = a
		return Vector3(_f(v[0]), _f(v[1]), _f(v[2]))
	return fallback


static func vec2(d: Dictionary, key: String, fallback: Vector2) -> Vector2:
	var a: Variant = d.get(key, null)
	if a is Array and (a as Array).size() == 2:
		var v: Array = a
		return Vector2(_f(v[0]), _f(v[1]))
	return fallback


## Hero i's figure: its model file, clip and leaf colours (data/account/roster.json; the clip from here when the
## roster names none).
static func hero_model(i: int) -> String:
	return str(TestAccount.hero(i).get("model", ""))


static func hero_clip(i: int) -> String:
	var c: String = str(TestAccount.hero(i).get("clip", ""))
	return c if c != "" else str(part("showcase").get("clip", "Idle"))


static func hero_leaves(i: int) -> Array[Color]:
	var out: Array[Color] = cols(TestAccount.hero(i), "leaves")
	if out.is_empty():
		out.append(TestAccount.hero_color(i))
	return out
