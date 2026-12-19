class_name DetMathV8
extends RefCounted
## sin, cos, atan, atan2, asin and hypot with the SAME bits as V8 (Node, Chrome) and on every Godot build.
## fdlibm 5.3 (what V8 uses for Math.sin/cos/atan2/asin) and V8's Math.hypot, written with + - * /, sqrt, floor
## and comparisons only. Twin of detmath.cjs: keep both line for line. Never "simplify" an expression, never use
## fma, never write a full-precision decimal float literal (use _d(bits) or a small exact value such as 0.5).
## sin/cos equal V8 for |x| < 2^19*pi/2 (about 823550); beyond that they stay deterministic but differ from V8.

static func _d(bits: int) -> float:
	var b := PackedByteArray()
	b.resize(8)
	b.encode_s64(0, bits)
	return b.decode_double(0)

static var S1: float = -_d(0x3FC5555555555549)  # -0.16666666666666632
static var S2: float = _d(0x3F8111111110F8A6)  # 0.00833333333332249
static var S3: float = -_d(0x3F2A01A019C161D5)  # -0.0001984126982985795
static var S4: float = _d(0x3EC71DE357B1FE7D)  # 0.0000027557313707070068
static var S5: float = -_d(0x3E5AE5E68A2B9CEB)  # -2.5050760253406863e-8
static var S6: float = _d(0x3DE5D93A5ACFD57C)  # 1.58969099521155e-10
static var C1: float = _d(0x3FA555555555554C)  # 0.0416666666666666
static var C2: float = -_d(0x3F56C16C16C15177)  # -0.001388888888887411
static var C3: float = _d(0x3EFA01A019CB1590)  # 0.00002480158728947673
static var C4: float = -_d(0x3E927E4F809C52AD)  # -2.7557314351390663e-7
static var C5: float = _d(0x3E21EE9EBDB4B1C4)  # 2.087572321298175e-9
static var C6: float = -_d(0x3DA8FAE9BE8838D4)  # -1.1359647557788195e-11
static var INVPIO2: float = _d(0x3FE45F306DC9C883)  # 0.6366197723675814
static var PIO2_1: float = _d(0x3FF921FB54400000)  # 1.5707963267341256
static var PIO2_1T: float = _d(0x3DD0B4611A626331)  # 6.077100506506192e-11
static var PIO2_2: float = _d(0x3DD0B4611A600000)  # 6.077100506303966e-11
static var PIO2_2T: float = _d(0x3BA3198A2E037073)  # 2.0222662487959506e-21
static var PIO2_3: float = _d(0x3BA3198A2E000000)  # 2.0222662487111665e-21
static var PIO2_3T: float = _d(0x397B839A252049C1)  # 8.4784276603689e-32
static var ATANHI0: float = _d(0x3FDDAC670561BB4F)  # 0.4636476090008061
static var ATANHI1: float = _d(0x3FE921FB54442D18)  # 0.7853981633974483
static var ATANHI2: float = _d(0x3FEF730BD281F69B)  # 0.982793723247329
static var ATANHI3: float = _d(0x3FF921FB54442D18)  # 1.5707963267948966
static var ATANLO0: float = _d(0x3C7A2B7F222F65E2)  # 2.2698777452961687e-17
static var ATANLO1: float = _d(0x3C81A62633145C07)  # 3.061616997868383e-17
static var ATANLO2: float = _d(0x3C7007887AF0CBBD)  # 1.3903311031230998e-17
static var ATANLO3: float = _d(0x3C91A62633145C07)  # 6.123233995736766e-17
static var AT0: float = _d(0x3FD555555555550D)  # 0.3333333333333293
static var AT1: float = -_d(0x3FC999999998EBC4)  # -0.19999999999876483
static var AT2: float = _d(0x3FC24924920083FF)  # 0.14285714272503466
static var AT3: float = -_d(0x3FBC71C6FE231671)  # -0.11111110405462356
static var AT4: float = _d(0x3FB745CDC54C206E)  # 0.09090887133436507
static var AT5: float = -_d(0x3FB3B0F2AF749A6D)  # -0.0769187620504483
static var AT6: float = _d(0x3FB10D66A0D03D51)  # 0.06661073137387531
static var AT7: float = -_d(0x3FADDE2D52DEFD9A)  # -0.058335701337905735
static var AT8: float = _d(0x3FA97B4B24760DEB)  # 0.049768779946159324
static var AT9: float = -_d(0x3FA2B4442C6A6C2F)  # -0.036531572744216916
static var AT10: float = _d(0x3F90AD3AE322DA11)  # 0.016285820115365782
static var PI: float = _d(0x400921FB54442D18)  # 3.141592653589793
static var PI_LO: float = _d(0x3CA1A62633145C07)  # 1.2246467991473532e-16
static var PI_O_2: float = _d(0x3FF921FB54442D18)  # 1.5707963267948966
static var PI_O_4: float = _d(0x3FE921FB54442D18)  # 0.7853981633974483
static var PS0: float = _d(0x3FC5555555555555)  # 0.16666666666666666
static var PS1: float = -_d(0x3FD4D61203EB6F7D)  # -0.3255658186224009
static var PS2: float = _d(0x3FC9C1550E884455)  # 0.20121253213486293
static var PS3: float = -_d(0x3FA48228B5688F3B)  # -0.04005553450067941
static var PS4: float = _d(0x3F49EFE07501B288)  # 0.0007915349942898145
static var PS5: float = _d(0x3F023DE10DFDF709)  # 0.00003479331075960212
static var QS1: float = -_d(0x40033A271C8A2D4B)  # -2.403394911734414
static var QS2: float = _d(0x40002AE59C598AC8)  # 2.0209457602335057
static var QS3: float = -_d(0x3FE6066C1B8D0159)  # -0.6882839716054533
static var QS4: float = _d(0x3FB3B8C5B12E9282)  # 0.07703815055590194
static var PIO4_HI: float = _d(0x3FE921FB54442D18)  # 0.7853981633974483
static var E_O: float = _d(0x40862E42FEFA39EF)  # 709.782712893384
static var E_U: float = -_d(0x40874910D52D3051)  # -745.1332191019411
static var LN2HI: float = _d(0x3FE62E42FEE00000)  # 0.6931471803691238
static var LN2LO: float = _d(0x3DEA39EF35793C76)  # 1.9082149292705877e-10
static var INVLN2: float = _d(0x3FF71547652B82FE)  # 1.4426950408889634
static var P1: float = _d(0x3FC555555555553E)  # 0.16666666666666602
static var P2: float = -_d(0x3F66C16C16BEBD93)  # -0.0027777777777015593
static var P3: float = _d(0x3F11566AAF25DE2C)  # 0.00006613756321437934
static var P4: float = -_d(0x3EBBBD41C5D26BF1)  # -0.0000016533902205465252
static var P5: float = _d(0x3E66376972BEA4D0)  # 4.1381367970572385e-8
static var TWOM1000: float = _d(0x0170000000000000)  # 9.332636185032189e-302
static var TINY: float = _d(0x01A56E1FC2F8F359)  # 1e-300
static var EXP1: float = _d(0x4005BF0A8B145769)  # Math.E: V8 returns E for exp(1); fdlibm alone gives 1 ulp more

