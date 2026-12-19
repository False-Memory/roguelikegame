# Driver for way A (engine physics) and the same-session reference runs. Same in editor, Windows export and web.
# Options after "--" (native) or in the page address (web), e.g.
#   jobs=soa:1,rigid:1,kin:1,idle:1  warm=1000 n=10000 reps=2 iters=0 bias=0 steps=100 dump=0
# Each job is kind:heroes. kinds: soa (packed-array twin, plain loop), native (twin with C loops, if loaded),
# rigid / kin (way A), idle (nothing in the space: engine overhead per physics tick).
# Physics jobs run one twin tick per engine physics tick: physics_ticks_per_second=6000 and time_scale=100 make the
# physics delta 1/60 s while the engine runs ticks back to back.
extends Node

const Bench: GDScript = preload("res://bench.gd")
const FightPhys: GDScript = preload("res://fight_phys.gd")

var opts: Dictionary[String, String] = {}
var label: String = "NATIVE"
var jobs: PackedStringArray = PackedStringArray()
var fight: RefCounted = null
var job: String = ""
var job_heroes: int = 1
var rep: int = 0
var t: int = 0
var warm: int = 1000
var n: int = 10000
var per: PackedFloat64Array = PackedFloat64Array()
var gaps: PackedFloat64Array = PackedFloat64Array()
var hashes: PackedInt64Array = PackedInt64Array()
var mon_phys: float = 0.0
var mon_pairs: float = 0.0
var mon_n: int = 0
var ov_sum: float = 0.0
var ov_worst: float = 0.0
var ov_pairs: float = 0.0
var ov_n: int = 0
var last_end: int = -1
var last_frame: int = -1
var first_delta: float = -1.0
var started_us: int = 0
var to_free: RefCounted = null
var c0: float = 0.0
var c1: float = 0.0


func _ready() -> void:
	read_options()
	warm = int(opt("warm", "1000"))
	n = int(opt("n", "10000"))
	var reps: int = int(opt("reps", "1"))
	for r: int in reps:
		for j: String in opt("jobs", "soa:1,rigid:1").split(","):
			jobs.append("%d:%s" % [r, j])
	Engine.physics_ticks_per_second = int(opt("tps", "6000"))
	Engine.time_scale = float(opt("tps", "6000")) / 60.0
	Engine.max_physics_steps_per_frame = int(opt("steps", "100"))
	Engine.physics_jitter_fix = 0.0
	print("SPEED start label=%s renderer=%s debug=%s headless=%s tps=%d steps=%d" % [label, RenderingServer.get_video_adapter_name(),
		OS.is_debug_build(), DisplayServer.get_name(), Engine.physics_ticks_per_second, Engine.max_physics_steps_per_frame])


func read_options() -> void:
	var parts: PackedStringArray = PackedStringArray()
	if OS.has_feature("web"):
		label = "WEB"
		var q: Variant = JavaScriptBridge.eval("location.search", true)
		if q is String:
			parts = (q as String).trim_prefix("?").split("&", false)
	else:
		parts = OS.get_cmdline_user_args()
		if not OS.has_feature("template"):
			label = "EDITOR"
	for p: String in parts:
		var kv: PackedStringArray = p.split("=")
		if kv.size() == 2:
			opts[kv[0]] = kv[1]


func opt(k: String, d: String) -> String:
	return opts[k] if opts.has(k) else d


func _process(_delta: float) -> void:
	if to_free != null:
		to_free.call("free_all")
		to_free = null
	if job != "":
		return
	if Engine.get_process_frames() < 3:
		return
	if jobs.is_empty():
		print("SPEED memory static_mb=%.1f" % (OS.get_static_memory_usage() / 1048576.0))
		print("ALL BENCH DONE")
		set_process(false)
		set_physics_process(false)
		get_tree().quit()
		return
	var parts: PackedStringArray = jobs[0].split(":")
	jobs.remove_at(0)
	rep = int(parts[0])
	var kind: String = parts[1]
	var nh: int = int(parts[2])
	if kind == "soa" or kind == "native":
		print(Bench.run("%s rep=%d" % [label, rep], kind, nh, warm, n, false))
		return
	if kind == "soaov":
		start_job(kind, nh)
		var f: RefCounted = Bench.make("soa", nh, 12345)
		for i: int in range(1, warm + n + 1):
			f.call("tick")
			if i % 600 == 0:
				overlap(f.get("fx_"), f.get("fy"), f.get("fr"), f.get("fdead"), null)
		print("%s rep=%d kind=soaov heroes=%d | overlap pairs=%.1f mean=%.3f worst=%.3f" % [label, rep, nh, ov_pairs / maxf(1, ov_n), ov_sum / maxf(1.0, ov_pairs), ov_worst])
		job = ""
		return
	start_job(kind, nh)


func start_job(kind: String, nh: int) -> void:
	job = kind
	job_heroes = nh
	if kind == "rigid" or kind == "kin":
		fight = FightPhys.new(nh, 12345, kind, int(opt("iters", "0")), float(opt("bias", "0")))
	t = 0
	per.resize(0)
	gaps.resize(0)
	hashes.resize(0)
	mon_phys = 0.0
	mon_pairs = 0.0
	mon_n = 0
	ov_sum = 0.0
	ov_worst = 0.0
	ov_pairs = 0.0
	ov_n = 0
	c0 = 0.0
	c1 = 0.0
	last_end = -1
	started_us = Time.get_ticks_usec()


