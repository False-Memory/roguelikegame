# Main scene for the exported builds (jobs=... runs main_phys.tscn instead: see _ready) (Windows release with --headless, web release in headless Edge).
# Options come from the command line after "--" (native) or from the page address (web):
#   bench: mode=bench warm=1000 n=10000 kinds=obj,soa,soa_untyped heroes=1,4 dump=1
#   draw:  mode=draw foe=capsule|glb frames=600 warm=120 heroes=1
#   hold:  mode=hold seconds=20 heroes=4   (runs the fight at 60 ticks per second, for the working-set measurement)
extends Node3D

const Bench: GDScript = preload("res://bench.gd")
const FightSoa: GDScript = preload("res://fight_soa.gd")
const SCALE: float = 1.0 / 40.0   # game units (about pixels) to metres

var opts: Dictionary[String, String] = {}
var label: String = "NATIVE"
var jobs: Array[Array] = []
var fight: RefCounted = null
var frame: int = 0
var hold_until: int = 0
# drawing
var mm_foes: MultiMesh = null
var mm_shots: MultiMesh = null
var mm_drops: MultiMesh = null
var mm_fx: MultiMesh = null
var cam: Camera3D = null
var buf_foes: PackedFloat32Array = PackedFloat32Array()
var buf_shots: PackedFloat32Array = PackedFloat32Array()
var buf_drops: PackedFloat32Array = PackedFloat32Array()
var buf_fx: PackedFloat32Array = PackedFloat32Array()
var foe_scale: float = 1.0
var foe_lift: float = 0.0
var deltas: PackedFloat64Array = PackedFloat64Array()
var work: PackedFloat64Array = PackedFloat64Array()
var last_us: int = 0


func _ready() -> void:
	read_options()
	# Way A of the speed trial (engine physics, from the speed-alt folder) has its own scene, main_phys.tscn; its
	# options start with jobs=. The two trial folders were merged into this one project, so this scene hands over.
	if opts.has("jobs"):
		get_tree().change_scene_to_file.call_deferred("res://main_phys.tscn")
		return
	var mode: String = opt("mode", "bench")
	print("SPEED start mode=", mode, " label=", label, " renderer=", RenderingServer.get_video_adapter_name(), " debug=", OS.is_debug_build())
	if mode == "bench":
		var kinds: PackedStringArray = opt("kinds", "obj,soa,soa_untyped").split(",")
		var hs: PackedStringArray = opt("heroes", "1,4").split(",")
		for r: int in int(opt("reps", "1")):
			for h: String in hs:
				for k: String in kinds:
					jobs.append([r, k, int(h)])
	elif mode == "prof":
		for r: int in int(opt("reps", "1")):
			for h: String in opt("heroes", "1,4").split(","):
				jobs.append([r, "prof", int(h)])
	elif mode == "micro":
		for r: int in int(opt("reps", "2")):
			jobs.append([r, "micro", 0])
	elif mode == "draw":
		build_scene()
	elif mode == "hold":
		fight = FightSoa.new(int(opt("heroes", "4")), 12345)
		hold_until = Time.get_ticks_msec() + int(opt("seconds", "20")) * 1000


func read_options() -> void:
	var parts: PackedStringArray = PackedStringArray()
	if OS.has_feature("web"):
		label = "WEB"
		var q: Variant = JavaScriptBridge.eval("location.search", true)
		if q is String:
			parts = (q as String).trim_prefix("?").split("&", false)
	else:
		parts = OS.get_cmdline_user_args()
	for p: String in parts:
		var kv: PackedStringArray = p.split("=")
		if kv.size() == 2:
			opts[kv[0]] = kv[1]


func opt(k: String, d: String) -> String:
	return opts[k] if opts.has(k) else d


func _process(delta: float) -> void:
	frame += 1
	var mode: String = opt("mode", "bench")
	if mode == "bench" or mode == "prof" or mode == "micro":
		if frame < 3:
			return
		if jobs.is_empty():
			print("SPEED memory static_mb=%.1f" % (OS.get_static_memory_usage() / 1048576.0))
			print("ALL BENCH DONE")
			get_tree().quit()
			set_process(false)
			return
		var j: Array = jobs.pop_front()
		if j[1] == "prof":
			print(Bench.run_prof("%s rep=%d" % [label, j[0]], j[2], int(opt("warm", "1000")), int(opt("n", "10000")), opt("pk", "soa_prof")))
			return
		if j[1] == "micro":
			print((load("res://micro.gd") as GDScript).new().call("run", "%s rep=%d" % [label, j[0]]))
			return
		print(Bench.run("%s rep=%d" % [label, j[0]], j[1], j[2], int(opt("warm", "1000")), int(opt("n", "10000")), opt("dump", "0") == "1" and j[0] == 0))
	elif mode == "hold":
		var t: int = Time.get_ticks_usec()
		fight.call("tick")
		work.append(float(Time.get_ticks_usec() - t) / 1000.0)
		if Time.get_ticks_msec() >= hold_until:
			print("SPEED hold done ticks=%d mean_ms=%.4f static_mb=%.1f" % [work.size(), mean(work), OS.get_static_memory_usage() / 1048576.0])
			print("ALL HOLD DONE")
			get_tree().quit()
			set_process(false)
	else:
		draw_frame(delta)


