class_name FightCheck
extends RefCounted
## A fixed, scripted fight used to compare builds: the same seed and commands must give the same hash on the
## desktop program, the web build and (later) the server. Run it in the game with `-- --check` (desktop) or
## `?check=1` (web page); the tests print it too.

const SEED: int = 20261217
const STEPS: int = 3600


static func run(data: FightData) -> String:
	var f: Fight = Fight.new(data, SEED, PackedInt32Array([0, 1, 3]))
	for s: int in STEPS:
		var cmds: Array[HeroCommand] = []
		for h: int in f.hero_count():
			var a: float = float(s) * 0.013 * float(h + 1) + float(h)
			var v: Vector2 = Vector2(DetMath.cos_d(a), DetMath.sin_d(a * 1.7)) if (floori(float(s) / 45.0) + h) % 5 != 0 else Vector2.ZERO
			cmds.append(HeroCommand.from_vector(v))
		f.step(cmds)
	return f.state_hash()


## The same fight, with the first 16 hex digits of the hash every `every` steps: shows where two builds part.
static func trace(data: FightData, every: int) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	var f: Fight = Fight.new(data, SEED, PackedInt32Array([0, 1, 3]))
	out.append("0:%s:%d" % [f.state_hash().left(16), f.foe_count()])
	for s: int in STEPS:
		var cmds: Array[HeroCommand] = []
		for h: int in f.hero_count():
			var a: float = float(s) * 0.013 * float(h + 1) + float(h)
			var v: Vector2 = Vector2(DetMath.cos_d(a), DetMath.sin_d(a * 1.7)) if (floori(float(s) / 45.0) + h) % 5 != 0 else Vector2.ZERO
			cmds.append(HeroCommand.from_vector(v))
		f.step(cmds)
		if (s + 1) % every == 0:
			out.append("%d:%s:%d" % [s + 1, f.state_hash().left(16), f.foe_count()])
	return out


## Fingerprints of the math functions the fight may use, over 10,000 seeded inputs: equal on two builds = the
## builds compute these bit for bit alike.
static func math_fingerprint() -> String:
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 42
	var parts: PackedStringArray = PackedStringArray()
	for fn: String in ["sqrt", "cos", "sin", "atan2", "div", "fmod", "DetMath.sin_d", "DetMath.cos_d"]:
		var vals: PackedFloat64Array = PackedFloat64Array()
		for i: int in 10000:
			var x: float = rng.randf() * TAU * 3.0 - TAU
			var y: float = rng.randf() * 100.0 + 0.5
			match fn:
				"sqrt": vals.append(sqrt(y))
				"cos": vals.append(cos(x))
				"sin": vals.append(sin(x))
				"atan2": vals.append(atan2(x, y))
				"div": vals.append(x / y)
				"fmod": vals.append(fmod(x, y))
				"DetMath.sin_d": vals.append(DetMath.sin_d(x))
				"DetMath.cos_d": vals.append(DetMath.cos_d(x))
		parts.append("%s=%s" % [fn, vals.to_byte_array().hex_encode().sha256_text().left(10)])
	return " ".join(parts)
