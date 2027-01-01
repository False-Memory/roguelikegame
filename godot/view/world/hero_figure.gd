class_name HeroFigure
extends Node3D
## The hero in the fight as the browser game draws it (r3heroes.js, r3hero-clips.js): the hero's animated model,
## copied from the one the lobby has loaded (HeroModels), turned smoothly to where the hero goes, playing the clip
## of what the hero does (Idle, Steady Run, Dash, a strike when the hero's own weapon fires, Knocked Back when hurt,
## Victory or Defeat at the end), flashing red when hit, with dash afterimages and the ward's bubble. Until the
## model has come (or when it cannot), the world draws its capsule instead (has_model false); the bubble shows for
## either. Lit by the stage's light in its own shader (LookShader). It only reads the fight.

## Clip of each pose (r3hero-clips.js r3ClipModes).
const MODES: Dictionary = {"idle": "Idle", "run": "Steady Run", "dash": "Dash", "victory": "Victory",
	"defeat": "Defeat", "hurt": "Knocked Back"}
## The clips a model must have to be used (r3ClipRequest).
const NEEDS: Array[String] = ["Idle", "Steady Run", "Dash", "Victory", "Defeat", "Knocked Back", "Attacking",
	"Running Attack"]
const HURT_COLOR: Color = Color(1.0, 0.380392, 0.27451)
const GHOSTS: int = 4

const SHADER: String = """shader_type spatial;
render_mode unshaded, cull_disabled;
uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D orm : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec4 tint : source_color = vec4(1.0);
uniform float metal = 0.0;
uniform vec3 flash = vec3(0.0);
uniform float fade = 1.0;
// 1 for a one-sided glTF material (the masters' bodies and props): a triangle wound the wrong way keeps its own
// normal instead of Godot's flipped one, else about one in ten of a master's triangles shows dark.
uniform float one_side = 0.0;
%s
void fragment() {
	// Fading out (a master's death): a share of the pixels left out, so the body stays opaque and sorted.
	if (fade < 0.999 && fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715)))) >= fade) {
		discard;
	}
	vec4 a = texture(tex, UV) * tint;
	float m = metal * texture(orm, UV).b;
	vec3 nv = one_side > 0.5 && !FRONT_FACING ? -NORMAL : NORMAL;
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(nv, 0.0)).xyz);
	// A metal part's colour is mostly what it reflects, which nothing here gives: kept at a quarter of its light.
	vec3 hdr = a.rgb * l_light(n) * (1.0 - 0.75 * m) + flash;
	ALBEDO = l_finish(hdr, -VERTEX.z);
}
"""

static var _shader: Shader = null

var file: String = ""
var model: Node3D = null
var player: AnimationPlayer = null
var skeleton: Skeleton3D = null
var _hand_skel: Skeleton3D = null
var _hand_hero: int = -1
var _hand_bone: int = -1
## The materials made for the model (the hurt flash is set on each) and the stage's light given to them.
var mats: Array[ShaderMaterial] = []
var active: String = ""
var clip_t: float = 0.0
var clip_speed: float = 1.0
var clip_loop: bool = true
var yaw: float = 0.0
var yaw_set: bool = false
var flash_t: float = 0.0
var last_hp: float = -1.0
var over_t: float = 0.0
var strikes: Dictionary = {"Attacking": 0, "Running Attack": 0}
var ward: MeshInstance3D
var ward_mat: ShaderMaterial
var ward_was: bool = false
var pop: float = 0.0
var ghosts: Array[Node3D] = []
var ghost_age: PackedFloat32Array = PackedFloat32Array()
var ghost_mats: Array[ShaderMaterial] = []
var ghost_t: float = 0.0
var color: Color = Color.WHITE
## The model's colours times this (the rival's dark copy: r3hero-clips.js opts.dark), and whether a dash leaves
## afterimages (the hero's own figure).
var dark: Color = Color.WHITE
var afterimages: bool = true
var _look: StageLook = null
var _moon: bool = false


