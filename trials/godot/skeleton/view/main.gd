extends Node3D
## The playable scene: owns one Fight, feeds it one command per 1/60 s step, and draws its state.
## Drawing reads the fight's arrays and never writes to them. Positions are blended between the last two fight
## steps so the picture stays smooth on screens faster than 60 Hz.
##
## Command-line arguments (after `--`): --demo (walks by itself), --seed=N, --hero=N (index in data/heroes.json).
## When the hero falls the fight stops; Enter / Space / gamepad A starts a new one (demo mode: after 2 s by itself).

const HERO_SCENE: PackedScene = preload("res://view/hero_placeholder.tscn")
const VIEW_DATA_PATH: String = "res://data/view.json"
## Longest real time one frame may advance the fight (game.js runFrame uses 0.06 s).
const MAX_FRAME_TIME: float = 0.06
## Seconds before demo mode starts a new fight after the hero fell.
const DEMO_RESTART: float = 2.0

@onready var camera: FollowCamera = $FollowCamera
@onready var sun: DirectionalLight3D = $Sun
@onready var world_env: WorldEnvironment = $WorldEnvironment
@onready var floor_mesh: MeshInstance3D = $Floor
@onready var heroes_root: Node3D = $Heroes
@onready var foes_view: FoesView = $Foes
@onready var info: Label = $Hud/Info

var fight: Fight
var input_reader: InputReader = InputReader.new()
var hero_views: Array[HeroView] = []
var prev_x: PackedFloat64Array = PackedFloat64Array()
var prev_y: PackedFloat64Array = PackedFloat64Array()
var accumulator: float = 0.0
var frames: int = 0
var fight_seed: int = 1
var hero_kind: int = 0
var fallen_time: float = 0.0
var data: FightData


func _ready() -> void:
	fight_seed = _arg_int("--seed=", 1)
	hero_kind = _arg_int("--hero=", 0)
	data = FightData.load_default()
	fight = Fight.new(data, fight_seed, PackedInt32Array([hero_kind]))
	foes_view.setup(data.foes, data.foe_rules.foe_cap)
	input_reader.demo = InputReader.demo_requested()
	_apply_stage_look(FightData.read_json(VIEW_DATA_PATH))
	for i: int in fight.hero_count():
		var v: HeroView = HERO_SCENE.instantiate() as HeroView
		heroes_root.add_child(v)
		v.set_color(fight.hero_def(i).color)
		hero_views.append(v)
	prev_x = fight.hero_x.duplicate()
	prev_y = fight.hero_y.duplicate()
	camera.snap_to(Vector2(fight.hero_x[0], fight.hero_y[0]))
	_draw_heroes(1.0)
	foes_view.draw(fight, 1.0)
	if _check_requested():
		var t0: int = Time.get_ticks_usec()
		var h: String = FightCheck.run(data)
		print("SLICE check hash=%s steps=%d usec=%d" % [h, FightCheck.STEPS, Time.get_ticks_usec() - t0])
		print("SLICE check math %s" % FightCheck.math_fingerprint())
		print("SLICE check trace %s" % " ".join(FightCheck.trace(data, 300)))
	print("SLICE ready hero=%s seed=%d demo=%s web=%s" % [fight.hero_def(0).display_name, fight_seed, input_reader.demo, OS.has_feature("web")])


func _process(delta: float) -> void:
	frames += 1
	if fight.heroes_alive() == 0:
		_while_fallen(delta)
	else:
		accumulator += minf(delta, MAX_FRAME_TIME)
	while accumulator >= Fight.STEP:
		prev_x = fight.hero_x.duplicate()
		prev_y = fight.hero_y.duplicate()
		var commands: Array[HeroCommand] = [input_reader.command_for_step(fight.step_no)]
		fight.step(commands)
		accumulator -= Fight.STEP
	_draw_heroes(accumulator / Fight.STEP)
	foes_view.draw(fight, accumulator / Fight.STEP)
	camera.follow(Vector2(hero_views[0].position.x, hero_views[0].position.z), delta)
	floor_mesh.position = Vector3(snappedf(camera.focus.x, 1200.0), 0.0, snappedf(camera.focus.y, 1200.0))
	info.text = _hud_text()
	if frames == 1 or frames == 2 or frames == 10 or frames == 60:
		print("SLICE frame=%d at %d ms since start" % [frames, Time.get_ticks_msec()])
	if frames % 120 == 0:
		print("SLICE frame=%d step=%d x=%.1f y=%.1f hp=%.0f foes=%d fps=%.0f" % [frames, fight.step_no, fight.hero_x[0],
			fight.hero_y[0], fight.hero_hp[0], fight.foe_count(), Engine.get_frames_per_second()])


