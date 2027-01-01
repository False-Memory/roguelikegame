class_name HeroModels
extends Node
## The heroes' animated models for the lobby's showcase (r3hero-clips.js r3ClipRequest): assets/heroes/<file>.glb,
## loaded when a hero is first shown and never part of the game's download. Where they come from, as the recorded
## music (MusicPlayer): on the desktop a folder "heroes" beside the program, else the repository's assets/heroes
## (running from the project), read and built on a worker thread; in a web build heroes/<file>.glb beside the page,
## fetched and then built on the main thread a step a frame (Job: the file read with its pictures left undecoded, the
## scene made, its reach measured, then each picture decoded, given its mipmaps and handed to its texture), so that
## no frame takes the whole model. A model that could not be had is asked for again after a wait (RETRY_MS; a
## missing file RETRY_MISSING_MS). The showcase shows the portrait until its model has come. At most KEEP models
## are kept (r3lobby.js r3lBrowseKeep): a textured hero holds about 30 MB of textures.
##
## Only the hero last asked for (want) is fetched or made: one download at a time, and a download for a hero no
## longer wanted is cut off. While paused (the lobby is hidden: a fight runs) nothing is read or made on the main
## thread; a download that lands is kept as it came and made when the lobby shows again.

const RETRY_MS: int = 20000
const RETRY_MISSING_MS: int = 300000
const KEEP: int = 3
## The height every model is scaled to (r3hero-clips.js: 70 units), its feet on y = 0.
const HEIGHT: float = 70.0
## The moment of the clip the model is measured at (r3lobby.js r3lMeasure: the mixer moved on 0, 1/30, 1/30 s).
const MEASURE_AT: float = 2.0 / 30.0
## The skinned vertices sampled to measure the posed body (r3lMeasure: about 1500 a mesh).
const SAMPLES: int = 1500

signal arrived(file: String)

## A model made: its holder (feet on the ground, HEIGHT tall), its animation player and clip, and how far the posed
## model reaches (top, bottom and the largest distance from the spin axis, weapon included; r3lobby.js r3lMeasure;
## side: the farthest it reaches left or right facing the camera).
class Model:
	extends RefCounted
	var file: String = ""
	var root: Node3D = null
	var player: AnimationPlayer = null
	var clip: String = ""
	var top: float = HEIGHT
	var bot: float = 0.0
	var reach: float = 0.0
	var side: float = 0.0
	## Horizontal silhouette of the posed figure and its weapon, for the Wanderers turntable.
	var footprint: PackedVector2Array = PackedVector2Array()
	var span: float = 0.0
	## Milliseconds spent reading the file and making the scene (on whichever thread did it).
	var parse_ms: float = 0.0
	var build_ms: float = 0.0


## A web model being made, a step a frame (poll).
class Job:
	extends RefCounted
	var file: String = ""
	var bytes: PackedByteArray = PackedByteArray()
	var doc: GLTFDocument = null
	var st: GLTFState = null
	var model: Model = null
	## The pictures left undecoded ([bytes, type] each, in the file's order) and the textures they go to.
	var pics: Array = []
	var textures: Array[Texture2D] = []
	var pic: int = 0
	var img: Image = null
	var step: int = 0


## The folders searched on the desktop (first found wins), and the web's folder beside the page.
var folders: PackedStringArray = PackedStringArray()
var web_dir: String = "heroes/"
## False: a model is kept at the size and place its file gives (the masters' bodies and props, MasterView, which
## place them by their own numbers), and a file without clips is taken when asked for with clip "".
var fit: bool = true
## Tests: loads started do not finish while true (the portrait stays).
var hold: bool = false
## Set by the lobby while it is hidden (a fight runs): nothing is read or made on the main thread.
var paused: bool = false
## Tests: added to the clock that times the retries.
var ms_skew: int = 0
## The longest main-thread step one model took when it arrived (ms), and the last model's parse and build times.
var arrive_worst_ms: float = 0.0
var last_parse_ms: float = 0.0
var last_build_ms: float = 0.0
## How many models arrived and how many failed (the web check reads them), and downloads cut off.
var arrived_n: int = 0
var failed_n: int = 0
var cut_n: int = 0

var _models: Dictionary = {}
var _order: Array[String] = []
var _failed: Dictionary = {}
## The file last asked for: the only one fetched or made.
var _want: String = ""
## The desktop's worker load: [file, task id, out array], or empty.
var _loading: Array = []
var _fetching: Dictionary = {}
## Requests cut off (by leaving the tree or no longer wanted), freed at the next poll.
var _dropped: Array[HTTPRequest] = []
var _bytes: Dictionary = {}
var _job: Job = null
var _clips: Dictionary = {}

