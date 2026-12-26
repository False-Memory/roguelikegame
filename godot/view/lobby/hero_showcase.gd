class_name HeroShowcase
extends Control
## The chosen hero's animated figure beside the menu (src/view3d/r3lobby.js): on the Courtyard it stands on the
## terrace and sways ("court"); on the Wanderers page it turns by itself in its box ("hero"). A drag (the mouse
## or one finger) turns it, a fling keeps turning and slows, and after a moment the idle motion comes back; a new
## hero eases in. A halo in the hero's colour behind it, a soft shadow under it, mist at its feet, motes rising and
## leaves in the hero's colours drifting past. Until its model has come (HeroModels: fetched on first need, never
## part of the download), or when it cannot be had, the hero's portrait stands in its place.
##
## Drawn in its own 3D world in a viewport of its own (the fight's world is not touched), shown as a picture that
## takes no input; the drag is taken by grip, a separate Control the lobby lays over the menu where the figure
## stands, so the menu's buttons around it keep every click and tap, and a drag on the figure never scrolls the
## page (group "touch_drags", TouchInput.list_under). What it looks like is data (data/view/lobby_scene.json
## "showcase"; each hero's model, clip and leaf colours in data/account/roster.json).

const LOCK_SHADER: String = """shader_type canvas_item;
uniform float grey = 0.0;
uniform float dark = 1.0;
void fragment() {
	vec4 c = texture(TEXTURE, UV);
	float l = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
	COLOR = vec4(mix(c.rgb, vec3(l), grey) * dark, c.a) * COLOR;
}
"""
## The pixel density the figure is drawn at, at most (r3lobby.js: the device's, capped at 2).
const MAX_DENSITY: float = 2.0

## "court" or "hero" (lobby_scene.json showcase.kinds), "" while not shown.
var kind: String = ""
var hero: int = -1
var locked: bool = false
## The models' loader: the lobby's, which stays put when the figure moves between the pages (a download moved out of
## the tree is cut off), or the showcase's own.
var models: HeroModels
## The figure's 3D world, drawn into sub and shown by pic.
var sub: SubViewport
var pic: TextureRect
## The hero's portrait while the model has not come (or could not be had).
var fallback: HeroPortrait = null
## The Control that takes the drags (the lobby places it above the menu, over where the figure stands).
var grip: Grip
## The caption under the Wanderers box (style.css .hero-big.r3l-live::after "drag").
var caption: Label
## The model on show (null while its portrait is shown).
var model: HeroModels.Model = null
## The turntable (r3lobby.js r3lS): the drag's turn, the fling's speed, seconds since the last drag, the new hero's
## ease, the clock.
var yaw: float = 0.0
var vel: float = 0.0
var idle: float = 9.0
var pop: float = 1.0
var t: float = 0.0
var dragging: bool = false
var _drag_x: float = 0.0
var _drag_us: int = 0
## The width the drag is measured against (the figure's drawn width, in the menu's pixels).
var drag_w: float = 300.0
## Tests: the model is asked for outside the tree too (a lobby a test builds by hand loads none).
var load_outside: bool = false
## Frames drawn and the slowest step (ms; the web check reads them).
var steps: int = 0
var step_worst_ms: float = 0.0

var _sd: Dictionary = {}
var _cfg: Dictionary = {}
var _turn: Node3D
var _camera: Camera3D
var _rim: DirectionalLight3D
var _halo: MeshInstance3D
var _shade: MeshInstance3D
var _mist: Array[MeshInstance3D] = []
var _mist_d: Array[PackedFloat32Array] = []
var _motes: Array[MeshInstance3D] = []
var _motes_d: Array[PackedFloat32Array] = []
var _leaves: Array[MeshInstance3D] = []
var _leaf_d: Array[PackedFloat32Array] = []
var _fit_key: Array = []
## The height the camera frames (units), set by _frame.
var _view: float = 105.0

static var _soft: Dictionary = {}
static var _lock: Shader = null
static var _white: ImageTexture = null


