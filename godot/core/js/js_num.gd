class_name JsNum
extends RefCounted
## JavaScript's number rules in GDScript: a function-by-function translation of tests/godot/ref/js_ref.cjs, which
## is proven equal to V8. Only 64-bit floats, whole numbers, text and arrays of small whole numbers are used.
## Big whole numbers are PackedInt64Arrays of "limbs" below 10^7, lowest first, no zero limb at the top; zero is empty.
## No function changes an array it was given.

const LIMB: int = 10000000
const TWO52: int = 4503599627370496
const MASK52: int = 4503599627370495
const TWO32: float = 4294967296.0
const CH36: String = "0123456789abcdefghijklmnopqrstuvwxyz"
# The digits of a number text that can decide the answer. Written out in full, no double has more than 767 digits
# and no point halfway between two doubles more than 768. See _trim_digits.
const MAX_DIGITS: int = 780

# ---- the fields of a double ----
static var _P10: PackedFloat64Array = _make_p10()   # 10^0 .. 10^22, exact
static var _POW5: PackedInt64Array = _make_pow5()   # 5^0 .. 5^9
static var _ONE: PackedInt64Array = _make_small(1)
static var _TWO: PackedInt64Array = _make_small(2)
static var _P16: float = _P10[16]
static var _P32: float = _P16 * _P16
static var _P64: float = _P32 * _P32
static var _P128: float = _P64 * _P64
static var _P256: float = _P128 * _P128   # from 10^64 on: close, not exact
static var _MAX: float = _from_bits(0x7FEFFFFFFFFFFFFF)   # the largest double
static var _TINY: float = _from_bits(1)                    # the smallest double above zero
# 2^52 and 2^53 as floats, made from an int: Godot reads some 16-digit float literals a step off (godot/AGENTS.md)
static var _TWO52F: float = float(TWO52)
static var _TWO53F: float = float(TWO52) * 2.0


static func _make_p10() -> PackedFloat64Array:
	var a: PackedFloat64Array = PackedFloat64Array()
	var v: float = 1.0
	for i: int in 23:
		a.append(v)
		v *= 10.0
	return a


static func _make_pow5() -> PackedInt64Array:
	var a: PackedInt64Array = PackedInt64Array()
	var v: int = 1
	for i: int in 10:
		a.append(v)
		v *= 5
	return a


static func _make_small(v: int) -> PackedInt64Array:
	var a: PackedInt64Array = PackedInt64Array()
	a.append(v)
	return a


# The 64 bits of a double as an int, and back. Every call has its own 8 bytes. One buffer shared by all callers
# would give wrong numbers, without any error, as soon as two threads used this class at the same time.
static func _bits(x: float) -> int:
	var buf: PackedByteArray = PackedByteArray()
	buf.resize(8)
	buf.encode_double(0, x)
	return buf.decode_s64(0)


static func _from_bits(b: int) -> float:
	var buf: PackedByteArray = PackedByteArray()
	buf.resize(8)
	buf.encode_s64(0, b)
	return buf.decode_double(0)


static func _exp_of(bits: int) -> int:
	return (bits >> 52) & 0x7FF


static func _sig(ex: int, mn: int) -> int:
	return mn if ex == 0 else mn + TWO52


static func _exp2(ex: int) -> int:
	return -1074 if ex == 0 else ex - 1075


## The significand of a finite c >= 0.
static func _sig_of(c: float) -> int:
	var b: int = _bits(c)
	return _sig(_exp_of(b), b & MASK52)


# The next double above a finite x >= 0 (Infinity after the largest), and the next below a finite x > 0.
static func _next_up(x: float) -> float:
	return _from_bits(_bits(x) + 1)


static func _next_down(x: float) -> float:
	return _from_bits(_bits(x) - 1)


# ---- big whole numbers ----
static func _big_from_num(n: int) -> PackedInt64Array:   # 0 <= n < 2^53
	var a: PackedInt64Array = PackedInt64Array()
	var m: int = n
	while m > 0:
		@warning_ignore("integer_division")
		var q: int = m / LIMB
		a.append(m - q * LIMB)
		m = q
	return a


static func _big_from_digits(s: String) -> PackedInt64Array:
	var a: PackedInt64Array = PackedInt64Array()
	var e: int = s.length()
	while e > 0:
		var st: int = e - 7 if e > 7 else 0
		a.append(s.substr(st, e - st).to_int())
		e = st
	while a.size() > 0 and a[a.size() - 1] == 0:
		a.resize(a.size() - 1)
	return a


