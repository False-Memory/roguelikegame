class_name HeroModels
extends Node
## The heroes' animated models for the lobby's showcase (r3hero-clips.js r3ClipRequest): assets/heroes/<file>.glb,
## loaded when a hero is first shown and never part of the game's download. Where they come from, as the recorded
## music (MusicPlayer): on the desktop a folder "heroes" beside the program, else the repository's assets/heroes
## (running from the project), read and built on a worker thread; in a web build heroes/<file>.glb beside the page,
## fetched and then built on the main thread in two frames (the file read, then the scene made). A model that could
## not be had is asked for again after a wait (RETRY_MS; a missing file RETRY_MISSING_MS). The showcase shows the
## portrait until its model has come. At most KEEP models are kept (r3lobby.js r3lBrowseKeep): a textured hero holds
## about 30 MB of textures.

const RETRY_MS: int = 20000
const RETRY_MISSING_MS: int = 300000
const KEEP: int = 3
## The height every model is scaled to (r3hero-clips.js: 70 units), its feet on y = 0.
const HEIGHT: float = 70.0

signal arrived(file: String)

## A model made: its holder (feet on the ground, HEIGHT tall), its animation player and clip, and how far the posed
## model reaches (top, bottom and the largest distance from the spin axis, weapon included; r3lobby.js r3lMeasure).
class Model:
	extends RefCounted
	var file: String = ""
	var root: Node3D = null
	var player: AnimationPlayer = null
	var clip: String = ""
	var top: float = HEIGHT
	var bot: float = 0.0
	var reach: float = 0.0
	## Milliseconds spent reading the file and making the scene (on whichever thread did it).
	var parse_ms: float = 0.0
	var build_ms: float = 0.0


## The folders searched on the desktop (first found wins), and the web's folder beside the page.
var folders: PackedStringArray = PackedStringArray()
var web_dir: String = "heroes/"
## Tests: loads started do not finish while true (the portrait stays).
var hold: bool = false
## Tests: added to the clock that times the retries.
var ms_skew: int = 0
## The longest main-thread time one model took when it arrived (ms), and the last model's parse and build times.
var arrive_worst_ms: float = 0.0
var last_parse_ms: float = 0.0
var last_build_ms: float = 0.0
## How many models arrived and how many failed (the web check reads them).
var arrived_n: int = 0
var failed_n: int = 0

var _models: Dictionary = {}
var _order: Array[String] = []
var _failed: Dictionary = {}
var _loading: Dictionary = {}
var _fetching: Dictionary = {}
## Requests cut off by leaving the tree, freed at the next poll.
var _dropped: Array[HTTPRequest] = []
var _bytes: Dictionary = {}
var _parsed: Dictionary = {}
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


## A request leaving the tree (the figure moved between the Courtyard and the Wanderers page) is cancelled without
## a word (HTTPRequest): it is forgotten, so that the next ask fetches the file again.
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
		for f: String in _models:
			var m: Model = _models[f]
			if m.root != null and m.root.get_parent() == null:
				m.root.free()
		_models.clear()
		_users -= 1
		if _users <= 0 and _ext != null:
			GLTFDocument.unregister_gltf_document_extension(_ext)
			_ext = null


## The model of file, when it has come; else null, and it is asked for (unless it is on its way or waiting out a
## failure). clip: the animation it plays (a model without it is refused, as r3ClipRequest refuses one without
## its clips).
func want(file: String, clip: String) -> Model:
	if file == "":
		return null
	if _models.has(file):
		_order.erase(file)
		_order.append(file)
		return _models[file]
	_clips[file] = clip
	if busy(file) or not may_try(file):
		return null
	if OS.has_feature("web"):
		_fetch(file)
	else:
		_load(file)
	return null


## How many models are on their way.
func loading() -> int:
	return _loading.size() + _fetching.size() + _bytes.size() + _parsed.size()


## Whether file is being read, fetched or built.
func busy(file: String) -> bool:
	return _loading.has(file) or _fetching.has(file) or _bytes.has(file) or _parsed.has(file)


func has(file: String) -> bool:
	return _models.has(file)


## Whether file may be asked for now: not after a failure until its wait is over.
func may_try(file: String) -> bool:
	return _ms() >= (_failed.get(file, 0) as int)


func _ms() -> int:
	return Time.get_ticks_msec() + ms_skew


