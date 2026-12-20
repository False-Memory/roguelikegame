class_name WorldView
extends Node3D
## The fight drawn in 3D with plain shapes (the look comes after the port). It reads a Fight and never writes to
## it. The fight's (x, y) is the 3D (x, z); height is y. Everything that can number in the hundreds is drawn
## through a ViewBatch (one draw call per kind of shape), refilled every frame; no node is made after setup.
##
## Camera: the JavaScript game's far view (src/view3d/r3core.js r3CamFit / r3UpdateCamera): a 38 degree lens, 0.93
## radians above the ground, far enough back to show about the fight's 1280-unit view across, following the hero.

const FOV: float = 38.0
const PITCH: float = 0.93
const FOLLOW: float = 9.0
const GROUND_TILE: float = 240.0

const FOE_COLORS: Dictionary = {
	"bandit": "#b8573f", "scout": "#d9a441", "guard": "#6f7f92", "archer": "#7fa34a", "rider": "#9a6234",
	"warden": "#5b6bb0", "thief": "#f0d040", "rival": "#a050c8", "master": "#d02848",
}
const DROP_COLORS: Dictionary = {
	"qi": "#5fe0ff", "jade": "#6ee08a", "stone": "#6aaaff", "bun": "#ffe8c8", "vortex": "#b080ff",
	"talisman": "#ffd24a", "chest": "#e0a030", "gear": "#ff9a3a", "shard": "#c582ff", "page": "#f4f0e0",
}
const STORM_COLORS: Dictionary = {"fire": "#ff7a3a", "spout": "#5ac8ff", "ice": "#bfe8ff", "arrows": "#d8c890"}
const BREAK_COLORS: Dictionary = {"fire": "#ff6a3a", "steel": "#9ab0c8", "mind": "#7fe0ff", "bell": "#ffd24a"}
## Per stage: ground, sky (background) and the sun's colour.
const STAGE_GROUND: Array[String] = ["#2b4a45", "#4a3330", "#2c2c48", "#2f4644", "#4a5566", "#7a6440"]
const STAGE_SKY: Array[String] = ["#5d8a86", "#c8643c", "#1b2547", "#4f6f6c", "#9fb3c8", "#d0aa70"]
const STAGE_SUN: Array[String] = ["#ffe9c4", "#ff9a5a", "#bcd4ff", "#e0f0ff", "#ffffff", "#ffe0b0"]

var cyl: ViewBatch
var box: ViewBatch
var ball: ViewBatch
var disc: ViewBatch
var ring: ViewBatch
var bar: ViewBatch
var _batches: Array[ViewBatch] = []

var camera: Camera3D
var sun: DirectionalLight3D
var env: Environment
var ground: MeshInstance3D
var hero_node: Node3D
var hero_body: MeshInstance3D
var hero_mat: StandardMaterial3D
## The fight's feedback: numbers, texts, art effects, sparks, debris, bars and the shake (FightFx).
var fx: FightFx

## What the last update drew (tests compare these with the fight).
var shown_foes: int = 0
var shown_drops: int = 0
var shown_hero_shots: int = 0
var shown_foe_attacks: int = 0
var shown_zones: int = 0
var shown_solids: int = 0
var shown_breaks: int = 0
## Milliseconds the last update took.
var last_ms: float = 0.0

var _cam_x: float = 0.0
var _cam_y: float = 0.0
var _cam_ready: bool = false
var _stage: int = 0
var _sun_color: Color = Color.WHITE
var _ambient: Color = Color.WHITE
var _colors: Dictionary = {}
var _hit_at: Dictionary = {}
var _foe_cols: Dictionary = {}
var _clock: float = 0.0
## Frames left of the warm-up behind the lobby (prewarm); 0: none.
var warming: int = 0
## The warm-up's frames: the ground, the hero's nose, its body, the six batches, the feedback's text.
const WARM_PARTS: int = 10