func _init(loader: HeroModels = null) -> void:
	name = "Showcase"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_sd = LobbyScene.part("showcase")
	models = loader
	if models == null:
		models = HeroModels.new()
		add_child(models)
	models.arrived.connect(_arrived)
	sub = SubViewport.new()
	sub.name = "Figure"
	sub.own_world_3d = true
	sub.transparent_bg = true
	sub.msaa_3d = Viewport.MSAA_4X
	sub.size = Vector2i(2, 2)
	sub.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(sub)
	var lit: Dictionary = build_stage(sub, _sd)
	_camera = lit["camera"]
	_rim = lit["rim"]
	_turn = Node3D.new()
	_turn.name = "Turn"
	sub.add_child(_turn)
	_build_dressing()
	pic = TextureRect.new()
	pic.name = "Picture"
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	pic.texture = sub.get_texture()
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.stretch_mode = TextureRect.STRETCH_SCALE
	pic.material = lock_material()
	pic.visible = false
	add_child(pic)
	caption = Label.new()
	caption.name = "Caption"
	caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
	caption.text = "drag to turn"
	caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	caption.add_theme_font_size_override("font_size", 12)
	caption.add_theme_color_override("font_color", GameTheme.color("mute"))
	caption.visible = false
	add_child(caption)
	grip = Grip.new()
	grip.showcase = self


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_take_off()
		if is_instance_valid(grip) and grip.get_parent() == null:
			grip.free()


# ---------------------------------------------------------------- the stage

## The lights, the camera and the look of the figure's world (r3lobby.js r3lInit), added to the viewport v. The
## warm-up's viewport (prewarm) is built by the same code, so the shaders it compiles are the ones used here.
static func build_stage(v: SubViewport, sd: Dictionary) -> Dictionary:
	var ld: Dictionary = LobbyScene.part("lights", sd)
	var env: Environment = Environment.new()
	env.background_mode = Environment.BG_CLEAR_COLOR
	# A hemisphere light (the sky's colour from above, the ground's from below) has no Godot match: the ambient light
	# is their mean.
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = LobbyScene.col(ld, "ground", Color("#22332f")).lerp(LobbyScene.col(ld, "sky", Color("#dcefe6")), 0.5)
	env.ambient_light_energy = LobbyScene.num(ld, "hemisphere", 0.95)
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = LobbyScene.num(sd, "exposure", 1.08)
	var we: WorldEnvironment = WorldEnvironment.new()
	we.environment = env
	v.add_child(we)
	var key: DirectionalLight3D = DirectionalLight3D.new()
	key.name = "Key"
	key.light_color = LobbyScene.col(ld, "key", Color("#ffe9c4"))
	key.light_energy = LobbyScene.num(ld, "key_energy", 1.3)
	v.add_child(key)
	key.basis = Basis.looking_at(-LobbyScene.vec3(ld, "key_at", Vector3(-70, 120, 110)))
	var rim: DirectionalLight3D = DirectionalLight3D.new()
	rim.name = "Rim"
	rim.light_energy = LobbyScene.num(ld, "rim_energy", 1.5)
	v.add_child(rim)
	rim.basis = Basis.looking_at(-LobbyScene.vec3(ld, "rim_at", Vector3(80, 70, -120)))
	var cd: Dictionary = LobbyScene.part("camera", sd)
	var cam: Camera3D = Camera3D.new()
	cam.fov = LobbyScene.num(cd, "fov", 28.0)
	cam.near = LobbyScene.num(cd, "near", 10.0)
	cam.far = LobbyScene.num(cd, "far", 2000.0)
	cam.current = true
	v.add_child(cam)
	return {"camera": cam, "rim": rim, "key": key}


## A soft round spot (r3lobby.js r3lSoftTex): white, opaque at the centre, mid at 45%, clear at the edge.
static func soft(mid: float) -> Texture2D:
	var k: String = str(snappedf(mid, 0.01))
	if _soft.has(k):
		return _soft[k]
	var g: Gradient = Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.45, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, mid), Color(1, 1, 1, 0)])
	var tx: GradientTexture2D = GradientTexture2D.new()
	tx.gradient = g
	tx.width = 64
	tx.height = 64
	tx.fill = GradientTexture2D.FILL_RADIAL
	tx.fill_from = Vector2(0.5, 0.5)
	tx.fill_to = Vector2(1.0, 0.5)
	_soft[k] = tx
	return tx


static func white() -> Texture2D:
	if _white == null:
		var img: Image = Image.create(1, 1, false, Image.FORMAT_RGBA8)
		img.set_pixel(0, 0, Color.WHITE)
		_white = ImageTexture.create_from_image(img)
	return _white


