class_name RngStream
extends RefCounted
## The game's one random-number stream: mulberry32, bit for bit the JavaScript reference (tests/parity/rec.cjs:22).
## GDScript ints are 64-bit, so every step is masked to 32 bits and Math.imul is the low 32 bits of the product.

const MASK: int = 0xFFFFFFFF

## The 32-bit generator state. Readable and settable (it is hashed and saved).
var state: int = 0
## How many values have been drawn.
var draws: int = 0


func _init(seed32: int) -> void:
	state = seed32 & MASK


## Math.imul. The product of two 32-bit values can pass 63 bits; a GDScript int then wraps round, and the low
## 32 bits of a wrapped product are still the exact ones. Measured on Windows (8,000,000 draws equal Node's);
## a web build has to pass the same suite before it is trusted.
static func _imul(a: int, b: int) -> int:
	return ((a & MASK) * (b & MASK)) & MASK


## The 32-bit output, before the division.
func next_u32() -> int:
	draws += 1
	state = (state + 0x6D2B79F5) & MASK
	var a: int = state
	var t: int = _imul(a ^ (a >> 15), 1 | a)
	t = ((t + _imul(t ^ (t >> 7), 61 | t)) & MASK) ^ t
	return (t ^ (t >> 14)) & MASK


## A float in [0, 1): exactly the JavaScript result.
func next() -> float:
	return next_u32() / 4294967296.0