static var _users: int = 0
static var _ext: Pictures = null


func _init() -> void:
	name = "HeroModels"
	web_dir = str(LobbyScene.part("folders", LobbyScene.part("showcase")).get("web", "heroes/"))
	folders = new_folders()
	# The model's pictures are read with their mipmaps (Pictures) while a loader lives.
	_users += 1
	if _ext == null:
		_ext = Pictures.new()
		GLTFDocument.register_gltf_document_extension(_ext)


## Where a desktop build looks for the models (lobby_scene.json showcase.folders): a folder beside the program, then
## the repository's assets/heroes (running from the project).
static func new_folders() -> PackedStringArray:
	var f: Dictionary = LobbyScene.part("folders", LobbyScene.part("showcase"))
	var exe: String = OS.get_executable_path().get_base_dir().path_join(str(f.get("desktop", "heroes")))
	var repo: String = ProjectSettings.globalize_path("res://").path_join(str(f.get("repository", "../assets/heroes")))
	return PackedStringArray([exe, repo.simplify_path()])


## A request leaving the tree (the lobby going) is cancelled without a word (HTTPRequest): it is forgotten, so that
## the next ask fetches the file again.
func _exit_tree() -> void:
	for file: String in _fetching.keys():
		_dropped.append(_fetching[file] as HTTPRequest)
	_fetching.clear()


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		for r: HTTPRequest in _dropped:
			if is_instance_valid(r):
				r.free()
		_dropped.clear()
		_finish_loads()
		_drop_job()
		for f: String in _models:
			var m: Model = _models[f]
			if m.root != null and m.root.get_parent() == null:
				m.root.free()
		_models.clear()
		_users -= 1
		if _users <= 0 and _ext != null:
			GLTFDocument.unregister_gltf_document_extension(_ext)
			_ext = null


## The model of file, when it has come; else null, and it is asked for (unless it is on its way, waiting out a
## failure, or the desktop's worker is still reading another). What was on its way for another file is let go.
## clip: the animation it plays (a model without it is refused, as r3ClipRequest refuses one without its clips).
func want(file: String, clip: String) -> Model:
	if file == "":
		return null
	_want = file
	_let_go_but(file)
	if _models.has(file):
		_order.erase(file)
		_order.append(file)
		return _models[file]
	_clips[file] = clip
	if busy(file) or not may_try(file) or not _loading.is_empty():
		return null
	if OS.has_feature("web"):
		_fetch(file)
	else:
		_load(file)
	return null


## Cuts off the downloads, the downloaded files and the half-made model of every file but file. (The desktop's
## worker cannot be stopped: what it reads is kept when it ends.)
func _let_go_but(file: String) -> void:
	for f: String in _fetching.keys():
		if f == file:
			continue
		var req: HTTPRequest = _fetching[f]
		_fetching.erase(f)
		req.cancel_request()
		_dropped.append(req)
		cut_n += 1
	for f: String in _bytes.keys():
		if f != file:
			_bytes.erase(f)
	if _job != null and _job.file != file:
		_drop_job()


## How many models are on their way.
func loading() -> int:
	return (1 if not _loading.is_empty() else 0) + _fetching.size() + _bytes.size() + (1 if _job != null else 0)


## Whether file is being read, fetched or built.
func busy(file: String) -> bool:
	return (not _loading.is_empty() and _loading[0] == file) or _fetching.has(file) or _bytes.has(file) \
			or (_job != null and _job.file == file)


func has(file: String) -> bool:
	return _models.has(file)


## Whether file may be asked for now: not after a failure until its wait is over.
func may_try(file: String) -> bool:
	return _ms() >= (_failed.get(file, 0) as int)


func _ms() -> int:
	return Time.get_ticks_msec() + ms_skew


## The model of file when it has come, else null. Unlike want it asks for nothing and lets nothing go.
func model(file: String) -> Model:
	if not _models.has(file):
		return null
	_order.erase(file)
	_order.append(file)
	return _models[file]


## How many models are kept.
func count() -> int:
	return _models.size()


## Lets go of the models shown longest ago, keeping at most keep and never the one on show (r3lobby.js r3lTrim).
func trim(showing: String, keep: int = KEEP) -> void:
	var i: int = 0
	while _order.size() > keep and i < _order.size():
		var f: String = _order[i]
		if f == showing:
			i += 1
			continue
		_forget(f)