static func pow2(k: int) -> float:
	var r: float = 1.0
	var b: float = 0.5 if k < 0 else 2.0
	var n: int = -k if k < 0 else k
	while n > 0:
		if n % 2 == 1:
			r *= b
		b *= b
		@warning_ignore("integer_division")  # two ints on purpose: n is halved, the remainder was used above
		n = n / 2
	return r

static func hi_to_double(h: int) -> float:
	@warning_ignore("integer_division")  # two ints on purpose: the exponent bits of the high word
	var e: int = h / 1048576
	var frac: int = h - e * 1048576
	return float(1048576 + frac) * pow2(e - 1043)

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
	0x402921FB, 0x402C463A, 0x402F6A7A, 0x4031475C, 0x4032D97C, 0x40346B9C, 0x4035FDBB, 0x40378FDB, 0x403921FB,
	0x403AB41B, 0x403C463A, 0x403DD85A, 0x403F6A7A, 0x40407E4C, 0x4041475C, 0x4042106C, 0x4042D97C, 0x4043A28C,
	0x40446B9C, 0x404534AC, 0x4045FDBB, 0x4046C6CB, 0x40478FDB, 0x404858EB, 0x404921FB]
static var NP_LO: PackedFloat64Array = _np(0)
static var NP_HI: PackedFloat64Array = _np(1)
static var POW2: PackedFloat64Array = _pow2_table()