static func mean(a: PackedFloat64Array) -> float:
	var s: float = 0.0
	for v: float in a:
		s += v
	return s / maxf(1.0, a.size())


static func stats(a: PackedFloat64Array) -> String:
	var s: PackedFloat64Array = a.duplicate()
	s.sort()
	var n: int = s.size()
	return "mean=%.3f median=%.3f p95=%.3f worst=%.3f n=%d" % [mean(a), s[n / 2], s[int(n * 0.95)], s[n - 1], n]


# ---------------- drawing (step 5) ----------------
func make_mm(mesh: Mesh, count: int, mat: Material) -> MultiMesh:
	var mm: MultiMesh = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = count
	mm.visible_instance_count = 0
	var mi: MultiMeshInstance3D = MultiMeshInstance3D.new()
	mi.multimesh = mm
	if mat != null:
		mi.material_override = mat
	add_child(mi)
	return mm


func color_mat(c: Color, unshaded: bool) -> StandardMaterial3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.albedo_color = c
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m


# Merges every MeshInstance3D of an imported scene into one ArrayMesh (rest pose; skin data dropped).
func merged_mesh(root: Node) -> ArrayMesh:
	var out: ArrayMesh = ArrayMesh.new()
	var stack: Array[Node] = [root]
	var xf: Dictionary[Node, Transform3D] = {root: Transform3D.IDENTITY}
	while not stack.is_empty():
		var n: Node = stack.pop_back()
		var t: Transform3D = xf[n]
		for c: Node in n.get_children():
			var ct: Transform3D = t
			if c is Node3D:
				ct = t * (c as Node3D).transform
			xf[c] = ct
			stack.append(c)
		if n is MeshInstance3D and (n as MeshInstance3D).mesh != null:
			var mi: MeshInstance3D = n as MeshInstance3D
			for s: int in mi.mesh.get_surface_count():
				var arr: Array = mi.mesh.surface_get_arrays(s)
				var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
				for i: int in v.size():
					v[i] = t * v[i]
				arr[Mesh.ARRAY_VERTEX] = v
				if arr[Mesh.ARRAY_NORMAL] != null:
					var nr: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
					for i: int in nr.size():
						nr[i] = (t.basis * nr[i]).normalized()
					arr[Mesh.ARRAY_NORMAL] = nr
				arr[Mesh.ARRAY_TANGENT] = null
				arr[Mesh.ARRAY_BONES] = null
				arr[Mesh.ARRAY_WEIGHTS] = null
				out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
				var m: Material = mi.get_active_material(s)
				if m != null:
					out.surface_set_material(out.get_surface_count() - 1, m)
	return out


func build_scene() -> void:
	var nh: int = int(opt("heroes", "1"))
	fight = FightSoa.new(nh, 12345)
	for i: int in 300:
		fight.call("tick")
	var env: WorldEnvironment = WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.55, 0.62, 0.6)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.45, 0.45, 0.5)
	add_child(env)
	var sun: DirectionalLight3D = DirectionalLight3D.new()
	sun.shadow_enabled = true
	sun.rotation_degrees = Vector3(-55.0, 30.0, 0.0)
	add_child(sun)
	var floor_mi: MeshInstance3D = MeshInstance3D.new()
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(200.0, 200.0)
	floor_mi.mesh = plane
	floor_mi.material_override = color_mat(Color(0.42, 0.5, 0.36), false)
	add_child(floor_mi)
	cam = Camera3D.new()
	cam.fov = 50.0
	add_child(cam)
	var foe_mesh: Mesh = null
	var foe_mat: Material = null
	var tris: int = 0
	if opt("foe", "capsule") == "glb":
		var ps: PackedScene = load("res://assets/foe_bandit.glb") as PackedScene
		if ps == null:
			print("SPEED glb did not load")
		else:
			var inst: Node = ps.instantiate()
			var am: ArrayMesh = merged_mesh(inst)
			inst.free()
			var box: AABB = am.get_aabb()
			foe_scale = 1.1 / maxf(0.001, box.size.y)   # about 1.1 m tall
			foe_lift = -box.position.y * foe_scale
			foe_mesh = am
			for s: int in am.get_surface_count():
				tris += (am.surface_get_array_index_len(s) if am.surface_get_array_index_len(s) > 0 else am.surface_get_array_len(s)) / 3
			print("SPEED glb merged surfaces=%d tris=%d aabb=%s" % [am.get_surface_count(), tris, str(box)])
	if foe_mesh == null:
		var cap: CapsuleMesh = CapsuleMesh.new()
		cap.radius = 0.3
		cap.height = 1.1
		foe_mesh = cap
		foe_mat = color_mat(Color(0.7, 0.25, 0.2), false)
		foe_lift = 0.55
	mm_foes = make_mm(foe_mesh, 220, foe_mat)
	var sph: SphereMesh = SphereMesh.new()
	sph.radius = 0.15
	sph.height = 0.3
	sph.radial_segments = 8
	sph.rings = 4
	mm_shots = make_mm(sph, 64 * nh, color_mat(Color(1.0, 0.9, 0.5), true))
	var bx: BoxMesh = BoxMesh.new()
	bx.size = Vector3(0.18, 0.18, 0.18)
	mm_drops = make_mm(bx, 600, color_mat(Color(0.4, 0.8, 1.0), false))
	var q: QuadMesh = QuadMesh.new()
	q.size = Vector2(0.4, 0.4)
	var qm: StandardMaterial3D = color_mat(Color(1.0, 0.6, 0.2, 0.6), true)
	qm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	qm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mm_fx = make_mm(q, 400, qm)
	buf_foes.resize(220 * 12)
	buf_shots.resize(64 * nh * 12)
	buf_drops.resize(600 * 12)
	buf_fx.resize(400 * 12)
	last_us = Time.get_ticks_usec()


