## save_json.gd - the safe JSON reader and writer for Mistbound saves (Godot 4.8, typed GDScript).
## Why not JSON.parse_string / JSON.stringify alone (all measured in tools/probe.gd, 17 Dec 2026):
##  - every number comes back as float (5 -> 5.0), and JSON.stringify writes 5.0 back: the text changes;
##  - JSON.stringify sorts keys by default (sort_keys=true): the key order of the save changes;
##  - JSON.stringify drops digits by default (full_precision=false): 0.30000000000000004 -> 0.3;
##  - INF is written as 1e99999 (JavaScript writes null), NaN as null with a warning;
##  - the parser accepts a trailing comma that JavaScript's JSON.parse refuses, refuses a lone "\\ud83d" that JavaScript
##    accepts, and reads about 1 in 8 full-precision numbers one bit off (see exact_num.gd);
##  - JSON.stringify writes control characters raw, which JavaScript's JSON.parse refuses: the whole save is unreadable.
## This file writes numbers, strings and key order the way JavaScript's JSON.stringify does, so text written here is
## byte-identical to what today's game (meta.js save()) writes for the same account.
extends RefCounted

const MAX_SAFE: float = 9007199254740991   # an int literal: the float literal 9007199254740991.0 reads as ...990 in GDScript
const EN := preload("res://save/exact_num.gd")


## Parses save text strictly, like JavaScript's JSON.parse. Returns {"ok": bool, "value": Variant, "error": String}.
## Objects come back as Dictionary (with JavaScript's key order: array-index keys first, ascending), arrays as Array,
## every number as a float read exactly (exact_num.gd), null as null.
static func parse(text: String) -> Dictionary:
	var p: _P = _P.new(text)
	p.ws()
	var v: Variant = p.value(0)
	p.ws()
	if p.err.is_empty() and p.i < p.n:
		p.err = "unexpected text after the value"
	if not p.err.is_empty():
		return {"ok": false, "value": null, "error": "at character %d: %s" % [p.i, p.err]}
	return {"ok": true, "value": js_order(v), "error": ""}


