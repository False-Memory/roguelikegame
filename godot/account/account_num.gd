class_name AccountNum
extends RefCounted
## JavaScript's ways with values, as the account code uses them: a save is a JsJson tree (every number a float,
## objects as Dictionary, lists as Array, null as null). Number work goes through JsNum.

## Number.MAX_SAFE_INTEGER, metaInt's default ceiling.
const SAFE_MAX_INT: int = 9007199254740991


## typeof v === 'number' && Number.isFinite(v)
static func is_num(v: Variant) -> bool:
	if v is float:
		var f: float = v
		return not is_nan(f) and not is_inf(f)
	return v is int


## A number held in a Variant (float or int) as a float; 0 for anything else.
static func f(v: Variant) -> float:
	if v is float:
		var x: float = v
		return x
	if v is int:
		var i: int = v
		return float(i)
	return 0.0


## (v || 0) for a number: anything falsy (missing, 0, NaN) gives +0.
static func or0(v: Variant) -> float:
	return f(v) if truthy(v) else 0.0


## meta.js metaInt(v, fallback, min, max): a finite number is clamped and floored; anything else gives fallback.
static func meta_int(v: Variant, fallback: float = 0.0, lo: float = 0.0, hi: float = float(SAFE_MAX_INT)) -> float:
	if not is_num(v):
		return fallback
	return JsNum.math_floor(JsNum.math_min(hi, JsNum.math_max(lo, f(v))))


## meta.js metaObj: a plain object, else an empty one.
static func meta_obj(v: Variant) -> Dictionary:
	if v is Dictionary:
		var d: Dictionary = v
		return d
	return {}


## JavaScript's truthiness (!!v).
static func truthy(v: Variant) -> bool:
	match typeof(v):
		TYPE_NIL:
			return false
		TYPE_BOOL:
			var b: bool = v
			return b
		TYPE_FLOAT:
			var x: float = v
			return x != 0.0 and not is_nan(x)
		TYPE_INT:
			var i: int = v
			return i != 0
		TYPE_STRING, TYPE_STRING_NAME:
			return str(v) != ""
	return true


## v?.[key] for a saved value: an object's own key, a list's position (key "0", "1", ...), else null (undefined).
static func at(v: Variant, key: String) -> Variant:
	if v is Dictionary:
		var d: Dictionary = v
		return d.get(key, null)
	if v is Array:
		var a: Array = v
		if JsJson._is_index_key(key):
			var i: int = key.to_int()
			if i < a.size():
				return a[i]
	return null


## v[i] of a list (null past its end).
static func item(a: Array, i: int) -> Variant:
	return a[i] if i >= 0 and i < a.size() else null


## String(v) as a property key: what obj[v] looks up.
static func prop_key(v: Variant) -> String:
	match typeof(v):
		TYPE_NIL:
			return "null"
		TYPE_BOOL:
			return "true" if v else "false"
		TYPE_FLOAT, TYPE_INT:
			return JsNum.num_text(f(v))
		TYPE_STRING, TYPE_STRING_NAME:
			return str(v)
		TYPE_ARRAY:
			var a: Array = v
			var parts: PackedStringArray = PackedStringArray()
			for e: Variant in a:
				parts.append("" if e == null else prop_key(e))
			return ",".join(parts)
	return "[object Object]"


## a === b for saved values: numbers by value (NaN never equal, 0 equal to -0), strings by text, objects and lists
## only when they are the same one.
static func same(a: Variant, b: Variant) -> bool:
	var na: bool = a is float or a is int
	var nb: bool = b is float or b is int
	if na or nb:
		return na and nb and f(a) == f(b)
	if typeof(a) != typeof(b):
		var sa: bool = a is String or a is StringName
		var sb: bool = b is String or b is StringName
		return sa and sb and str(a) == str(b)
	match typeof(a):
		TYPE_NIL:
			return true
		TYPE_BOOL, TYPE_STRING, TYPE_STRING_NAME:
			return a == b
		TYPE_ARRAY, TYPE_DICTIONARY:
			return is_same(a, b)
	return false


## +x.toFixed(2): x rounded to two decimals the way JavaScript does it (the exact binary value is rounded, so 1.005
## gives 1 and 1.145 gives 1.15), read back as a number.
static func fixed2(x: float) -> float:
	var s: String = JsNum.to_fixed(x, 2)
	var neg: bool = s.begins_with("-")
	if neg:
		s = s.substr(1)
	var dot: int = s.find(".")
	if dot < 0 or s.find("e") >= 0:   # 10^21 and above (written as String(x)), NaN, the infinities: +String(x) is x
		return x
	var v: float = JsNum.read_decimal(s.substr(0, dot) + s.substr(dot + 1), -2)
	return -v if neg else v