## Lets go of every model not in files, and of any download or half-made model of another file.
func keep_only(files: PackedStringArray) -> void:
	for f: String in _order.duplicate():
		if not files.has(f):
			_forget(f)
	for f: String in _fetching.keys():
		if not files.has(f):
			var req: HTTPRequest = _fetching[f]
			_fetching.erase(f)
			req.cancel_request()
			_dropped.append(req)
			cut_n += 1
	for f: String in _bytes.keys():
		if not files.has(f):
			_bytes.erase(f)
	if _job != null and not files.has(_job.file):
		_drop_job()


func _forget(f: String) -> void:
	_order.erase(f)
	var m: Model = _models.get(f, null)
	_models.erase(f)
	if m != null and m.root != null:
		if m.root.get_parent() != null:
			m.root.get_parent().remove_child(m.root)
		m.root.free()


func _process(_delta: float) -> void:
	poll()


## Each frame: the desktop's finished load, or the next step of the model the web is making.
func poll() -> void:
	for r: HTTPRequest in _dropped:
		r.queue_free()
	_dropped.clear()
	if hold or paused:
		return
	if not _loading.is_empty() and WorkerThreadPool.is_task_completed(_loading[1] as int):
		var a: Array = _loading
		_loading = []
		WorkerThreadPool.wait_for_task_completion(a[1] as int)
		var out: Array = a[2]
		var t0: int = Time.get_ticks_usec()
		_take(a[0] as String, out[0] as Model if not out.is_empty() else null, RETRY_MISSING_MS)
		arrive_worst_ms = maxf(arrive_worst_ms, (Time.get_ticks_usec() - t0) / 1000.0)
	if _job == null and _bytes.has(_want):
		_job = Job.new()
		_job.file = _want
		_job.bytes = _bytes[_want]
		_bytes.erase(_want)
	if _job != null:
		var t1: int = Time.get_ticks_usec()
		_job_step(_job)
		arrive_worst_ms = maxf(arrive_worst_ms, (Time.get_ticks_usec() - t1) / 1000.0)


## One step of making job's model (the web): the file read (its pictures kept undecoded), the scene made, its reach
## measured, then for each picture: decoded, its mipmaps, handed to its texture. Taken when the last is done.
func _job_step(job: Job) -> void:
	var t0: int = Time.get_ticks_usec()
	match job.step:
		0:
			job.doc = GLTFDocument.new()
			job.st = GLTFState.new()
			job.st.set_additional_data(Pictures.LATER, job.pics)
			claim_webp(job.bytes)
			var ok: bool = job.doc.append_from_buffer(job.bytes, "", job.st) == OK
			job.bytes = PackedByteArray()
			job.textures = job.st.get_images()
			if not ok or job.pics.size() != job.textures.size():
				_fail_job(job)
				return
			job.step = 1
			job.model = Model.new()
			job.model.parse_ms = (Time.get_ticks_usec() - t0) / 1000.0
		1:
			var parse_ms: float = job.model.parse_ms
			job.model = build(job.doc, job.st, str(_clips.get(job.file, "")), fit)
			if job.model == null:
				_fail_job(job)
				return
			job.model.parse_ms = parse_ms
			job.model.build_ms = (Time.get_ticks_usec() - t0) / 1000.0
			job.step = 2
		2:
			if fit:
				measure(job.model, job.st)
			job.model.build_ms += (Time.get_ticks_usec() - t0) / 1000.0
			job.step = 3
		3:
			if job.pic >= job.pics.size():
				var m: Model = job.model
				job.model = null
				_job = null
				_take(job.file, m, RETRY_MS)
				return
			var p: Array = job.pics[job.pic]
			job.img = Pictures.decode(p[0] as PackedByteArray, str(p[1]))
			job.step = 4
		4:
			if job.img != null:
				job.img.generate_mipmaps()
			job.step = 5
		5:
			var tx: ImageTexture = job.textures[job.pic] as ImageTexture
			if job.img != null and tx != null:
				tx.set_image(job.img)
			job.img = null
			job.pics[job.pic] = []
			job.pic += 1
			job.step = 3


func _fail_job(job: Job) -> void:
	_drop_job()
	_take(job.file, null, RETRY_MS)


func _drop_job() -> void:
	if _job != null and _job.model != null and _job.model.root != null and _job.model.root.get_parent() == null:
		_job.model.root.free()
	_job = null


