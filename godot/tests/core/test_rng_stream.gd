extends PortTest
## Mulberry32 against the JavaScript reference. The Node side (tests/godot/expect/core.cjs) computes the same
## checksums and bit patterns. SEEDS and the draw numbers are repeated there.

const SEEDS: Array[int] = [0, 1, 2, 12345, 2147483647, 2147483648, 4294967295, 305419896]
const N: int = 1000000
const SHOW: Array[int] = [1, 2, 3, 1000, 1000000]


func test_streams() -> void:
	for seed_value: int in SEEDS:
		var r: RngStream = RngStream.new(seed_value)
		var h: int = 0
		for i: int in range(1, N + 1):
			var u: int = r.next_u32()
			h = (h * 31 + u) & 0xFFFFFFFF
		eq(r.draws, N, "draws after N")
		check("seed%d.checksum" % seed_value, h)
		# second stream: next() as floats, shows the bit patterns
		var r2: RngStream = RngStream.new(seed_value)
		var r3: RngStream = RngStream.new(seed_value)
		for i: int in range(1, N + 1):
			var x: float = r2.next()
			if SHOW.has(i):
				check("seed%d.bits%d" % [seed_value, i], bits_hex(x))
			if i <= 2000:
				eq_bits(x, r3.next_u32() / 4294967296.0, "next() equals next_u32()/2^32")
				ok(x >= 0.0 and x < 1.0, "next() in [0,1)")
		eq(r2.state, r.state, "same state after the same number of draws")


func test_state_replay() -> void:
	var r: RngStream = RngStream.new(7)
	for i: int in 10:
		r.next()
	var saved: int = r.state
	var a: Array[int] = []
	for i: int in 5:
		a.append(r.next_u32())
	r.state = saved
	for i: int in 5:
		eq(r.next_u32(), a[i], "replay after restoring state")
	eq(r.draws, 20, "draws counts every call")


func test_seed_is_unsigned_32() -> void:
	eq(RngStream.new(4294967296 + 5).state, 5, "seed above 2^32 is masked")
	eq(RngStream.new(4294967295).state, 4294967295, "seed 2^32-1 kept")