## Lets go of the models shown longest ago, keeping at most KEEP and never the one on show (r3lobby.js r3lTrim).
func trim(showing: String, keep: int = KEEP) -> void:
	var i: int = 0
	while _order.size() > keep and i < _order.size():
		var f: String = _order[i]
		if f == showing:
			i += 1
			continue
		_order.remove_at(i)
		var m: Model = _models[f]
		_models.erase(f)
		if m.root != null:
			if m.root.get_parent() != null:
				m.root.get_parent().remove_child(m.root)
			m.root.free()


func _process(_delta: float) -> void:
	poll()


## Each frame: the desktop's finished loads, or (web) the next step of a fetched file.
func poll() -> void:
	for r: HTTPRequest in _dropped:
		r.queue_free()
	_dropped.clear()
	if hold:
		return
	for file: String in _loading.keys():
		var a: Array = _loading[file]
		var id: int = a[0]
		if not WorkerThreadPool.is_task_completed(id):
			continue
		WorkerThreadPool.wait_for_task_completion(id)
		_loading.erase(file)
		var out: Array = a[1]
		var t0: int = Time.get_ticks_usec()
		_take(file, out[0] as Model if not out.is_empty() else null, RETRY_MISSING_MS)
		arrive_worst_ms = maxf(arrive_worst_ms, (Time.get_ticks_usec() - t0) / 1000.0)
	# The web: one step a frame (the file read, then the scene made), so neither waits for the other.
	if not _parsed.is_empty():
		var file: String = _parsed.keys()[0]
		var p: Array = _parsed[file]
		_parsed.erase(file)
		var t1: int = Time.get_ticks_usec()
		var m: Model = make(p[0] as GLTFDocument, p[1] as GLTFState, str(_clips.get(file, "")))
		var ms: float = (Time.get_ticks_usec() - t1) / 1000.0
		if m != null:
			m.parse_ms = p[2] as float
			m.build_ms = ms
		_take(file, m, RETRY_MS)
		arrive_worst_ms = maxf(arrive_worst_ms, ms)
	elif not _bytes.is_empty():
		var file: String = _bytes.keys()[0]
		var body: PackedByteArray = _bytes[file]
		_bytes.erase(file)
		var t2: int = Time.get_ticks_usec()
		var doc: GLTFDocument = GLTFDocument.new()
		var st: GLTFState = GLTFState.new()
		var ok: bool = doc.append_from_buffer(body, "", st) == OK
		var ms: float = (Time.get_ticks_usec() - t2) / 1000.0
		arrive_worst_ms = maxf(arrive_worst_ms, ms)
		if ok:
			_parsed[file] = [doc, st, ms]
		else:
			_take(file, null, RETRY_MS)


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


## The desktop: read and built on a worker thread.
func _load(file: String) -> void:
	var out: Array = []
	var dirs: PackedStringArray = folders
	var clip: String = str(_clips.get(file, ""))
	var id: int = WorkerThreadPool.add_task(func() -> void: out.append(read_file(dirs, file, clip)))
	_loading[file] = [id, out]


## Waits for the loads still running (the loader is going away), and frees what they made.
func _finish_loads() -> void:
	for file: String in _loading.keys():
		var a: Array = _loading[file]
		WorkerThreadPool.wait_for_task_completion(a[0] as int)
		var out: Array = a[1]
		var m: Model = out[0] as Model if not out.is_empty() else null
		if m != null and m.root != null:
			m.root.free()
	_loading.clear()
	_parsed.clear()
	_bytes.clear()


## The first folder that has file: read and built (null when none has it, or it is not a model with clip).
static func read_file(dirs: PackedStringArray, file: String, clip: String) -> Model:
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
		if doc.append_from_buffer(bytes, "", st) != OK:
			continue
		var t1: int = Time.get_ticks_usec()
		var m: Model = make(doc, st, clip)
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
		_fetching.erase(file)
		req.queue_free()
		if result == HTTPRequest.RESULT_SUCCESS and code == 200 and not body.is_empty():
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