static func _np(plus: int) -> PackedFloat64Array:
	var a := PackedFloat64Array()
	for h: int in NPIO2_HW:
		a.append(hi_to_double(h + plus))
	return a

static func _pow2_table() -> PackedFloat64Array:
	var a := PackedFloat64Array()
	for k: int in range(-1022, 1024):
		a.append(pow2(k))
	return a

static func ilog2(a: float) -> int:
	var lo: int = 0
	var hi: int = POW2.size() - 1
	if a >= POW2[hi]:
		return 1023
	while hi - lo > 1:
		@warning_ignore("integer_division")  # two ints on purpose: the middle index
		var mid: int = (lo + hi) / 2
		if POW2[mid] <= a:
			lo = mid
		else:
			hi = mid
	return lo - 1022

static func hi_word(a: float) -> int:
	if a == 0.0:
		return 0
	if a < POW2[0]:
		return int(floorf(a * pow2(1022) * 1048576.0))
	var e: int = ilog2(a)
	var m: float = a / pow2(e)
	return (e + 1023) * 1048576 + int(floorf((m - 1.0) * 1048576.0))

static func _ksin(x: float, y: float, iy: int) -> float:
	var ax: float = -x if x < 0.0 else x
	if ax < T_2M27:
		return x
	var z: float = x * x
	var v: float = z * x
	var r: float = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))
	if iy == 0:
		return x + v * (S1 + z * r)
	return x - ((z * (0.5 * y - v * r) - y) - v * S1)

static func _kcos(x: float, y: float) -> float:
	var ax: float = -x if x < 0.0 else x
	if ax < T_2M27:
		return 1.0
	var z: float = x * x
	var r: float = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))))
	if ax < T_3FD33333:
		return 1.0 - (0.5 * z - (z * r - x * y))
	var qx: float
	if ax >= T_3FE90001:
		qx = 0.28125
	else:
		var q: float = ax * 0.25
		if q >= 0.125:
			qx = floorf(q * 8388608.0) / 8388608.0
		else:
			qx = floorf(q * 16777216.0) / 16777216.0
	var hz: float = 0.5 * z - qx
	var a: float = 1.0 - qx
	return a - (hz - (z * r - x * y))

static var _y0: float = 0.0
static var _y1: float = 0.0

static func _rem_pio2(x: float) -> float:
	var ax: float = -x if x < 0.0 else x
	var near_pio2: bool = ax >= T_3FF921FB and ax < T_3FF921FC
	if ax < T_4002D97C:
		if x > 0.0:
			var z: float = x - PIO2_1
			if not near_pio2:
				_y0 = z - PIO2_1T
				_y1 = (z - _y0) - PIO2_1T
			else:
				z -= PIO2_2
				_y0 = z - PIO2_2T
				_y1 = (z - _y0) - PIO2_2T
			return 1.0
		var zn: float = x + PIO2_1
		if not near_pio2:
			_y0 = zn + PIO2_1T
			_y1 = (zn - _y0) + PIO2_1T
		else:
			zn += PIO2_2
			_y0 = zn + PIO2_2T
			_y1 = (zn - _y0) + PIO2_2T
		return -1.0
	var fn: float = floorf(ax * INVPIO2 + 0.5)
	var r: float = ax - fn * PIO2_1
	var w: float = fn * PIO2_1T
	var y0: float
	if fn < 32.0 and not (ax >= NP_LO[int(fn) - 1] and ax < NP_HI[int(fn) - 1]):
		y0 = r - w
	else:
		var ex: float = 1.0
		if ax < 2097152.0:
			while ex * 2.0 <= ax:
				ex *= 2.0
		else:
			ex = pow2(ilog2(ax))
		y0 = r - w
		if (-y0 if y0 < 0.0 else y0) < ex * 1.52587890625e-05:
			var t: float = r
			w = fn * PIO2_2
			r = t - w
			w = fn * PIO2_2T - ((t - r) - w)
			y0 = r - w
			if (-y0 if y0 < 0.0 else y0) < ex * _d(0x3CE0000000000000):
				t = r
				w = fn * PIO2_3
				r = t - w
				w = fn * PIO2_3T - ((t - r) - w)
				y0 = r - w
	var y1: float = (r - y0) - w
	if x < 0.0:
		_y0 = -y0
		_y1 = -y1
		return -fn
	_y0 = y0
	_y1 = y1
	return fn

