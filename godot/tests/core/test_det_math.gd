extends PortTest
## Smoke test only: the full proof is in tools/detmath/. The Node side recomputes with tools/detmath/detmath.cjs.
## XS and UNIT are repeated in tests/godot/expect/core.cjs: keep them identical.

const XS: Array[float] = [0.0, -0.0, 1e-300, -1e-10, 1e-5, 0.1, 0.5, 1.0, -1.0, 1.5707963267948966, 3.141592653589793,  # negzero-ok: input data inside one constant array
	-3.141592653589793, 2.0, 10.0, -7.25, 100.0, 12345.678, -99999.5, 700000.0, 1e22]
const UNIT: Array[float] = [0.0, -0.0, 1e-300, 1e-10, -1e-5, 0.1, -0.25, 0.5, -0.5, 0.7071067811865476, 0.9, -0.9, 0.99,  # negzero-ok: input data inside one constant array
	1.0, -1.0, 0.3, 0.6, -0.75, 0.123456789, 0.999999]


func test_unary() -> void:
	for i: int in XS.size():
		var x: float = XS[i]
		check("sin.%d" % i, bits_hex(DetMathV8.sin_v8(x)))
		check("cos.%d" % i, bits_hex(DetMathV8.cos_v8(x)))
		check("atan.%d" % i, bits_hex(DetMathV8.atan_v8(x)))
		check("exp.%d" % i, bits_hex(DetMathV8.exp_v8(x)))
	for i: int in UNIT.size():
		check("asin.%d" % i, bits_hex(DetMathV8.asin_v8(UNIT[i])))
	# Variable indexes on purpose: a constant index is folded into the function's constants, where 0.0 and -0.0
	# share one slot and the first one written wins (godot/AGENTS.md). These lines read the array itself.
	var i0: int = 0
	var i1: int = 1
	eq(bits_hex(XS[i0]), "0000000000000000", "XS[0] is +0.0")
	eq(bits_hex(XS[i1]), "8000000000000000", "XS[1] is -0.0")


func test_binary() -> void:
	for i: int in XS.size():
		var y: float = XS[i]
		var x: float = XS[(i * 7 + 3) % XS.size()]
		check("atan2.%d" % i, bits_hex(DetMathV8.atan2_v8(y, x)))
		check("hypot.%d" % i, bits_hex(DetMathV8.hypot_v8(y, x)))