func _take(file: String, m: Model, wait_ms: int) -> void:
	if m == null:
		failed_n += 1
		_failed[file] = _ms() + wait_ms
		return
	m.file = file
	_failed.erase(file)
	_models[file] = m
	_order.erase(file)
	_order.append(file)
	last_parse_ms = m.parse_ms
	last_build_ms = m.build_ms
	arrived_n += 1
	arrived.emit(file)


## The desktop: read and built on a worker thread, one file at a time.
func _load(file: String) -> void:
	var out: Array = []
	var dirs: PackedStringArray = folders
	var clip: String = str(_clips.get(file, ""))
	var fits: bool = fit
	var id: int = WorkerThreadPool.add_task(func() -> void: out.append(read_file(dirs, file, clip, fits)))
	_loading = [file, id, out]


## Waits for the load still running (the loader is going away), and frees what it made.
func _finish_loads() -> void:
	if not _loading.is_empty():
		WorkerThreadPool.wait_for_task_completion(_loading[1] as int)
		var out: Array = _loading[2]
		var m: Model = out[0] as Model if not out.is_empty() else null
		if m != null and m.root != null:
			m.root.free()
	_loading = []
	_bytes.clear()


## The first folder that has file: read and built (null when none has it, or it is not a model with clip).
static func read_file(dirs: PackedStringArray, file: String, clip: String, fits: bool = true) -> Model:
	for dir: String in dirs:
		var path: String = dir.path_join(file)
		if not FileAccess.file_exists(path):
			continue
		var t0: int = Time.get_ticks_usec()
		var bytes: PackedByteArray = FileAccess.get_file_as_bytes(path)
		if bytes.is_empty():
			continue
		var doc: GLTFDocument = GLTFDocument.new()
		var st: GLTFState = GLTFState.new()
		claim_webp(bytes)
		if doc.append_from_buffer(bytes, "", st) != OK:
			continue
		var t1: int = Time.get_ticks_usec()
		var m: Model = make(doc, st, clip, fits)
		if m != null:
			m.parse_ms = (t1 - t0) / 1000.0
			m.build_ms = (Time.get_ticks_usec() - t1) / 1000.0
			return m
	return null


## Web: heroes/<file> next to the page.
func _fetch(file: String) -> void:
	if not is_inside_tree():
		return
	var req: HTTPRequest = HTTPRequest.new()
	add_child(req)
	_fetching[file] = req
	req.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
		if _fetching.get(file, null) != req:
			return
		_fetching.erase(file)
		req.queue_free()
		if result == HTTPRequest.RESULT_SUCCESS and code == 200 and not body.is_empty():
			if file == _want:
				_bytes[file] = body
		else:
			_take(file, null, RETRY_MISSING_MS if code == 404 else RETRY_MS))
	if req.request(page_dir() + web_dir + file) != OK:
		_fetching.erase(file)
		req.queue_free()
		_take(file, null, RETRY_MS)


## The folder of the web page (as MusicPlayer finds it); "" off the web.
static func page_dir() -> String:
	if not OS.has_feature("web"):
		return ""
	var href: Variant = JavaScriptBridge.eval("location.href.split('#')[0].split('?')[0]", true)
	var s: String = href if href is String else ""
	return s.substr(0, s.rfind("/") + 1)


# ---------------------------------------------------------------- making a model

## The scene of a read file, made ready to stand on the turntable and measured (build, then measure). Null (and
## nothing kept) when the file has no animation player or lacks the clip.
static func make(doc: GLTFDocument, st: GLTFState, clip: String, fits: bool = true) -> Model:
	var m: Model = build(doc, st, clip, fits)
	if m != null and fits:
		measure(m, st)
	return m


