extends PortTest
## JsNum and JsJson against the JavaScript engine itself. tests/godot/expect/js.cjs writes the cases into gen/ before
## the run, one per line. This file answers each line into gen/<name>_out.txt, and Node then compares every line
## with what V8 answers and names the first that differ. The CHECK lines carry the count and the md5 of all the
## answers, so a run that stopped early or wrote nothing cannot pass.

const GEN: String = "res://tests/js/gen/"


func _lines(name: String) -> PackedStringArray:
	return FileAccess.get_file_as_string(GEN + name + "_in.txt").split("\n")


func _store(name: String, out: PackedStringArray) -> void:
	var joined: String = "\n".join(out)
	var f: FileAccess = FileAccess.open(GEN + name + "_out.txt", FileAccess.WRITE)
	f.store_string(joined)
	f.close()
	check(name + "_n", out.size())
	check(name + "_md5", joined.md5_text())


## A float as Node writes it in the answers: its 64 bits, and one word for every NaN.
func _bits(x: float) -> String:
	return "nan" if is_nan(x) else bits_hex(x)


func _hex(text: String) -> String:
	return text.to_utf8_buffer().hex_encode()


func _num_answer(line: String) -> String:
	var p: PackedStringArray = line.split("\t")
	if p.size() == 2:
		var x: float = float_of_hex(p[1])
		match p[0]:
			"round": return _bits(JsNum.math_round(x))
			"floor": return _bits(JsNum.math_floor(x))
			"ceil": return _bits(JsNum.math_ceil(x))
			"trunc": return _bits(JsNum.math_trunc(x))
			"sign": return _bits(JsNum.math_sign(x))
			"i32": return str(JsNum.i32(x))
			"u32": return str(JsNum.u32(x))
			"text": return JsNum.num_text(x)
			"radix36": return JsNum.to_radix36(x)
	elif p.size() == 3:
		match p[0]:
			"max": return _bits(JsNum.math_max(float_of_hex(p[1]), float_of_hex(p[2])))
			"min": return _bits(JsNum.math_min(float_of_hex(p[1]), float_of_hex(p[2])))
			"mod": return _bits(JsNum.mod(float_of_hex(p[1]), float_of_hex(p[2])))
			"fixed": return JsNum.to_fixed(float_of_hex(p[1]), p[2].to_int())
			"imul": return str(JsNum.imul32(p[1].to_int(), p[2].to_int()))
			"read": return _bits(JsNum.read_decimal(p[1], p[2].to_int()))
			"search": return _bits(JsNum.read_decimal_search(p[1], p[2].to_int()))
	return "no such case: " + line


## Math.round, floor, ceil, trunc, sign, max, min, %, | 0, >>> 0, Math.imul, String(x), toFixed, toString(36), and
## digits with a power of ten read as a number.
func test_a_numbers() -> void:
	var out: PackedStringArray = PackedStringArray()
	for line: String in _lines("num"):
		out.append(_num_answer(line))
	_store("num", out)


## Number texts through the JSON reader: every one must come back as a float with V8's 64 bits.
func test_b_number_texts() -> void:
	var out: PackedStringArray = PackedStringArray()
	for line: String in _lines("parse"):
		var r: JsJson.Parsed = JsJson.parse(line)
		if not r.ok:
			out.append("bad")
		elif typeof(r.value) != TYPE_FLOAT:
			out.append("type%d" % typeof(r.value))
		else:
			var x: float = r.value
			out.append(_bits(x))
	_store("parse", out)


## Whole documents (each line is the hex of its UTF-8 bytes): refused, or read and written back in both layouts.
func test_c_documents() -> void:
	var out: PackedStringArray = PackedStringArray()
	for line: String in _lines("json"):
		var r: JsJson.Parsed = JsJson.parse(line.hex_decode().get_string_from_utf8())
		if not r.ok:
			out.append("bad")
		else:
			out.append("ok\t" + _hex(JsJson.write(r.value)) + "\t" + _hex(JsJson.write_indented(r.value, 1)))
	_store("json", out)