func _init() -> void:
	name = "HeroFigure"
	ward_mat = FxShader.shell(FxShader.Shell.WARD)
	ward = MeshInstance3D.new()
	var sm: SphereMesh = SphereMesh.new()
	sm.radius = 42.0
	sm.height = 84.0
	sm.radial_segments = 24
	sm.rings = 12
	ward.mesh = sm
	ward.material_override = ward_mat
	ward.position = Vector3(0.0, 34.0, 0.0)
	ward.visible = false
	add_child(ward)


static func shader() -> Shader:
	if _shader == null:
		_shader = Shader.new()
		_shader.code = SHADER % LookShader.CHUNK
	return _shader


## The bone of each hero's right hand (r3hero-clips.js r3ClipHands), by the hero's number.
const HANDS: Array[int] = [29, 24, 28, 8, 16, 10, 28]


## Where the model's right hand is in the world (r3heroes.js r3hHand): its height is y. ZERO without a model.
func hand(hero_i: int) -> Vector3:
	if skeleton == null or hero_i < 0 or hero_i >= HANDS.size():
		return Vector3.ZERO
	if skeleton != _hand_skel or hero_i != _hand_hero:
		_hand_skel = skeleton
		_hand_hero = hero_i
		_hand_bone = skeleton.find_bone("bone_%d" % HANDS[hero_i])
	if _hand_bone < 0:
		return Vector3.ZERO
	var t: Transform3D = skeleton.get_bone_global_pose(_hand_bone)
	var n: Node3D = skeleton
	while n != null and n != self:
		t = n.transform * t
		n = n.get_parent() as Node3D
	return transform * t.origin


func has_model() -> bool:
	return model != null


## Whether a loaded model can be used: every clip the fight plays (r3ClipRequest refuses a model without them).
static func usable(src: HeroModels.Model) -> bool:
	if src == null or src.player == null or src.root == null:
		return false
	for c: String in NEEDS:
		if not src.player.has_animation(c):
			return false
	return true


## A new fight: the hero's colour, no model yet (set_model gives it), the stage's light.
func reset(hero_color: Color, look: StageLook) -> void:
	color = hero_color
	_look = look
	_moon = false
	drop_model()
	yaw_set = false
	flash_t = 0.0
	last_hp = -1.0
	over_t = 0.0
	ward_was = false
	pop = 0.0
	ghost_t = 0.0
	strikes = {"Attacking": 0, "Running Attack": 0}
	active = ""


func drop_model() -> void:
	for g: Node3D in ghosts:
		g.queue_free()
	ghosts.clear()
	ghost_mats.clear()
	ghost_age = PackedFloat32Array()
	if model != null:
		model.queue_free()
	model = null
	player = null
	skeleton = null
	_hand_skel = null
	_hand_hero = -1
	_hand_bone = -1
	mats.clear()
	file = ""


## Takes a copy of the lobby's model of the hero (its meshes, skins and clips are shared, not copied) and draws it
## with the fight's materials. False when the model lacks a clip the fight plays.
func set_model(src: HeroModels.Model) -> bool:
	if not usable(src):
		return false
	drop_model()
	var copy: Node3D = src.root.duplicate() as Node3D
	copy.transform = Transform3D.IDENTITY
	var p: AnimationPlayer = copy.find_child("AnimationPlayer", true, false) as AnimationPlayer
	if p == null:
		copy.free()
		return false
	p.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	p.stop()
	var made: Dictionary = {}
	for n: Node in copy.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for s: int in mi.mesh.get_surface_count():
			var from: Material = mi.get_surface_override_material(s)
			if from == null:
				from = mi.mesh.surface_get_material(s)
			if not made.has(from):
				made[from] = _material(from)
			mi.set_surface_override_material(s, made[from] as ShaderMaterial)
	for m: Variant in made.values():
		var sm: ShaderMaterial = m
		if dark != Color.WHITE:
			var tv: Variant = sm.get_shader_parameter("tint")
			var c: Color = tv if tv is Color else Color.WHITE
			sm.set_shader_parameter("tint", Color(c.r * dark.r, c.g * dark.g, c.b * dark.b, c.a))
		mats.append(sm)
	model = copy
	player = p
	for n: Node in copy.find_children("*", "Skeleton3D", true, false):
		skeleton = n as Skeleton3D
		break
	file = src.file
	add_child(model)
	if _look != null:
		set_look(_look)
	_make_ghosts()
	active = ""
	_play("Idle", 0.0)
	_advance(0.0)
	return true