## The scene of a read file: its clip looping, its materials the showcase's (HeroModels.lit), scaled to HEIGHT with
## its feet on y = 0 (r3hero-clips.js r3ClipModel: by its resting box). fits false: left at its own size, and
## clip "" takes a file without clips.
static func build(doc: GLTFDocument, st: GLTFState, clip: String, fits: bool = true) -> Model:
	var scene: Node3D = doc.generate_scene(st) as Node3D
	if scene == null:
		return null
	var player: AnimationPlayer = scene.find_child("AnimationPlayer", true, false) as AnimationPlayer
	var bare: bool = not fits and clip == ""
	if not bare and (player == null or not player.has_animation(clip)):
		scene.free()
		return null
	if player != null and player.has_animation(clip):
		player.get_animation(clip).loop_mode = Animation.LOOP_LINEAR
	var white: ImageTexture = _plain(Color.WHITE)
	var flat: ImageTexture = _plain(Color(0.5, 0.5, 1.0))
	var lo: Vector3 = Vector3.INF
	var hi: Vector3 = -Vector3.INF
	for n: Node in scene.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		for s: int in mi.mesh.get_surface_count():
			mi.set_surface_override_material(s, dress(mi.mesh.surface_get_material(s) as BaseMaterial3D, white, flat))
		# The skinned body moves off its rest box: never culled (r3ClipClone: frustumCulled = false).
		mi.extra_cull_margin = 16384.0
		var box: AABB = _rel(mi, scene) * mi.get_aabb()
		lo = lo.min(box.position)
		hi = hi.max(box.end)
	var tall: float = hi.y - lo.y
	if not (tall > 0.0 and is_finite(tall)):
		scene.free()
		return null
	if fits:
		var k: float = HEIGHT / tall
		scene.scale = Vector3(k, k, k)
		scene.position = Vector3(0.0, -lo.y * k, 0.0)
	var holder: Node3D = Node3D.new()
	holder.name = "Hero"
	holder.add_child(scene)
	var m: Model = Model.new()
	m.root = holder
	m.player = player
	m.clip = clip
	return m


## How far m's posed model reaches (r3lobby.js r3lMeasure), a moment into its clip: a sample of each skinned mesh's
## vertices with their bones applied (read from the file's meshes in st), and the corners of each rigid part (the
## weapon) where its pose puts them. The model is then set down so its posed feet touch the ground (r3lModel: when
## they are more than 1.5 units off). side: the farthest a point lies left or right of the axis seen from the front
## (lobby_scene.json kinds: front, the turn the figure faces the camera at).
static func measure(m: Model, st: GLTFState, front: float = 0.5) -> void:
	var holder: Node3D = m.root
	var scene: Node3D = holder.get_child(0) as Node3D
	m.player.play(m.clip)
	m.player.seek(MEASURE_AT, true)
	var top: float = -INF
	var bot: float = INF
	var reach: float = 0.0
	var side: float = 0.0
	var ca: float = cos(front)
	var sa: float = sin(front)
	# Each drawn mesh's arrays as the file has them (the scene's mesh is made from, and kept by, its ImporterMesh).
	var source: Dictionary = {}
	for gm: GLTFMesh in st.get_meshes():
		if gm.mesh != null:
			source[gm.mesh.get_mesh()] = gm.mesh
	var pts: PackedVector3Array = PackedVector3Array()
	for n: Node in scene.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		var sk: Skeleton3D = mi.get_node_or_null(mi.skeleton) as Skeleton3D if mi.skin != null else null
		if sk == null:
			# A rigid part: the corners of its box, posed (scaled to nothing while hidden by its clip: left out).
			var to: Transform3D = _rel(mi, holder)
			var box: AABB = mi.get_aabb()
			if (to * box).size.length() < HEIGHT * 0.01:
				continue
			for c: int in 8:
				pts.append(to * box.get_endpoint(c))
			continue
		var skin: Skin = mi.skin
		var mats: Array[Transform3D] = []
		for j: int in skin.get_bind_count():
			var bi: int = skin.get_bind_bone(j)
			if bi < 0:
				bi = sk.find_bone(skin.get_bind_name(j))
			mats.append(sk.get_bone_global_pose(maxi(bi, 0)) * skin.get_bind_pose(j))
		var sto: Transform3D = _rel(sk, holder)
		var im: ImporterMesh = source.get(mi.mesh, null) as ImporterMesh
		if im == null:
			continue
		for s: int in im.get_surface_count():
			var arr: Array = im.get_surface_arrays(s)
			var pos: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			if pos.is_empty() or not (arr[Mesh.ARRAY_BONES] is PackedInt32Array) or not (arr[Mesh.ARRAY_WEIGHTS] is PackedFloat32Array):
				continue
			var bones: PackedInt32Array = arr[Mesh.ARRAY_BONES]
			var wts: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
			var per: int = floori(bones.size() / float(pos.size()))
			var step: int = maxi(1, floori(pos.size() / float(SAMPLES)))
			var v: int = 0
			while v < pos.size():
				var acc: Vector3 = Vector3.ZERO
				for q: int in per:
					var w: float = wts[v * per + q]
					var b: int = bones[v * per + q]
					if w > 0.0 and b < mats.size():
						acc += (mats[b] * pos[v]) * w
				pts.append(sto * acc)
				v += step
	var floor_points: PackedVector2Array = PackedVector2Array()
	for p: Vector3 in pts:
		if not p.is_finite():
			continue
		floor_points.append(Vector2(p.x, p.z))
		top = maxf(top, p.y)
		bot = minf(bot, p.y)
		reach = maxf(reach, Vector2(p.x, p.z).length())
		side = maxf(side, absf(p.x * ca + p.z * sa))
	m.player.seek(0.0, true)
	if not (top - bot > 10.0 and is_finite(top - bot)):
		# Nothing to measure by: the resting box (r3lModel's fall-back).
		m.top = HEIGHT
		m.bot = 0.0
		return
	var lift: float = -bot if absf(bot) > 1.5 else 0.0
	scene.position.y += lift
	m.top = top + lift
	m.bot = minf(0.0, bot + lift)
	m.reach = reach
	m.side = side
	# The hull diameter bounds the projected width at every angle. A sword held out to
	# one side should only count once, not twice as it does in the swept radius.
	m.footprint = Geometry2D.convex_hull(floor_points)
	for a: Vector2 in m.footprint:
		for b: Vector2 in m.footprint:
			m.span = maxf(m.span, a.distance_to(b))