func _init() -> void:
	name = "World"
	camera = Camera3D.new()
	camera.fov = FOV
	camera.near = 10.0
	camera.far = 12000.0
	add_child(camera)
	sun = DirectionalLight3D.new()
	sun.rotation = Vector3(-1.0, 0.6, 0.0)
	sun.shadow_enabled = false
	add_child(sun)
	env = Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_energy = 0.6
	var we: WorldEnvironment = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	ground = MeshInstance3D.new()
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(GROUND_TILE * 50.0, GROUND_TILE * 50.0)
	ground.mesh = plane
	add_child(ground)
	var cyl_mesh: CylinderMesh = CylinderMesh.new()
	cyl_mesh.top_radius = 1.0
	cyl_mesh.bottom_radius = 1.0
	cyl_mesh.height = 1.0
	cyl_mesh.radial_segments = 12
	cyl_mesh.rings = 1
	var disc_mesh: CylinderMesh = CylinderMesh.new()
	disc_mesh.top_radius = 1.0
	disc_mesh.bottom_radius = 1.0
	disc_mesh.height = 1.0
	disc_mesh.radial_segments = 32
	disc_mesh.rings = 1
	var box_mesh: BoxMesh = BoxMesh.new()
	var ball_mesh: SphereMesh = SphereMesh.new()
	# Godot's sphere is 0.5 across by default; the batches scale every mesh as if its radius were 1.
	ball_mesh.radius = 1.0
	ball_mesh.height = 2.0
	ball_mesh.radial_segments = 10
	ball_mesh.rings = 5
	var ring_mesh: TorusMesh = TorusMesh.new()
	ring_mesh.inner_radius = 0.9
	ring_mesh.outer_radius = 1.0
	ring_mesh.rings = 40
	ring_mesh.ring_segments = 4
	cyl = ViewBatch.new(self, cyl_mesh, _mat(false, false), 256)
	box = ViewBatch.new(self, box_mesh, _mat(false, false), 64)
	ball = ViewBatch.new(self, ball_mesh, _mat(false, true), 256)
	disc = ViewBatch.new(self, disc_mesh, _mat(true, true), 64)
	ring = ViewBatch.new(self, ring_mesh, _mat(true, true), 64)
	bar = ViewBatch.new(self, box_mesh, _mat(true, true), 64)
	_batches = [cyl, box, ball, disc, ring, bar]
	hero_node = Node3D.new()
	add_child(hero_node)
	hero_body = MeshInstance3D.new()
	var cap: CapsuleMesh = CapsuleMesh.new()
	cap.radius = 14.0
	cap.height = 58.0
	hero_body.mesh = cap
	hero_body.position = Vector3(0.0, 29.0, 0.0)
	hero_mat = StandardMaterial3D.new()
	hero_body.material_override = hero_mat
	hero_node.add_child(hero_body)
	var nose: MeshInstance3D = MeshInstance3D.new()
	var nose_mesh: BoxMesh = BoxMesh.new()
	nose_mesh.size = Vector3(22.0, 8.0, 10.0)
	nose.mesh = nose_mesh
	nose.position = Vector3(22.0, 40.0, 0.0)
	var nose_mat: StandardMaterial3D = StandardMaterial3D.new()
	nose_mat.albedo_color = Color(1.0, 1.0, 1.0)
	nose_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	nose.material_override = nose_mat
	hero_node.add_child(nose)
	fx = FightFx.new(self)
	add_child(fx)


static func _mat(alpha: bool, unshaded: bool) -> StandardMaterial3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	# The colours come from the data's hex values, which are sRGB.
	m.vertex_color_is_srgb = true
	if alpha:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
	if unshaded:
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	return m


## Sets the stage's colours and the hero's colour for a new fight.
func begin_fight(f: Fight, hero_color: Color) -> void:
	_stage = clampi(f.stage_index, 0, STAGE_GROUND.size() - 1)
	_cam_ready = false
	_hit_at.clear()
	_sun_color = Color.html(STAGE_SUN[_stage])
	_ambient = Color.html(STAGE_SKY[_stage]).lerp(Color.WHITE, 0.5)
	env.background_color = Color.html(STAGE_SKY[_stage])
	ground.material_override = _ground_mat(_stage)
	hero_mat.albedo_color = hero_color
	fx.begin_fight(f)
	_colors.clear()
	_foe_cols.clear()
	for k: String in FOE_COLORS:
		_foe_cols[k] = Color.html(str(FOE_COLORS[k]))


