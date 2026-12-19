# Micro-benchmarks: one operation 1e6 times, typed GDScript. Twin of ../js/micro.js (same loops).
# Each line: total ms for 1e6 iterations and ns per iteration after subtracting the empty loop.
extends RefCounted


class Foe:
	extends RefCounted
	var x: float = 1.5
	var y: float = 2.5


const N: int = 1000000

var m_arr: PackedFloat64Array = PackedFloat64Array()
var m_f: float = 1.0
var objs: Array[Foe] = []
var dict: Dictionary = {"x": 1.5}
var tdict: Dictionary[String, float] = {"x": 1.5}
var arr: PackedFloat64Array = PackedFloat64Array()
var iarr: PackedInt32Array = PackedInt32Array()
var varr: Array = []
var tarr: Array[float] = []
var lam: Callable


func _init() -> void:
	arr.resize(1024)
	iarr.resize(1024)
	m_arr.resize(1024)
	for i: int in 1024:
		arr[i] = i * 0.5
		iarr[i] = i
		m_arr[i] = i * 0.5
		varr.append(i * 0.5)
		tarr.append(i * 0.5)
	for i: int in 256:
		objs.append(Foe.new())
	lam = func(v: float) -> float: return v + 1.0


func f_add(v: float) -> float:
	return v + 1.0


static func s_add(v: float) -> float:
	return v + 1.0


func t_empty() -> float:
	var s: float = 0.0
	for i: int in N:
		pass
	return s


func t_empty_while() -> float:
	var s: float = 0.0
	var i: int = 0
	while i < N:
		i += 1
	return s


func t_empty_range() -> float:
	var s: float = 0.0
	for i: int in range(0, N):
		pass
	return s


func t_local_add() -> float:
	var s: float = 0.0
	for i: int in N:
		s += 1.0
	return s


func t_madd() -> float:
	var s: float = 0.0
	for i: int in N:
		s = s * 0.999 + 1.0
	return s


func t_int_and() -> float:
	var k: int = 0
	for i: int in N:
		k += i & 1023
	return float(k)


func t_pread_local() -> float:
	var s: float = 0.0
	var a: PackedFloat64Array = arr
	for i: int in N:
		s += a[i & 1023]
	return s


func t_pread_member() -> float:
	var s: float = 0.0
	for i: int in N:
		s += arr[i & 1023]
	return s


func t_pwrite_member() -> float:
	var s: float = 0.0
	for i: int in N:
		arr[i & 1023] = s
		s += 1.0
	return s


func t_pwrite_local_detached() -> float:
	# the member is emptied first so the local alias owns the data (no copy-on-write copy)
	var s: float = 0.0
	var a: PackedFloat64Array = arr
	arr = PackedFloat64Array()
	for i: int in N:
		a[i & 1023] = s
		s += 1.0
	arr = a
	return s


func t_pint_read() -> float:
	var k: int = 0
	for i: int in N:
		k += iarr[i & 1023]
	return float(k)


func t_member_float() -> float:
	var s: float = 0.0
	for i: int in N:
		s += m_f
	return s


func t_typed_call() -> float:
	var s: float = 0.0
	for i: int in N:
		s += f_add(1.0)
	return s


func t_static_call() -> float:
	var s: float = 0.0
	for i: int in N:
		s += s_add(1.0)
	return s


func t_lambda_call() -> float:
	var s: float = 0.0
	var l: Callable = lam
	for i: int in N:
		var v: float = l.call(1.0)
		s += v
	return s


func t_dict_read() -> float:
	var s: float = 0.0
	for i: int in N:
		var v: float = dict["x"]
		s += v
	return s


func t_tdict_read() -> float:
	var s: float = 0.0
	for i: int in N:
		s += tdict["x"]
	return s


func t_obj_field() -> float:
	var s: float = 0.0
	for i: int in N:
		s += objs[i & 255].x
	return s


func t_obj_field_local() -> float:
	var s: float = 0.0
	var o: Array[Foe] = objs
	for i: int in N:
		var e: Foe = o[i & 255]
		s += e.x
	return s


func t_varray_read() -> float:
	var s: float = 0.0
	for i: int in N:
		var v: float = varr[i & 1023]
		s += v
	return s


func t_tarray_read() -> float:
	var s: float = 0.0
	for i: int in N:
		s += tarr[i & 1023]
	return s


func t_sqrt() -> float:
	var s: float = 0.0
	for i: int in N:
		s += sqrt(float(i))
	return s


func t_absf() -> float:
	var s: float = 0.0
	for i: int in N:
		s += absf(float(i) - 5.0)
	return s


func t_floori() -> float:
	var k: int = 0
	for i: int in N:
		k += floori(i * 0.37)
	return float(k)


func t_branch() -> float:
	var s: float = 0.0
	for i: int in N:
		if (i & 3) == 0:
			s += 1.0
		else:
			s -= 0.5
	return s


func t_dist2() -> float:
	# the hit-test body: two packed reads, two subtractions, compare
	var s: float = 0.0
	var a: PackedFloat64Array = arr
	var px: float = 3.0
	var py: float = 4.0
	for i: int in N:
		var dx: float = a[i & 1023] - px
		var dy: float = a[(i + 7) & 1023] - py
		if dx * dx + dy * dy < 400.0:
			s += 1.0
	return s


func t_vec2() -> float:
	var s: float = 0.0
	var v: Vector2 = Vector2(1.0, 2.0)
	for i: int in N:
		var w: Vector2 = v * 0.5 + Vector2(1.0, 1.0)
		s += w.x
	return s


func run(label: String) -> String:
	var names: PackedStringArray = PackedStringArray(["empty", "empty_while", "empty_range", "local_add", "madd", "int_and",
		"pread_local", "pread_member", "pwrite_member", "pwrite_local_detached", "pint_read", "member_float",
		"typed_call", "static_call", "lambda_call", "dict_read", "tdict_read", "obj_field", "obj_field_local",
		"varray_read", "tarray_read", "sqrt", "absf", "floori", "branch", "dist2", "vec2"])
	var out: String = ""
	var base: float = 0.0
	for nm: String in names:
		var t0: int = Time.get_ticks_usec()
		var r: float = call("t_" + nm)
		var us: float = float(Time.get_ticks_usec() - t0)
		if nm == "empty":
			base = us
		out += "%s micro %-22s total_ms=%8.2f ns_per_op_minus_loop=%7.1f (r=%.0f)\n" % [label, nm, us / 1000.0, (us - base) * 1000.0 / N, r]
	return out
