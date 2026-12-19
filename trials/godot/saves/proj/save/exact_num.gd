## exact_num.gd - correctly rounded decimal <-> double for save files (Godot 4.8, typed GDScript).
## Measured 17 Dec 2026: Godot 4.8's String.to_float and JSON parser return a double one bit off for about 1 in 8
## full-precision numbers (1.9999999999999998 reads as 2.0; 1.0863115889951587 as 1.086311588995159), and
## JSON.stringify(full_precision) writes 17 digits where 16 suffice in about 1 in 3000. JavaScript does both exactly.
## to_float_exact() starts from Godot's guess and corrects it with exact big-integer comparison; shortest() finds the
## shortest digits that read back to the same double (what JavaScript writes).
extends RefCounted

const BASE: int = 10000000   # limbs of 7 decimal digits, little-endian


# ---------------------------------------------------------------- tiny unsigned big integers (Array[int] limbs)
static func big_from_digits(d: String) -> Array[int]:
	var out: Array[int] = []
	var i: int = d.length()
	while i > 0:
		var j: int = maxi(0, i - 7)
		out.append(d.substr(j, i - j).to_int())
		i = j
	if out.is_empty():
		out.append(0)
	return out


static func big_mul_small(a: Array[int], k: int) -> Array[int]:
	var out: Array[int] = []
	var carry: int = 0
	for limb: int in a:
		var v: int = limb * k + carry
		out.append(v % BASE)
		carry = v / BASE
	while carry > 0:
		out.append(carry % BASE)
		carry /= BASE
	return out


static func big_mul_pow(a: Array[int], base: int, n: int) -> Array[int]:
	var out: Array[int] = a
	# multiply in chunks of base^per (each still fits: limb < 10^7, chunk <= 2^20)
	var per: int = 20 if base == 2 else (9 if base == 5 else 6)
	var step: int = 1
	for _k: int in per:
		step *= base
	while n >= per:
		out = big_mul_small(out, step)
		n -= per
	while n > 0:
		out = big_mul_small(out, base)
		n -= 1
	return out


static func big_cmp(a: Array[int], b: Array[int]) -> int:
	var la: int = a.size()
	var lb: int = b.size()
	while la > 1 and a[la - 1] == 0:
		la -= 1
	while lb > 1 and b[lb - 1] == 0:
		lb -= 1
	if la != lb:
		return 1 if la > lb else -1
	for i: int in range(la - 1, -1, -1):
		if a[i] != b[i]:
			return 1 if a[i] > b[i] else -1
	return 0


# ---------------------------------------------------------------- doubles as M * 2^E
static func bits_of(f: float) -> int:
	var b: PackedByteArray = PackedByteArray()
	b.resize(8)
	b.encode_double(0, f)
	return b.decode_s64(0)


static func of_bits(u: int) -> float:
	var b: PackedByteArray = PackedByteArray()
	b.resize(8)
	b.encode_s64(0, u)
	return b.decode_double(0)


## Compares D * 10^e10 with K * 2^F (D a digit string, K >= 0 an int below 2^62). -1, 0 or 1.
static func cmp_dec_bin(d: String, e10: int, k: int, f: int) -> int:
	var left: Array[int] = big_from_digits(d)
	var right: Array[int] = big_from_digits(str(k))
	if e10 > 0:
		left = big_mul_pow(left, 10, e10)
	elif e10 < 0:
		right = big_mul_pow(right, 10, -e10)
	if f > 0:
		right = big_mul_pow(right, 2, f)
	elif f < 0:
		left = big_mul_pow(left, 2, -f)
	return big_cmp(left, right)