## n's transform relative to top (an ancestor), worked out without the tree (the model is built off it).
static func _rel(n: Node3D, top: Node) -> Transform3D:
	var t: Transform3D = Transform3D.IDENTITY
	var at: Node = n
	while at != null and at != top:
		var a3: Node3D = at as Node3D
		if a3 != null:
			t = a3.transform * t
		at = at.get_parent()
	return t


static func _plain(c: Color) -> ImageTexture:
	var img: Image = Image.create(1, 1, false, Image.FORMAT_RGB8)
	img.set_pixel(0, 0, c)
	return ImageTexture.create_from_image(img)


## The showcase's custom two-light shader (key + hero-coloured rim + hemisphere ambient + normal map + ORM + ACES):
## replaces Godot's full PBR StandardMaterial3D so the first lobby frame compiles in ~0.5 s instead of >2 s on WebGL2.
const LIT_SHADER: String = """shader_type spatial;
render_mode unshaded, shadows_disabled, ambient_light_disabled, fog_disabled, cull_disabled;
uniform sampler2D tex : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap, repeat_enable;
uniform sampler2D orm_tex : hint_default_white, filter_linear_mipmap, repeat_enable;
uniform vec4 albedo_color : source_color = vec4(1.0);
uniform float metallic = 0.0;
uniform float roughness = 1.0;
uniform float normal_scale = 1.0;
uniform vec3 hemi_sky = vec3(0.70, 0.86, 0.79);
uniform vec3 hemi_ground = vec3(0.017, 0.033, 0.028);
uniform vec3 key_dir = vec3(-0.394, 0.676, 0.620);
uniform vec3 key_col = vec3(1.30, 1.06, 0.72);
uniform vec3 rim_dir = vec3(0.499, 0.436, -0.748);
uniform vec3 rim_col = vec3(0.75, 1.25, 1.05);
uniform float exposure = 1.08;
vec3 aces(vec3 x) {
	return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
vec3 srgb_to_lin(vec3 c) {
	return mix(pow((c + 0.055) / 1.055, vec3(2.4)), c / 12.92, vec3(lessThanEqual(c, vec3(0.04045))));
}
void fragment() {
	vec3 base = texture(tex, UV).rgb * albedo_color.rgb * srgb_to_lin(COLOR.rgb);
	vec4 orm = texture(orm_tex, UV);
	float m = clamp(metallic * orm.b, 0.0, 1.0);
	float r = clamp(roughness * orm.g, 0.08, 1.0);
	vec3 n_v = NORMAL;
	if (normal_scale > 0.001) {
		vec3 nm = texture(normal_tex, UV).xyz * 2.0 - 1.0;
		n_v = normalize(NORMAL + (TANGENT * nm.x + BINORMAL * nm.y) * normal_scale);
	}
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(n_v, 0.0)).xyz);
	vec3 v = normalize((INV_VIEW_MATRIX * vec4(VIEW, 0.0)).xyz);
	vec3 amb = mix(hemi_ground, hemi_sky, n.y * 0.5 + 0.5);
	float ndl1 = max(dot(n, key_dir), 0.0);
	float ndl2 = max(dot(n, rim_dir), 0.0);
	vec3 diff = base * (1.0 - m * 0.85) * (amb + key_col * ndl1 + rim_col * ndl2);
	float shin = mix(64.0, 6.0, r);
	vec3 f0 = mix(vec3(0.04), base, m);
	vec3 h1 = normalize(key_dir + v);
	vec3 h2 = normalize(rim_dir + v);
	vec3 spec = f0 * (key_col * pow(max(dot(n, h1), 0.0), shin) * ndl1 + rim_col * pow(max(dot(n, h2), 0.0), shin) * ndl2) * (1.15 - 0.65 * r);
	vec3 col = aces((diff + spec) * exposure);
	ALBEDO = mix(1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055, col * 12.92, vec3(lessThan(col, vec3(0.0031308))));
}
"""