## The parser (recursive descent; refuses what JavaScript refuses: trailing commas, raw control characters, ...).
class _P:
	extends RefCounted
	const EN := preload("res://save/exact_num.gd")
	var s: String
	var i: int = 0
	var n: int = 0
	var err: String = ""

	func _init(text: String) -> void:
		s = text
		n = text.length()

	func ws() -> void:
		while i < n:
			var c: int = s.unicode_at(i)
			if c == 32 or c == 9 or c == 10 or c == 13:
				i += 1
			else:
				return

	func fail(m: String) -> Variant:
		if err.is_empty():
			err = m
		return null

	func value(depth: int) -> Variant:
		if depth > 64:
			return fail("nested too deeply")
		if i >= n:
			return fail("unexpected end")
		var c: int = s.unicode_at(i)
		if c == 123:
			return obj(depth)
		if c == 91:
			return arr(depth)
		if c == 34:
			return str_tok()
		if c == 45 or (c >= 48 and c <= 57):
			return num()
		if s.substr(i, 4) == "true":
			i += 4
			return true
		if s.substr(i, 5) == "false":
			i += 5
			return false
		if s.substr(i, 4) == "null":
			i += 4
			return null
		return fail("unexpected character")

	func obj(depth: int) -> Variant:
		i += 1
		var d: Dictionary = {}
		ws()
		if i < n and s.unicode_at(i) == 125:
			i += 1
			return d
		while err.is_empty():
			ws()
			if i >= n or s.unicode_at(i) != 34:
				return fail("expected a key")
			var k: Variant = str_tok()
			ws()
			if i >= n or s.unicode_at(i) != 58:
				return fail("expected ':'")
			i += 1
			ws()
			var v: Variant = value(depth + 1)
			if not err.is_empty():
				return null
			d[k] = v
			ws()
			if i < n and s.unicode_at(i) == 44:
				i += 1
				continue
			if i < n and s.unicode_at(i) == 125:
				i += 1
				return d
			return fail("expected ',' or '}'")
		return null

	func arr(depth: int) -> Variant:
		i += 1
		var a: Array = []
		ws()
		if i < n and s.unicode_at(i) == 93:
			i += 1
			return a
		while err.is_empty():
			ws()
			var v: Variant = value(depth + 1)
			if not err.is_empty():
				return null
			a.append(v)
			ws()
			if i < n and s.unicode_at(i) == 44:
				i += 1
				continue
			if i < n and s.unicode_at(i) == 93:
				i += 1
				return a
			return fail("expected ',' or ']'")
		return null

	func str_tok() -> Variant:
		i += 1
		var parts: PackedStringArray = PackedStringArray()
		var start: int = i
		while i < n:
			var c: int = s.unicode_at(i)
			if c == 34:
				parts.append(s.substr(start, i - start))
				i += 1
				return "".join(parts)
			if c < 32:
				return fail("control character in a string")
			if c == 92:
				parts.append(s.substr(start, i - start))
				if i + 1 >= n:
					return fail("unexpected end")
				var e: String = s[i + 1]
				i += 2
				match e:
					"\"":
						parts.append("\"")
					"\\":
						parts.append("\\")
					"/":
						parts.append("/")
					"b":
						parts.append(char(8))
					"f":
						parts.append(char(12))
					"n":
						parts.append("\n")
					"r":
						parts.append("\r")
					"t":
						parts.append("\t")
					"u":
						var h: String = s.substr(i, 4)
						if h.length() < 4 or not h.is_valid_hex_number():
							return fail("bad \\u escape")
						var cp: int = h.hex_to_int()
						i += 4
						if cp >= 0xD800 and cp <= 0xDBFF and s.substr(i, 2) == "\\u" and s.substr(i + 2, 4).is_valid_hex_number():
							var lo: int = s.substr(i + 2, 4).hex_to_int()
							if lo >= 0xDC00 and lo <= 0xDFFF:
								i += 6
								cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00)
						parts.append(char(cp))
					_:
						return fail("bad escape")
				start = i
				continue
			i += 1
		return fail("unterminated string")

	func num() -> Variant:
		var start: int = i
		if s.unicode_at(i) == 45:
			i += 1
		if i >= n:
			return fail("bad number")
		var c: int = s.unicode_at(i)
		if c == 48:
			i += 1
		elif c >= 49 and c <= 57:
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				i += 1
		else:
			return fail("bad number")
		if i < n and s.unicode_at(i) == 46:
			i += 1
			var d0: int = i
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				i += 1
			if i == d0:
				return fail("bad number")
		if i < n and (s.unicode_at(i) == 101 or s.unicode_at(i) == 69):
			i += 1
			if i < n and (s.unicode_at(i) == 43 or s.unicode_at(i) == 45):
				i += 1
			var d1: int = i
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				i += 1
			if i == d1:
				return fail("bad number")
		var t: String = s.substr(start, i - start)
		# integers below 2^53 are exact in Godot's own reader; everything else goes through the exact reader
		if t.is_valid_int() and t.length() <= 15:
			return float(t.to_int())
		return EN.to_float_exact(t)


## JavaScript keeps the keys of an object in this order: keys that are array indexes ("0", "1", ...) first, ascending,
## then every other key in insertion order. JSON.parse in JavaScript produces that order, so this does too.
static func js_order(v: Variant) -> Variant:
	if v is Array:
		var src: Array = v
		var out: Array = []
		for x: Variant in src:
			out.append(js_order(x))
		return out
	if v is Dictionary:
		var d: Dictionary = v
		var idx: Array[String] = []
		var rest: Array[String] = []
		for k: Variant in d.keys():
			var ks: String = str(k)
			if _is_index_key(ks):
				idx.append(ks)
			else:
				rest.append(ks)
		idx.sort_custom(func(a: String, b: String) -> bool: return a.to_int() < b.to_int())
		var o: Dictionary = {}
		for k: String in idx:
			o[k] = js_order(d[k])
		for k: String in rest:
			o[k] = js_order(d[k])
		return o
	return v


static func _is_index_key(k: String) -> bool:
	if k.is_empty() or k.length() > 10:
		return false
	if k.length() > 1 and k.begins_with("0"):
		return false
	for c: String in k:
		if c < "0" or c > "9":
			return false
	return k.to_int() < 4294967295


## Writes a value the way JavaScript's JSON.stringify does (no spaces, keys in the Dictionary's order).
static func write(v: Variant) -> String:
	var parts: PackedStringArray = PackedStringArray()
	_write(v, parts)
	return "".join(parts)