func _hud_text() -> String:
	var t: float = fight.fight_time()
	var clock: String = "%d:%02d" % [floori(t / 60.0), floori(fmod(t, 60.0))]
	var text: String = "%s   HP %.0f / %.0f   %s   foes %d\n" % [fight.hero_def(0).display_name, fight.hero_hp[0],
		fight.hero_max_hp[0], clock, fight.foe_count()]
	if fight.hero_hp[0] <= 0.0:
		return text + "Fallen. Press Enter / Space / gamepad A to fight again"
	return text + "WASD / arrows / gamepad stick to move"


func _while_fallen(delta: float) -> void:
	accumulator = 0.0
	fallen_time += delta
	var again: bool = Input.is_action_just_pressed("ui_accept")
	if input_reader.demo and fallen_time >= DEMO_RESTART:
		again = true
	if not again:
		return
	print("SLICE fallen at %.2f s; new fight" % fight.fight_time())
	fallen_time = 0.0
	fight_seed += 1
	fight = Fight.new(data, fight_seed, PackedInt32Array([hero_kind]))
	prev_x = fight.hero_x.duplicate()
	prev_y = fight.hero_y.duplicate()
	camera.snap_to(Vector2(fight.hero_x[0], fight.hero_y[0]))


func _exit_tree() -> void:
	if fight != null:
		print("SLICE main exit frames=%d steps=%d hash=%s" % [frames, fight.step_no, fight.state_hash().left(16)])


func _draw_heroes(alpha: float) -> void:
	for i: int in hero_views.size():
		var x: float = lerpf(prev_x[i], fight.hero_x[i], alpha)
		var y: float = lerpf(prev_y[i], fight.hero_y[i], alpha)
		hero_views[i].place(x, y, fight.hero_dx[i], fight.hero_dy[i])


func _apply_stage_look(cfg: Dictionary) -> void:
	var st: Dictionary = cfg.get("stage", {})
	camera.setup(cfg)
	var env: Environment = world_env.environment
	env.background_color = Color.html(str(st.get("sky", "#5d8a86")))
	env.ambient_light_color = Color.html(str(st.get("hemi_sky", "#d4ece2")))
	env.ambient_light_energy = FightData.num(st, "hemi", 0.85)
	env.fog_light_color = Color.html(str(st.get("fog", "#4f7472")))
	env.fog_depth_begin = FightData.num(st, "fog_near", 900.0)
	env.fog_depth_end = FightData.num(st, "fog_far", 3200.0)
	sun.light_color = Color.html(str(st.get("sun", "#ffe9c4")))
	sun.light_energy = FightData.num(st, "sun_energy", 1.35)
	var dir_list: Array = st.get("sun_dir", [-0.55, 1.0, 0.35])
	var d: PackedFloat64Array = PackedFloat64Array(dir_list)
	var to_sun: Vector3 = Vector3(d[0], d[1], d[2]).normalized()
	# A DirectionalLight3D shines along its -Z axis, so point -Z away from the sun.
	sun.basis = Basis.looking_at(-to_sun, Vector3.UP)
	var mat: ShaderMaterial = floor_mesh.get_surface_override_material(0) as ShaderMaterial
	if mat == null:
		mat = floor_mesh.mesh.surface_get_material(0) as ShaderMaterial
	if mat != null:
		mat.set_shader_parameter("base_color", Color.html(str(st.get("floor", "#223c3e"))))


static func _check_requested() -> bool:
	if OS.get_cmdline_user_args().has("--check"):
		return true
	if OS.has_feature("web"):
		return str(JavaScriptBridge.eval("window.location.search", true)).contains("check=1")
	return false


static func _arg_int(prefix: String, fallback: int) -> int:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with(prefix):
			return a.substr(prefix.length()).to_int()
	return fallback