func fill(buf: PackedFloat32Array, slot: int, x: float, y: float, z: float, s: float) -> void:
	var o: int = slot * 12
	buf[o] = s
	buf[o + 1] = 0.0
	buf[o + 2] = 0.0
	buf[o + 3] = x
	buf[o + 4] = 0.0
	buf[o + 5] = s
	buf[o + 6] = 0.0
	buf[o + 7] = y
	buf[o + 8] = 0.0
	buf[o + 9] = 0.0
	buf[o + 10] = s
	buf[o + 11] = z


func draw_frame(delta: float) -> void:
	var now: int = Time.get_ticks_usec()
	var t0: int = now
	var f: RefCounted = fight
	f.call("tick")
	var t1: int = Time.get_ticks_usec()
	var fx_: PackedFloat64Array = f.get("fx_")
	var fy: PackedFloat64Array = f.get("fy")
	var fr: PackedFloat64Array = f.get("fr")
	var fdead: PackedInt32Array = f.get("fdead")
	var n: int = 0
	for i: int in 220:
		if fdead[i] == 0:
			var sc: float = foe_scale * (fr[i] / 16.0)
			fill(buf_foes, n, fx_[i] * SCALE, foe_lift * fr[i] / 16.0, fy[i] * SCALE, sc)
			n += 1
	mm_foes.buffer = buf_foes
	mm_foes.visible_instance_count = n
	var ns: int = f.get("ns")
	var sx: PackedFloat64Array = f.get("sx")
	var sy: PackedFloat64Array = f.get("sy")
	for i: int in ns:
		fill(buf_shots, i, sx[i] * SCALE, 0.6, sy[i] * SCALE, 1.0)
	mm_shots.buffer = buf_shots
	mm_shots.visible_instance_count = ns
	var nd: int = f.get("nd")
	var dx: PackedFloat64Array = f.get("dx")
	var dy: PackedFloat64Array = f.get("dy")
	for i: int in nd:
		fill(buf_drops, i, dx[i] * SCALE, 0.12, dy[i] * SCALE, 1.0)
	mm_drops.buffer = buf_drops
	mm_drops.visible_instance_count = nd
	var ex: PackedFloat64Array = f.get("ex")
	var ey: PackedFloat64Array = f.get("ey")
	var el: PackedFloat64Array = f.get("elife")
	var m: int = 0
	for i: int in 400:
		if el[i] > 0.0:
			fill(buf_fx, m, ex[i] * SCALE, 1.0 + (6.0 - el[i]) * 0.2, ey[i] * SCALE, 1.0)
			m += 1
	mm_fx.buffer = buf_fx
	mm_fx.visible_instance_count = m
	var hx: PackedFloat64Array = f.get("hx")
	var hy: PackedFloat64Array = f.get("hy")
	cam.position = Vector3(hx[0] * SCALE, 22.0, hy[0] * SCALE + 14.0)
	cam.look_at(Vector3(hx[0] * SCALE, 0.0, hy[0] * SCALE))
	var t2: int = Time.get_ticks_usec()
	var warm: int = int(opt("warm", "120"))
	var frames: int = int(opt("frames", "600"))
	if frame > warm:
		deltas.append(float(now - last_us) / 1000.0)
		work.append(float(t2 - t0) / 1000.0)
		if frame % 100 == 0:
			print("SPEED frame %d tick_ms=%.3f fill_ms=%.3f foes=%d shots=%d drops=%d fx=%d" % [frame, float(t1 - t0) / 1000.0, float(t2 - t1) / 1000.0, n, ns, nd, m])
	last_us = now
	if frame == warm + frames:
		print("SPEED draw foe=%s process_delta_ms %s" % [opt("foe", "capsule"), stats(deltas)])
		print("SPEED draw tick+fill_ms %s" % stats(work))
		print("SPEED draw fps=%.1f" % Engine.get_frames_per_second())
		print("ALL DRAW DONE")