static var _lit_shader: Shader = null
static var _kept: ShaderMaterial = null
static var _white: ImageTexture = null
static var _flat: ImageTexture = null


static func lit_shader() -> Shader:
	if _lit_shader == null:
		_lit_shader = Shader.new()
		_lit_shader.code = LIT_SHADER
	return _lit_shader


## The material every model surface is drawn with on the lobby turntable: double-sided custom two-light shader with
## albedo, normal and metal/rough maps. Every hero surface shares the one Shader object warmed by HeroShowcase.prewarm.
static func lit(albedo: Texture2D, normal: Texture2D, orm: Texture2D) -> ShaderMaterial:
	if _kept == null:
		_kept = _lit(null, null, null)
	return _lit(albedo, normal, orm)


## A plain lit material for fallback fight shapes (cylinders, boxes, capsules), reusing lit_shader() so no
## StandardMaterial3D PBR shader ever compiles on WebGL2.
static func plain_lit() -> ShaderMaterial:
	if _white == null:
		_white = _plain(Color.WHITE)
	if _flat == null:
		_flat = _plain(Color(0.5, 0.5, 1.0))
	var m: ShaderMaterial = lit(_white, _flat, _white)
	m.set_shader_parameter("normal_scale", 0.0)
	m.set_shader_parameter("metallic", 0.0)
	m.set_shader_parameter("rim_col", Vector3.ZERO)
	return m


static func _lit(albedo: Texture2D, normal: Texture2D, orm: Texture2D) -> ShaderMaterial:
	var m: ShaderMaterial = ShaderMaterial.new()
	m.shader = lit_shader()
	if albedo != null:
		m.set_shader_parameter("tex", albedo)
	if normal != null:
		m.set_shader_parameter("normal_tex", normal)
	if orm != null:
		m.set_shader_parameter("orm_tex", orm)
	m.set_shader_parameter("albedo_color", Color.WHITE)
	m.set_shader_parameter("metallic", 1.0)
	m.set_shader_parameter("roughness", 1.0)
	m.set_shader_parameter("normal_scale", 1.0)
	return m


## A model's material as the showcase draws it: the file's colour, maps and numbers on the one lit shader (lit).
static func dress(src: BaseMaterial3D, white: Texture2D, flat: Texture2D) -> ShaderMaterial:
	if src == null:
		var m0: ShaderMaterial = lit(white, flat, white)
		m0.set_shader_parameter("metallic", 0.0)
		m0.set_shader_parameter("normal_scale", 0.0)
		return m0
	var has_norm: bool = src.normal_enabled and src.normal_texture != null
	var normal: Texture2D = src.normal_texture if has_norm else flat
	var orm: Texture2D = src.metallic_texture if src.metallic_texture != null else src.roughness_texture
	var m: ShaderMaterial = lit(src.albedo_texture if src.albedo_texture != null else white, normal,
			orm if orm != null else white)
	m.set_shader_parameter("albedo_color", src.albedo_color)
	m.set_shader_parameter("metallic", src.metallic if src.metallic_texture != null else 0.0)
	m.set_shader_parameter("roughness", src.roughness)
	m.set_shader_parameter("normal_scale", src.normal_scale if has_norm else 0.0)
	m.set_meta("one_side", src.cull_mode == BaseMaterial3D.CULL_BACK)
	return m


