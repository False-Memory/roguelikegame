// Writes godot/det_math_v8.gd (or the file given as the first argument): the GDScript twin of detmath.cjs. Constants come in as exact bit patterns (consts.tsv),
// never as decimal float literals (Godot 4.8 reads about 1 in 8 full-precision decimal literals one bit off).
'use strict'
const fs = require('fs')
const consts = fs.readFileSync(__dirname + '/consts.tsv', 'utf8').trim().split('\n').map(l => l.split('\t'))
// negative constants: sign written outside (a hex literal >= 0x8000000000000000 is refused by GDScript)
const decl = consts.map(([k, h, v]) => { const neg = BigInt(h) >= 0x8000000000000000n; const hh = neg ? '0x' + (BigInt(h) - 0x8000000000000000n).toString(16).toUpperCase().padStart(16, '0') : h; return `static var ${k}: float = ${neg ? '-' : ''}_d(${hh})  # ${v}` }).join('\n')
const src = `class_name DetMathV8
extends RefCounted
## sin, cos, atan, atan2, asin and hypot with the SAME bits as V8 (Node, Chrome) and on every Godot build.
## fdlibm 5.3 (what V8 uses for Math.sin/cos/atan2/asin) and V8's Math.hypot, written with + - * /, sqrt, floor
## and comparisons only. Twin of detmath.cjs: keep both line for line. Never "simplify" an expression, never use
## fma, never write a full-precision decimal float literal (use _d(bits) or a small exact value such as 0.5).
## sin/cos equal V8 for |x| < 2^19*pi/2 (about 823550); beyond that they stay deterministic but differ from V8.

static func _d(bits: int) -> float:
\tvar b := PackedByteArray()
\tb.resize(8)
\tb.encode_s64(0, bits)
\treturn b.decode_double(0)

${decl}
static var TINY: float = _d(0x01A56E1FC2F8F359)  # 1e-300
static var EXP1: float = _d(0x4005BF0A8B145769)  # Math.E: V8 returns E for exp(1); fdlibm alone gives 1 ulp more

static func pow2(k: int) -> float:
\tvar r: float = 1.0
\tvar b: float = 0.5 if k < 0 else 2.0
\tvar n: int = -k if k < 0 else k
\twhile n > 0:
\t\tif n % 2 == 1:
\t\t\tr *= b
\t\tb *= b
\t\t@warning_ignore("integer_division")  # two ints on purpose: n is halved, the remainder was used above
\t\tn = n / 2
\treturn r

static func hi_to_double(h: int) -> float:
\t@warning_ignore("integer_division")  # two ints on purpose: the exponent bits of the high word
\tvar e: int = h / 1048576
\tvar frac: int = h - e * 1048576
\treturn float(1048576 + frac) * pow2(e - 1043)

static var T_2M27: float = hi_to_double(0x3e400000)
static var T_2M29: float = hi_to_double(0x3e200000)
static var T_3FD33333: float = hi_to_double(0x3FD33333)
static var T_3FE90001: float = hi_to_double(0x3fe90001)
static var T_3FE921FC: float = hi_to_double(0x3fe921fc)
static var T_4002D97C: float = hi_to_double(0x4002d97c)
static var T_3FF921FB: float = hi_to_double(0x3ff921fb)
static var T_3FF921FC: float = hi_to_double(0x3ff921fc)
static var T_3FEF3333: float = hi_to_double(0x3FEF3333)
static var T_44100000: float = hi_to_double(0x44100000)
static var T_3FDC0000: float = hi_to_double(0x3fdc0000)
static var T_3FF30000: float = hi_to_double(0x3ff30000)
static var T_3FE60000: float = hi_to_double(0x3fe60000)
static var T_40038000: float = hi_to_double(0x40038000)
static var T_3FE00000: float = hi_to_double(0x3fe00000)
static var T_3FF00000: float = hi_to_double(0x3ff00000)
const NPIO2_HW: Array[int] = [0x3FF921FB, 0x400921FB, 0x4012D97C, 0x401921FB, 0x401F6A7A, 0x4022D97C, 0x4025FDBB,
\t0x402921FB, 0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C, 0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB,
\t0x403AB41B, 0x403C463A, 0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C, 0x4043A28C,
\t0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB, 0x404858EB, 0x404921FB]
static var NP_LO: PackedFloat64Array = _np(0)
static var NP_HI: PackedFloat64Array = _np(1)
static var POW2: PackedFloat64Array = _pow2_table()

static func _np(plus: int) -> PackedFloat64Array:
\tvar a := PackedFloat64Array()
\tfor h: int in NPIO2_HW:
\t\ta.append(hi_to_double(h + plus))
\treturn a

static func _pow2_table() -> PackedFloat64Array:
\tvar a := PackedFloat64Array()
\tfor k: int in range(-1022, 1024):
\t\ta.append(pow2(k))
\treturn a

static func ilog2(a: float) -> int:
\tvar lo: int = 0
\tvar hi: int = POW2.size() - 1
\tif a >= POW2[hi]:
\t\treturn 1023
\twhile hi - lo > 1:
\t\t@warning_ignore("integer_division")  # two ints on purpose: the middle index
\t\tvar mid: int = (lo + hi) / 2
\t\tif POW2[mid] <= a:
\t\t\tlo = mid
\t\telse:
\t\t\thi = mid
\treturn lo - 1022

static func hi_word(a: float) -> int:
\tif a == 0.0:
\t\treturn 0
\tif a < POW2[0]:
\t\treturn int(floorf(a * pow2(1022) * 1048576.0))
\tvar e: int = ilog2(a)
\tvar m: float = a / pow2(e)
\treturn (e + 1023) * 1048576 + int(floorf((m - 1.0) * 1048576.0))

static func _ksin(x: float, y: float, iy: int) -> float:
\tvar ax: float = -x if x < 0.0 else x
\tif ax < T_2M27:
\t\treturn x
\tvar z: float = x * x
\tvar v: float = z * x
\tvar r: float = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))
\tif iy == 0:
\t\treturn x + v * (S1 + z * r)
\treturn x - ((z * (0.5 * y - v * r) - y) - v * S1)

static func _kcos(x: float, y: float) -> float:
\tvar ax: float = -x if x < 0.0 else x
\tif ax < T_2M27:
\t\treturn 1.0
\tvar z: float = x * x
\tvar r: float = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))
\tif ax < T_3FD33333:
\t\treturn 1.0 - (0.5 * z - (z * r - x * y))
\tvar qx: float
\tif ax >= T_3FE90001:
\t\tqx = 0.28125
\telse:
\t\tvar q: float = ax * 0.25
\t\tif q >= 0.125:
\t\t\tqx = floorf(q * 8388608.0) / 8388608.0
\t\telse:
\t\t\tqx = floorf(q * 16777216.0) / 16777216.0
\tvar hz: float = 0.5 * z - qx
\tvar a: float = 1.0 - qx
\treturn a - (hz - (z * r - x * y))

static var _y0: float = 0.0
static var _y1: float = 0.0

static func _rem_pio2(x: float) -> float:
\tvar ax: float = -x if x < 0.0 else x
\tvar near_pio2: bool = ax >= T_3FF921FB and ax < T_3FF921FC
\tif ax < T_4002D97C:
\t\tif x > 0.0:
\t\t\tvar z: float = x - PIO2_1
\t\t\tif not near_pio2:
\t\t\t\t_y0 = z - PIO2_1T
\t\t\t\t_y1 = (z - _y0) - PIO2_1T
\t\t\telse:
\t\t\t\tz -= PIO2_2
\t\t\t\t_y0 = z - PIO2_2T
\t\t\t\t_y1 = (z - _y0) - PIO2_2T
\t\t\treturn 1.0
\t\tvar zn: float = x + PIO2_1
\t\tif not near_pio2:
\t\t\t_y0 = zn + PIO2_1T
\t\t\t_y1 = (zn - _y0) + PIO2_1T
\t\telse:
\t\t\tzn += PIO2_2
\t\t\t_y0 = zn + PIO2_2T
\t\t\t_y1 = (zn - _y0) + PIO2_2T
\t\treturn -1.0
\tvar fn: float = floorf(ax * INVPIO2 + 0.5)
\tvar r: float = ax - fn * PIO2_1
\tvar w: float = fn * PIO2_1T
\tvar y0: float
\tif fn < 32.0 and not (ax >= NP_LO[int(fn) - 1] and ax < NP_HI[int(fn) - 1]):
\t\ty0 = r - w
\telse:
\t\tvar ex: float = 1.0
\t\tif ax < 2097152.0:
\t\t\twhile ex * 2.0 <= ax:
\t\t\t\tex *= 2.0
\t\telse:
\t\t\tex = pow2(ilog2(ax))
\t\ty0 = r - w
\t\tif (-y0 if y0 < 0.0 else y0) < ex * 1.52587890625e-05:
\t\t\tvar t: float = r
\t\t\tw = fn * PIO2_2
\t\t\tr = t - w
\t\t\tw = fn * PIO2_2T - ((t - r) - w)
\t\t\ty0 = r - w
\t\t\tif (-y0 if y0 < 0.0 else y0) < ex * _d(0x3CE0000000000000):
\t\t\t\tt = r
\t\t\t\tw = fn * PIO2_3
\t\t\t\tr = t - w
\t\t\t\tw = fn * PIO2_3T - ((t - r) - w)
\t\t\t\ty0 = r - w
\tvar y1: float = (r - y0) - w
\tif x < 0.0:
\t\t_y0 = -y0
\t\t_y1 = -y1
\t\treturn -fn
\t_y0 = y0
\t_y1 = y1
\treturn fn

static func sin_v8(x: float) -> float:
\tif is_nan(x) or x >= 1073741824.0 or x <= -1073741824.0:
\t\treturn NAN
\tif (-x if x < 0.0 else x) < T_3FE921FC:
\t\treturn _ksin(x, 0.0, 0)
\tvar n: float = _rem_pio2(x)
\tvar q: float = n - floorf(n / 4.0) * 4.0
\tif q == 0.0:
\t\treturn _ksin(_y0, _y1, 1)
\tif q == 1.0:
\t\treturn _kcos(_y0, _y1)
\tif q == 2.0:
\t\treturn -_ksin(_y0, _y1, 1)
\treturn -_kcos(_y0, _y1)

static func cos_v8(x: float) -> float:
\tif is_nan(x) or x >= 1073741824.0 or x <= -1073741824.0:
\t\treturn NAN
\tif (-x if x < 0.0 else x) < T_3FE921FC:
\t\treturn _kcos(x, 0.0)
\tvar n: float = _rem_pio2(x)
\tvar q: float = n - floorf(n / 4.0) * 4.0
\tif q == 0.0:
\t\treturn _kcos(_y0, _y1)
\tif q == 1.0:
\t\treturn -_ksin(_y0, _y1, 1)
\tif q == 2.0:
\t\treturn -_kcos(_y0, _y1)
\treturn _ksin(_y0, _y1, 1)

static func atan_v8(x0: float) -> float:
\tvar x: float = x0
\tif is_nan(x):
\t\treturn x + x
\tvar neg: bool = x < 0.0
\tvar ax: float = -x if neg else x
\tif ax >= T_44100000:
\t\treturn -ATANHI3 - ATANLO3 if neg else ATANHI3 + ATANLO3
\tvar id: int
\tif ax < T_3FDC0000:
\t\tif ax < T_2M29:
\t\t\treturn x
\t\tid = -1
\telse:
\t\tx = ax
\t\tif ax < T_3FF30000:
\t\t\tif ax < T_3FE60000:
\t\t\t\tid = 0
\t\t\t\tx = (2.0 * x - 1.0) / (2.0 + x)
\t\t\telse:
\t\t\t\tid = 1
\t\t\t\tx = (x - 1.0) / (x + 1.0)
\t\telif ax < T_40038000:
\t\t\tid = 2
\t\t\tx = (x - 1.5) / (1.0 + 1.5 * x)
\t\telse:
\t\t\tid = 3
\t\t\tx = -1.0 / x
\tvar z: float = x * x
\tvar w: float = z * z
\tvar s1: float = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))))
\tvar s2: float = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))))
\tif id < 0:
\t\treturn x - x * (s1 + s2)
\tvar hi: float = ATANHI0 if id == 0 else ATANHI1 if id == 1 else ATANHI2 if id == 2 else ATANHI3
\tvar lo: float = ATANLO0 if id == 0 else ATANLO1 if id == 1 else ATANLO2 if id == 2 else ATANLO3
\tvar zz: float = hi - ((x * (s1 + s2) - lo) - x)
\treturn -zz if neg else zz

static func _sign_bit(v: float) -> bool:
\treturn v < 0.0 or (v == 0.0 and 1.0 / v < 0.0)

static func atan2_v8(y: float, x: float) -> float:
\tif is_nan(x) or is_nan(y):
\t\treturn x + y
\tif x == 1.0:
\t\treturn atan_v8(y)
\tvar m: int = (1 if _sign_bit(y) else 0) + (2 if _sign_bit(x) else 0)
\tif y == 0.0:
\t\tif m < 2:
\t\t\treturn y
\t\treturn PI + TINY if m == 2 else -PI - TINY
\tif x == 0.0:
\t\treturn -PI_O_2 - TINY if m % 2 == 1 else PI_O_2 + TINY
\tvar x_inf: bool = is_inf(x)
\tvar y_inf: bool = is_inf(y)
\tif x_inf:
\t\tif y_inf:
\t\t\tif m == 0:
\t\t\t\treturn PI_O_4 + TINY
\t\t\tif m == 1:
\t\t\t\treturn -PI_O_4 - TINY
\t\t\tif m == 2:
\t\t\t\treturn 3.0 * PI_O_4 + TINY
\t\t\treturn -3.0 * PI_O_4 - TINY
\t\tif m == 0:
\t\t\treturn 0.0
\t\tif m == 1:
\t\t\treturn y * 0.0  # -0.0 (y is negative and finite here); a literal -0.0 reads as +0.0 in GDScript (measured)
\t\tif m == 2:
\t\t\treturn PI + TINY
\t\treturn -PI - TINY
\tif y_inf:
\t\treturn -PI_O_2 - TINY if m % 2 == 1 else PI_O_2 + TINY
\tvar ax: float = -x if x < 0.0 else x
\tvar ay: float = -y if y < 0.0 else y
\tvar k: int = 0
\tvar fast: bool = ax >= 1e-200 and ay >= 1e-200 and ax <= 1e200 and ay <= 1e200 and ay < ax * 1125899906842624.0 and ax < ay * 1125899906842624.0
\tif not fast:
\t\tk = int(floorf(float(hi_word(ay) - hi_word(ax)) / 1048576.0))
\tvar z: float
\tvar mm: int = m
\tif k > 60:
\t\tz = PI_O_2 + 0.5 * PI_LO
\t\tmm = m % 2
\telif x < 0.0 and k < -60:
\t\tz = 0.0
\telse:
\t\tvar q: float = y / x
\t\tz = atan_v8(0.0 - q if q <= 0.0 else q)
\tm = mm
\tif m == 0:
\t\treturn z
\tif m == 1:
\t\treturn -z
\tif m == 2:
\t\treturn PI - (z - PI_LO)
\treturn (z - PI_LO) - PI

static func asin_v8(x: float) -> float:
\tif is_nan(x):
\t\treturn NAN
\tvar ax: float = -x if x < 0.0 else x
\tif ax >= T_3FF00000:
\t\tif ax == 1.0:
\t\t\treturn x * PI_O_2 + x * ATANLO3
\t\treturn NAN
\tvar t: float
\tvar w: float
\tvar p: float
\tvar q: float
\tif ax < T_3FE00000:
\t\tif ax < T_2M27:
\t\t\treturn x
\t\tt = x * x
\t\tp = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
\t\tq = 1.0 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
\t\tw = p / q
\t\treturn x + x * w
\tw = 1.0 - ax
\tt = w * 0.5
\tp = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
\tq = 1.0 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
\tvar s: float = sqrt(t)
\tif ax >= T_3FEF3333:
\t\tw = p / q
\t\tt = PI_O_2 - (2.0 * (s + s * w) - ATANLO3)
\telse:
\t\tvar sc: float = 4194304.0 if s >= 0.25 else 8388608.0 if s >= 0.125 else 16777216.0
\t\tw = floorf(s * sc) / sc
\t\tvar c: float = (t - w * w) / (s + w)
\t\tvar r: float = p / q
\t\tp = 2.0 * s * r - (ATANLO3 - 2.0 * c)
\t\tq = PIO4_HI - 2.0 * w
\t\tt = PIO4_HI - (p - q)
\treturn t if x > 0.0 else -t

static var T_40862E42: float = hi_to_double(0x40862E42)
static var T_3FD62E43: float = hi_to_double(0x3fd62e43)
static var T_3FF0A2B2: float = hi_to_double(0x3FF0A2B2)
static var T_3E300000: float = hi_to_double(0x3e300000)

static func exp_v8(x0: float) -> float:
	var x: float = x0
	if x == 1.0:
		return EXP1
	if is_nan(x):
		return x + x
	if is_inf(x):
		return x if x > 0.0 else 0.0
	var neg: bool = x < 0.0
	var ax: float = -x if neg else x
	if ax >= T_40862E42:
		if x > E_O:
			return INF
		if x < E_U:
			return 0.0
	var hi: float = 0.0
	var lo: float = 0.0
	var k: int = 0
	if ax >= T_3FD62E43:
		if ax < T_3FF0A2B2:
			hi = x + LN2HI if neg else x - LN2HI
			lo = -LN2LO if neg else LN2LO
			k = -1 if neg else 1
		else:
			var v: float = INVLN2 * x + (-0.5 if neg else 0.5)
			var kf: float = -floorf(-v) if v < 0.0 else floorf(v)
			k = int(kf)
			hi = x - kf * LN2HI
			lo = kf * LN2LO
		x = hi - lo
	elif ax < T_3E300000:
		return 1.0 + x
	var t: float = x * x
	var c: float = x - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))))
	if k == 0:
		return 1.0 - ((x * c) / (c - 2.0) - x)
	var y: float = 1.0 - ((lo - (x * c) / (2.0 - c)) - hi)
	if k >= -1021:
		return y * pow2(k - 1) * 2.0 if k > 1000 else y * pow2(k)
	return y * pow2(k + 1000) * TWOM1000

static func hypot_v8(a: float, b: float) -> float:
\tvar x: float = -a if a < 0.0 else a
\tvar y: float = -b if b < 0.0 else b
\tif is_inf(x) or is_inf(y):
\t\treturn INF
\tif is_nan(x) or is_nan(y):
\t\treturn NAN
\tvar mx: float = x if x > y else y
\tif mx == 0.0:
\t\treturn 0.0
\tvar sum: float = 0.0
\tvar comp: float = 0.0
\tvar n: float = x / mx
\tvar summand: float = n * n - comp
\tvar pre: float = sum + summand
\tcomp = (pre - sum) - summand
\tsum = pre
\tn = y / mx
\tsummand = n * n - comp
\tpre = sum + summand
\tcomp = (pre - sum) - summand
\tsum = pre
\treturn sqrt(sum) * mx
`
const path = require('path')
const dst = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'godot', 'det_math_v8.gd')
fs.mkdirSync(path.dirname(dst), { recursive: true })
fs.writeFileSync(dst, src)
console.log('wrote ' + path.relative(process.cwd(), dst).replace(/\\/g, '/'), src.split('\n').length, 'lines')