static func sin_v8(x: float) -> float:
	if is_nan(x) or x >= 1073741824.0 or x <= -1073741824.0:
		return NAN
	if (-x if x < 0.0 else x) < T_3FE921FC:
		return _ksin(x, 0.0, 0)
	var n: float = _rem_pio2(x)
	var q: float = n - floorf(n / 4.0) * 4.0
	if q == 0.0:
		return _ksin(_y0, _y1, 1)
	if q == 1.0:
		return _kcos(_y0, _y1)
	if q == 2.0:
		return -_ksin(_y0, _y1, 1)
	return -_kcos(_y0, _y1)

static func cos_v8(x: float) -> float:
	if is_nan(x) or x >= 1073741824.0 or x <= -1073741824.0:
		return NAN
	if (-x if x < 0.0 else x) < T_3FE921FC:
		return _kcos(x, 0.0)
	var n: float = _rem_pio2(x)
	var q: float = n - floorf(n / 4.0) * 4.0
	if q == 0.0:
		return _kcos(_y0, _y1)
	if q == 1.0:
		return -_ksin(_y0, _y1, 1)
	if q == 2.0:
		return -_kcos(_y0, _y1)
	return _ksin(_y0, _y1, 1)

static func atan_v8(x0: float) -> float:
	var x: float = x0
	if is_nan(x):
		return x + x
	var neg: bool = x < 0.0
	var ax: float = -x if neg else x
	if ax >= T_44100000:
		return -ATANHI3 - ATANLO3 if neg else ATANHI3 + ATANLO3
	var id: int
	if ax < T_3FDC0000:
		if ax < T_2M29:
			return x
		id = -1
	else:
		x = ax
		if ax < T_3FF30000:
			if ax < T_3FE60000:
				id = 0
				x = (2.0 * x - 1.0) / (2.0 + x)
			else:
				id = 1
				x = (x - 1.0) / (x + 1.0)
		elif ax < T_40038000:
			id = 2
			x = (x - 1.5) / (1.0 + 1.5 * x)
		else:
			id = 3
			x = -1.0 / x
	var z: float = x * x
	var w: float = z * z
	var s1: float = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))))
	var s2: float = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))))
	if id < 0:
		return x - x * (s1 + s2)
	var hi: float = ATANHI0 if id == 0 else ATANHI1 if id == 1 else ATANHI2 if id == 2 else ATANHI3
	var lo: float = ATANLO0 if id == 0 else ATANLO1 if id == 1 else ATANLO2 if id == 2 else ATANLO3
	var zz: float = hi - ((x * (s1 + s2) - lo) - x)
	return -zz if neg else zz

static func _sign_bit(v: float) -> bool:
	return v < 0.0 or (v == 0.0 and 1.0 / v < 0.0)