static func _write(v: Variant, out: PackedStringArray) -> void:
	match typeof(v):
		TYPE_NIL:
			out.append("null")
		TYPE_BOOL:
			out.append("true" if v else "false")
		TYPE_INT:
			var i: int = v
			out.append(str(i))
		TYPE_FLOAT:
			var f: float = v
			out.append(number(f))
		TYPE_STRING, TYPE_STRING_NAME:
			out.append(quote(str(v)))
		TYPE_ARRAY:
			var a: Array = v
			out.append("[")
			for n: int in a.size():
				if n > 0:
					out.append(",")
				_write(a[n], out)
			out.append("]")
		TYPE_DICTIONARY:
			var d: Dictionary = v
			out.append("{")
			var first: bool = true
			# JavaScript always lists array-index keys ("0", "7", ...) first, ascending, then the rest in insertion order
			for k: Variant in _js_keys(d):
				if not first:
					out.append(",")
				first = false
				out.append(quote(str(k)))
				out.append(":")
				_write(d[k], out)
			out.append("}")
		_:
			push_error("save_json: cannot write a " + type_string(typeof(v)))
			out.append("null")


static func _js_keys(d: Dictionary) -> Array:
	var idx: Array = []
	var rest: Array = []
	for k: Variant in d.keys():
		if _is_index_key(str(k)):
			idx.append(k)
		else:
			rest.append(k)
	if idx.is_empty():
		return rest
	idx.sort_custom(func(a: Variant, b: Variant) -> bool: return str(a).to_int() < str(b).to_int())
	return idx + rest


## A number as JavaScript writes it: whole numbers without ".0", NaN and infinities as null.
static func number(f: float) -> String:
	if is_nan(f) or is_inf(f):
		return "null"
	if f == floorf(f) and absf(f) < 1e21:
		if absf(f) < 9.0e18:
			return str(int(f))
		return "%.0f" % f
	# Not whole: the shortest digits that read back to the same double (Godot's own text is not always shortest).
	var r: Array = EN.shortest(f)
	var s: String = ("-" if f < 0.0 else "") + "0." + String(r[0]) + "e" + str(int(r[1]))
	return _js_exponent(s)


## Re-lays Godot's shortest digits the way ECMAScript Number::toString does: plain decimals for 1e-7 < |x| < 1e21,
## otherwise "d.ddde+N" / "de-N" (JavaScript writes 0.000001 but 1e-7, and 1.5e+25).
static func _js_exponent(s: String) -> String:
	var neg: bool = s.begins_with("-")
	if neg:
		s = s.substr(1)
	var mant: String = s
	var ex: int = 0
	var e: int = s.find("e")
	if e < 0:
		e = s.find("E")
	if e >= 0:
		mant = s.substr(0, e)
		ex = s.substr(e + 1).to_int()
	var dot: int = mant.find(".")
	var int_part: String = mant if dot < 0 else mant.substr(0, dot)
	var frac_part: String = "" if dot < 0 else mant.substr(dot + 1)
	var digits: String = int_part + frac_part
	var n: int = int_part.length() + ex          # position of the decimal point relative to the digits
	while digits.length() > 1 and digits.begins_with("0"):
		digits = digits.substr(1)
		n -= 1
	while digits.length() > 1 and digits.ends_with("0"):
		digits = digits.substr(0, digits.length() - 1)
	var k: int = digits.length()
	var out: String
	if k <= n and n <= 21:
		out = digits + "0".repeat(n - k)
	elif 0 < n and n <= 21:
		out = digits.substr(0, n) + "." + digits.substr(n)
	elif -6 < n and n <= 0:
		out = "0." + "0".repeat(-n) + digits
	else:
		var e2: int = n - 1
		var sgn: String = "+" if e2 >= 0 else "-"
		out = digits.substr(0, 1) + ("." + digits.substr(1) if k > 1 else "") + "e" + sgn + str(absi(e2))
	return ("-" if neg else "") + out


## A string as JavaScript's JSON.stringify writes it.
static func quote(s: String) -> String:
	var out: PackedStringArray = PackedStringArray(["\""])
	for c: String in s:
		var u: int = c.unicode_at(0)
		if c == "\"":
			out.append("\\\"")
		elif c == "\\":
			out.append("\\\\")
		elif u == 8:
			out.append("\\b")
		elif u == 9:
			out.append("\\t")
		elif u == 10:
			out.append("\\n")
		elif u == 12:
			out.append("\\f")
		elif u == 13:
			out.append("\\r")
		elif u < 32 or (u >= 0xD800 and u <= 0xDFFF):
			out.append("\\u%04x" % u)
		else:
			out.append(c)
	out.append("\"")
	return "".join(out)