## The fight's material for a model's surface: its colour picture and tint, its metal, lit by LookShader.
static func _material(src: Material) -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = shader()
	if src is BaseMaterial3D:
		var bm: BaseMaterial3D = src
		if bm.albedo_texture != null:
			m.set_shader_parameter("tex", bm.albedo_texture)
		m.set_shader_parameter("tint", bm.albedo_color)
		m.set_shader_parameter("metal", bm.metallic)
		m.set_shader_parameter("one_side", 1.0 if bm.cull_mode == BaseMaterial3D.CULL_BACK else 0.0)
		if bm.metallic_texture != null:
			m.set_shader_parameter("orm", bm.metallic_texture)
	elif src is ShaderMaterial:
		var sm: ShaderMaterial = src
		var tv: Variant = sm.get_shader_parameter("tex")
		if tv is Texture2D:
			m.set_shader_parameter("tex", tv)
		var cv: Variant = sm.get_shader_parameter("albedo_color")
		if cv is Color:
			m.set_shader_parameter("tint", cv)
		var mv: Variant = sm.get_shader_parameter("metallic")
		if mv is float:
			var mf: float = mv
			m.set_shader_parameter("metal", mf)
		elif mv is int:
			var mi_v: int = mv
			m.set_shader_parameter("metal", float(mi_v))
		m.set_shader_parameter("one_side", 1.0 if sm.get_meta("one_side", false) == true else 0.0)
		var ov: Variant = sm.get_shader_parameter("orm_tex")
		if ov is Texture2D:
			m.set_shader_parameter("orm", ov)
	return m


## The afterimages: copies of the model without its clips, posed by copying the hero's bones when one is left.
func _make_ghosts() -> void:
	if skeleton == null or not afterimages:
		return
	var gm: ShaderMaterial = FxShader.sprite(FxShader.Sprite.PLAIN, false)
	for i: int in GHOSTS:
		var g: Node3D = model.duplicate() as Node3D
		var gp: AnimationPlayer = g.find_child("AnimationPlayer", true, false) as AnimationPlayer
		if gp != null:
			gp.get_parent().remove_child(gp)
			gp.free()
		var m: ShaderMaterial = gm.duplicate() as ShaderMaterial
		for n: Node in g.find_children("*", "MeshInstance3D", true, false):
			var mi: MeshInstance3D = n
			for s: int in mi.mesh.get_surface_count():
				mi.set_surface_override_material(s, null)
			mi.material_override = m
		g.visible = false
		# In the world's space (the world sits at the origin), left where it was made.
		g.top_level = true
		add_child(g)
		ghosts.append(g)
		ghost_mats.append(m)
	ghost_age.resize(ghosts.size())
	ghost_age.fill(9.0)


## The stage's light for the model's materials.
func set_look(look: StageLook) -> void:
	_look = look
	for m: ShaderMaterial in mats:
		LookShader.set_stage(m, look)
		if _moon:
			LookShader.set_moon(m, look, true)


func set_moon(on: bool) -> void:
	_moon = on
	if _look == null:
		return
	for m: ShaderMaterial in mats:
		LookShader.set_moon(m, _look, on)


func set_fog(near: float, far: float) -> void:
	for m: ShaderMaterial in mats:
		LookShader.set_fog(m, near, far)