static func atan2_v8(y: float, x: float) -> float:
	if is_nan(x) or is_nan(y):
		return x + y
	if x == 1.0:
		return atan_v8(y)
	var m: int = (1 if _sign_bit(y) else 0) + (2 if _sign_bit(x) else 0)
	if y == 0.0:
		if m < 2:
			return y
		return PI + TINY if m == 2 else -PI - TINY
	if x == 0.0:
		return -PI_O_2 - TINY if m % 2 == 1 else PI_O_2 + TINY
	var x_inf: bool = is_inf(x)
	var y_inf: bool = is_inf(y)
	if x_inf:
		if y_inf:
			if m == 0:
				return PI_O_4 + TINY
			if m == 1:
				return -PI_O_4 - TINY
			if m == 2:
				return 3.0 * PI_O_4 + TINY
			return -3.0 * PI_O_4 - TINY
		if m == 0:
			return 0.0
		if m == 1:
			return y * 0.0  # -0.0 (y is negative and finite here); a literal -0.0 reads as +0.0 in GDScript (measured)
		if m == 2:
			return PI + TINY
		return -PI - TINY
	if y_inf:
		return -PI_O_2 - TINY if m % 2 == 1 else PI_O_2 + TINY
	var ax: float = -x if x < 0.0 else x
	var ay: float = -y if y < 0.0 else y
	var k: int = 0
	var fast: bool = ax >= 1e-200 and ay >= 1e-200 and ax <= 1e200 and ay <= 1e200 and ay < ax * 1125899906842624.0 and ax < ay * 1125899906842624.0
	if not fast:
		k = int(floorf(float(hi_word(ay) - hi_word(ax)) / 1048576.0))
	var z: float
	var mm: int = m
	if k > 60:
		z = PI_O_2 + 0.5 * PI_LO
		mm = m % 2
	elif x < 0.0 and k < -60:
		z = 0.0
	else:
		var q: float = y / x
		z = atan_v8(0.0 - q if q <= 0.0 else q)
	m = mm
	if m == 0:
		return z
	if m == 1:
		return -z
	if m == 2:
		return PI - (z - PI_LO)
	return (z - PI_LO) - PI

static func asin_v8(x: float) -> float:
	if is_nan(x):
		return NAN
	var ax: float = -x if x < 0.0 else x
	if ax >= T_3FF00000:
		if ax == 1.0:
			return x * PI_O_2 + x * ATANLO3
		return NAN
	var t: float
	var w: float
	var p: float
	var q: float
	if ax < T_3FE00000:
		if ax < T_2M27:
			return x
		t = x * x
		p = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
		q = 1.0 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
		w = p / q
		return x + x * w
	w = 1.0 - ax
	t = w * 0.5
	p = t * (PS0 + t * (PS1 + t * (PS2 + t * (PS3 + t * (PS4 + t * PS5)))))
	q = 1.0 + t * (QS1 + t * (QS2 + t * (QS3 + t * QS4)))
	var s: float = sqrt(t)
	if ax >= T_3FEF3333:
		w = p / q
		t = PI_O_2 - (2.0 * (s + s * w) - ATANLO3)
	else:
		var sc: float = 4194304.0 if s >= 0.25 else 8388608.0 if s >= 0.125 else 16777216.0
		w = floorf(s * sc) / sc
		var c: float = (t - w * w) / (s + w)
		var r: float = p / q
		p = 2.0 * s * r - (ATANLO3 - 2.0 * c)
		q = PIO4_HI - 2.0 * w
		t = PIO4_HI - (p - q)
	return t if x > 0.0 else -t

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
	var x: float = -a if a < 0.0 else a
	var y: float = -b if b < 0.0 else b
	if is_inf(x) or is_inf(y):
		return INF
	if is_nan(x) or is_nan(y):
		return NAN
	var mx: float = x if x > y else y
	if mx == 0.0:
		return 0.0
	var sum: float = 0.0
	var comp: float = 0.0
	var n: float = x / mx
	var summand: float = n * n - comp
	var pre: float = sum + summand
	comp = (pre - sum) - summand
	sum = pre
	n = y / mx
	summand = n * n - comp
	pre = sum + summand
	comp = (pre - sum) - summand
	sum = pre
	return sqrt(sum) * mx