## The material of every glow, mist, shadow and leaf: unlit, see-through, both sides, a picture tinted by its
## colour. add: added to what is behind (the halo and the motes, AdditiveBlending in the browser game). Two shaders
## in all, both compiled by the warm-up.
static func sprite_material(tx: Texture2D, add: bool, order: int) -> StandardMaterial3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if add else BaseMaterial3D.BLEND_MODE_MIX
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_texture = tx
	m.render_priority = clampi(order, Material.RENDER_PRIORITY_MIN, Material.RENDER_PRIORITY_MAX)
	return m


## The grey look of a locked hero (style.css .r3l-live.locked: grayscale(1) brightness(.72)), off by default.
static func lock_material() -> ShaderMaterial:
	if _lock == null:
		_lock = Shader.new()
		_lock.code = LOCK_SHADER
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = _lock
	return m


static func _quad(mat: Material) -> MeshInstance3D:
	var q: QuadMesh = QuadMesh.new()
	q.size = Vector2.ONE
	var mi: MeshInstance3D = MeshInstance3D.new()
	mi.mesh = q
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


## The halo, the shadow, the mist, the motes and the leaves (r3lobby.js r3lInit), placed each frame by _dress_step.
func _build_dressing() -> void:
	var hd: Dictionary = LobbyScene.part("halo", _sd)
	_halo = _quad(sprite_material(soft(0.38), true, -2))
	_halo.name = "Halo"
	_halo.position = LobbyScene.vec3(hd, "at", Vector3(0, 44, -40))
	sub.add_child(_halo)
	var sh: Dictionary = LobbyScene.part("shade", _sd)
	var sm: StandardMaterial3D = sprite_material(soft(0.55), false, -1)
	var sc: Color = LobbyScene.col(sh, "color", Color("#06100f"))
	sm.albedo_color = Color(sc, LobbyScene.num(sh, "opacity", 0.5))
	_shade = _quad(sm)
	_shade.name = "Shade"
	var ss: Vector2 = LobbyScene.vec2(sh, "size", Vector2(78, 40))
	_shade.basis = Basis(Vector3.RIGHT, -PI / 2.0).scaled(Vector3(ss.x, ss.y, 1.0))
	_shade.position = Vector3(0, 0.3, 0)
	sub.add_child(_shade)
	var md: Dictionary = LobbyScene.part("mist", _sd)
	var mc: Color = LobbyScene.col(md, "color", Color("#e6f3ee"))
	for i: int in int(LobbyScene.num(md, "count", 7.0)):
		var front: bool = i % 2 == 1
		var mat: StandardMaterial3D = sprite_material(soft(0.38), false, 3 if front else -1)
		mat.albedo_color = mc
		var m: MeshInstance3D = _quad(mat)
		sub.add_child(m)
		_mist.append(m)
		# x, z, y, width, speed, phase, opacity
		_mist_d.append(PackedFloat32Array([(i - 3) * 17.0, 18.0 + i * 3 if front else -16.0 - i * 3, 3.0 + ((i * 5) % 7),
				74.0 + ((i * 13) % 34), 0.1 + ((i * 7) % 5) * 0.03, i * 1.7, 0.2 if front else 0.3]))
	for i: int in int(LobbyScene.num(LobbyScene.part("motes", _sd), "count", 6.0)):
		var m: MeshInstance3D = _quad(sprite_material(soft(0.38), true, 4))
		sub.add_child(m)
		_motes.append(m)
		_motes_d.append(PackedFloat32Array([i * 1.05 + 0.4, 24.0 + ((i * 11) % 17), 5.0 + ((i * 7) % 5), i * 0.37]))
	# A small bent diamond (r3lobby.js: positions -2.6,0,0 / 0,.5,-1.05 / 0,.5,1.05 / 2.6,0,0).
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-2.6, 0, 0), Vector3(0, 0.5, -1.05), Vector3(0, 0.5, 1.05), Vector3(2.6, 0, 0)])
	arr[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0.5, 0.5), Vector2(0.5, 0.5), Vector2(0.5, 0.5), Vector2(0.5, 0.5)])
	arr[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 2, 1, 1, 2, 3])
	var leaf: ArrayMesh = ArrayMesh.new()
	leaf.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var lo: float = LobbyScene.num(LobbyScene.part("leaves", _sd), "opacity", 0.92)
	for i: int in int(LobbyScene.num(LobbyScene.part("leaves", _sd), "count", 20.0)):
		var mat: StandardMaterial3D = sprite_material(white(), false, 5)
		mat.albedo_color = Color(1, 1, 1, lo)
		var m: MeshInstance3D = MeshInstance3D.new()
		m.mesh = leaf
		m.material_override = mat
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		sub.add_child(m)
		_leaves.append(m)
		var d: PackedFloat32Array = PackedFloat32Array()
		for n: int in range(1, 9):
			var v: float = sin(i * 127.1 + n * 311.7) * 43758.5453
			d.append(v - floorf(v))
		# x, y, z, fall, phase, tumble, size, heading
		_leaf_d.append(PackedFloat32Array([(d[0] - 0.5) * 150.0, d[1] * 120.0 - 8.0, (d[2] - 0.5) * 70.0, 6.0 + d[3] * 7.0,
				d[4] * 6.28, 0.8 + d[5] * 1.6, 0.7 + d[6] * 0.7, d[7] * 6.28]))