## Parses a JSON number text exactly (round half to even), as JavaScript does.
static func to_float_exact(s: String) -> float:
	var guess: float = s.to_float()
	if guess == 0.0 or is_inf(guess) or is_nan(guess):
		return guess
	var neg: bool = s.begins_with("-")
	var body: String = s.substr(1) if neg else s
	var e10: int = 0
	var ei: int = body.findn("e")
	if ei >= 0:
		e10 = body.substr(ei + 1).to_int()
		body = body.substr(0, ei)
	var dot: int = body.find(".")
	var digits: String = body
	if dot >= 0:
		digits = body.substr(0, dot) + body.substr(dot + 1)
		e10 -= body.length() - dot - 1
	while digits.length() > 1 and digits.begins_with("0"):
		digits = digits.substr(1)
	# A close first guess (Godot's own to_float can be 100+ steps off for small numbers): the first 17 digits as an
	# integer, scaled by exact powers of ten (10^k is exact in a double for k <= 22); within a few steps of the answer.
	var head: String = digits.substr(0, 17)
	var sc: int = e10 + digits.length() - head.length()
	var g: float = float(head.to_int())
	while sc > 22:
		g *= 1e22
		sc -= 22
	while sc < -22:
		g /= 1e22
		sc += 22
	g = g * pow(10.0, sc) if sc >= 0 else g / pow(10.0, -sc)
	if g == 0.0 or is_inf(g):
		g = absf(guess)
	for _i: int in 64:
		var u: int = bits_of(g)
		var be: int = (u >> 52) & 0x7FF
		var frac: int = u & 0xFFFFFFFFFFFFF
		var m: int = frac | (1 << 52) if be > 0 else frac
		var e2: int = (be if be > 0 else 1) - 1075          # g = m * 2^e2
		# upper midpoint (2m+1) * 2^(e2-1); lower midpoint (2m-1) * 2^(e2-1), or (4m-1) * 2^(e2-2) at a power of two
		var up: int = cmp_dec_bin(digits, e10, 2 * m + 1, e2 - 1)
		var down: int
		if frac == 0 and be > 1:
			down = cmp_dec_bin(digits, e10, 4 * m - 1, e2 - 2)
		else:
			down = cmp_dec_bin(digits, e10, 2 * m - 1, e2 - 1)
		if up > 0 or (up == 0 and (m & 1) == 1):
			g = of_bits(u + 1)
		elif down < 0 or (down == 0 and (m & 1) == 1):
			g = of_bits(u - 1)
		else:
			break
	return -g if neg else g


## The exact decimal value of a positive double: [digits, n] with f = 0.digits * 10^n (every double is a finite decimal).
static func exact_digits(f: float) -> Array:
	var u: int = bits_of(f)
	var be: int = (u >> 52) & 0x7FF
	var frac: int = u & 0xFFFFFFFFFFFFF
	var m: int = frac | (1 << 52) if be > 0 else frac
	var e2: int = (be if be > 0 else 1) - 1075
	var big: Array[int] = big_from_digits(str(m))
	var shift: int = 0
	if e2 >= 0:
		big = big_mul_pow(big, 2, e2)
	else:
		big = big_mul_pow(big, 5, -e2)      # m * 2^e2 = m * 5^-e2 / 10^-e2
		shift = -e2
	var t: String = ""
	for i: int in range(big.size() - 1, -1, -1):
		t += str(big[i]) if t.is_empty() else str(big[i]).pad_zeros(7)
	var n: int = t.length() - shift
	while t.length() > 1 and t.ends_with("0"):
		t = t.substr(0, t.length() - 1)
	return [t, n]


## The shortest digits that read back exactly to f, nearest to f (ties to even): [digits, n], f ~ 0.digits * 10^n.
## This is what JavaScript's Number to String gives.
static func shortest(f: float) -> Array:
	var target: float = absf(f)
	var ex: Array = exact_digits(target)
	var digits: String = ex[0]
	var n: int = ex[1]
	for p: int in range(1, mini(digits.length(), 17) + 1):
		var r: Array = round_digits(digits, n, p)
		if to_float_exact("0." + String(r[0]) + "e" + str(int(r[1]))) == target:
			return r
	return [digits, n]


## Rounds a digit string to p significant digits (half up on the decimal text). Returns [digits, n].
static func round_digits(digits: String, n: int, p: int) -> Array:
	var head: String = digits.substr(0, p)
	var next: int = digits.unicode_at(p) - 48 if digits.length() > p else 0
	var tie: bool = next == 5 and digits.substr(p + 1).replace("0", "").is_empty()
	var last_odd: bool = (head.unicode_at(p - 1) - 48) % 2 == 1
	if next > 5 or (next == 5 and (not tie or last_odd)):
		var arr: PackedByteArray = head.to_ascii_buffer()
		var i: int = arr.size() - 1
		while i >= 0:
			if arr[i] == 57:
				arr[i] = 48
				i -= 1
			else:
				arr[i] += 1
				break
		head = arr.get_string_from_ascii()
		if i < 0:
			head = "1" + head.substr(0, head.length() - 1)
			n += 1
	while head.length() > 1 and head.ends_with("0"):
		head = head.substr(0, head.length() - 1)
	return [head, n]
