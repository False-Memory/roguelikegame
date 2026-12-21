class_name ViewData
extends RefCounted
## The fight view's data files (data/view/*.json), each read once, and small readers for their values. A missing
## or broken file reads as empty (the view then draws its plain fallback) and is told once.

static var _files: Dictionary = {}


static func read(path: String) -> Dictionary:
	var v: Variant = _files.get(path, null)
	if v is Dictionary:
		return v
	var out: Dictionary = {}
	if FileAccess.file_exists(path):
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(path))
		if p.ok and p.value is Dictionary:
			out = p.value
	if out.is_empty():
		push_warning("ViewData: %s could not be read; the fight is drawn plain" % path)
	_files[path] = out
	return out


## Forgets a file read before (tests swap a file for a broken one).
static func forget(path: String) -> void:
	_files.erase(path)


## Stands in an already-read file's place (tests: a model that is missing).
static func put(path: String, d: Dictionary) -> void:
	_files[path] = d


static func part(d: Dictionary, key: String) -> Dictionary:
	var v: Variant = d.get(key, null)
	return v if v is Dictionary else {}


static func list(d: Dictionary, key: String) -> Array:
	var v: Variant = d.get(key, null)
	return v if v is Array else []


static func num(d: Dictionary, key: String, fallback: float) -> float:
	return to_num(d.get(key, null), fallback)


static func to_num(v: Variant, fallback: float) -> float:
	if v is float:
		return v
	if v is int:
		return float(v as int)
	return fallback


static func col(d: Dictionary, key: String, fallback: Color) -> Color:
	return to_col(d.get(key, null), fallback)


static func to_col(v: Variant, fallback: Color) -> Color:
	var s: String = str(v) if v is String else ""
	return Color.html(s) if s != "" and Color.html_is_valid(s) else fallback


static func vec(d: Dictionary, key: String, fallback: Vector3) -> Vector3:
	var a: Array = list(d, key)
	if a.size() < 3:
		return fallback
	return Vector3(to_num(a[0], fallback.x), to_num(a[1], fallback.y), to_num(a[2], fallback.z))