# ---------------------------------------------------------------- what is shown

## Shows hero i as kind ("court" or "hero"; "" hides it). A new kind starts the turntable afresh, a new hero eases
## in (r3lobby.js r3lMount, r3lSetHero).
func show_hero(i: int, k: String, is_locked: bool) -> void:
	if k != kind:
		yaw = 0.0
		vel = 0.0
		idle = 9.0
		dragging = false
		kind = k
		_cfg = LobbyScene.part(k, LobbyScene.part("kinds", _sd))
		_fit_key = []
	locked = is_locked
	(pic.material as ShaderMaterial).set_shader_parameter("grey", LobbyScene.num(LobbyScene.part("locked", _sd), "grey", 1.0) if locked else 0.0)
	(pic.material as ShaderMaterial).set_shader_parameter("dark", LobbyScene.num(LobbyScene.part("locked", _sd), "dark", 0.72) if locked else 1.0)
	visible = k != ""
	grip.visible = visible
	if not visible:
		dragging = false
		_take_off()
		hero = -1
		# r3lobby.js r3lHide: a run keeps only the hero on show (none when its portrait was shown).
		models.trim(model.file if model != null else "", 1 if model != null else 0)
		model = null
		_sync()
		return
	if i != hero:
		_take_off()
		model = null
		hero = i
		pop = 0.0
		_dress(i)
		if fallback != null:
			remove_child(fallback)
			fallback.free()
		fallback = HeroPortrait.make(i, 64.0, 64.0)
		fallback.name = "Portrait"
		add_child(fallback)
		move_child(fallback, pic.get_index())
	fallback.locked = locked
	fallback.border = TestAccount.hero_color(i)
	want_model()


## Asks for hero i's model before it is shown (the warm-up), so it is there when the lobby opens.
func prefetch(i: int) -> void:
	if i >= 0 and i < TestAccount.heroes().size():
		models.want(LobbyScene.hero_model(i), LobbyScene.hero_clip(i))


## The hero's colours on the rim light, the halo, the motes and the leaves (r3lobby.js r3lDress).
func _dress(i: int) -> void:
	var c: Color = TestAccount.hero_color(i)
	_rim.light_color = c
	(_halo.material_override as StandardMaterial3D).albedo_color = Color(c, 0.2)
	for m: MeshInstance3D in _motes:
		(m.material_override as StandardMaterial3D).albedo_color = Color(c, 0.5)
	var look: Array[Color] = LobbyScene.hero_leaves(i)
	for j: int in _leaves.size():
		var mat: StandardMaterial3D = _leaves[j].material_override
		mat.albedo_color = Color(look[j % look.size()], mat.albedo_color.a)


## Asks for the hero's model; puts it on the turntable once it has come.
func want_model() -> void:
	if hero < 0 or model != null or not (is_inside_tree() or load_outside):
		_sync()
		return
	var m: HeroModels.Model = models.want(LobbyScene.hero_model(hero), LobbyScene.hero_clip(hero))
	if m != null:
		_put_on(m)
	_sync()


func _arrived(file: String) -> void:
	if hero >= 0 and model == null and file == LobbyScene.hero_model(hero):
		want_model()