## A strike of the hero's own weapon over the pose (r3ClipModel strike): the four strike clips in turn, standing
## or running, played over duration seconds.
func strike(duration: float, moving: bool) -> void:
	var base: String = "Running Attack" if moving else "Attacking"
	var k: int = strikes[base]
	strikes[base] = k + 1
	var n: int = k % 4 + 1
	_play(base if n == 1 else "%s %d" % [base, n], duration)


## Poses the figure for a frame: dt the fight's time gone by (none while a card is chosen), real the frame's,
## t the fight's clock. strike_for: a strike's length when the hero's weapon fired this frame, else 0.
func pose(f: Fight, h: FightHero, dt: float, real: float, t: float, strike_for: float) -> void:
	position = Vector3(h.x, 0.0, h.y)
	# A fallen hero of a party lies where it fell, while the others fight on.
	var down: bool = f.coop != null and not h.alive()
	var over: bool = f.result != "" or down
	var moving: bool = h.moving or h.dash > 0.0
	if moving and (h.dx != 0.0 or h.dy != 0.0):
		var target: float = atan2(h.dx, h.dy)
		if not yaw_set:
			yaw = target
			yaw_set = true
		var d: float = wrapf(target - yaw, -PI, PI)
		yaw += d * (1.0 - exp(-(30.0 if h.dash > 0.0 else 14.0) * dt))
	elif not yaw_set:
		yaw = -1.1 if h.dx < 0.0 else 1.1
		yaw_set = true
	var hit: bool = last_hp >= 0.0 and h.hp < last_hp
	if hit:
		flash_t = 0.085 + dt
	last_hp = h.hp
	_ward(h, t, real if over else dt)
	if model == null:
		return
	model.rotation = Vector3(0.0, yaw, 0.0)
	var mode: String = "dash" if h.dash > 0.0 else ("run" if h.moving else "idle")
	var pdt: float = dt
	if over:
		over_t += real
		mode = "victory" if f.result == "won" and not down else "defeat"
		pdt = real
	else:
		over_t = 0.0
	if hit and not over and h.dash <= 0.0:
		_play("Knocked Back", 0.25)
	elif strike_for > 0.0 and not over and h.dash <= 0.0:
		strike(strike_for, h.moving)
	var k: float = minf(1.0, flash_t / 0.03) if flash_t > 0.0 else 0.0
	var fl: Color = HURT_COLOR.srgb_to_linear()
	for m: ShaderMaterial in mats:
		m.set_shader_parameter("flash", Vector3(fl.r, fl.g, fl.b) * k * 0.42)
	var striking: bool = active.begins_with("Attacking") or active.begins_with("Running Attack")
	var reacting: bool = active == "Knocked Back"
	var keep: bool = (mode == "idle" or mode == "run") and (striking or reacting) and _running()
	if not keep:
		_play(str(MODES.get(mode, "Idle")), 0.17 if mode == "dash" and active != "Dash" else 0.0)
	_advance(pdt)
	flash_t = maxf(0.0, flash_t - (real if over else dt))
	_afterimages(h, dt if not over else real)


## Poses a figure that is not the hero (the rival, r3bosses.js r3bApply): mode as r3ClipModes names it (an unknown
## one stands Idle), the clip moved on by dt.
func pose_mode(mode: String, dt: float) -> void:
	if model == null:
		return
	model.rotation = Vector3(0.0, yaw, 0.0)
	_play(str(MODES.get(mode, "Idle")), 0.17 if mode == "dash" and active != "Dash" else 0.0)
	_advance(dt)


func _play(clip: String, duration: float) -> void:
	if player == null or not player.has_animation(clip):
		return
	if duration <= 0.0 and clip == active:
		return
	active = clip
	clip_t = 0.0
	var span: float = player.get_animation(clip).length
	clip_speed = span / duration if duration > 0.0 and span > 0.0 else 1.0
	clip_loop = clip == "Idle" or clip == "Steady Run"
	player.play(clip)


func _running() -> bool:
	if player == null or active == "":
		return false
	return clip_loop or clip_t * clip_speed < player.get_animation(active).length