static func _big_to_digits(a: PackedInt64Array) -> String:
	if a.size() == 0:
		return "0"
	var s: String = str(a[a.size() - 1])
	var i: int = a.size() - 2
	while i >= 0:
		s += str(a[i] + LIMB).substr(1)   # seven digits, zeros kept
		i -= 1
	return s


static func _big_mul_small(a: PackedInt64Array, k: int) -> PackedInt64Array:   # 0 <= k <= 10^7
	var r: PackedInt64Array = PackedInt64Array()
	if k == 0 or a.size() == 0:
		return r
	var carry: int = 0
	for i: int in a.size():
		var v: int = a[i] * k + carry
		@warning_ignore("integer_division")
		var q: int = v / LIMB
		r.append(v - q * LIMB)
		carry = q
	while carry > 0:
		@warning_ignore("integer_division")
		var q2: int = carry / LIMB
		r.append(carry - q2 * LIMB)
		carry = q2
	return r


static func _big_add(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:
	var r: PackedInt64Array = PackedInt64Array()
	var n: int = a.size() if a.size() > b.size() else b.size()
	var carry: int = 0
	for i: int in n:
		var v: int = carry + (a[i] if i < a.size() else 0) + (b[i] if i < b.size() else 0)
		if v >= LIMB:
			v -= LIMB
			carry = 1
		else:
			carry = 0
		r.append(v)
	if carry > 0:
		r.append(carry)
	return r


static func _big_sub(a: PackedInt64Array, b: PackedInt64Array) -> PackedInt64Array:   # a >= b
	var r: PackedInt64Array = PackedInt64Array()
	var borrow: int = 0
	for i: int in a.size():
		var v: int = a[i] - borrow - (b[i] if i < b.size() else 0)
		if v < 0:
			v += LIMB
			borrow = 1
		else:
			borrow = 0
		r.append(v)
	while r.size() > 0 and r[r.size() - 1] == 0:
		r.resize(r.size() - 1)
	return r


static func _big_cmp(a: PackedInt64Array, b: PackedInt64Array) -> int:   # -1, 0 or 1
	if a.size() != b.size():
		return -1 if a.size() < b.size() else 1
	var i: int = a.size() - 1
	while i >= 0:
		if a[i] != b[i]:
			return -1 if a[i] < b[i] else 1
		i -= 1
	return 0


static func _big_mul_pow2(a0: PackedInt64Array, n0: int) -> PackedInt64Array:
	var a: PackedInt64Array = a0
	var n: int = n0
	while n >= 23:
		a = _big_mul_small(a, 8388608)
		n -= 23
	return _big_mul_small(a, 1 << n) if n > 0 else a


static func _big_mul_pow5(a0: PackedInt64Array, n0: int) -> PackedInt64Array:
	var a: PackedInt64Array = a0
	var n: int = n0
	while n >= 10:
		a = _big_mul_small(a, 9765625)
		n -= 10
	return _big_mul_small(a, _POW5[n]) if n > 0 else a


## The sign of D * 10^e10 - M * 2^e2 for big whole numbers D and M: -1, 0 or 1. Exact.
static func _cmp_dec_bin(d: PackedInt64Array, e10: int, m: PackedInt64Array, e2: int) -> int:
	var l: PackedInt64Array = d
	var r: PackedInt64Array = m
	if e10 >= 0:
		l = _big_mul_pow5(l, e10)
	else:
		r = _big_mul_pow5(r, -e10)
	var p2: int = e10 - e2
	if p2 >= 0:
		l = _big_mul_pow2(l, p2)
	else:
		r = _big_mul_pow2(r, -p2)
	return _big_cmp(l, r)


# ---- text to number ----
## Without the zeros at both ends: [d, e10] with d * 10^e10 the same value; d is "" for zero.
## Of a run longer than MAX_DIGITS the first MAX_DIGITS are kept, and a single 1 stands for the rest, which is never
## all zeros. The answer is the same, and the work no longer grows with the square of the length of the text.
static func _trim_digits(digits: String, e10_in: int) -> Array:
	var e10: int = e10_in
	var s: int = 0
	var e: int = digits.length()
	while s < e and digits.unicode_at(s) == 48:
		s += 1
	while e > s and digits.unicode_at(e - 1) == 48:
		e -= 1
		e10 += 1
	var d: String = digits.substr(s, e - s)
	if d.length() > MAX_DIGITS:
		e10 += d.length() - MAX_DIGITS - 1
		d = d.substr(0, MAX_DIGITS) + "1"
	return [d, e10]


## A double within a few steps of d * 10^e10 (d without zeros at its ends, and -342 <= e10 + extra digits <= 308).
static func _guess(d: String, e10: int) -> float:
	var head: String = d
	var e: int = e10
	if d.length() > 17:
		head = d.substr(0, 17)
		e += d.length() - 17
	var g: float = float(head.to_int())   # a whole number below 10^17: one correctly rounded conversion
	if e >= 0:
		if e >= 256:
			g *= _P256
			e -= 256
		if e >= 128:
			g *= _P128
			e -= 128
		if e >= 64:
			g *= _P64
			e -= 64
		if e >= 32:
			g *= _P32
			e -= 32
		if e >= 16:
			g *= _P16
			e -= 16
		g *= _P10[e]
	else:
		e = -e
		if e >= 256:
			g /= _P256
			e -= 256
		if e >= 128:
			g /= _P128
			e -= 128
		if e >= 64:
			g /= _P64
			e -= 64
		if e >= 32:
			g /= _P32
			e -= 32
		if e >= 16:
			g /= _P16
			e -= 16
		g /= _P10[e]
	return _MAX if is_inf(g) else g


## The sign of D * 10^e10 - (the point halfway between c and the next double above it), for a finite c >= 0.
static func _cmp_upper_half(d: PackedInt64Array, e10: int, c: float) -> int:
	var b: int = _bits(c)
	var ex: int = _exp_of(b)
	var m: PackedInt64Array = _big_add(_big_mul_small(_big_from_num(_sig(ex, b & MASK52)), 2), _ONE)
	return _cmp_dec_bin(d, e10, m, _exp2(ex) - 1)


## The same for the point halfway between c and the next double below it, for a finite c > 0.
## Below a power of two the doubles lie twice as close, except at the smallest normal number.
static func _cmp_lower_half(d: PackedInt64Array, e10: int, c: float) -> int:
	var b: int = _bits(c)
	var ex: int = _exp_of(b)
	var mn: int = b & MASK52
	var s: PackedInt64Array = _big_from_num(_sig(ex, mn))
	if mn == 0 and ex > 1:
		return _cmp_dec_bin(d, e10, _big_sub(_big_mul_small(s, 4), _ONE), _exp2(ex) - 2)
	return _cmp_dec_bin(d, e10, _big_sub(_big_mul_small(s, 2), _ONE), _exp2(ex) - 1)


## From a nearby double c to the double nearest to D * 10^e10 (a half goes to the even neighbour).
static func _settle(d: PackedInt64Array, e10: int, c0: float) -> float:
	var c: float = c0
	for _step: int in 16:
		var even: bool = _sig_of(c) % 2 == 0
		var up: int = _cmp_upper_half(d, e10, c)
		if up > 0:
			c = _next_up(c)
			if is_inf(c):
				return c
			continue
		if up == 0:
			return c if even else _next_up(c)
		if c == 0.0:
			return c
		var down: int = _cmp_lower_half(d, e10, c)
		if down < 0:
			c = _next_down(c)
			continue
		if down == 0:
			return c if even else _next_down(c)
		return c
	return _search_big(d, e10)


## The same answer with no guess at all: the largest double not above the value, found by halving, then one
## comparison with the halfway point above it. 64 exact comparisons: slow, and always right.
static func _search_big(d: PackedInt64Array, e10: int) -> float:
	var top: PackedInt64Array = _big_from_num(TWO52)
	var lo: int = 0
	var hi: int = 2046   # the stored exponent
	while lo < hi:
		@warning_ignore("integer_division")
		var mid: int = (lo + hi + 1) / 2
		if _cmp_dec_bin(d, e10, top, mid - 1075) >= 0:
			lo = mid
		else:
			hi = mid - 1
	var a: int = 0
	var b: int = TWO52 - 1   # the stored mantissa
	while a < b:
		@warning_ignore("integer_division")
		var mid2: int = a + (b - a + 1) / 2
		if _cmp_dec_bin(d, e10, _big_from_num(_sig(lo, mid2)), _exp2(lo)) >= 0:
			a = mid2
		else:
			b = mid2 - 1
	var c: float = _from_bits((lo << 52) | a)
	var up: int = _cmp_upper_half(d, e10, c)
	if up > 0:
		return _next_up(c)
	if up == 0:
		return c if _sig_of(c) % 2 == 0 else _next_up(c)
	return c


## The double nearest to digits * 10^e10, as JavaScript reads a number. digits: decimal digits only, at least one;
## the sign is the caller's business.
static func read_decimal(digits: String, e10_in: int) -> float:
	var t: Array = _trim_digits(digits, e10_in)
	var d: String = t[0]
	var e10: int = t[1]
	var n: int = d.length()
	if n == 0:
		return 0.0
	if n + e10 > 309:
		return INF   # 10^309 or more
	if n + e10 < -324:
		return 0.0   # below 10^-324: less than half the smallest double
	if n <= 15 and e10 >= -22 and e10 <= 22:   # both operands exact: one correctly rounded operation
		var w: float = float(d.to_int())
		return w * _P10[e10] if e10 >= 0 else w / _P10[-e10]
	return _settle(_big_from_digits(d), e10, _guess(d, e10))


static func read_decimal_search(digits: String, e10_in: int) -> float:
	var t: Array = _trim_digits(digits, e10_in)
	var d: String = t[0]
	var e10: int = t[1]
	var n: int = d.length()
	if n == 0:
		return 0.0
	if n + e10 > 309:
		return INF
	if n + e10 < -324:
		return 0.0
	return _search_big(_big_from_digits(d), e10)


# ---- number to text ----
static func _above(r: PackedInt64Array, mp: PackedInt64Array, s: PackedInt64Array, even: bool) -> bool:   # the top of the room reaches 1
	var c: int = _big_cmp(_big_add(r, mp), s)
	return c >= 0 if even else c > 0


## The shortest digits that read back as x, and of those the nearest to x (a tie: the even last digit), for a finite
## x > 0. Returns [digits, n]: the value is 0.digits * 10^n. Steele and White's method with exact numbers, as V8's
## bignum-dtoa does it: v = R / S, the room above is Mp / S and the room below is Mm / S.
static func _shortest(x: float) -> Array:
	var b: int = _bits(x)
	var ex: int = _exp_of(b)
	var mn: int = b & MASK52
	var m: int = _sig(ex, mn)
	var e2: int = _exp2(ex)
	var even: bool = m % 2 == 0   # the ends of the room belong to it when the mantissa is even
	var closer: bool = mn == 0 and ex > 1   # the doubles below x lie twice as close
	var r: PackedInt64Array
	var s: PackedInt64Array
	var mp: PackedInt64Array
	var mm: PackedInt64Array
	if e2 >= 0:
		if not closer:
			r = _big_mul_pow2(_big_from_num(m), e2 + 1)
			s = _TWO
			mp = _big_mul_pow2(_ONE, e2)
			mm = mp
		else:
			r = _big_mul_pow2(_big_from_num(m), e2 + 2)
			s = _make_small(4)
			mp = _big_mul_pow2(_ONE, e2 + 1)
			mm = _big_mul_pow2(_ONE, e2)
	else:
		if not closer:
			r = _big_mul_small(_big_from_num(m), 2)
			s = _big_mul_pow2(_ONE, 1 - e2)
			mp = _ONE
			mm = _ONE
		else:
			r = _big_mul_small(_big_from_num(m), 4)
			s = _big_mul_pow2(_ONE, 2 - e2)
			mp = _TWO
			mm = _ONE
	# a first idea of the decimal exponent from the number of bits; the two loops below make it exact
	var bits_len: int = 0
	var t: int = m
	while t >= 1:
		bits_len += 1
		t >>= 1
	var k: int = floori(float((e2 + bits_len - 1) * 1233) / 4096.0)
	if k >= 0:
		s = _big_mul_pow2(_big_mul_pow5(s, k), k)
	else:
		r = _big_mul_pow2(_big_mul_pow5(r, -k), -k)
		mp = _big_mul_pow2(_big_mul_pow5(mp, -k), -k)
		mm = _big_mul_pow2(_big_mul_pow5(mm, -k), -k)
	while _above(r, mp, s, even):
		s = _big_mul_small(s, 10)
		k += 1
	while true:
		var r10: PackedInt64Array = _big_mul_small(r, 10)
		var mp10: PackedInt64Array = _big_mul_small(mp, 10)
		if _above(r10, mp10, s, even):
			break
		r = r10
		mp = mp10
		mm = _big_mul_small(mm, 10)
		k -= 1
	var digits: String = ""
	while true:
		r = _big_mul_small(r, 10)
		mp = _big_mul_small(mp, 10)
		mm = _big_mul_small(mm, 10)
		var d: int = 0
		while _big_cmp(r, s) >= 0:
			r = _big_sub(r, s)
			d += 1
		var cl: int = _big_cmp(r, mm)
		var ch: int = _big_cmp(_big_add(r, mp), s)
		var low: bool = cl <= 0 if even else cl < 0     # stopping here, digit d, still reads back as x
		var high: bool = ch >= 0 if even else ch > 0    # stopping here, digit d + 1, still reads back as x
		if not low and not high:
			digits += str(d)
			continue
		if low and high:
			var half: int = _big_cmp(_big_mul_small(r, 2), s)
			if half > 0 or (half == 0 and d % 2 == 1):
				d += 1
		elif high:
			d += 1
		digits += str(d)
		break
	return [digits, k]


## String(x)
static func num_text(x: float) -> String:
	if is_nan(x):
		return "NaN"
	if x == 0.0:
		return "0"
	if x < 0.0:
		return "-" + num_text(-x)
	if is_inf(x):
		return "Infinity"
	if x < _TWO53F and floorf(x) == x:   # a whole number below 2^53: its digits
		return str(int(x))
	var sh: Array = _shortest(x)
	var d: String = sh[0]
	var n: int = sh[1]
	var k: int = d.length()
	if k <= n and n <= 21:
		return d + "0".repeat(n - k)
	if 0 < n and n <= 21:
		return d.substr(0, n) + "." + d.substr(n)
	if -6 < n and n <= 0:
		return "0." + "0".repeat(-n) + d
	var e: int = n - 1
	var es: String = ("-" if e < 0 else "+") + str(-e if e < 0 else e)
	return d + "e" + es if k == 1 else d.substr(0, 1) + "." + d.substr(1) + "e" + es


## One more than a whole number written in decimal digits.
static func _dec_increment(s: String) -> String:
	var i: int = s.length() - 1
	var out: String = ""
	while i >= 0 and s.unicode_at(i) == 57:
		out = "0" + out
		i -= 1
	if i < 0:
		return "1" + out
	return s.substr(0, i) + str(s.unicode_at(i) - 48 + 1) + out


## x.toFixed(f), 0 <= f <= 100. The exact value of x is rounded; a half goes away from zero.
static func to_fixed(x: float, f: int) -> String:
	if is_nan(x):
		return "NaN"
	var ax: float = -x if x < 0.0 else x
	if ax >= _P10[21]:   # 10^21 and above, and the infinities
		return num_text(x)
	var digits: String = "0"   # ax = digits * 10^e10, exactly
	var e10: int = 0
	if ax != 0.0:
		var b: int = _bits(ax)
		var ex: int = _exp_of(b)
		var m: int = _sig(ex, b & MASK52)
		var e2: int = _exp2(ex)
		if e2 >= 0:
			digits = _big_to_digits(_big_mul_pow2(_big_from_num(m), e2))
		else:
			digits = _big_to_digits(_big_mul_pow5(_big_from_num(m), -e2))
			e10 = e2
	var shift: int = e10 + f   # the whole number nearest to digits * 10^shift
	var n: String = "0"
	if shift >= 0:
		n = digits + "0".repeat(shift)
	else:
		var cut: int = digits.length() + shift
		if cut >= 0:
			if cut > 0:
				n = digits.substr(0, cut)
			if digits.unicode_at(cut) >= 53:   # the first dropped digit is 5 or more
				n = _dec_increment(n)
	var z: int = 0
	while z < n.length() - 1 and n.unicode_at(z) == 48:
		z += 1
	n = n.substr(z)
	if f > 0:
		if n.length() <= f:
			n = "0".repeat(f + 1 - n.length()) + n
		n = n.substr(0, n.length() - f) + "." + n.substr(n.length() - f)
	return ("-" if x < 0.0 else "") + n


## x.toString(36). It follows V8's DoubleToRadixStringView (src/numbers/conversions.cc, V8 13.6) statement by
## statement, because the digits V8 writes depend on its exact order of operations. V8's notice is in
## godot/THIRD_PARTY_NOTICES.md.
static func to_radix36(x: float) -> String:
	if is_nan(x):
		return "NaN"
	if x == 0.0:
		return "0"
	if x == INF:
		return "Infinity"
	if x == -INF:
		return "-Infinity"
	var value: float = -x if x < 0.0 else x
	var integer: float = floorf(value)
	var fraction: float = value - integer
	var delta: float = 0.5 * (_next_up(value) - value)   # digits are written only as far as the double is precise
	if delta < _TINY:
		delta = _TINY
	var frac: PackedInt64Array = PackedInt64Array()   # the digits after the point, as numbers
	if fraction >= delta:
		while true:
			fraction *= 36.0
			delta *= 36.0
			var digit: int = int(floorf(fraction))
			frac.append(digit)
			fraction -= float(digit)
			if fraction > 0.5 or (fraction == 0.5 and digit % 2 == 1):
				if fraction + delta > 1.0:
					# round up: a digit that is already 35 is dropped and the carry moves left, in the end into the whole part
					while true:
						if frac.size() == 0:
							integer += 1.0
							break
						var last: int = frac[frac.size() - 1]
						frac.resize(frac.size() - 1)
						if last + 1 < 36:
							frac.append(last + 1)
							break
					break
			if not (fraction >= delta):
				break
	var s: String = ""
	# while a 36th of it is still 2^53 or more, the lowest digit is beyond the precision: it is written as a zero
	var zeros: int = 0
	while _exp_of(_bits(integer / 36.0)) > 1075:
		integer /= 36.0
		zeros += 1
	while true:
		var rem: float = fmod(integer, 36.0)
		s = CH36[int(rem)] + s
		integer = (integer - rem) / 36.0
		if not (integer > 0.0):
			break
	if zeros > 0:
		s += "0".repeat(zeros)
	if frac.size() > 0:
		s += "."
		for i: int in frac.size():
			s += CH36[frac[i]]
	return ("-" if x < 0.0 else "") + s


# ---- Math.* and the 32-bit conversions ----
static func math_round(x: float) -> float:
	if is_nan(x) or x == 0.0:
		return x   # NaN, 0 and -0 as they are
	if x >= _TWO52F or x <= -_TWO52F:
		return x   # whole already (and the infinities)
	var r: float = floorf(x)
	var res: float = r + 1.0 if x - r >= 0.5 else r   # a half goes up, towards +Infinity
	return x * 0.0 if res == 0.0 and x < 0.0 else res   # -0.5 <= x < 0 gives -0


static func math_floor(x: float) -> float:
	return floorf(x)


static func math_ceil(x: float) -> float:
	return ceilf(x)


static func math_trunc(x: float) -> float:
	return ceilf(x) if x < 0.0 else floorf(x)


static func math_sign(x: float) -> float:
	if x > 0.0:
		return 1.0
	if x < 0.0:
		return -1.0
	return x


static func math_max(a: float, b: float) -> float:
	if is_nan(a) or is_nan(b):
		return NAN
	if a == 0.0 and b == 0.0:
		return a + b   # +0 is the larger zero: the sum is -0 only when both are -0
	return a if a > b else b


static func math_min(a: float, b: float) -> float:
	if is_nan(a) or is_nan(b):
		return NAN
	if a == 0.0 and b == 0.0:
		return -((-a) + (-b))   # -0 is the smaller zero: this is -0 when either is -0
	return a if a < b else b


## JavaScript's a % b.
static func mod(a: float, b: float) -> float:
	return fmod(a, b)


## x >>> 0
static func u32(x: float) -> int:
	if is_nan(x) or is_inf(x):
		return 0
	var r: float = fmod(math_trunc(x), TWO32)   # exact; the sign of x
	if r < 0.0:
		r += TWO32
	return int(r)


## x | 0
static func i32(x: float) -> int:
	var u: int = u32(x)
	return u - 4294967296 if u >= 2147483648 else u


## Math.imul for whole numbers: the low 32 bits of a 64-bit product are those of the exact product.
static func imul32(a: int, b: int) -> int:
	var r: int = ((a & 0xFFFFFFFF) * (b & 0xFFFFFFFF)) & 0xFFFFFFFF
	return r - 4294967296 if r >= 2147483648 else r