## 1,000,000 numbers in base 36, drawn exactly as radixStream() of tests/godot/expect/js.cjs draws them.
func test_d_radix36_stream() -> void:
	var rng: RngStream = RngStream.new(FileAccess.get_file_as_string(GEN + "radix36_seed.txt").to_int())
	var f: FileAccess = FileAccess.open(GEN + "radix36_out.txt", FileAccess.WRITE)
	for b: int in 100:
		var lines: PackedStringArray = PackedStringArray()
		for i: int in 10000:
			var x: float = 0.0
			if b < 40:
				x = float(rng.next_u32()) / 4294967296.0
			else:
				var hi: int = rng.next_u32()
				var lo: int = rng.next_u32()
				x = float((hi >> 5) * 67108864 + (lo >> 6)) / 9007199254740992.0
				if b >= 70:
					var k: int = rng.next_u32() % 101 - 40
					var s: int = rng.next_u32() & 1
					x = x * DetMathV8.pow2(k)
					if s == 1:
						x = -x
			lines.append(JsNum.to_radix36(x))
		var joined: String = "\n".join(lines)
		check("radix36_%03d" % b, joined.md5_text())
		f.store_string(joined if b == 0 else "\n" + joined)
	f.close()


func _written(name: String, v: Variant, indent: int) -> void:
	check("write_" + name, _hex(JsJson.write(v) if indent < 0 else JsJson.write_indented(v, indent)))


## Values built here by hand, the same as WRITER in tests/godot/expect/js.cjs builds in JavaScript.
func test_e_writer() -> void:
	var list: Array = [1, "x", true, false, null]
	var deep: Dictionary = {"deep": {"k": [1, {"z": []}, "two"], "e": {}}, "n": null}
	var floats: Array = []
	# 0, -0, 0.5, -0.5, 1e21, 1e-7, 123456789012345680000, 0.30000000000000004, 5e-324, the largest number, 1.5, 100, 2^53
	for h: String in ["0000000000000000", "8000000000000000", "3fe0000000000000", "bfe0000000000000", "444b1ae4d6e2ef50",
			"3e7ad7f29abcaf48", "441ac53a7e04bcda", "3fd3333333333334", "0000000000000001", "7fefffffffffffff",
			"3ff8000000000000", "4059000000000000", "4340000000000000"]:
		floats.append(float_of_hex(h))
	var inf: float = INF
	var text: String = "q\"b\\s/" + String.chr(8) + String.chr(12) + "\n\r\t" + String.chr(1) + String.chr(0x1f) \
			+ String.chr(0x7f) + String.chr(0x2028) + String.chr(0xe9) + String.chr(0x1f600)
	_written("list", list, -1)
	# JavaScript lists the keys that are array positions first, in rising order, and then the others as they were added
	_written("order", {"b": 1, "a": 2, "10": 3, "2": 4, "01": 5, "0": 6}, -1)
	_written("floats", floats, -1)
	_written("nonfinite", [NAN, inf, -inf], -1)
	# an int is written as the JavaScript number of the same value: 2^53 + 1 is not one, and becomes 2^53
	_written("ints", [5, 5.0, 9007199254740993, -7, 0], -1)
	_written("escapes", {"s": text}, -1)
	_written("empties", [[], {}, [[]], [{}], {"a": [], "b": {}}], -1)
	_written("top_text", "top", -1)
	_written("top_number", 12.5, -1)
	_written("top_null", null, -1)
	_written("top_true", true, -1)
	_written("deep_0", deep, 0)
	_written("deep_1", deep, 1)
	_written("deep_3", deep, 3)
	_written("deep_10", deep, 10)
	_written("empties_2", [[], {}, [[]], {"a": [], "b": {}}], 2)
	_written("top_text_2", "top", 2)
	_written("list_1", list, 1)