## The stage's ground: a two-tone check of its colour.
static func _ground_mat(stage: int) -> StandardMaterial3D:
	var gm: StandardMaterial3D = StandardMaterial3D.new()
	var base: Color = Color.html(STAGE_GROUND[stage])
	var img: Image = Image.create(2, 2, false, Image.FORMAT_RGB8)
	img.set_pixel(0, 0, base)
	img.set_pixel(1, 1, base)
	img.set_pixel(1, 0, base.lightened(0.08))
	img.set_pixel(0, 1, base.lightened(0.08))
	gm.albedo_texture = ImageTexture.create_from_image(img)
	gm.texture_filter = BaseMaterial3D.TEXTURE_FILTER_NEAREST
	gm.uv1_scale = Vector3(25.0, 25.0, 1.0)
	return gm


## Draws one of every mesh and material the fight draws, and the feedback's numbers and texts, while the lobby
## covers the world, so that the first frame of the first fight does not stop to compile them (r3core.js does the
## same behind its lobby, r3Prewarm). In the web build that first frame took over 6 s without it, nearly all of it in
## the first unshaded and the first lit mesh (about 3 s each). One part a frame (warm_frame), so the lobby is drawn
## between them.
func prewarm() -> void:
	env.background_color = Color.html(STAGE_SKY[0])
	ground.material_override = _ground_mat(0)
	ground.position = Vector3.ZERO
	hero_mat.albedo_color = Color(0.8, 0.8, 0.8)
	hero_node.position = Vector3.ZERO
	hero_node.visible = false
	var eye: Vector3 = Vector3(0.0, sin(PITCH) * 1000.0, cos(PITCH) * 1000.0)
	camera.transform = Transform3D(Basis.looking_at(Vector3(0.0, 18.0, 0.0) - eye, Vector3.UP), eye)
	camera.fov = FOV
	for b: ViewBatch in _batches:
		b.begin()
		b.end()
	visible = true
	warming = WARM_PARTS


## The next part of the warm-up (one a frame), and its end after the last.
func warm_frame() -> void:
	warming -= 1
	if warming <= 0:
		end_prewarm()
		return
	var part: int = WARM_PARTS - warming
	if part == 1:
		hero_node.visible = true
		hero_body.visible = false
	elif part == 2:
		hero_body.visible = true
	elif part - 3 < _batches.size():
		var b: ViewBatch = _batches[part - 3]
		b.begin()
		b.add(-150.0 + 60.0 * part, 10.0, 0.0, 20.0, 20.0, 20.0, 0.0, Color(1.0, 1.0, 1.0, 0.6))
		b.end()
	else:
		fx.warm(true)


## Ends the warm-up: the world is empty and hidden again.
func end_prewarm() -> void:
	warming = 0
	hero_body.visible = true
	fx.warm(false)
	for b: ViewBatch in _batches:
		b.begin()
		b.end()
	visible = false


## A foe's colour by its kind (as it is drawn).
func foe_color(e: Foe) -> Color:
	return _foe_cols.get(e.kind.name, Color(0.8, 0.3, 0.3))


## The colour of a weapon or union by its id (the arts' own colours), else one made from the name.
func source_color(f: Fight, source: String) -> Color:
	var c: Variant = _colors.get(source)
	if c is Color:
		return c
	var out: Color = Color.from_hsv(float(source.hash() % 360) / 360.0, 0.55, 1.0)
	var art: Dictionary = f.data.arts.get(source, {})
	if art.has("color"):
		out = Color.html(str(art["color"]))
	else:
		for u: Dictionary in f.data.unions:
			if str(u.get("id")) == source and u.has("color"):
				out = Color.html(str(u["color"]))
	_colors[source] = out
	return out


## Notes the hits of a step's events (the foe flashes for a moment) and passes them to the feedback.
func note_events(f: Fight, evs: Array[Dictionary]) -> void:
	fx.take(f, evs)
	for ev: Dictionary in evs:
		if str(ev["type"]) == "hit":
			var e: Foe = ev["foe"]
			if e != null:
				_hit_at[e.id] = f.steps