## The scene of a read file, made ready to stand on the turntable: its clip looping, its materials the showcase's
## (HeroModels.lit), scaled to HEIGHT with its feet on y = 0 (r3hero-clips.js r3ClipModel), and its posed reach
## measured. Null (and nothing kept) when the file has no animation player or lacks the clip.
static func make(doc: GLTFDocument, st: GLTFState, clip: String) -> Model:
	var scene: Node3D = doc.generate_scene(st) as Node3D
	if scene == null:
		return null
	var player: AnimationPlayer = scene.find_child("AnimationPlayer", true, false) as AnimationPlayer
	if player == null or not player.has_animation(clip):
		scene.free()
		return null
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
	# The posed reach, a moment into the clip (r3lMeasure poses it about 0.07 s in): the bones and every rigid part
	# (the weapon) in holder units; the rest box gives the head and the robe.
	player.play(clip)
	player.seek(0.07, true)
	var top: float = hi.y
	var bot: float = lo.y
	var reach: float = maxf(Vector2(lo.x, lo.z).length(), Vector2(hi.x, hi.z).length()) * 0.75
	for n: Node in scene.find_children("*", "Skeleton3D", true, false):
		var sk: Skeleton3D = n
		var to: Transform3D = _rel(sk, scene)
		for b: int in sk.get_bone_count():
			var p: Vector3 = to * sk.get_bone_global_pose(b).origin
			top = maxf(top, p.y)
			bot = minf(bot, p.y)
			reach = maxf(reach, Vector2(p.x, p.z).length())
	for n: Node in scene.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		if mi.skin != null:
			continue
		var box: AABB = _rel(mi, scene) * mi.get_aabb()
		if box.size.length() < tall * 0.01:
			continue
		for c: int in 8:
			var p: Vector3 = box.get_endpoint(c)
			top = maxf(top, p.y)
			bot = minf(bot, p.y)
			reach = maxf(reach, Vector2(p.x, p.z).length())
	m.top = (top - lo.y) * k
	m.bot = minf(0.0, (bot - lo.y) * k)
	m.reach = reach * k
	player.seek(0.0, true)
	return m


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


## The material every model surface is drawn with: lit, double-sided, with an albedo, a normal map and a
## metal/rough map (blue and green, as glTF stores them). Every surface has all three, so every hero is drawn by one
## shader, which the warm-up compiles before the lobby shows (HeroShowcase.prewarm); a part without a map gets a
## plain one.
static func lit(albedo: Texture2D, normal: Texture2D, orm: Texture2D) -> StandardMaterial3D:
	var m: StandardMaterial3D = StandardMaterial3D.new()
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_texture = albedo
	m.normal_enabled = true
	m.normal_texture = normal
	m.metallic = 1.0
	m.roughness = 1.0
	m.metallic_texture = orm
	m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
	m.roughness_texture = orm
	m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
	return m


## A model's material as the showcase draws it: the file's colour, maps and numbers on the one lit shader (lit).
static func dress(src: BaseMaterial3D, white: Texture2D, flat: Texture2D) -> StandardMaterial3D:
	if src == null:
		return lit(white, flat, white)
	var normal: Texture2D = src.normal_texture if src.normal_enabled and src.normal_texture != null else flat
	var orm: Texture2D = src.metallic_texture if src.metallic_texture != null else src.roughness_texture
	var m: StandardMaterial3D = lit(src.albedo_texture if src.albedo_texture != null else white, normal,
			orm if orm != null else white)
	m.albedo_color = src.albedo_color
	m.metallic = src.metallic if src.metallic_texture != null else 0.0
	m.roughness = src.roughness
	m.metallic_texture_channel = src.metallic_texture_channel
	m.roughness_texture_channel = src.roughness_texture_channel
	if src.metallic_texture == null:
		m.metallic_texture = white
	if src.roughness_texture == null:
		m.roughness_texture = white
	return m


## Reads a model's pictures (JPEG or PNG) with their mipmaps: without them a 2048-pixel texture drawn at a third of
## its size shimmers as the model turns. On the thread that reads the file, so it asks the renderer for nothing.
class Pictures:
	extends GLTFDocumentExtension

	func _parse_image_data(_state: GLTFState, image_data: PackedByteArray, mime_type: String, ret_image: Image) -> Error:
		var img: Image = Image.new()
		var err: Error = ERR_SKIP
		if mime_type == "image/jpeg":
			err = img.load_jpg_from_buffer(image_data)
		elif mime_type == "image/png":
			err = img.load_png_from_buffer(image_data)
		if err != OK:
			return ERR_SKIP
		img.generate_mipmaps()
		ret_image.copy_from(img)
		return OK