func _put_on(m: HeroModels.Model) -> void:
	model = m
	if m.root.get_parent() != null:
		m.root.get_parent().remove_child(m.root)
	_turn.add_child(m.root)
	m.player.play(m.clip)
	m.player.active = true
	models.trim(m.file)
	pop = 0.0
	_fit_key = []
	step(0.0)


func _take_off() -> void:
	if model != null and is_instance_valid(model.root) and model.root.get_parent() == _turn:
		model.player.active = false
		_turn.remove_child(model.root)


## Whether the model is shown (else the portrait).
func live() -> bool:
	return model != null and visible


func _sync() -> void:
	var on: bool = live()
	pic.visible = on
	if fallback != null:
		fallback.visible = visible and not on
	caption.visible = on and kind == "hero"
	sub.render_target_update_mode = SubViewport.UPDATE_WHEN_PARENT_VISIBLE if on else SubViewport.UPDATE_DISABLED


# ---------------------------------------------------------------- where it stands

## Lays the figure out: drawn over draw (in the parent's coordinates), its drag taken over hit (the grip's parent's
## coordinates), the portrait standing in stand while the model has not come.
func place(draw: Rect2, hit: Rect2, stand: Rect2, density: float) -> void:
	position = draw.position
	size = draw.size
	pic.position = Vector2.ZERO
	pic.size = draw.size
	drag_w = maxf(1.0, draw.size.x)
	if fallback != null:
		fallback.custom_minimum_size = Vector2.ZERO
		fallback.position = stand.position - draw.position
		fallback.size = stand.size
	caption.position = Vector2(0.0, draw.size.y - 20.0)
	caption.size = Vector2(draw.size.x, 18.0)
	grip.position = hit.position
	grip.size = hit.size
	var k: float = clampf(density, 1.0, MAX_DENSITY)
	var px: Vector2i = Vector2i(maxi(2, roundi(draw.size.x * k)), maxi(2, roundi(draw.size.y * k)))
	if sub.size != px:
		sub.size = px
		_fit_key = []


## Where the figure is drawn, in the showcase's own coordinates: from just above its head to just below its feet,
## and as far to each side as its posed model reaches seen from the front (its body at least); null size while no
## model is on show. The lobby takes the Courtyard's drags only there.
func figure_box() -> Rect2:
	if not live() or size.y <= 0.0:
		return Rect2()
	_frame()
	var feet: float = LobbyScene.num(_cfg, "feet", 0.12)
	var px: float = size.y / maxf(1.0, _view)
	var foot_y: float = size.y * (1.0 - feet)
	var fd: Dictionary = LobbyScene.part("grip", _sd)
	var pad: float = LobbyScene.num(fd, "pad", 6.0)
	var half: float = maxf(model.side, LobbyScene.num(fd, "least_half", 22.0)) + pad
	var head: float = foot_y - (model.top + pad) * px
	var r: Rect2 = Rect2(size.x / 2.0 - half * px, head, half * 2.0 * px, foot_y + pad * px - head)
	return r.intersection(Rect2(Vector2.ZERO, size))


## Padding for the idle animation beyond the measured pose, in model units.
const TURN_MARGIN: float = 4.0
const TURN_PITCH: float = 0.055


