class_name JsJson
extends RefCounted
## JSON.parse and JSON.stringify as JavaScript does them, for saves. Numbers go through JsNum only. Reading is strict
## (what V8's JSON.parse refuses is refused), every number is a float, and an object's keys stand in JavaScript's order:
## the keys that are array positions first, rising, then the others in the order they first appeared.
## Refused (ok = false): a string holding U+0000 or half of a surrogate pair (a Godot String cannot hold them), more
## than 100 containers inside one another, a text starting with U+FEFF. The first three are refused wherever they
## stand in the text, also inside a value that JavaScript would drop because its key stands a second time.

const MAX_DEPTH: int = 100


class Parsed:
	extends RefCounted
	var ok: bool = false
	var value: Variant = null
	var error: String = ""


static func parse(text: String) -> Parsed:
	var r: Parsed = Parsed.new()
	var p: _Reader = _Reader.new(text)
	if text.length() > 0 and text.unicode_at(0) == 0xFEFF:
		r.error = "text starts with a byte-order mark"
		return r
	p.skip_ws()
	var v: Variant = p.read_value(0)
	if p.err == "":
		p.skip_ws()
		if p.i < p.n:
			p.err = "unexpected text after the value"
	if p.err != "":
		r.error = "at character %d: %s" % [p.i, p.err]
		return r
	r.ok = true
	r.value = v
	return r


