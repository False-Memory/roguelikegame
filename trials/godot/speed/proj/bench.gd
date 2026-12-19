# Runs the fight variants and prints one line each. Shared by the headless script, the exported build and the web build.
extends RefCounted

const FightObj: GDScript = preload("res://fight_obj.gd")
const FightSoa: GDScript = preload("res://fight_soa.gd")
const FightSoaUntyped: GDScript = preload("res://fight_soa_untyped.gd")
const FightObjUntyped: GDScript = preload("res://fight_obj_untyped.gd")
const FightSoaFast: GDScript = preload("res://fight_soa_fast.gd")
const FightSoaFastUntyped: GDScript = preload("res://fight_soa_fast_untyped.gd")


static func make(kind: String, nh: int, seed: int) -> RefCounted:
	if kind == "obj":
		return FightObj.new(nh, seed)
	if kind == "soa":
		return FightSoa.new(nh, seed)
	if kind == "soa_fast":
		return FightSoaFast.new(nh, seed)
	if kind == "soa_fast_untyped":
		return FightSoaFastUntyped.new(nh, seed)
	if kind == "obj_untyped":
		return FightObjUntyped.new(nh, seed)
	if kind == "soa_untyped":
		return FightSoaUntyped.new(nh, seed)
	var sc: GDScript = load("res://fight_%s.gd" % kind) as GDScript
	return sc.new(nh, seed) as RefCounted


static func hash_state(a: PackedFloat64Array) -> int:
	var b: PackedByteArray = a.to_byte_array()
	var h: int = 2166136261
	for i: int in range(0, b.size(), 4):
		h = ((h ^ b.decode_u32(i)) * 16777619) & 0xFFFFFFFF
	return h


# Returns a printable line; dump=true adds every 60-tick hash.
static func run(label: String, kind: String, nh: int, warm: int, n: int, dump: bool) -> String:
	var f: RefCounted = make(kind, nh, 12345)
	var hashes: PackedInt64Array = PackedInt64Array()
	var per: PackedFloat64Array = PackedFloat64Array()
	per.resize(n)
	var total: int = 0
	var c0: float = 0.0
	var c1: float = 0.0
	var c2: float = 0.0
	for t: int in range(1, warm + n + 1):
		var t0: int = Time.get_ticks_usec()
		f.call("tick")
		var t1: int = Time.get_ticks_usec()
		if t > warm:
			per[t - warm - 1] = float(t1 - t0) / 1000.0
			total += t1 - t0
			var c: PackedInt32Array = f.call("counts")
			c0 += c[0]
			c1 += c[1]
			c2 += c[2]
		if t % 60 == 0:
			hashes.append(hash_state(f.call("state")))
	var sorted: PackedFloat64Array = per.duplicate()
	sorted.sort()
	var hh: int = 2166136261
	for h: int in hashes:
		hh = ((hh ^ h) * 16777619) & 0xFFFFFFFF
	var line: String = "%s kind=%s heroes=%d mean_ms=%.4f median=%.4f p95=%.4f worst=%.3f hashes=%x last=%x kills=%d shots=%.1f drops=%.1f fx=%.1f level=%d" % [
		label, kind, nh, float(total) / 1000.0 / n, sorted[n / 2], sorted[int(n * 0.95)], sorted[n - 1],
		hh, hashes[hashes.size() - 1], f.get("kills"), c0 / n, c1 / n, c2 / n, f.call("hero_level")]
	if dump:
		var parts: PackedStringArray = PackedStringArray()
		for h: int in hashes:
			parts.append("%x" % h)
		line += "\nHASHES %s %d %s" % [kind, nh, ",".join(parts)]
	return line


# Phase times of fight_soa_prof.gd (timers inside), plus the cost of one timer pair.
static func run_prof(label: String, nh: int, warm: int, n: int, pk: String = "soa_prof") -> String:
	var f: RefCounted = make(pk, nh, 12345)
	for t: int in warm:
		f.call("tick")
	var pt0: PackedInt64Array = (f.get("pt") as PackedInt64Array).duplicate()
	var s0: int = f.get("n_sep")
	var d0: int = f.get("n_dmg")
	var t0: int = Time.get_ticks_usec()
	for t: int in n:
		f.call("tick")
	var wall: float = float(Time.get_ticks_usec() - t0) / 1000.0 / n
	var pt: PackedInt64Array = f.get("pt")
	var ns_: float = float(int(f.get("n_sep")) - s0) / n
	var nd_: float = float(int(f.get("n_dmg")) - d0) / n
	# calibration: 200000 timer pairs, the mean reading of an empty pair and the wall time per pair
	var acc: int = 0
	var c0: int = Time.get_ticks_usec()
	for i: int in 200000:
		var a: int = Time.get_ticks_usec()
		acc += Time.get_ticks_usec() - a
	var pair_us: float = float(Time.get_ticks_usec() - c0) / 200000.0
	var names: PackedStringArray = PackedStringArray(["heroes", "move_foes(all)", "weapons(all)", "step_shots(all)", "collect", "age_fx", "levels+respawn+refill", "separate", "damage@aura", "damage@shots", "aura block"])
	var line: String = pk + " %s PROF heroes=%d wall_ms_per_step=%.4f sep_calls=%.1f dmg_calls=%.2f timer_pair_us=%.4f empty_pair_reads_us=%.4f" % [label, nh, wall, ns_, nd_, pair_us, float(acc) / 200000.0]
	for k: int in names.size():
		line += "\n%s PHASE %-22s %.4f" % [label, names[k], float(pt[k] - pt0[k]) / 1000.0 / n]
	return line
