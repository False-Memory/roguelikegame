class_name PortTest
extends RefCounted
## Base class of every test file. Test methods are named test_*() -> void, stand at the top level of the file (or of
## a base class it extends), run to their end in one call (no await) and call ok / eq / eq_bits / check. Every other
## method of a test file is a helper and its name starts with "_": the runner refuses any other name, because a
## misspelt test (testmis) would otherwise never run and nothing would say so.

## Set by the runner.
var suite: String = ""
var current: String = ""
var failures: PackedStringArray = PackedStringArray()
var asserts: int = 0


func ok(cond: bool, what: String) -> void:
	asserts += 1
	if not cond:
		failures.append("%s: %s" % [current, what])


## Same type and same value. Two floats are compared by their 64 bits, as eq_bits does: -0.0 is not 0.0.
func eq(a: Variant, b: Variant, what: String) -> void:
	if typeof(a) == TYPE_FLOAT and typeof(b) == TYPE_FLOAT:
		var fa: float = a
		var fb: float = b
		eq_bits(fa, fb, what)
		return
	asserts += 1
	if typeof(a) != typeof(b) or a != b:
		failures.append("%s: %s (got %s, expected %s)" % [current, what, str(a), str(b)])


## Compares the 64 bits: -0 differs from 0, NaN equals NaN.
func eq_bits(a: float, b: float, what: String) -> void:
	asserts += 1
	var ha: String = bits_hex(a)
	var hb: String = bits_hex(b)
	if ha != hb:
		failures.append("%s: %s (got %s, expected %s)" % [current, what, ha, hb])


## Prints a line for the Node side to compare with its own computation (tests/godot/expect/<suite>.cjs).
## The name has no spaces. A float goes in as bits_hex(x): as text it would lose digits, so a bare float is refused.
func check(name: String, value: Variant) -> void:
	if typeof(value) == TYPE_FLOAT:
		failures.append("%s: check(\"%s\") was given a float; pass bits_hex(x)" % [current, name])
	print("CHECK %s %s %s" % [suite, name, str(value)])


## The 64 bits of a float as 16 hex digits, most significant byte first.
static func bits_hex(x: float) -> String:
	var bytes: PackedByteArray = PackedFloat64Array([x]).to_byte_array()
	var s: String = ""
	for i: int in range(7, -1, -1):
		s += "%02x" % bytes[i]
	return s


## The float whose 64 bits are these 16 hex digits: the opposite of bits_hex. Read as two halves, because
## hex_to_int cannot give 2^63 or more (it prints an error and stops at 2^63 - 1).
static func float_of_hex(h: String) -> float:
	var b: PackedByteArray = PackedByteArray()
	b.resize(8)
	b.encode_u32(4, h.substr(0, 8).hex_to_int())
	b.encode_u32(0, h.substr(8, 8).hex_to_int())
	return b.decode_double(0)