## The Courtyard retains the browser game's perspective camera. In the smaller Wanderers
## frame, use constant scale throughout a turn and leave the caption below the feet.
func _frame() -> void:
	var aspect: float = float(sub.size.x) / float(maxi(1, sub.size.y))
	var key: Array = [sub.size, model.file if model != null else "", kind]
	if key == _fit_key:
		return
	_fit_key = key
	var view: float = maxf(LobbyScene.num(_cfg, "view", 105.0), LobbyScene.num(_cfg, "wide", 96.0) / aspect)
	var feet: float = LobbyScene.num(_cfg, "feet", 0.12)
	var pitch: float = LobbyScene.num(LobbyScene.part("camera", _sd), "pitch", 0.11)
	var cy: float = 0.0
	if kind == "hero" and model != null and model.span > 0.0:
		pitch = TURN_PITCH
		var height: float = model.top - model.bot + 2.0 * (sin(pitch) * model.reach + 1.5)
		var footer: float = clampf(24.0 / maxf(size.y, 1.0), 0.06, 0.2)
		view = maxf(height / (0.96 - footer), (model.span + 2.0 * TURN_MARGIN) / aspect)
		cy = (model.top + model.bot) * 0.5 - view * footer * 0.5
		_camera.projection = Camera3D.PROJECTION_ORTHOGONAL
		_camera.size = view
	elif model != null:
		_camera.projection = Camera3D.PROJECTION_PERSPECTIVE
		view = maxf(view, maxf((model.top + 3.0) * 1.06 / (1.0 - feet), maxf(-model.bot * 1.1 / feet, (model.reach * 2.0 + 8.0) * 1.06 / aspect)))
		cy = view * (0.5 - feet)
	_view = view
	var dist: float = view / (2.0 * tan(deg_to_rad(_camera.fov) / 2.0))
	_camera.position = Vector3(0.0, cy + sin(pitch) * dist, cos(pitch) * dist)
	_camera.basis = Basis.looking_at(Vector3(0.0, cy, 0.0) - _camera.position)
	# The halo faces the camera (a three.js sprite); the mist and the motes are turned to it each frame.
	var hs: float = LobbyScene.num(LobbyScene.part("halo", _sd), "size", 150.0)
	_halo.basis = _camera.basis.scaled_local(Vector3(hs, hs, 1.0))


# ---------------------------------------------------------------- the frame

func _process(delta: float) -> void:
	if not visible or not is_visible_in_tree():
		return
	if model == null:
		want_model()
	if model != null:
		var t0: int = Time.get_ticks_usec()
		step(minf(0.05, delta))
		step_worst_ms = maxf(step_worst_ms, (Time.get_ticks_usec() - t0) / 1000.0)


## One frame of dt seconds (r3lobby.js r3lDraw): the turntable, the ease-in, the glows, the mist, the motes and the
## leaves.
func step(dt: float) -> void:
	if model == null:
		return
	steps += 1
	_frame()
	t += dt
	if not dragging:
		yaw += vel * dt
		var dd: Dictionary = LobbyScene.part("drag", _sd)
		vel *= exp(-dt * LobbyScene.num(dd, "fade", 3.0))
		idle += dt
		var auto: float = clampf((idle - LobbyScene.num(dd, "wait", 1.2)) / LobbyScene.num(dd, "ease_in", 1.5), 0.0, 1.0)
		var spin: float = LobbyScene.num(_cfg, "spin", 0.0)
		if spin != 0.0:
			yaw += spin * auto * dt
		else:
			yaw += (0.0 - yaw) * (1.0 - exp(-dt * LobbyScene.num(dd, "home", 1.2))) * auto
	pop = minf(1.0, pop + dt * LobbyScene.num(_sd, "pop", 2.6))
	var ease_k: float = 1.0 - pow(1.0 - pop, 3.0)
	_turn.rotation = Vector3(0.0, LobbyScene.num(_cfg, "front", 0.5) + yaw + sin(t * 0.42) * LobbyScene.num(_cfg, "sway", 0.0) + (1.0 - ease_k) * -1.6, 0.0)
	var s: float = 0.86 + 0.14 * ease_k
	_turn.scale = Vector3(s, s, s)
	_turn.position = Vector3(0.0, sin(t * 1.7) * 0.5, 0.0)
	if kind == "hero" and model.span > 0.0:
		_follow_weapon()
	_dress_step(dt)


## Keep the body centred until a blade or staff needs the spare room on its other
## side. Move the camera only along its right axis, leaving headroom and zoom fixed.
func _follow_weapon() -> void:
	var axis: Vector2 = Vector2(_turn.basis.x.x, _turn.basis.z.x)
	var left: float = INF
	var right: float = -INF
	for p: Vector2 in model.footprint:
		var x: float = p.dot(axis)
		left = minf(left, x)
		right = maxf(right, x)
	var half: float = _view * 0.5 * float(sub.size.x) / float(sub.size.y) - TURN_MARGIN
	_camera.position.x = clampf(0.0, right - half, left + half)