func update(f: Fight, real_dt: float) -> void:
	var t0: int = Time.get_ticks_usec()
	_clock += real_dt
	var h: FightHero = f.heroes[0]
	fx.step(real_dt)
	_place_camera(h, real_dt)
	var light: Color = _sun_color
	var amb: Color = _ambient
	if f.moon:
		light = Color(1.0, 0.45, 0.4)
		amb = Color(0.9, 0.35, 0.35)
	sun.light_color = light
	env.ambient_light_color = amb
	ground.position = Vector3(floorf(_cam_x / GROUND_TILE / 2.0) * GROUND_TILE * 2.0, 0.0,
			floorf(_cam_y / GROUND_TILE / 2.0) * GROUND_TILE * 2.0)
	# The hero: turned to face its way, flickering while it cannot be hurt, lighter in a Wind Step.
	hero_node.position = Vector3(h.x, 0.0, h.y)
	hero_node.rotation = Vector3(0.0, -atan2(h.dy, h.dx), 0.0)
	hero_node.visible = h.alive() and not (h.inv > 0.0 and h.dash <= 0.0 and fmod(_clock, 0.16) < 0.05)
	hero_body.scale = Vector3(1.15, 0.9, 1.15) if h.dash > 0.0 else Vector3.ONE
	for b: ViewBatch in _batches:
		b.begin()
	ring.add(h.x, 1.5, h.y, 26.0, 1.0, 26.0, 0.0, Color(hero_mat.albedo_color, 0.8))
	_draw_terrain(f)
	_draw_drops(f)
	_draw_foes(f)
	_draw_attacks(f)
	_draw_hero_side(f)
	_draw_event(f, h)
	fx.draw3d(self)
	for b: ViewBatch in _batches:
		b.end()
	if _hit_at.size() > 2000:
		var old: Array = []
		for k: Variant in _hit_at:
			var at: int = _hit_at[k]
			if f.steps - at > 10:
				old.append(k)
		for k: Variant in old:
			_hit_at.erase(k)
	last_ms = float(Time.get_ticks_usec() - t0) / 1000.0


func _place_camera(h: FightHero, real_dt: float) -> void:
	var size: Vector2 = get_viewport().get_visible_rect().size if is_inside_tree() else Vector2(1280.0, 720.0)
	var aspect: float = size.x / size.y if size.y > 0.0 else 16.0 / 9.0
	var tv: float = tan(deg_to_rad(FOV) / 2.0)
	var dist: float = clampf(1280.0 * 0.92 / (2.0 * tv * aspect), 650.0, 2200.0)
	if not _cam_ready:
		_cam_x = h.x
		_cam_y = h.y
		_cam_ready = true
	var k: float = 1.0 - exp(-maxf(real_dt, 0.0) * FOLLOW)
	_cam_x += (h.x - _cam_x) * k
	_cam_y += (h.y - _cam_y) * k
	# The shake moves the eye and what it looks at together (r3core.js r3UpdateCamera); the punch widens the lens.
	var cx: float = _cam_x + fx.shake_x
	var cy: float = _cam_y + fx.shake_y
	var eye: Vector3 = Vector3(cx, sin(PITCH) * dist, cy + cos(PITCH) * dist)
	camera.transform = Transform3D(Basis.looking_at(Vector3(cx, 18.0, cy) - eye, Vector3.UP), eye)
	camera.fov = FOV + fx.kick


func _draw_terrain(f: Fight) -> void:
	var ter: Terrain = f.terrain
	shown_solids = 0
	shown_breaks = 0
	if not ter.on:
		return
	var stone: Color = Color(0.48, 0.46, 0.42)
	var wood: Color = Color(0.42, 0.33, 0.24)
	for s: Terrain.Solid in ter.solids:
		if s.shattered:
			continue
		shown_solids += 1
		if s.shape == 1:
			box.add(s.x, s.h / 2.0, s.y, s.hw * 2.0, s.h, s.hh * 2.0, 0.0, wood)
		else:
			cyl.add(s.x, s.h / 2.0, s.y, s.r, s.h, s.r, 0.0, stone)
	for b: Terrain.Breakable in ter.breaks:
		if b.dead:
			continue
		shown_breaks += 1
		var c: Color = Color(0.63, 0.48, 0.29) if b.size == 0 else Color(0.48, 0.35, 0.21)
		if b.effect != "":
			c = Color.html(str(BREAK_COLORS.get(b.effect, "#ffffff")))
		if b.hit_step >= f.steps - 3:
			c = c.lerp(Color.WHITE, 0.6)
		cyl.add(b.x, b.h / 2.0, b.y, b.r, b.h, b.r, 0.0, c)
	for p: Terrain.Pool in ter.pools:
		disc.add(p.x, 1.0, p.y, p.r, 1.0, p.r, 0.0, Color(1.0, 0.45, 0.15, 0.35))