## Moves the clip on by dt and sets the pose (a looping clip wraps; any other holds its last frame).
func _advance(dt: float) -> void:
	if player == null or active == "":
		return
	clip_t += maxf(dt, 0.0)
	var span: float = player.get_animation(active).length
	var at: float = clip_t * clip_speed
	at = fmod(at, span) if clip_loop and span > 0.0 else minf(at, span)
	player.seek(at, true)


## The ward's bubble while the hero holds a ward, and its pop when it breaks.
func _ward(h: FightHero, t: float, dt: float) -> void:
	var on: bool = h.ward
	if ward_was and not on:
		pop = 0.32
	ward_was = on
	pop = maxf(0.0, pop - dt)
	if on or pop > 0.0:
		ward.visible = true
		var k: float = 1.0 + (1.0 - pop / 0.32) * 0.7 if pop > 0.0 else 1.0 + sin(t * 3.1) * 0.025
		ward.scale = Vector3(k, k, k)
		ward_mat.set_shader_parameter("alpha", pop / 0.32 if pop > 0.0 else 0.85)
		ward_mat.set_shader_parameter("time", t)
		ward.rotation = Vector3(0.0, t * 0.4, 0.0)
	else:
		ward.visible = false


## Dash afterimages: a copy of the pose every 45 ms of a dash, fading over a quarter second (r3hFrame).
func _afterimages(h: FightHero, dt: float) -> void:
	if ghosts.is_empty():
		return
	ghost_t -= dt
	if h.dash > 0.0 and dt > 0.0 and ghost_t <= 0.0:
		ghost_t = 0.045
		var oldest: int = 0
		for i: int in ghosts.size():
			if ghost_age[i] > ghost_age[oldest]:
				oldest = i
		var g: Node3D = ghosts[oldest]
		var gs: Skeleton3D = null
		for n: Node in g.find_children("*", "Skeleton3D", true, false):
			gs = n as Skeleton3D
			break
		if gs != null and skeleton != null:
			for b: int in mini(gs.get_bone_count(), skeleton.get_bone_count()):
				gs.set_bone_pose(b, skeleton.get_bone_pose(b))
		g.transform = Transform3D(Basis(Vector3.UP, yaw), position)
		ghost_age[oldest] = 0.0
		g.visible = true
	for i: int in ghosts.size():
		var g: Node3D = ghosts[i]
		if not g.visible:
			continue
		ghost_age[i] += dt
		var k: float = 1.0 - ghost_age[i] / 0.25
		if k <= 0.0:
			g.visible = false
			continue
		ghost_mats[i].set_shader_parameter("col", Color(color, 0.42 * k))


## The figure's materials on a skinned triangle and an afterimage, for the world's warm-up (each shader compiles when
## first drawn; the ward is a part of its own). Free it after.
static func warm_node() -> Node3D:
	var box: Node3D = Node3D.new()
	box.name = "HeroWarm"
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-5, 0, 0), Vector3(5, 0, 0), Vector3(0, 10, 0)])
	arr[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK])
	arr[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 1), Vector2(1, 1), Vector2(0.5, 0)])
	arr[Mesh.ARRAY_BONES] = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
	arr[Mesh.ARRAY_WEIGHTS] = PackedFloat32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var sk: Skeleton3D = Skeleton3D.new()
	sk.add_bone("root")
	box.add_child(sk)
	var gm: ShaderMaterial = FxShader.sprite(FxShader.Sprite.PLAIN, false)
	gm.set_shader_parameter("col", Color(1.0, 1.0, 1.0, 0.05))
	var x: float = -40.0
	for m: Material in [_material(null), gm]:
		var mi: MeshInstance3D = MeshInstance3D.new()
		mi.mesh = mesh
		var skin: Skin = Skin.new()
		skin.add_bind(0, Transform3D.IDENTITY)
		mi.skin = skin
		mi.material_override = m
		mi.position = Vector3(x, 0.0, 0.0)
		x += 20.0
		sk.add_child(mi)
		mi.skeleton = NodePath("..")
	return box
