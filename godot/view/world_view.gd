class_name WorldView
extends Node3D
## The fight drawn in 3D. It reads a Fight and never writes to it. The stage's ground painting, light and fog come
## from data/view/stage_look.json (StageLook), the terrain's models from data/view/props.json (PropModels), the hero
## is its animated model (HeroFigure, a copy of the lobby's) or a capsule until that has come; what has no model yet
## is drawn with plain shapes. The fight's (x, y) is the 3D (x, z); height is y. Everything that can number in the
## hundreds is drawn through a ViewBatch (one draw call per kind of shape), refilled every frame.
##
## Camera: the JavaScript game's far view (src/view3d/r3core.js r3CamFit / r3UpdateCamera): a 38 degree lens, 0.93
## radians above the ground, far enough back to show about the fight's 1280-unit view across, following the hero.

const FOV: float = 38.0
const PITCH: float = 0.93
const FOLLOW: float = 9.0
const GROUND_TILE: float = 240.0

## The ground (r3world.js r3wGroundMat): the stage's painting laid in world space (one picture every tile units,
## so it does not slide when the plane follows the camera) with the veil over it, mixed in sRGB as the browser game
## paints its canvas; then shaded by slow noise, worn by patches and dark blots, lit (LookShader) and graded per
## stage.
const GROUND_SHADER: String = """shader_type spatial;
render_mode unshaded;
uniform sampler2D paint : filter_linear_mipmap, repeat_enable;
uniform vec4 veil;
uniform float tile = 1024.0;
uniform float has_paint = 1.0;
uniform vec3 base_col : source_color = vec3(0.17, 0.29, 0.27);
uniform vec3 patch_col : source_color = vec3(0.16, 0.29, 0.25);
uniform vec3 patch_k = vec3(0.56, 0.12, 0.0);
uniform vec3 dark : source_color = vec3(0.06, 0.14, 0.14);
uniform vec4 grade = vec4(1.0);
%s
varying vec2 wxz;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fb(vec2 p) { return 0.55 * n(p) + 0.3 * n(p * 2.07 + 7.1) + 0.15 * n(p * 4.13 - 3.7); }
void vertex() {
	wxz = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}
void fragment() {
	vec3 c = mix(texture(paint, wxz / tile).rgb, veil.rgb, veil.a);
	vec3 t = has_paint > 0.5 ? l_lin(c) : base_col;
	float m1 = fb(wxz * 0.0014);
	float m2 = fb(wxz * 0.0042 + 13.7);
	float l = dot(t, vec3(0.3, 0.59, 0.11));
	t *= 0.82 + 0.32 * m1;
	t = mix(t, dark, smoothstep(0.62, 0.8, fb(wxz * 0.0021 - 5.3)) * 0.35);
	float p = smoothstep(patch_k.x, patch_k.x + patch_k.y, m2 * 0.72 + m1 * 0.28 + (0.08 - l) * 1.4);
	t = mix(t, patch_col * (0.9 + 0.2 * n(wxz * 0.05)), p * patch_k.z);
	vec3 hdr = t * l_light(vec3(0.0, 1.0, 0.0));
	hdr = mix(vec3(dot(hdr, vec3(0.3, 0.59, 0.11))), hdr, grade.w) * grade.rgb;
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""

const FOE_COLORS: Dictionary = {
	"bandit": "#b8573f", "scout": "#d9a441", "guard": "#6f7f92", "archer": "#7fa34a", "rider": "#9a6234",
	"warden": "#5b6bb0", "thief": "#f0d040", "rival": "#a050c8", "master": "#d02848",
}
const DROP_COLORS: Dictionary = {
	"jade": "#6ee08a", "stone": "#6aaaff", "bun": "#ffe8c8", "vortex": "#b080ff",
	"talisman": "#ffd24a", "merit": "#ff9a3a", "shard": "#c582ff", "page": "#f4f0e0",
}
const STORM_COLORS: Dictionary = {"fire": "#ff7a3a", "spout": "#5ac8ff", "ice": "#bfe8ff", "arrows": "#d8c890"}

var cyl: ViewBatch
var box: ViewBatch
var ball: ViewBatch
var crystal: ViewBatch
var disc: ViewBatch
var ring: ViewBatch
var bar: ViewBatch
var _batches: Array[ViewBatch] = []

var camera: Camera3D
var sun: DirectionalLight3D
var env: Environment
var ground: MeshInstance3D
var ground_mat: ShaderMaterial
## The stage's look of the current fight.
var look: StageLook
## The terrain's models, and one batch per type of solid or breakable (type -> ViewBatch).
var props: PropModels
## The materials lit and fogged by LookShader (given the stage's light in _set_look).
var look_mats: Array[ShaderMaterial] = []
var emblem: EmblemView
## The picture's grade and vignette (over the world, under the 2D feedback).
var post: PostGrade
var prop_batches: Dictionary = {}
var hero_node: Node3D
## The hero's model; models: the lobby's loader it is copied from (set by the game; none in some tests).
var figure: HeroFigure
var models: HeroModels = null
var soft: ViewBatch
## The ordinary foes and elites as their baked models (FoeCrowd); the masters and rivals as theirs (MasterView);
## what has no model (yet) as a plain cylinder.
var crowd: FoeCrowd
var masters: MasterView
## The hero's and the foes' shots and the marks of the foes' statuses (off: plain balls, no marks).
var shots: ShotView
var hero_body: MeshInstance3D
var hero_mat: StandardMaterial3D
## The fight's feedback: numbers, texts, art effects, sparks, debris, bars and the shake (FightFx).
var fx: FightFx
## The brush and light batches the effects are drawn with (null: the effects fall back to the plain batches).
var art: ArtDraw
## The weapons' lingering ground and the hero's auras (null or off: the plain discs).
var zones: ZoneDraw
## The warnings on the ground: storms, quakes, the masters' wind-ups, the stage events, the gust (r3tele.js).
var tele: TeleDraw
## The weapons circling the hero: flying swords, hammers on chains, blade rings, the fire bird, the clones (r3held.js).
var held: HeldDraw
## The heroes' later weapons: domes, needles, parasols, the lantern, rings and the rest (r3artx0..4.js).
var arms: ArmsDraw

## What the last update drew (tests compare these with the fight).
var shown_foes: int = 0
## Of them: drawn as a model, as a cylinder, or left out for being far off screen.
var shown_models: int = 0
var shown_plain: int = 0
var shown_culled: int = 0
var shown_drops: int = 0
var shown_hero_shots: int = 0
var shown_foe_attacks: int = 0
var shown_zones: int = 0
var shown_solids: int = 0
var shown_breaks: int = 0
## Milliseconds the last update took.
var last_ms: float = 0.0
## Microseconds spent in each part of update() since the probe last read them (PROF_NAMES), and the frames counted.
var prof: PackedInt64Array = PackedInt64Array()
var prof_frames: int = 0
const PROF_NAMES: PackedStringArray = ["fx_step", "camera", "hero_model", "ground_drops", "foes", "attacks",
	"hero_side", "held", "zones", "shots", "event", "fx", "tele", "end"]
var _lap_us: int = 0

## The camera's distance times this (1: the fight's; the look check's close pictures use less).
var zoom: float = 1.0
var _cam_x: float = 0.0
var _cam_y: float = 0.0
var _cam_ready: bool = false
var _stage: int = 0
var _cam_dist: float = 1000.0
## The fog's distances last given to the materials (_set_fog gives them again only when they change).
var _fog_set: Vector2 = Vector2(-1.0, -1.0)
var _moon: bool = false
var _hero_i: int = -1
## The hero's own weapon (its strikes play a strike clip), a strike's length when it fired, the steps seen.
var _sig: String = ""
var _strike_for: float = 0.0
var _last_steps: int = 0
var _model_wait: float = 0.0
var _warm_node: Node3D = null
var _colors: Dictionary = {}
var _hit_at: Dictionary = {}
var _foe_cols: Dictionary = {}
var _clock: float = 0.0
## Parts left of the warm-up (prewarm), the last of which empties the world again; 0: none.
var warming: int = 0
## The warm-up's parts, one a frame. A web page stops while a shader compiles, so each part but the last brings one
## new Shader object (with five or six programs in it) or so. A new shader in the fight needs a part here: a part
## that draws two new ones is a longer stop in the lobby, and one that is in no part stops the first fight that
## shows it. "all" draws one of everything at once, for what the parts before it left out.
const WARM: PackedStringArray = ["ground", "emblem", "glyph", "solid", "sprite", "light", "lit", "lit copies", "props",
	"hero", "shell", "foes", "ink", "ribbon", "light ribbon", "cut", "zones", "grains", "light grains", "tele", "wind", "metal",
	"clone", "crest", "glass", "text", "all"]
const WARM_PARTS: int = 28



## The stage's number in the fight's list (the art looks' stone).
func stage_no() -> int:
	return _stage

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
	# Only the ambient colour lights the scene (there is no sky).
	env.ambient_light_sky_contribution = 0.0
	# The lit surfaces tone-map in their own shaders (LookShader); the rest shows its colours as they are.
	env.tonemap_mode = Environment.TONE_MAPPER_LINEAR
	env.glow_enabled = true
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_SCREEN
	env.glow_hdr_threshold = 0.9
	env.glow_bloom = 0.0
	var we: WorldEnvironment = WorldEnvironment.new()
	we.environment = env
	add_child(we)
	ground = MeshInstance3D.new()
	var plane: PlaneMesh = PlaneMesh.new()
	plane.size = Vector2(GROUND_TILE * 50.0, GROUND_TILE * 50.0)
	ground.mesh = plane
	ground_mat = ShaderMaterial.new()
	var gs: Shader = Shader.new()
	gs.code = GROUND_SHADER % LookShader.CHUNK
	ground_mat.shader = gs
	ground.material_override = ground_mat
	add_child(ground)
	props = PropModels.new()
	emblem = EmblemView.new()
	add_child(emblem)
	look_mats = [ground_mat, props.material, emblem.mat]
	for type: String in props.meshes:
		var pb: ViewBatch = ViewBatch.new(self, props.meshes[type] as Mesh, props.material, 8, true)
		prop_batches[type] = pb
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
	cyl = ViewBatch.new(self, cyl_mesh, HeroModels.plain_lit(), 256)
	box = ViewBatch.new(self, box_mesh, HeroModels.plain_lit(), 64)
	ball = ViewBatch.new(self, ball_mesh, ViewShade.unlit(false), 256)
	disc = ViewBatch.new(self, disc_mesh, ViewShade.unlit(true), 64)
	ring = ViewBatch.new(self, ring_mesh, ViewShade.unlit(true), 64)
	bar = ViewBatch.new(self, box_mesh, ViewShade.unlit(true), 64)
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2(1.0, 1.0)
	soft = ViewBatch.new(self, quad, ViewShade.soft(), 64)
	crystal = ViewBatch.new(self, _crystal_mesh(), ViewShade.unlit(false), 256)
	_batches = [cyl, box, ball, disc, ring, bar, soft, crystal]
	crowd = FoeCrowd.new(self)
	look_mats.append_array(crowd.mats)
	masters = MasterView.new()
	add_child(masters)
	shots = ShotView.new()
	add_child(shots)
	figure = HeroFigure.new()
	add_child(figure)
	hero_node = Node3D.new()
	add_child(hero_node)
	hero_body = MeshInstance3D.new()
	var cap: CapsuleMesh = CapsuleMesh.new()
	cap.radius = 14.0
	cap.height = 58.0
	hero_body.mesh = cap
	hero_body.position = Vector3(0.0, 29.0, 0.0)
	hero_mat = HeroModels.plain_lit()
	hero_body.material_override = hero_mat
	hero_node.add_child(hero_body)
	var nose: MeshInstance3D = MeshInstance3D.new()
	var nose_mesh: BoxMesh = BoxMesh.new()
	nose_mesh.size = Vector3(22.0, 8.0, 10.0)
	nose.mesh = nose_mesh
	nose.position = Vector3(22.0, 40.0, 0.0)
	nose.material_override = ViewShade.unlit(false)
	hero_node.add_child(nose)
	post = PostGrade.new()
	post.visible = false
	add_child(post)
	var art_caps: Dictionary = {}
	var ac: Variant = FightFx.table().get("art_draw", {})
	if ac is Dictionary:
		art_caps = ac
	art = ArtDraw.new(art_caps)
	add_child(art)
	var zone_table: Dictionary = {}
	var zt: Variant = FightFx.table().get("zones", {})
	if zt is Dictionary:
		zone_table = zt
	zones = ZoneDraw.new(zone_table)
	add_child(zones)
	var tele_table: Dictionary = {}
	var tt: Variant = FightFx.table().get("tele", {})
	if tt is Dictionary:
		tele_table = tt
	tele = TeleDraw.new(tele_table)
	tele.true_size = FightFx.table().get("tele_true_size", true) != false
	add_child(tele)
	var held_table: Dictionary = {}
	var ht: Variant = FightFx.table().get("held", {})
	if ht is Dictionary:
		held_table = ht
	held = HeldDraw.new(held_table)
	add_child(held)
	look_mats.append_array(held.look_mats)
	shots.take_swords(held)
	arms = ArmsDraw.new(art)
	add_child(arms)
	fx = FightFx.new(self)
	add_child(fx)


## The fight is over and the lobby is back: the masters' figures go, and their models but the last.
func leave() -> void:
	masters.release()


## Sets the stage's colours and the hero's colour for a new fight.
func begin_fight(f: Fight, hero_color: Color) -> void:
	_stage = maxi(f.look, 0)
	_cam_ready = false
	_hit_at.clear()
	_set_look(_stage)
	hero_mat.albedo_color = hero_color
	var h: FightHero = f.heroes[0]
	_hero_i = h.index
	figure.reset(hero_color, look)
	crowd.reset()
	masters.reset(f)
	_sig = _signature(f, h.index)
	_strike_for = 0.0
	_last_steps = f.steps
	_model_wait = 0.0
	_take_model()
	fx.begin_fight(f)
	if zones != null:
		zones.reset()
	if tele != null:
		tele.reset()
	if held != null:
		held.reset()
	if arms != null:
		arms.reset()
	_colors.clear()
	_foe_cols.clear()
	for k: String in FOE_COLORS:
		_foe_cols[k] = Color.html(str(FOE_COLORS[k]))


## The stage's ground painting, sky, fog, sun and ambient light (StageLook).
func _set_look(stage: int) -> void:
	look = StageLook.of(stage)
	_moon = false
	# three.js r149 clears to the sky's linear value unencoded: the sky shows darker than its hex value.
	var sky: Color = look.sky.srgb_to_linear()
	env.background_color = Color(sky.r, sky.g, sky.b)
	# The Godot-lit shapes (the plain foes, the capsule hero) under about the same light as the rest.
	env.ambient_light_color = look.ambient
	env.ambient_light_energy = look.ambient_k
	sun.light_color = look.sun
	sun.light_energy = look.sun_k
	var from: Vector3 = look.sun_from.normalized() if look.sun_from.length() > 0.001 else Vector3.UP
	sun.basis = Basis.looking_at(-from, Vector3.FORWARD if absf(from.y) > 0.999 else Vector3.UP)
	ground_mat.set_shader_parameter("paint", look.ground)
	ground_mat.set_shader_parameter("has_paint", 1.0 if look.ground != null else 0.0)
	ground_mat.set_shader_parameter("veil", look.veil)
	ground_mat.set_shader_parameter("tile", look.tile)
	ground_mat.set_shader_parameter("base_col", look.veil)
	ground_mat.set_shader_parameter("patch_col", look.patch)
	ground_mat.set_shader_parameter("patch_k", look.patch_k)
	ground_mat.set_shader_parameter("dark", look.dark)
	ground_mat.set_shader_parameter("grade", look.grade)
	for m: ShaderMaterial in look_mats:
		LookShader.set_stage(m, look)
	emblem.set_look(look)
	figure.set_look(look)
	crowd.set_look(look)
	masters.set_look(look)
	env.glow_intensity = look.bloom
	post.set_look(look)
	_set_fog(true)


## The fog starts and ends at the stage's shares of the camera's distance (r3core.js: fogK). The materials are
## given it only when it changes (or force: a new stage, a new hero model); a master's model takes it when built.
func _set_fog(force: bool = false) -> void:
	var fog: Vector2 = Vector2(_cam_dist * look.fog_near, _cam_dist * look.fog_far)
	if fog == _fog_set and not force:
		return
	_fog_set = fog
	for m: ShaderMaterial in look_mats:
		LookShader.set_fog(m, fog.x, fog.y)
	figure.set_fog(fog.x, fog.y)
	masters.set_fog(fog.x, fog.y)


## The hero's own weapon: the signature art of the hero (Armory.start gives it at the start).
static func _signature(f: Fight, hero_i: int) -> String:
	for id: String in f.data.art_order:
		var a: Dictionary = f.data.arts[id]
		if a.get("signature", false) == true and Armory._hero_of(a) == hero_i:
			return id
	return ""


## Puts the hero's model on once the lobby's loader has it. The lobby has normally loaded it, since it shows the
## chosen hero; the fight asks for nothing itself (the loader makes no model while a fight runs).
func _take_model() -> void:
	if models == null or figure.has_model() or _hero_i < 0:
		return
	var file: String = LobbyScene.hero_model(_hero_i)
	if file == "" or not models.has(file):
		return
	var m: HeroModels.Model = models.want(file, LobbyScene.hero_clip(_hero_i))
	if m != null:
		figure.set_model(m)
		_set_fog(true)


## Begins the warm-up: one of every mesh and material the fight draws, and the feedback's numbers and texts, drawn a
## part at a time (warm_frame) while something covers the world (the lobby, or the "Preparing the world" screen), so
## that no frame of a fight stops to compile them (r3core.js does the same behind its lobby, r3Prewarm). In the web
## build the first fight's first frame took over 6 s without it.
func prewarm() -> void:
	_set_look(0)
	ground.position = Vector3.ZERO
	hero_mat.albedo_color = Color(0.8, 0.8, 0.8)
	hero_node.position = Vector3.ZERO
	var eye: Vector3 = Vector3(0.0, sin(PITCH) * 1000.0, cos(PITCH) * 1000.0)
	camera.transform = Transform3D(Basis.looking_at(Vector3(0.0, 18.0, 0.0) - eye, Vector3.UP), eye)
	camera.fov = FOV
	zones.show_grains(false, false)
	warming = WARM_PARTS


## The next part of the warm-up, drawn this frame alone (warm_rest after it), and its end after the last.
func warm_frame() -> void:
	warming -= 1
	if warming <= 0:
		end_prewarm()
		return
	_warm_clear()
	visible = true
	_warm_draw(WARM[WARM_PARTS - 1 - warming])


## Between two parts the world is hidden, so the lobby in front of it runs at its own speed.
func warm_rest() -> void:
	if warming > 0:
		visible = false


## How much of the warm-up is done (0 to 1).
func warm_share() -> float:
	return 1.0 - float(warming) / float(WARM_PARTS)


func _warm_draw(part: String) -> void:
	var all: bool = part == "all"
	ground.visible = all or part == "ground"
	emblem.plate.visible = all or part == "emblem"
	emblem.text.visible = all or part == "glyph"
	hero_node.visible = all or part == "lit"
	match part:
		"solid":
			_warm_batch(ball)
		"sprite":
			_warm_batch(disc)
		"light":
			masters.warm(true)
		"lit copies":
			# On copies (a fallback foe, a chest) it is another set of programs than on a single shape ("lit").
			_warm_batch(box)
		"props":
			_warm_props()
		"hero":
			_warm_hero()
		"shell":
			figure.ward.visible = true
		"foes":
			crowd.warm(true, false)
		"ink":
			crowd.warm(true)
		"ribbon", "light ribbon", "cut":
			art.warm(true)
			for b: ViewBatch in art.batches():
				b.node.visible = art.is_ribbon(b, part == "light ribbon") if part != "cut" else b == art.cut
		"zones", "grains", "light grains":
			zones.warm(true)
			zones.show_grains(part == "light grains", part == "grains")
		"tele", "wind":
			tele.warm(true)
			tele.wind.visible = part == "wind"
		"metal", "clone":
			held.warm(true)
			if part == "metal":
				held.show_metal()
		"crest":
			shots.warm(true)
		"glass":
			arms.warm(true)
		"text":
			fx.warm(true)
		"all":
			for b: ViewBatch in _batches:
				_warm_batch(b)
			_warm_props()
			_warm_hero()
			figure.ward.visible = true
			crowd.warm(true)
			masters.warm(true)
			shots.warm(true)
			art.warm(true)
			zones.warm(true)
			zones.show_grains(true, true)
			tele.warm(true)
			held.warm(true)
			arms.warm(true)
			fx.warm(true)


func _warm_batch(b: ViewBatch) -> void:
	b.begin()
	b.add(-150.0 + 60.0 * _batches.find(b), 10.0, 0.0, 20.0, 20.0, 20.0, 0.0, Color(1.0, 1.0, 1.0, 0.6))
	b.end()


## Every prop shares one shader: one of them compiles it for all.
func _warm_props() -> void:
	var pb: ViewBatch = prop_batches[":cyl"]
	pb.begin()
	pb.add(120.0, 0.0, 0.0, 20.0, 30.0, 20.0, 0.0, Color.WHITE)
	pb.end()


func _warm_hero() -> void:
	_warm_node = HeroFigure.warm_node()
	add_child(_warm_node)


## What a part drew taken away.
func _warm_clear() -> void:
	ground.visible = true
	emblem.plate.visible = true
	emblem.text.visible = true
	hero_node.visible = true
	if _warm_node != null:
		_warm_node.queue_free()
		_warm_node = null
	figure.ward.visible = false
	fx.warm(false)
	for b: ViewBatch in art.batches():
		b.node.visible = b.shown() > 0
	art.warm(false)
	zones.warm(false)
	zones.show_grains(false, false)
	tele.warm(false)
	held.warm(false)
	arms.warm(false)
	crowd.warm(false)
	masters.warm(false)
	shots.warm(false)
	for b: ViewBatch in _batches:
		b.begin()
		b.end()
	_clear_props()


## Ends the warm-up: the world is empty and hidden again.
func end_prewarm() -> void:
	warming = 0
	_warm_clear()
	zones.show_grains(true, true)
	visible = false


func _notification(what: int) -> void:
	# A CanvasLayer does not hide with the Node3D above it.
	if what == NOTIFICATION_VISIBILITY_CHANGED and post != null:
		post.visible = visible


func _clear_props() -> void:
	for type: String in prop_batches:
		var pb: ViewBatch = prop_batches[type]
		pb.begin()
		pb.end()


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
		for u: Dictionary in f.data.all_unions():
			if str(u.get("id")) == source and u.has("color"):
				out = Color.html(str(u["color"]))
	_colors[source] = out
	return out


## Notes the hits of a step's events (the foe flashes for a moment) and passes them to the feedback.
func note_events(f: Fight, evs: Array[Dictionary]) -> void:
	fx.take(f, evs)
	if arms != null:
		arms.hear(f, evs)
	for ev: Dictionary in evs:
		var type: String = str(ev["type"])
		if type == "hit":
			var e: Foe = ev["foe"]
			if e != null:
				_hit_at[e.id] = f.steps
		elif type == "vfx" and str(ev["source"]) == "goldbell" and zones != null:
			zones.flash_bell()
		elif type == "fire" and _sig != "" and str(ev["source"]) == _sig and ev["hero"] == f.heroes[0]:
			# The strike plays over about two thirds of the weapon's wait (r3heroes.js, the 'fire' hook).
			var h: FightHero = f.heroes[0]
			var w: WeaponState = h.ws.get(_sig)
			var wait: float = w.t if w != null else 0.0
			_strike_for = clampf(wait * 0.65, 0.36, 0.56)


func update(f: Fight, real_dt: float) -> void:
	var t0: int = Time.get_ticks_usec()
	_clock += real_dt
	var h: FightHero = f.heroes[0]
	if prof.size() != PROF_NAMES.size():
		prof.resize(PROF_NAMES.size())
	prof_frames += 1
	_lap_us = t0
	fx.step(real_dt)
	_lap(0)
	_place_camera(h, real_dt)
	if f.moon != _moon:
		_moon = f.moon
		sun.light_color = look.moon_sun if f.moon else look.sun
		env.ambient_light_color = look.moon_ambient if f.moon else look.ambient
		for m: ShaderMaterial in look_mats:
			LookShader.set_moon(m, look, f.moon)
		figure.set_moon(f.moon)
		masters.set_moon(f.moon)
	_set_fog()
	ground.position = Vector3(floorf(_cam_x / GROUND_TILE / 2.0) * GROUND_TILE * 2.0, 0.0,
			floorf(_cam_y / GROUND_TILE / 2.0) * GROUND_TILE * 2.0)
	# The hero's model, posed on the fight's time (still while a card is chosen); the capsule until it has come,
	# turned to face its way, flickering while it cannot be hurt, lighter in a Wind Step.
	var fdt: float = clampf(float(f.steps - _last_steps) * f.dt, 0.0, 0.1)
	_last_steps = f.steps
	_model_wait -= real_dt
	if _model_wait <= 0.0:
		_model_wait = 1.0
		_take_model()
	_lap(1)
	figure.pose(f, h, fdt, real_dt, float(f.steps) * f.dt, _strike_for)
	_strike_for = 0.0
	hero_node.position = Vector3(h.x, 0.0, h.y)
	hero_node.rotation = Vector3(0.0, -atan2(h.dy, h.dx), 0.0)
	hero_node.visible = not figure.has_model() and h.alive() \
			and not (h.inv > 0.0 and h.dash <= 0.0 and fmod(_clock, 0.16) < 0.05)
	hero_body.scale = Vector3(1.15, 0.9, 1.15) if h.dash > 0.0 else Vector3.ONE
	_lap(2)
	for b: ViewBatch in _batches:
		b.begin()
	art.begin(camera)
	if tele != null:
		tele.lite = fx.lite
		tele.begin(float(f.steps) * f.dt)
	_draw_hero_marks(f, h)
	_draw_terrain(f)
	_draw_drops(f)
	_lap(3)
	_draw_foes(f, h, fdt, real_dt)
	_lap(4)
	_draw_attacks(f)
	_lap(5)
	_draw_hero_side(f)
	_lap(6)
	if held != null:
		held.draw(h, fdt, float(f.steps) * f.dt, figure.hand(_hero_i))
	if arms != null:
		arms.begin()
		arms.draw(f, h, figure.hand(_hero_i), fdt, float(f.steps) * f.dt)
	_lap(7)
	if zones != null:
		zones.draw(f, h, _clock, real_dt)
	_lap(8)
	shots.draw(f, self, float(f.steps) * f.dt, PITCH)
	_lap(9)
	_draw_event(f, h)
	_lap(10)
	fx.draw3d(self)
	if arms != null:
		arms.finish()
	_lap(11)
	if tele != null:
		tele.finish(f, _clock, real_dt, _cam_x, _cam_y)
	_lap(12)
	for b: ViewBatch in _batches:
		b.end()
	art.end()
	_lap(13)
	if _hit_at.size() > 2000:
		var old: Array = []
		for k: Variant in _hit_at:
			var at: int = _hit_at[k]
			if f.steps - at > 10:
				old.append(k)
		for k: Variant in old:
			_hit_at.erase(k)
	last_ms = float(Time.get_ticks_usec() - t0) / 1000.0


func _lap(i: int) -> void:
	var now: int = Time.get_ticks_usec()
	prof[i] += now - _lap_us
	_lap_us = now


func _place_camera(h: FightHero, real_dt: float) -> void:
	var size: Vector2 = get_viewport().get_visible_rect().size if is_inside_tree() else Vector2(1280.0, 720.0)
	var aspect: float = size.x / size.y if size.y > 0.0 else 16.0 / 9.0
	post.set_aspect(aspect)
	var tv: float = tan(deg_to_rad(FOV) / 2.0)
	var dist: float = clampf(1280.0 * 0.92 / (2.0 * tv * aspect), 650.0, 2200.0) * zoom
	_cam_dist = dist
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
	for type: String in prop_batches:
		var pb0: ViewBatch = prop_batches[type]
		pb0.begin()
	if ter.on:
		_draw_props(f, ter)
	for type: String in prop_batches:
		var pb1: ViewBatch = prop_batches[type]
		pb1.end()
	if not ter.on:
		return
	for p: Terrain.Pool in ter.pools:
		disc.add(p.x, 1.0, p.y, p.r, 1.0, p.r, 0.0, Color(1.0, 0.45, 0.15, 0.35))


## The solids and breakables as their models: a model's x and z units are the solid's radius (a box: its half
## length and depth before its quarter turn), its y unit the height. A struck breakable flashes and squashes.
func _draw_props(f: Fight, ter: Terrain) -> void:
	var none: Color = Color(0.0, 0.0, 0.0, 0.0)
	for s: Terrain.Solid in ter.solids:
		if s.shattered:
			continue
		shown_solids += 1
		var boxed: bool = s.shape == 1
		var pb: ViewBatch = _prop_batch(s.type, boxed)
		if boxed:
			var turned: bool = absf(sin(s.rot)) > 0.5
			pb.add(s.x, 0.0, s.y, s.hh if turned else s.hw, s.h, s.hw if turned else s.hh, -s.rot, Color.WHITE)
		else:
			pb.add_basis(Basis(Vector3.UP, -s.yaw).scaled(Vector3(s.r, s.h, s.r)), s.x, 0.0, s.y, Color.WHITE, none)
	for b: Terrain.Breakable in ter.breaks:
		if b.dead:
			continue
		shown_breaks += 1
		var pb: ViewBatch = _prop_batch(b.type, false)
		var k: float = clampf(1.0 - float(f.steps - b.hit_step) / 4.0, 0.0, 1.0) if b.hit_step >= 0 else 0.0
		var wide: float = b.r * (1.0 + 0.08 * k)
		var yaw: float = float(b.id % 7) * 0.9
		pb.add_basis(Basis(Vector3.UP, yaw).scaled(Vector3(wide, b.h * (1.0 - 0.15 * k), wide)), b.x, 0.0, b.y,
				Color.WHITE, Color(k, 0.0, 0.0, 0.0))


func _prop_batch(type: String, boxed: bool) -> ViewBatch:
	var pb: Variant = prop_batches.get(type, null)
	if pb is ViewBatch:
		return pb
	return prop_batches[":box"] if boxed else prop_batches[":cyl"]


## r3fx.js r3xDrops uses a unit octahedron (two four-sided pyramids) for qi and chest sparks.
static func _crystal_mesh() -> ArrayMesh:
	var arrays: Array = []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.UP, Vector3.DOWN, Vector3.RIGHT,
			Vector3.BACK, Vector3.LEFT, Vector3.FORWARD])
	arrays[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2,
			1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5])
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## The browser's pickup scale (r3xU) applies to meshes and halos, but not beams.
const PICKUP_SCALE: float = 1.4


func _draw_qi(d: Drop, phase: float) -> void:
	var s: float = (4.6 + minf(4.0, d.value * 0.45)) * PICKUP_SCALE
	var h: float = 13.0 + sin(_clock * 3.0 + phase) * 2.5
	var spin: float = _clock * 2.2 + phase
	crystal.add(d.x, h, d.y, s * 0.62, s * 1.2, s * 0.62, spin, Color("#81ffe1"))
	crystal.add(d.x, h + s * 0.35, d.y, s * 0.28, s * 0.5, s * 0.28, spin, Color.WHITE)
	if not fx.lite or d.value > 3.0:
		art.halo(d.x, h, d.y, s * 2.0, Color("#60ffcd"), 0.35)


func _draw_chest(x: float, z: float, phase: float) -> void:
	var u: float = PICKUP_SCALE
	var gold: Color = Color("#e8bf62")
	var pulse: float = sin(_clock * 5.0 + phase)
	# Scale the offsets with the pieces so that the lid stays on its back hinge and the gold lining shows.
	var hinge: Vector3 = Vector3(x, 16.0 * u, z - 11.0 * u)
	var tilt: Basis = Basis(Vector3.RIGHT, -0.62 - sin(_clock * 2.0 + phase) * 0.07)
	var lid: Vector3 = hinge + tilt * Vector3(0.0, 3.5 * u, 11.0 * u)
	box.add(x, 8.0 * u, z, 30.0 * u, 16.0 * u, 22.0 * u, 0.0, Color("#5b2c1c"))
	box.add_basis(tilt.scaled_local(Vector3(30, 7, 22) * u), x, lid.y, lid.z, Color("#8a4526"), Color.WHITE)
	for side: float in [-10.0, 10.0]:
		var bx: float = x + side * u
		box.add(bx, 8.0 * u, z, 3.6 * u, 16.6 * u, 22.6 * u, 0.0, gold)
		box.add_basis(tilt.scaled_local(Vector3(3.6, 7.6, 22.6) * u), bx, lid.y, lid.z, gold, Color.WHITE)
	box.add(x, 16.4 * u, z + 10.5 * u, 30.4 * u, 1.6 * u, 1.6 * u, 0.0, gold)
	box.add(x, 16.6 * u, z, 25.0 * u, 0.8 * u, 17.0 * u, 0.0, Color("#ffe39a"))
	art.halo(x, 22.0 * u, z, (92.0 + pulse * 8.0) * u, Color("#ffd27a"), 0.8)
	art.beam(x, hinge.y, z, 4.5, 200.0, Color("#ffda79"), 0.35 + 0.06 * pulse)
	if not fx.lite:
		for j: int in 4:
			var rise: float = fmod(_clock * 0.7 + j * 0.25, 1.0)
			var a: float = j * 1.9 + _clock
			crystal.add(x + cos(a) * 9.0 * (1.0 - rise * 0.4), 18.0 * u + rise * 50.0, z + sin(a) * 5.0,
					1.8 * u, 2.8 * u, 1.8 * u, a, Color("#ffeaa8") * (1.0 - rise))


func _draw_drops(f: Fight) -> void:
	shown_drops = 0
	for d: Drop in f.drops:
		shown_drops += 1
		if d.type == "qi":
			_draw_qi(d, d.x * 0.05 + d.y * 0.03)
			continue
		if d.type == "chest":
			_draw_chest(d.x, d.y, d.x * 0.05 + d.y * 0.03)
			continue
		var c: Color = Color.html(str(DROP_COLORS.get(d.type, "#ffffff")))
		match d.type:
			"jade", "bun":
				ball.add(d.x, 10.0, d.y, 8.0, 8.0, 8.0, 0.0, c)
			"vortex":
				ring.add(d.x, 4.0, d.y, 18.0, 4.0, 18.0, 0.0, c)
				ball.add(d.x, 10.0, d.y, 7.0, 7.0, 7.0, 0.0, c)
			"page", "talisman":
				box.add(d.x, 6.0, d.y, 14.0, 3.0, 18.0, _clock * 2.0, c)
			_:
				box.add(d.x, 10.0, d.y, 13.0, 13.0, 13.0, _clock * 2.0, c)
				ring.add(d.x, 2.0, d.y, 16.0, 2.0, 16.0, 0.0, Color(c, 0.6))


func _draw_foes(f: Fight, h: FightHero, fdt: float, real_dt: float) -> void:
	shown_foes = 0
	shown_plain = 0
	var gold: Color = Color(1.0, 0.82, 0.25)
	var t: float = float(f.steps) * f.dt
	crowd.begin(f, t, fdt, h.x, h.y, _cam_x, _cam_y, 1280.0, 720.0, soft, ball, PITCH)
	masters.update(f, fdt, real_dt, t, PITCH, _hit_at, soft, ring)
	for e: Foe in f.foes:
		if e.dead or e.gone:
			continue
		if masters.pending.has(e.id):
			continue
		shown_foes += 1
		var kname: String = e.kind.name
		if MasterView.draws(e) and masters.has_model(e):
			if e.boss:
				_draw_wind(f, e)
			continue
		if not e.boss and kname != "rival":
			var stunned: bool = e.statuses != null and e.statuses.has("stun")
			var slowed: bool = e.statuses != null and (e.statuses.has("slow") or e.statuses.has("ice"))
			var struck: int = _hit_at.get(e.id, -100000)
			var since: float = float(f.steps - struck) * f.dt
			if crowd.add(e, since, stunned, slowed):
				continue
		shown_plain += 1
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
	crowd.finish()
	shown_models = crowd.drawn + masters.shown_models
	shown_culled = crowd.culled


## A master's wind-up: where the move he is about to make will land.
func _draw_wind(f: Fight, e: Foe) -> void:
	if tele != null and tele.cast(f, e):
		return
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
		if tele != null and tele.hazard(f, a):
			continue
		var warn: bool = a.delay > 0.0
		match a.shape:
			Attack.Shape.SHOT:
				if shots.on:
					continue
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


## Under the hero: its blob shadow, the halo ring in its colour with a faint disc inside, breathing; around it, the
## motes of an awakened weapon (r3heroes.js r3hBuild, r3hFrame).
func _draw_hero_marks(f: Fight, h: FightHero) -> void:
	var col: Color = hero_mat.albedo_color
	var t: float = float(f.steps) * f.dt
	soft.add(h.x, 0.9, h.y, 46.0, 1.0, 40.0, 0.0, Color(look.shadow, 0.5))
	var pulse: float = 1.0 + sin(t * 2.4) * 0.03
	soft.add(h.x, 2.0, h.y, 92.0 * pulse, 1.0, 92.0 * pulse, 0.0, Color(col, 0.12))
	disc.add(h.x, 2.1, h.y, 28.75 * pulse, 0.2, 28.75 * pulse, 0.0, Color(col, 0.12))
	ring.add(h.x, 2.2, h.y, 31.25 * pulse, 1.0, 31.25 * pulse, 0.0, Color(col, 0.8))
	if h.armory != null and not h.armory.awake.is_empty():
		for j: int in 7:
			var a: float = t * 2.0 + float(j) * TAU / 7.0
			var r: float = 4.5 + sin(t * 5.0 + float(j)) * 1.0
			ball.add(h.x + sin(a) * 44.0, 30.0 + sin(t * 3.0 + float(j) * 1.7) * 10.0, h.y + cos(a) * 44.0, r, r, r, 0.0,
					Color(col, 0.9))


func _draw_hero_side(f: Fight) -> void:
	shown_hero_shots = 0
	shown_zones = 0
	for a: Attack in f.hero_shots:
		if a.ended:
			continue
		shown_hero_shots += 1
		if shots.on:
			continue
		var c: Color = source_color(f, a.source)
		var r: float = clampf(a.r, 4.0, 40.0)
		ball.add(a.x, 26.0 if a.lob else 18.0, a.y, r, r * 0.6, r, 0.0, c)
	for a: Attack in f.hero_zones:
		if a.ended:
			continue
		shown_zones += 1
		if (zones != null and zones.has_look(a.look)) or (arms != null and arms.has_look(a.look)):
			continue
		var c: Color = source_color(f, a.source)
		disc.add(a.x, 0.8, a.y, a.r, 1.0, a.r, 0.0, Color(c, 0.22))
		ring.add(a.x, 2.0, a.y, a.r, 1.5, a.r, 0.0, Color(c, 0.55))


func _draw_event(f: Fight, h: FightHero) -> void:
	var s: StageEvent = f.ev
	if s == null:
		return
	if tele != null and tele.event(f, h):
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