func _draw_drops(f: Fight) -> void:
	shown_drops = 0
	for d: Drop in f.drops:
		shown_drops += 1
		var c: Color = Color.html(str(DROP_COLORS.get(d.type, "#ffffff")))
		match d.type:
			"qi":
				var s: float = 4.0 + minf(d.value, 10.0) * 0.6
				ball.add(d.x, 8.0, d.y, s, s, s, 0.0, c)
			"jade", "bun":
				ball.add(d.x, 10.0, d.y, 8.0, 8.0, 8.0, 0.0, c)
			"vortex":
				ring.add(d.x, 4.0, d.y, 18.0, 4.0, 18.0, 0.0, c)
				ball.add(d.x, 10.0, d.y, 7.0, 7.0, 7.0, 0.0, c)
			"chest":
				box.add(d.x, 12.0, d.y, 34.0, 24.0, 24.0, 0.0, c)
				ring.add(d.x, 2.0, d.y, 30.0, 2.0, 30.0, 0.0, Color(c, 0.7))
			"page", "talisman":
				box.add(d.x, 6.0, d.y, 14.0, 3.0, 18.0, _clock * 2.0, c)
			_:
				box.add(d.x, 10.0, d.y, 13.0, 13.0, 13.0, _clock * 2.0, c)
				ring.add(d.x, 2.0, d.y, 16.0, 2.0, 16.0, 0.0, Color(c, 0.6))


func _draw_foes(f: Fight) -> void:
	shown_foes = 0
	var gold: Color = Color(1.0, 0.82, 0.25)
	for e: Foe in f.foes:
		if e.dead or e.gone:
			continue
		shown_foes += 1
		var kname: String = e.kind.name
		var c: Color = _foe_cols.get(kname, Color(0.8, 0.3, 0.3))
		var tall: float = e.r * 2.4
		if e.boss:
			tall = e.r * 3.2
		elif e.elite:
			c = c.lerp(gold, 0.45)
			tall = e.r * 2.8
		if e.statuses != null:
			if e.statuses.has("ice"):
				c = c.lerp(Color(0.7, 0.9, 1.0), 0.6)
			elif e.statuses.has("stun"):
				c = c.lerp(Color(1.0, 1.0, 0.6), 0.45)
			elif e.statuses.has("burn"):
				c = c.lerp(Color(1.0, 0.5, 0.15), 0.3)
			elif e.statuses.has("venom"):
				c = c.lerp(Color(0.5, 1.0, 0.3), 0.3)
		var hit: int = _hit_at.get(e.id, -100)
		if f.steps - hit <= 4:
			c = c.lerp(Color.WHITE, 0.65)
		cyl.add(e.x, tall / 2.0, e.y, e.r, tall, e.r, 0.0, c)
		if e.boss:
			ring.add(e.x, 2.0, e.y, e.r + 14.0, 2.0, e.r + 14.0, 0.0, Color(1.0, 0.2, 0.25, 0.9))
			ball.add(e.x, tall + 10.0, e.y, 10.0, 10.0, 10.0, 0.0, Color(1.0, 0.85, 0.3))
			_draw_wind(f, e)
		elif e.elite:
			ring.add(e.x, 2.0, e.y, e.r + 10.0, 2.0, e.r + 10.0, 0.0, Color(gold, 0.9))
		elif e.ev and kname != "rider":
			ring.add(e.x, 2.0, e.y, e.r + 8.0, 2.0, e.r + 8.0, 0.0, Color(c, 0.8))