func _dress_step(dt: float) -> void:
	var hd: Dictionary = LobbyScene.part("halo", _sd)
	var hm: StandardMaterial3D = _halo.material_override
	hm.albedo_color.a = LobbyScene.num(hd, "opacity", 0.17) + sin(t * 0.9) * LobbyScene.num(hd, "pulse", 0.04)
	var cb: Basis = _camera.basis
	for i: int in _mist.size():
		var u: PackedFloat32Array = _mist_d[i]
		var m: MeshInstance3D = _mist[i]
		var w: float = u[3] * (1.0 + sin(t * u[4] * 0.8 + u[5] * 2.0) * 0.12)
		m.basis = cb.scaled_local(Vector3(w, u[3] * 0.3, 1.0))
		m.position = Vector3(u[0] + sin(t * u[4] + u[5]) * 26.0, u[2] + sin(t * u[4] * 1.7 + u[5]) * 1.6, u[1])
		(m.material_override as StandardMaterial3D).albedo_color.a = u[6] * (0.75 + 0.25 * sin(t * u[4] * 1.3 + u[5] * 3.0))
	var mo: float = LobbyScene.num(LobbyScene.part("motes", _sd), "opacity", 0.75)
	for i: int in _motes.size():
		var u: PackedFloat32Array = _motes_d[i]
		var m: MeshInstance3D = _motes[i]
		var life: float = fposmod(t * u[2] / 80.0 + u[3], 1.0)
		var a: float = u[0] + t * 0.25
		m.position = Vector3(cos(a) * u[1], 4.0 + life * 84.0, sin(a) * u[1])
		var k: float = sin(life * PI)
		var sc: float = 1.3 + k * 1.7
		m.basis = cb.scaled_local(Vector3(sc, sc, 1.0))
		(m.material_override as StandardMaterial3D).albedo_color.a = k * mo
	for i: int in _leaves.size():
		var d: PackedFloat32Array = _leaf_d[i]
		d[1] -= d[3] * dt
		d[0] += (9.0 + sin(t * 0.7 + d[4]) * 8.0) * dt
		if d[1] < -10.0:
			d[1] += 128.0
			d[0] -= 60.0
		if d[0] > 78.0:
			d[0] -= 156.0
		_leaf_d[i] = d
		var ph: float = t * d[5] + d[4]
		var m: MeshInstance3D = _leaves[i]
		m.basis = Basis.from_euler(Vector3(ph * 1.3, d[7] + ph * 0.6, sin(ph) * 1.1)).scaled_local(Vector3(d[6], d[6], d[6]))
		m.position = Vector3(d[0] + sin(ph) * 4.0, d[1], d[2])


# ---------------------------------------------------------------- dragging (r3lobby.js r3lDown, r3lMove, r3lUp)

func drag_press(x: float, us: int) -> void:
	dragging = true
	_drag_x = x
	_drag_us = us
	vel = 0.0


func drag_move(x: float, us: int) -> void:
	if not dragging:
		return
	var dd: Dictionary = LobbyScene.part("drag", _sd)
	var dt: float = maxf(0.004, (us - _drag_us) / 1000000.0)
	var turn: float = (x - _drag_x) * LobbyScene.num(dd, "turn", 5.0) / maxf(LobbyScene.num(dd, "min_width", 120.0), drag_w)
	yaw += turn
	vel = vel * 0.5 + turn / dt * 0.5
	_drag_x = x
	_drag_us = us
	idle = 0.0


func drag_release(_us: int) -> void:
	if not dragging:
		return
	dragging = false
	idle = 0.0
	var mx: float = LobbyScene.num(LobbyScene.part("drag", _sd), "max", 7.0)
	vel = clampf(vel, -mx, mx)