## The reader (recursive descent).
class _Reader:
	extends RefCounted
	var s: String
	var i: int = 0
	var n: int = 0
	var err: String = ""

	func _init(text: String) -> void:
		s = text
		n = text.length()

	func skip_ws() -> void:
		while i < n:
			var c: int = s.unicode_at(i)
			if c == 32 or c == 9 or c == 10 or c == 13:
				i += 1
			else:
				return

	func fail(m: String) -> void:
		if err == "":
			err = m

	func read_value(depth: int) -> Variant:
		if i >= n:
			fail("unexpected end")
			return null
		var c: int = s.unicode_at(i)
		if c == 123:
			return read_object(depth + 1)
		if c == 91:
			return read_array(depth + 1)
		if c == 34:
			return read_string()
		if c == 45 or (c >= 48 and c <= 57):
			return read_number()
		if s.substr(i, 4) == "true":
			i += 4
			return true
		if s.substr(i, 5) == "false":
			i += 5
			return false
		if s.substr(i, 4) == "null":
			i += 4
			return null
		fail("unexpected character")
		return null

	func read_object(depth: int) -> Variant:
		if depth > JsJson.MAX_DEPTH:
			fail("nested too deeply")
			return null
		i += 1
		var d: Dictionary = {}
		skip_ws()
		if i < n and s.unicode_at(i) == 125:
			i += 1
			return d
		while true:
			skip_ws()
			if i >= n or s.unicode_at(i) != 34:
				fail("expected a key")
				return null
			var k: String = read_string()
			if err != "":
				return null
			skip_ws()
			if i >= n or s.unicode_at(i) != 58:
				fail("expected ':'")
				return null
			i += 1
			skip_ws()
			var v: Variant = read_value(depth)
			if err != "":
				return null
			d[k] = v
			skip_ws()
			if i < n and s.unicode_at(i) == 44:
				i += 1
				continue
			if i < n and s.unicode_at(i) == 125:
				i += 1
				return JsJson._in_js_order(d)
			fail("expected ',' or '}'")
			return null
		return null

	func read_array(depth: int) -> Variant:
		if depth > JsJson.MAX_DEPTH:
			fail("nested too deeply")
			return null
		i += 1
		var a: Array = []
		skip_ws()
		if i < n and s.unicode_at(i) == 93:
			i += 1
			return a
		while true:
			skip_ws()
			var v: Variant = read_value(depth)
			if err != "":
				return null
			a.append(v)
			skip_ws()
			if i < n and s.unicode_at(i) == 44:
				i += 1
				continue
			if i < n and s.unicode_at(i) == 93:
				i += 1
				return a
			fail("expected ',' or ']'")
			return null
		return null

	## Four hex digits at position p, or -1.
	func hex4(p: int) -> int:
		if p + 4 > n:
			return -1
		var v: int = 0
		for j: int in 4:
			var c: int = s.unicode_at(p + j)
			var h: int = -1
			if c >= 48 and c <= 57:
				h = c - 48
			elif c >= 97 and c <= 102:
				h = c - 87
			elif c >= 65 and c <= 70:
				h = c - 55
			if h < 0:
				return -1
			v = v * 16 + h
		return v

	func read_string() -> String:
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
				fail("control character in a string")
				return ""
			if c == 92:
				parts.append(s.substr(start, i - start))
				if i + 1 >= n:
					fail("unexpected end")
					return ""
				var e: int = s.unicode_at(i + 1)
				i += 2
				if e == 34:
					parts.append("\"")
				elif e == 92:
					parts.append("\\")
				elif e == 47:
					parts.append("/")
				elif e == 98:
					parts.append(String.chr(8))
				elif e == 102:
					parts.append(String.chr(12))
				elif e == 110:
					parts.append("\n")
				elif e == 114:
					parts.append("\r")
				elif e == 116:
					parts.append("\t")
				elif e == 117:
					var cp: int = hex4(i)
					if cp < 0:
						fail("bad \\u escape")
						return ""
					i += 4
					if cp >= 0xD800 and cp <= 0xDBFF:
						var lo: int = -1
						if i + 1 < n and s.unicode_at(i) == 92 and s.unicode_at(i + 1) == 117:
							lo = hex4(i + 2)
						if lo >= 0xDC00 and lo <= 0xDFFF:
							i += 6
							cp = 0x10000 + ((cp - 0xD800) << 10) + (lo - 0xDC00)
						else:
							fail("half of a surrogate pair")
							return ""
					elif cp >= 0xDC00 and cp <= 0xDFFF:
						fail("half of a surrogate pair")
						return ""
					if cp == 0:
						fail("U+0000 in a string")
						return ""
					parts.append(String.chr(cp))
				else:
					fail("bad escape")
					return ""
				start = i
				continue
			i += 1
		fail("unterminated string")
		return ""

	func read_number() -> Variant:
		var neg: bool = false
		if s.unicode_at(i) == 45:
			neg = true
			i += 1
		if i >= n:
			fail("bad number")
			return null
		var c: int = s.unicode_at(i)
		var a0: int = i
		if c == 48:
			i += 1
		elif c >= 49 and c <= 57:
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				i += 1
		else:
			fail("bad number")
			return null
		var int_part: String = s.substr(a0, i - a0)
		var frac_part: String = ""
		if i < n and s.unicode_at(i) == 46:
			i += 1
			var f0: int = i
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				i += 1
			if i == f0:
				fail("bad number")
				return null
			frac_part = s.substr(f0, i - f0)
		var ev: int = 0
		var eneg: bool = false
		if i < n and (s.unicode_at(i) == 101 or s.unicode_at(i) == 69):
			i += 1
			if i < n and (s.unicode_at(i) == 43 or s.unicode_at(i) == 45):
				eneg = s.unicode_at(i) == 45
				i += 1
			var x0: int = i
			while i < n and s.unicode_at(i) >= 48 and s.unicode_at(i) <= 57:
				if ev < 100000000:   # saturate: an exponent this large decides the answer whatever the digits
					ev = ev * 10 + s.unicode_at(i) - 48
				i += 1
			if i == x0:
				fail("bad number")
				return null
		var e10: int = (-ev if eneg else ev) - frac_part.length()
		var v: float = JsNum.read_decimal(int_part + frac_part, e10)
		if neg:
			v = -v
		return v


## JavaScript's order for the keys of an object: array positions first, rising, then the others as they come.
static func _in_js_order(d: Dictionary) -> Dictionary:
	var idx: Array = []
	for k: Variant in d.keys():
		if _is_index_key(str(k)):
			idx.append(k)
	if idx.is_empty():
		return d
	idx.sort_custom(func(a: Variant, b: Variant) -> bool: return str(a).to_int() < str(b).to_int())
	var o: Dictionary = {}
	for k: Variant in idx:
		o[k] = d[k]
	for k: Variant in d.keys():
		if not o.has(k):
			o[k] = d[k]
	return o