## A master's wind-up: where the move he is about to make will land.
func _draw_wind(f: Fight, e: Foe) -> void:
	if not (e.wind > 0.0):
		return
	var u: float = 1.0 - e.wind / maxf(e.wind_max, 0.001)
	var col: Color = Color(1.0, 0.25, 0.2, 0.25 + 0.45 * u)
	var move: String = str(e.spec.get("attack", ""))
	var m: Dictionary = f.data.moves.get(move, {})
	match move:
		"volley":
			var side: int = int(FightData.num(m, "side"))
			for i: int in range(-side, side + 1):
				_line(e.x, e.y, e.move_a + i * FightData.num(m, "spread"), 520.0, 6.0, col)
		"quake":
			var mr: float = FightData.num(m, "max")
			ring.add(e.x, 3.0, e.y, mr, 2.0, mr, 0.0, col)
			ring.add(e.x, 3.0, e.y, mr * u, 2.0, mr * u, 0.0, col)
		"blink":
			ring.add(e.move_x, 3.0, e.move_y, e.r, 2.0, e.r, 0.0, col)
			disc.add(e.move_x, 1.5, e.move_y, e.r, 1.0, e.r, 0.0, Color(col, 0.25))
		"whirl":
			var wr: float = FightData.num(m, "r")
			disc.add(e.move_x, 1.5, e.move_y, wr, 1.0, wr, 0.0, Color(col, 0.2 + 0.2 * u))
			ring.add(e.move_x, 3.0, e.move_y, wr, 2.0, wr, 0.0, col)
		"cross":
			var n: int = int(FightData.num(m, "n"))
			for k: int in 2:
				for j: int in n:
					_line(e.move_x, e.move_y, e.move_a + k * PI / 4.0 + j * TAU / n, FightData.num(m, "len"),
							FightData.num(m, "w") * 2.0, Color(col, col.a * (1.0 if k == 0 else 0.6)))
		"cavalry":
			_lanes(e.lanes, 50.0, col)


## A flat bar on the ground from (x, y) at angle a, length long and w wide.
func _line(x: float, y: float, a: float, length: float, w: float, col: Color) -> void:
	var c: float = cos(a)
	var s: float = sin(a)
	bar.add(x + c * length / 2.0, 2.0, y + s * length / 2.0, length, 1.0, w, -a, col)


func _lanes(lanes: PackedFloat64Array, w: float, col: Color) -> void:
	var n: int = floori(lanes.size() / 5.0)
	for l: int in n:
		var lx: float = lanes[l * 5]
		var ly: float = lanes[l * 5 + 1]
		var ldx: float = lanes[l * 5 + 2]
		var ldy: float = lanes[l * 5 + 3]
		var llen: float = lanes[l * 5 + 4]
		_line(lx, ly, atan2(ldy, ldx), llen, w, col)


func _draw_attacks(f: Fight) -> void:
	shown_foe_attacks = 0
	for a: Attack in f.attacks:
		if a.ended:
			continue
		shown_foe_attacks += 1
		var warn: bool = a.delay > 0.0
		match a.shape:
			Attack.Shape.SHOT:
				var r: float = maxf(a.r, 5.0)
				ball.add(a.x, 22.0, a.y, r, r, r, 0.0, Color(1.0, 0.35, 0.2))
				_line(a.x, a.y, atan2(a.vy, a.vx) + PI, 18.0, r, Color(1.0, 0.35, 0.2, 0.5))
			Attack.Shape.RING:
				if not warn:
					ring.add(a.x, 3.0, a.y, a.r, 3.0, a.r, 0.0, Color(1.0, 0.55, 0.2, 0.85))
			Attack.Shape.AREA:
				var core: float = a.core if a.core > 0.0 else a.r
				disc.add(a.x, 1.2, a.y, a.r, 1.0, a.r, 0.0, Color(0.55, 0.35, 1.0, 0.2 if warn else 0.3))
				ring.add(a.x, 3.0, a.y, core, 2.0, core, _clock * 3.0, Color(0.7, 0.4, 1.0, 0.8))
			Attack.Shape.SPOKES:
				for j: int in a.n:
					_line(a.x, a.y, a.angle + j * TAU / a.n, a.length, a.width * 2.0,
							Color(1.0, 0.3, 0.2, 0.25) if warn else Color(0.7, 0.95, 1.0, 0.85))
			Attack.Shape.STORM:
				var col: Color = Color.html(str(STORM_COLORS.get(a.look, "#ff7a3a")))
				var u: float = clampf(1.0 - a.life / maxf(a.max_life, 0.001), 0.0, 1.0)
				disc.add(a.x, 1.0, a.y, a.r, 1.0, a.r, 0.0, Color(col, 0.12 + 0.3 * u))
				ring.add(a.x, 2.5, a.y, a.r, 2.0, a.r, 0.0, Color(col, 0.5 + 0.4 * u))
				var p: PackedFloat64Array = Storms.pos(f, a)
				ball.add(p[0], p[2] + 10.0, p[1], 10.0, 10.0, 10.0, 0.0, col)