## The Control that takes the figure's drags: the mouse's left button or one finger (Godot hands a finger on as the
## mouse). The wheel scrolls the page as it would anywhere else.
class Grip:
	extends Control
	var showcase: HeroShowcase = null
	## The page the wheel scrolls.
	var scroll: ScrollContainer = null

	func _init() -> void:
		name = "ShowcaseGrip"
		mouse_filter = Control.MOUSE_FILTER_STOP
		mouse_default_cursor_shape = Control.CURSOR_DRAG
		add_to_group("touch_drags")

	func _gui_input(event: InputEvent) -> void:
		var mb: InputEventMouseButton = event as InputEventMouseButton
		if mb != null:
			if mb.button_index == MOUSE_BUTTON_WHEEL_UP or mb.button_index == MOUSE_BUTTON_WHEEL_DOWN:
				if scroll != null and mb.pressed:
					var bar: VScrollBar = scroll.get_v_scroll_bar()
					var step_px: float = maxf(20.0, bar.page / 8.0) * mb.factor if mb.factor > 0.0 else maxf(20.0, bar.page / 8.0)
					scroll.scroll_vertical += roundi(-step_px if mb.button_index == MOUSE_BUTTON_WHEEL_UP else step_px)
				accept_event()
				return
			if mb.button_index != MOUSE_BUTTON_LEFT:
				return
			if mb.pressed:
				showcase.drag_press(mb.position.x, Time.get_ticks_usec())
			else:
				showcase.drag_release(Time.get_ticks_usec())
			accept_event()
			return
		var mm: InputEventMouseMotion = event as InputEventMouseMotion
		if mm != null and showcase.dragging:
			showcase.drag_move(mm.position.x, Time.get_ticks_usec())
			accept_event()

	func _notification(what: int) -> void:
		if what == NOTIFICATION_VISIBILITY_CHANGED and not visible and showcase != null:
			showcase.drag_release(Time.get_ticks_usec())


# ---------------------------------------------------------------- the warm-up

## A tiny copy of the figure's world drawn behind the lobby's first frames: a skinned triangle with the
## model's material, a glow of each kind and the locked look, so the first figure the lobby shows compiles no
## shader (each one stops a web frame for a long moment). Free it when they are drawn.
static func prewarm() -> Control:
	var sd: Dictionary = LobbyScene.part("showcase")
	var box: Control = Control.new()
	box.name = "ShowcaseWarm"
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.size = Vector2(4, 4)
	var v: SubViewport = SubViewport.new()
	v.own_world_3d = true
	v.transparent_bg = true
	v.msaa_3d = Viewport.MSAA_4X
	v.size = Vector2i(8, 8)
	v.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	box.add_child(v)
	var parts: Dictionary = build_stage(v, sd)
	var cam: Camera3D = parts["camera"]
	cam.position = Vector3(0, 0, 50)
	# The skinned triangle: one bone, the same maps as a model's surface (HeroModels.lit).
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(-5, -5, 0), Vector3(5, -5, 0), Vector3(0, 5, 0)])
	arr[Mesh.ARRAY_NORMAL] = PackedVector3Array([Vector3.BACK, Vector3.BACK, Vector3.BACK])
	arr[Mesh.ARRAY_TANGENT] = PackedFloat32Array([1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1])
	arr[Mesh.ARRAY_TEX_UV] = PackedVector2Array([Vector2(0, 1), Vector2(1, 1), Vector2(0.5, 0)])
	arr[Mesh.ARRAY_BONES] = PackedInt32Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
	arr[Mesh.ARRAY_WEIGHTS] = PackedFloat32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])
	var mesh: ArrayMesh = ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var sk: Skeleton3D = Skeleton3D.new()
	sk.name = "Skeleton"
	sk.add_bone("root")
	v.add_child(sk)
	var mi: MeshInstance3D = MeshInstance3D.new()
	mi.mesh = mesh
	var skin: Skin = Skin.new()
	skin.add_bind(0, Transform3D.IDENTITY)
	mi.skin = skin
	sk.add_child(mi)
	mi.skeleton = NodePath("..")
	var w: Texture2D = white()
	mi.material_override = HeroModels.lit(w, w, w)
	var rigid: MeshInstance3D = MeshInstance3D.new()
	var bm: BoxMesh = BoxMesh.new()
	bm.size = Vector3(2, 2, 2)
	rigid.mesh = bm
	rigid.material_override = HeroModels.lit(w, w, w)
	v.add_child(rigid)
	for add: bool in [false, true]:
		var q: MeshInstance3D = _quad(sprite_material(soft(0.38), add, 0))
		q.scale = Vector3(6, 6, 1)
		v.add_child(q)
	var tr: TextureRect = TextureRect.new()
	tr.texture = v.get_texture()
	tr.material = lock_material()
	tr.size = Vector2(4, 4)
	tr.modulate = Color(1, 1, 1, 0.02)
	tr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(tr)
	var gr: TextureRect = TextureRect.new()
	gr.texture = w
	gr.material = LobbyScenery.grain_material(8.0)
	gr.size = Vector2(4, 4)
	gr.modulate = Color(1, 1, 1, 0.02)
	gr.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(gr)
	return box