## Applies the showcase stage's light uniforms (hemisphere, key, hero-coloured rim and exposure) to every surface under root.
static func set_stage_lights(root: Node, sd: Dictionary, rim_color: Color) -> void:
	if root == null:
		return
	var ld: Dictionary = LobbyScene.part("lights", sd)
	var hemi_e: float = LobbyScene.num(ld, "hemisphere", 0.95)
	var sky_lin: Color = LobbyScene.col(ld, "sky", Color("#dcefe6")).srgb_to_linear() * hemi_e
	var gnd_lin: Color = LobbyScene.col(ld, "ground", Color("#22332f")).srgb_to_linear() * hemi_e
	var key_at: Vector3 = LobbyScene.vec3(ld, "key_at", Vector3(-70, 120, 110)).normalized()
	var key_lin: Color = LobbyScene.col(ld, "key", Color("#ffe9c4")).srgb_to_linear() * LobbyScene.num(ld, "key_energy", 1.3)
	var rim_at: Vector3 = LobbyScene.vec3(ld, "rim_at", Vector3(80, 70, -120)).normalized()
	var rim_lin: Color = rim_color.srgb_to_linear() * LobbyScene.num(ld, "rim_energy", 1.5)
	var expo: float = LobbyScene.num(sd, "exposure", 1.08)
	var sky_v: Vector3 = Vector3(sky_lin.r, sky_lin.g, sky_lin.b)
	var gnd_v: Vector3 = Vector3(gnd_lin.r, gnd_lin.g, gnd_lin.b)
	var key_v: Vector3 = Vector3(key_lin.r, key_lin.g, key_lin.b)
	var rim_v: Vector3 = Vector3(rim_lin.r, rim_lin.g, rim_lin.b)
	for n: Node in root.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n as MeshInstance3D
		if mi == null or mi.mesh == null:
			continue
		for s: int in mi.mesh.get_surface_count():
			var sm: ShaderMaterial = mi.get_surface_override_material(s) as ShaderMaterial
			if sm == null or sm.shader != _lit_shader:
				continue
			sm.set_shader_parameter("hemi_sky", sky_v)
			sm.set_shader_parameter("hemi_ground", gnd_v)
			sm.set_shader_parameter("key_dir", key_at)
			sm.set_shader_parameter("key_col", key_v)
			sm.set_shader_parameter("rim_dir", rim_at)
			sm.set_shader_parameter("rim_col", rim_v)
			sm.set_shader_parameter("exposure", expo)


## Renames the WebP pictures of a binary glTF file (the masters' bodies) to WEBP, a type of the same length, in its
## JSON chunk: Godot's own WebP reader would otherwise take them before Pictures sees them, decoding them at once
## (on the web, all in one frame) and without their mipmaps.
static func claim_webp(bytes: PackedByteArray) -> void:
	if bytes.size() < 20 or bytes.decode_u32(0) != 0x46546C67:
		return
	var n: int = bytes.decode_u32(12)
	var from: PackedByteArray = "\"image/webp\"".to_utf8_buffer()
	var to: PackedByteArray = ("\"%s\"" % Pictures.WEBP).to_utf8_buffer()
	var end: int = mini(20 + n, bytes.size()) - from.size()
	# From quote to quote (PackedByteArray.find, in the engine), so only the JSON's strings are looked at here.
	var i: int = bytes.find(from[0], 20)
	while i >= 0 and i <= end:
		if bytes[i + 1] == from[1] and bytes.slice(i, i + from.size()) == from:
			for j: int in to.size():
				bytes[i + j] = to[j]
			i += from.size()
		else:
			i += 1
		i = bytes.find(from[0], i)


## Reads a model's pictures (JPEG, PNG or WebP) with their mipmaps: without them a 2048-pixel texture drawn at a
## third of its size shimmers as the model turns. On the thread that reads the file, so it asks the renderer for
## nothing. A read whose state holds an array under LATER (the web, Job) keeps each picture's bytes there instead, in
## the file's order, and gives a one-pixel stand-in: the pictures are decoded afterwards, a step a frame.
class Pictures:
	extends GLTFDocumentExtension

	const LATER: StringName = &"sworn_pictures_later"
	## A WebP picture as claim_webp renames it (the length of "image/webp").
	const WEBP: String = "image/webx"

	func _parse_image_data(state: GLTFState, image_data: PackedByteArray, mime_type: String, ret_image: Image) -> Error:
		var later: Variant = state.get_additional_data(LATER)
		if later is Array:
			(later as Array).append([image_data, mime_type])
			ret_image.copy_from(Image.create(1, 1, false, Image.FORMAT_RGB8))
			return OK
		var img: Image = decode(image_data, mime_type)
		if img == null:
			return ERR_SKIP
		img.generate_mipmaps()
		ret_image.copy_from(img)
		return OK

	## A JPEG, PNG or WebP picture's pixels; null when it is none of them or will not read.
	static func decode(data: PackedByteArray, mime_type: String) -> Image:
		var img: Image = Image.new()
		var err: Error = ERR_SKIP
		if mime_type == "image/jpeg":
			err = img.load_jpg_from_buffer(data)
		elif mime_type == "image/png":
			err = img.load_png_from_buffer(data)
		elif mime_type == "image/webp" or mime_type == WEBP:
			err = img.load_webp_from_buffer(data)
		return img if err == OK else null