func _nested(depth: int) -> Array:
	var a: Array = []
	for i: int in depth - 1:
		a = [a]
	return a


## What the reader hands back, and what reader and writer refuse.
func test_f_shapes_and_refusals() -> void:
	var r: JsJson.Parsed = JsJson.parse("{\"b\":1,\"10\":2,\"2\":3,\"a\":[1,2.5,\"x\",true,null,{}],\"b\":5}")
	ok(r.ok and r.error == "", "a good document is read, and has no error text")
	var d: Dictionary = r.value
	eq(d.keys(), ["2", "10", "b", "a"], "keys in JavaScript's order: array positions first and rising, then as added")
	eq(d.get("b"), 5.0, "a key written twice keeps its first place and its last value")
	var a: Array = d.get("a")
	var types: Array = []
	for v: Variant in a:
		types.append(typeof(v))
	eq(types, [TYPE_FLOAT, TYPE_FLOAT, TYPE_STRING, TYPE_BOOL, TYPE_NIL, TYPE_DICTIONARY], "every number is a float")
	var face: JsJson.Parsed = JsJson.parse("\"\\ud83d\\ude00\"")
	var s: String = face.value
	ok(s.length() == 1 and s.unicode_at(0) == 0x1f600, "an escaped surrogate pair is one character")

	var bom: JsJson.Parsed = JsJson.parse(String.chr(0xfeff) + "{}")
	ok(not bom.ok, "a text that starts with a byte-order mark is refused, as in JavaScript")
	ok(bom.error != "" and bom.value == null, "a refusal says why and hands back no value")
	ok(not JsJson.parse("\"\\ud83d\"").ok, "half a surrogate pair is refused: a Godot String cannot hold it")
	ok(not JsJson.parse("\"a\\u0000b\"").ok, "U+0000 is refused: a Godot String ends at it")
	ok(JsJson.parse("[".repeat(100) + "]".repeat(100)).ok, "100 containers inside one another are read")
	ok(not JsJson.parse("[".repeat(101) + "]".repeat(101)).ok, "101 are refused")

	eq(JsJson.write(_nested(100)), "[".repeat(100) + "]".repeat(100), "100 containers inside one another are written")
	eq(JsJson.write(_nested(101)), "", "101 are not: the reader would refuse them")
	eq(JsJson.write(Vector2(1.0, 2.0)), "", "a value a save cannot hold gives no text")
	eq(JsJson.write([1, PackedByteArray()]), "", "and so does one inside a list")
	eq(JsJson.write({1: 2}), "", "a key that is not text gives no text")
	eq(JsJson.write_indented({"a": Color(1.0, 0.0, 0.0)}, 2), "", "the same in the indented layout")
	eq(JsJson.write(&"name"), "\"name\"", "a StringName is written as text")
	eq(JsJson.write_indented([1], 11), JsJson.write_indented([1], 10), "an indent above 10 is 10, as in JavaScript")
	eq(JsJson.write_indented([1], -3), "[1]", "an indent below 1 is the compact layout, as in JavaScript")


## A number with far more digits than it needs is read in the time its length takes, not the square of it: the
## reader stops at the digits that can still decide the answer. The limit is many times what the reading takes with
## that cut, and a small part of what it took without (about 70 s for this text, by the 317 ms measured for 20,000
## digits). Time is the only thing this test can measure, so the limit is wide on both sides.
func test_g_long_numbers_are_quick() -> void:
	var text: String = "0." + "7".repeat(300000)
	var t0: int = Time.get_ticks_msec()
	var r: JsJson.Parsed = JsJson.parse(text)
	var ms: int = Time.get_ticks_msec() - t0
	ok(r.ok, "a number of 300,000 digits is read")
	if r.ok:
		var x: float = r.value
		eq(_bits(x), "3fe8e38e38e38e39", "and it is the double nearest to 7/9")
	ok(ms < 5000, "in under 5 seconds (it took %d ms)" % ms)