func _physics_process(delta: float) -> void:
	if first_delta < 0.0:
		first_delta = delta
		print("SPEED first physics delta=%.9f (1/60=%.9f)" % [delta, 1.0 / 60.0])
	if job == "":
		last_end = -1
		return
	var t0: int = Time.get_ticks_usec()
	if last_end >= 0 and Engine.get_process_frames() == last_frame and t > warm:
		gaps.append(float(t0 - last_end) / 1000.0)
	t += 1
	if fight != null:
		fight.call("tick")
	var t1: int = Time.get_ticks_usec()
	if t > warm:
		per.append(float(t1 - t0) / 1000.0)
		if fight != null:
			var c: PackedInt32Array = fight.call("counts")
			c0 += c[0]
			c1 += c[1]
	if t % 60 == 0 and fight != null:
		hashes.append(Bench.hash_state(fight.call("state")))
		mon_phys += Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS)
		mon_pairs += Performance.get_monitor(Performance.PHYSICS_2D_COLLISION_PAIRS)
		mon_n += 1
	if t % 600 == 0 and fight != null:
		overlap(fight.get("fx_"), fight.get("fy"), fight.get("fr"), fight.get("fdead"), fight)
	if t >= warm + n:
		finish()
		return
	last_end = Time.get_ticks_usec()
	last_frame = Engine.get_process_frames()


# Crowd measure, same for every variant: over all pairs of live foes that overlap, overlap / (sum of radii).
func overlap(px: PackedFloat64Array, py: PackedFloat64Array, pr: PackedFloat64Array, dead: PackedInt32Array, f: RefCounted) -> void:
	var x: PackedFloat64Array = px.duplicate()
	var y: PackedFloat64Array = py.duplicate()
	if f != null and f.has_method("free_all"):
		var bodies: Array[RID] = f.get("fbody")
		for i: int in x.size():
			var o: Vector2 = (PhysicsServer2D.body_get_state(bodies[i], PhysicsServer2D.BODY_STATE_TRANSFORM) as Transform2D).origin
			x[i] = o.x
			y[i] = o.y
	var cnt: int = 0
	for i: int in x.size():
		if dead[i] == 1:
			continue
		for j: int in range(i + 1, x.size()):
			if dead[j] == 1:
				continue
			var gap: float = pr[i] + pr[j]
			var ddx: float = x[i] - x[j]
			var ddy: float = y[i] - y[j]
			var d2: float = ddx * ddx + ddy * ddy
			if d2 < gap * gap:
				var o: float = (gap - sqrt(d2)) / gap
				ov_sum += o
				ov_worst = maxf(ov_worst, o)
				cnt += 1
	ov_pairs += cnt
	ov_n += 1


static func stats(a: PackedFloat64Array) -> String:
	if a.is_empty():
		return "n=0"
	var s: PackedFloat64Array = a.duplicate()
	s.sort()
	var tot: float = 0.0
	for v: float in a:
		tot += v
	var m: int = s.size()
	return "mean=%.4f median=%.4f p95=%.4f worst=%.3f n=%d" % [tot / m, s[m / 2], s[int(m * 0.95)], s[m - 1], m]


func finish() -> void:
	var hh: int = 2166136261
	for h: int in hashes:
		hh = ((hh ^ h) * 16777619) & 0xFFFFFFFF
	var wall: float = float(Time.get_ticks_usec() - started_us) / 1000.0 / float(warm + n)
	var line: String = "%s rep=%d kind=%s heroes=%d iters=%s bias=%s | script %s | gap %s | wall_per_tick=%.4f" % [
		label, rep, job, job_heroes, opt("iters", "0"), opt("bias", "0"), stats(per), stats(gaps), wall]
	if fight != null:
		line += " | split_ms read=%.4f foes=%.4f shots=%.4f drops=%.4f rest=%.4f" % [
			float(fight.get("us_read")) / 1000.0 / t, float(fight.get("us_foes")) / 1000.0 / t, float(fight.get("us_shots")) / 1000.0 / t,
			float(fight.get("us_drops")) / 1000.0 / t, float(fight.get("us_rest")) / 1000.0 / t]
		line += " | mon_phys_ms=%.3f pairs=%.0f | overlap pairs=%.1f mean=%.3f worst=%.3f | hashes=%x last=%x kills=%d downs=%d level=%d shots=%.1f drops=%.1f" % [
			mon_phys / maxf(1, mon_n) * 1000.0, mon_pairs / maxf(1, mon_n), ov_pairs / maxf(1, ov_n), ov_sum / maxf(1.0, ov_pairs),
			ov_worst, hh, hashes[hashes.size() - 1], fight.get("kills"), fight.get("downs"), fight.call("hero_level"), c0 / n, c1 / n]
		if opt("dump", "0") == "1":
			var parts: PackedStringArray = PackedStringArray()
			for h: int in hashes:
				parts.append("%x" % h)
			line += "\nHASHES %s %d %s" % [job, job_heroes, ",".join(parts.slice(0, 20))]
	print(line)
	to_free = fight
	fight = null
	job = ""