func _draw_hero_side(f: Fight) -> void:
	shown_hero_shots = 0
	shown_zones = 0
	for a: Attack in f.hero_shots:
		if a.ended:
			continue
		shown_hero_shots += 1
		var c: Color = source_color(f, a.source)
		var r: float = clampf(a.r, 4.0, 40.0)
		ball.add(a.x, 26.0 if a.lob else 18.0, a.y, r, r * 0.6, r, 0.0, c)
	for a: Attack in f.hero_zones:
		if a.ended:
			continue
		shown_zones += 1
		var c: Color = source_color(f, a.source)
		disc.add(a.x, 0.8, a.y, a.r, 1.0, a.r, 0.0, Color(c, 0.22))
		ring.add(a.x, 2.0, a.y, a.r, 1.5, a.r, 0.0, Color(c, 0.55))


func _draw_event(f: Fight, h: FightHero) -> void:
	var s: StageEvent = f.ev
	if s == null:
		return
	var col: Color = Color.html(str(s.def.get("color", "#ffffff")))
	match s.id:
		"stampede":
			if not s.lanes.is_empty():
				var pulse: float = 0.3 + 0.25 * absf(sin(_clock * 8.0))
				_lanes(s.lanes, 60.0, Color(1.0, 0.55, 0.2, pulse))
		"encircle":
			if s.ring_r > 0.0:
				ring.add(s.cx, 3.0, s.cy, s.ring_r, 3.0, s.ring_r, 0.0, Color(col, 0.85))
		"shrine":
			var r: float = FightData.num(s.def, "r") if s.def.has("r") else 95.0
			var need: float = FightData.num(s.def, "hold") if s.def.has("hold") else 3.0
			disc.add(s.spot_x, 0.9, s.spot_y, r, 1.0, r, 0.0, Color(col, 0.18))
			ring.add(s.spot_x, 2.5, s.spot_y, r, 2.0, r, 0.0, Color(col, 0.9))
			var u: float = clampf(s.hold / maxf(need, 0.001), 0.0, 1.0)
			if u > 0.0:
				disc.add(s.spot_x, 1.1, s.spot_y, r * u, 1.0, r * u, 0.0, Color(col, 0.45))
			cyl.add(s.spot_x, 30.0, s.spot_y, 12.0, 60.0, 12.0, 0.0, col)
		"thief":
			var th: Foe = s.thief
			if th != null and not th.dead and not th.gone:
				ring.add(th.x, 2.0, th.y, th.r + 12.0, 2.0, th.r + 12.0, 0.0, Color(1.0, 0.85, 0.2, 0.9))
				var a: float = atan2(th.y - h.y, th.x - h.x)
				_line(h.x + cos(a) * 50.0, h.y + sin(a) * 50.0, a, 46.0, 10.0, Color(1.0, 0.85, 0.2, 0.9))
		"rival":
			var rv: Foe = s.rival
			if rv != null and not rv.dead and not rv.gone:
				ring.add(rv.x, 2.0, rv.y, rv.r + 12.0, 2.0, rv.r + 12.0, 0.0, Color(col, 0.9))
				var a: float = atan2(rv.y - h.y, rv.x - h.x)
				_line(h.x + cos(a) * 50.0, h.y + sin(a) * 50.0, a, 46.0, 10.0, Color(col, 0.9))