## "0" .. "4294967294": no leading zero, no sign.
static func _is_index_key(k: String) -> bool:
	var len: int = k.length()
	if len == 0 or len > 10:
		return false
	if len > 1 and k.unicode_at(0) == 48:
		return false
	for j: int in len:
		var c: int = k.unicode_at(j)
		if c < 48 or c > 57:
			return false
	return k.to_int() <= 4294967294


## JSON.stringify(v)
static func write(v: Variant) -> String:
	return _write_all(v, 0)


## JSON.stringify(v, null, indent)
static func write_indented(v: Variant, indent: int) -> String:
	return _write_all(v, mini(indent, 10))


static func _write_all(v: Variant, indent: int) -> String:
	var out: PackedStringArray = PackedStringArray()
	if not _write(v, out, indent, 0):
		return ""
	return "".join(out)


static func _newline(out: PackedStringArray, indent: int, depth: int) -> void:
	out.append("\n" + " ".repeat(indent * depth))


## Appends the text of v; false when v holds something that cannot be written.
static func _write(v: Variant, out: PackedStringArray, indent: int, depth: int) -> bool:
	match typeof(v):
		TYPE_NIL:
			out.append("null")
		TYPE_BOOL:
			out.append("true" if v else "false")
		TYPE_INT:
			var iv: int = v
			out.append(JsNum.num_text(float(iv)))
		TYPE_FLOAT:
			var f: float = v
			out.append("null" if is_nan(f) or is_inf(f) else JsNum.num_text(f))
		TYPE_STRING, TYPE_STRING_NAME:
			_quote(str(v), out)
		TYPE_ARRAY:
			if depth + 1 > MAX_DEPTH:
				return false
			var a: Array = v
			if a.is_empty():
				out.append("[]")
				return true
			out.append("[")
			for j: int in a.size():
				if j > 0:
					out.append(",")
				if indent > 0:
					_newline(out, indent, depth + 1)
				if not _write(a[j], out, indent, depth + 1):
					return false
			if indent > 0:
				_newline(out, indent, depth)
			out.append("]")
		TYPE_DICTIONARY:
			if depth + 1 > MAX_DEPTH:
				return false
			var d: Dictionary = v
			if d.is_empty():
				out.append("{}")
				return true
			var keys: Array = []
			for k: Variant in d.keys():
				if typeof(k) != TYPE_STRING and typeof(k) != TYPE_STRING_NAME:
					return false
				keys.append(k)
			out.append("{")
			var first: bool = true
			for k: Variant in _js_keys(keys):
				if not first:
					out.append(",")
				first = false
				if indent > 0:
					_newline(out, indent, depth + 1)
				_quote(str(k), out)
				out.append(": " if indent > 0 else ":")
				if not _write(d[k], out, indent, depth + 1):
					return false
			if indent > 0:
				_newline(out, indent, depth)
			out.append("}")
		_:
			return false
	return true


static func _js_keys(keys: Array) -> Array:
	var idx: Array = []
	var rest: Array = []
	for k: Variant in keys:
		if _is_index_key(str(k)):
			idx.append(k)
		else:
			rest.append(k)
	if idx.is_empty():
		return rest
	idx.sort_custom(func(a: Variant, b: Variant) -> bool: return str(a).to_int() < str(b).to_int())
	return idx + rest


## A string as JSON.stringify writes it.
static func _quote(s: String, out: PackedStringArray) -> void:
	out.append("\"")
	var start: int = 0
	for j: int in s.length():
		var c: int = s.unicode_at(j)
		if c >= 32 and c != 34 and c != 92:
			continue
		if j > start:
			out.append(s.substr(start, j - start))
		start = j + 1
		if c == 34:
			out.append("\\\"")
		elif c == 92:
			out.append("\\\\")
		elif c == 8:
			out.append("\\b")
		elif c == 9:
			out.append("\\t")
		elif c == 10:
			out.append("\\n")
		elif c == 12:
			out.append("\\f")
		elif c == 13:
			out.append("\\r")
		else:
			out.append("\\u%04x" % c)
	if s.length() > start:
		out.append(s.substr(start, s.length() - start))
	out.append("\"")
