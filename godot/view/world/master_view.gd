class_name MasterView
extends Node3D
## The stage masters and the rivals as the browser game draws them (r3bosses.js, r3boss-clips.js). A master is its
## animated model (assets/bosses, master_look.json), its clip chosen by what the fight's clocks say it does: idle or
## running, the charge's wind-up and lunge, the special's wind-up and release, and its defeat; its weapon in its
## hand and its other props (a hat, orbiting swords or beads, a bell, a banner, a drum) placed as r3boss-clips.js
## places them. A rival is the hero model it copies, darkened. Around both: a ground aura, a glow behind, a blob
## shadow, the charge's warning rings, a streak behind a lunge or a dash, motes when a master blinks or anyone
## dies, stun stars, and ink wisps off a rival. A pending arrival holds combat until its model is visible.
## A missing or timed-out asset still gets a visible fallback. This view only reads the fight.
##
## The models are read by loaders the game gives (make_loaders; none in most tests, which then see the plain
## cylinders): the masters' bodies and props from bosses/ (one file at a time, the stage's master asked for when the
## fight begins), the rivals' hero models from heroes/ (the lobby's loader first, which may have the hero already).

const DATA: String = "res://data/view/master_look.json"
## A move farther than this in a frame is a jump (the Abbess's blink, r3bUpdate), not a run.
const JUMP: float = 120.0
const MOTES_MASTER: int = 22
const MOTES_RIVAL: int = 10
const WISPS: int = 7
const CHARGE_RING: Color = Color("#ff955d")
const STAR: Color = Color("#fff1a0")
const BLOB: Color = Color("#04080a")
const WISP: Color = Color("#0a0c12")


## A master's body made from its loaded files: the holder (yaw, height/1.85), the body, the props and their roles.
class Body:
	extends RefCounted
	var root: Node3D = null
	var player: AnimationPlayer = null
	var head: Node3D = null
	var key: String = ""
	var props: Array[Node3D] = []
	var roles: PackedStringArray = PackedStringArray()
	var js: PackedInt32Array = PackedInt32Array()
	var ns: PackedInt32Array = PackedInt32Array()
	var mats: Array[ShaderMaterial] = []
	var active: String = ""
	var clip_t: float = 0.0


## One master or rival being drawn (r3bRig): what is read from its foe each frame and what is drawn from it.
class Rig:
	extends RefCounted
	var e: Foe = null
	var id: int = 0
	var boss: bool = false
	var key: String = ""
	var hero: int = -1
	var color: Color = Color.WHITE
	var height: float = 60.0
	var seed: float = 0.0
	var yaw: float = 0.0
	var px: float = 0.0
	var py: float = 0.0
	var speed: float = 0.0
	var mode: int = 0
	var k: float = 0.0
	var rel: float = 0.0
	var was_wind: bool = false
	var gl: float = 0.0
	var flash: float = 0.0
	var flash_t: float = 0.0
	var flash_cd: float = 0.0
	var struck: int = -1
	var streak: float = 0.0
	var burst: float = 0.0
	var dash: bool = false
	var stunned: bool = false
	var dying: float = -1.0
	var die_len: float = 1.7
	var clock: float = 0.0
	var seen: bool = false
	var waited: float = 0.0
	## Each mote's angle, reach, speed and delay (the view's own numbers, from the foe's id).
	var motes: PackedFloat32Array = PackedFloat32Array()
	var motes_k: float = -1.0
	var motes_spread: float = 0.0
	## What the effects show this frame (r3bApply, r3bDie).
	var aura_s: float = 0.0
	var aura_a: float = 0.0
	var back_w: float = 0.0
	var back_h: float = 0.0
	var back_y: float = 0.0
	var back_z: float = 0.0
	var blob_a: float = 0.0
	var wisp_a: float = 0.5
	var node: Node3D = null
	var body: Body = null
	var figure: HeroFigure = null


## The masters' and the rivals' loaders (make_loaders), and the lobby's (a rival's hero may be there already).
var bosses: HeroModels = null
var heroes: HeroModels = null
var lobby: HeroModels = null
var glow: ViewBatch
## What the last update drew: figures shown as models, and as plain cylinders by the world.
var shown_models: int = 0
var dying_n: int = 0

var _data: Dictionary = {}
var _rigs: Dictionary = {}
var _dying: Array[Rig] = []
var _wanted: Array[String] = []
## Only the live scene polls the streaming loaders. Offline view tests may opt in with simulated downloads.
var stream_encounters: bool = false
var pending: Dictionary = {}
const MAX_HOLD: float = 12.0
var _rivals: Array[int] = []
var _floor: int = 0
var _look: StageLook = null
var _moon: bool = false
var _fog: Vector2 = Vector2(1000.0, 4000.0)
var _tilt: Basis = Basis.IDENTITY
var _every: float = 3.0
var _charge_for: float = 0.45
var _hx: float = 0.0
var _hy: float = 0.0
var _t: float = 0.0
## The world's batches the effects go into (the shadows and wisps, the charge's rings), given each update.
var _soft: ViewBatch = null
var _ring: ViewBatch = null


func _init(data: Dictionary = {}) -> void:
	name = "Masters"
	_data = data if not data.is_empty() else ViewData.read(DATA)
	var quad: PlaneMesh = PlaneMesh.new()
	quad.size = Vector2(1.0, 1.0)
	glow = ViewBatch.new(self, quad, ViewShade.glow(), 32)


## The loaders of the masters' and the rivals' models (the game makes them; tests that want models too).
func make_loaders() -> void:
	if bosses != null:
		return
	var f: Dictionary = ViewData.part(_data, "folders")
	bosses = HeroModels.new()
	bosses.name = "MasterModels"
	bosses.fit = false
	bosses.web_dir = str(f.get("web", "bosses/"))
	var exe: String = OS.get_executable_path().get_base_dir().path_join(str(f.get("desktop", "bosses")))
	var repo: String = ProjectSettings.globalize_path("res://").path_join(str(f.get("repository", "../assets/bosses")))
	bosses.folders = PackedStringArray([exe, repo.simplify_path()])
	add_child(bosses)
	heroes = HeroModels.new()
	heroes.name = "RivalModels"
	add_child(heroes)


## The model a master is drawn as (master_look.json masters, else by its move).
func key_of(e: Foe) -> String:
	var m: Dictionary = ViewData.part(ViewData.part(_data, "masters"), str(e.spec.get("name", "")))
	if m.has("model"):
		return str(m["model"])
	var by: Dictionary = ViewData.part(_data, "by_attack")
	return str(by.get(str(e.spec.get("attack", "")), by.get("_", "qing")))


func color_of(e: Foe) -> Color:
	var m: Dictionary = ViewData.part(ViewData.part(_data, "masters"), str(e.spec.get("name", "")))
	return ViewData.col(m, "color", ViewData.col(_data, "color", Color("#ffd27a")))


## The files of a master's model: its body first, then its props.
func files_of(key: String) -> PackedStringArray:
	var m: Dictionary = ViewData.part(ViewData.part(_data, "models"), key)
	var out: PackedStringArray = PackedStringArray()
	if m.is_empty():
		return out
	out.append(str(m.get("body", "")))
	for p: Variant in ViewData.list(m, "props"):
		var pd: Dictionary = p
		out.append(str(pd.get("file", "")))
	return out


## A new fight: every figure gone; the stage's master asked for (its files come one at a time).
func reset(f: Fight) -> void:
	for id: int in _rigs:
		_free(_rigs[id] as Rig)
	_rigs.clear()
	for r: Rig in _dying:
		_free(r)
	_dying.clear()
	_wanted.clear()
	pending.clear()
	_floor = 0
	_rivals.clear()
	if stream_encounters:
		# Duelists are rolled at the instant they appear. Warm the possible looks serially,
		# without sampling the fight's random stream or loading the player's own model twice.
		for rival: Dictionary in f.data.events["rivals"]:
			var index: int = int(FightData.num(rival, "hero"))
			if index != f.mine().index:
				_rivals.append(index)
	var g: Dictionary = f.data.master
	_every = FightData.num(g, "charge_every")
	_charge_for = FightData.num(g, "charge_for")
	var list: Array[Dictionary] = f.data.masters
	if not list.is_empty():
		var spec: Dictionary = list[f.look] if f.look >= 0 and f.look < list.size() else list[0]
		var probe: Foe = Foe.new()
		probe.spec = spec
		_want(key_of(probe))


func _prefetch(f: Fight) -> void:
	if not stream_encounters:
		return
	# In the climb after a stage the master rotates every third floor.
	if f.asc != null and f.asc.n != _floor and f.asc.phase == "wave":
		_floor = f.asc.n
		if not f.asc.mode and f.asc.boss_floor(_floor) and not f.data.masters.is_empty():
			var probe: Foe = Foe.new()
			@warning_ignore("integer_division")
			probe.spec = f.data.masters[(f.look + _floor / 3) % f.data.masters.size()]
			_want(key_of(probe))
	if heroes == null or heroes.loading() != 0 or not pending.is_empty():
		return
	while not _rivals.is_empty():
		var index: int = _rivals.pop_front()
		var file: String = LobbyScene.hero_model(index)
		if file != "" and not heroes.has(file) and (lobby == null or not lobby.has(file)) and heroes.may_try(file):
			heroes.want(file, LobbyScene.hero_clip(index))
			return


## No wait for failed or malformed files, and a deadline even for a stalled network request.
func _loading(r: Rig) -> bool:
	if r.boss:
		if bosses == null:
			return false
		var missing: bool = false
		for file: String in files_of(r.key):
			if not bosses.has(file):
				if file == "" or not bosses.may_try(file):
					return false
				missing = true
		return missing
	var file: String = LobbyScene.hero_model(r.hero)
	return file != "" and heroes != null and not heroes.has(file) and heroes.may_try(file) and (lobby == null or not lobby.has(file))


func _want(key: String) -> void:
	if key == "":
		return
	_wanted.erase(key)
	_wanted.append(key)
	_prune(int(ViewData.num(_data, "keep_models", 2.0)))


## Keeps the models of the masters on the field (and dying) and of the latest asked for, up to keep in all, and
## lets the loader go of every other master's files (in the Ascent all six would otherwise stay, hundreds of MB).
func _prune(keep: int) -> void:
	var need: Array[String] = []
	for id: int in _rigs:
		var r: Rig = _rigs[id]
		if r.boss and r.key != "" and not need.has(r.key):
			need.append(r.key)
	for r: Rig in _dying:
		if r.boss and r.key != "" and not need.has(r.key):
			need.append(r.key)
	var i: int = _wanted.size() - 1
	while i >= 0 and need.size() < keep:
		if not need.has(_wanted[i]):
			need.append(_wanted[i])
		i -= 1
	var kept: Array[String] = []
	for k: String in _wanted:
		if need.has(k):
			kept.append(k)
	_wanted = kept
	if bosses == null:
		return
	var files: PackedStringArray = PackedStringArray()
	for k: String in need:
		files.append_array(files_of(k))
	bosses.keep_only(files)


## Back to the lobby: every figure gone, and only the last master's model kept (the next fight is likely on the
## same stage); the rivals' loader keeps one model.
func release() -> void:
	for id: int in _rigs:
		_free(_rigs[id] as Rig)
	_rigs.clear()
	for r: Rig in _dying:
		_free(r)
	_dying.clear()
	pending.clear()
	_rivals.clear()
	_prune(1)
	if heroes != null:
		heroes.trim("", 1)


## The next file the masters wanted still lack is asked for (one at a time: the loader lets go of any other).
func _feed() -> void:
	if bosses == null:
		return
	for key: String in _wanted:
		for file: String in files_of(key):
			if file == "" or bosses.has(file):
				continue
			if bosses.may_try(file):
				bosses.want(file, "")
				return


## Whether every file of key has come.
func ready(key: String) -> bool:
	if bosses == null:
		return false
	var files: PackedStringArray = files_of(key)
	if files.is_empty():
		return false
	for file: String in files:
		if not bosses.has(file):
			return false
	return true


func set_look(look: StageLook) -> void:
	_look = look
	for m: ShaderMaterial in _all_mats():
		LookShader.set_stage(m, look)
		if _moon:
			LookShader.set_moon(m, look, true)
	for r: Rig in _all_rigs():
		if r.figure != null:
			r.figure.set_look(look)


func set_moon(on: bool) -> void:
	_moon = on
	if _look == null:
		return
	for m: ShaderMaterial in _all_mats():
		LookShader.set_moon(m, _look, on)
	for r: Rig in _all_rigs():
		if r.figure != null:
			r.figure.set_moon(on)


func set_fog(near: float, far: float) -> void:
	_fog = Vector2(near, far)
	for m: ShaderMaterial in _all_mats():
		LookShader.set_fog(m, near, far)
	for r: Rig in _all_rigs():
		if r.figure != null:
			r.figure.set_fog(near, far)


func _all_rigs() -> Array[Rig]:
	var out: Array[Rig] = []
	for id: int in _rigs:
		out.append(_rigs[id] as Rig)
	out.append_array(_dying)
	return out


func _all_mats() -> Array[ShaderMaterial]:
	var out: Array[ShaderMaterial] = []
	for r: Rig in _all_rigs():
		if r.body != null:
			out.append_array(r.body.mats)
	return out


## Whether e is drawn by this view (a master or a rival).
static func draws(e: Foe) -> bool:
	return e.boss or e.kind.name == "rival"


## Whether e is shown as its model this frame (else the world draws its cylinder).
func has_model(e: Foe) -> bool:
	var r: Variant = _rigs.get(e.id, null)
	if not (r is Rig):
		return false
	var rig: Rig = r
	return rig.body != null or (rig.figure != null and rig.figure.has_model())


# ---------------------------------------------------------------- each frame

## Draws every master and rival of the fight (r3bFrame): dt the fight's time gone by, real the frame's, t the
## fight's clock; hit_at: each foe's last struck step (the world's).
func update(f: Fight, dt: float, real: float, t: float, pitch: float, hit_at: Dictionary, soft: ViewBatch,
		ring: ViewBatch) -> void:
	_tilt = Basis(Vector3.RIGHT, PI / 2.0 - pitch)
	_soft = soft
	_ring = ring
	_t = t
	var h: FightHero = f.mine()
	_hx = h.x
	_hy = h.y
	glow.begin()
	shown_models = 0
	pending.clear()
	for id: int in _rigs:
		var r0: Rig = _rigs[id]
		r0.seen = false
	for e: Foe in f.foes:
		if e.dead or e.gone or not draws(e):
			continue
		var rig: Rig = _rigs.get(e.id, null)
		if rig == null:
			rig = _make(f, e)
			_rigs[e.id] = rig
		rig.seen = true
		_take_body(rig)
		# A party's fight waits for nobody's download: the plain shape stands in.
		if stream_encounters and f.coop == null and not has_model(e) and rig.waited < MAX_HOLD:
			if _loading(rig):
				rig.waited += real
				pending[e.id] = true
				continue
			rig.waited = MAX_HOLD
		var struck: int = hit_at.get(e.id, -1)
		_step(f, rig, e, dt, t, struck)
		if rig.body != null or (rig.figure != null and rig.figure.has_model()):
			shown_models += 1
		_draw(rig)
	for id: int in _rigs.keys():
		var rig: Rig = _rigs[id]
		if rig.seen:
			continue
		_rigs.erase(id)
		var e: Foe = rig.e
		if e.hp <= 0.0 and not e.gone:
			rig.dying = 0.0
			rig.clock = t
			_dying.append(rig)
		elif e.gone:
			rig.dying = 0.0
			rig.die_len = ViewData.num(ViewData.part(_data, "die"), "gone", 0.45)
			rig.clock = t
			_dying.append(rig)
		else:
			_free(rig)
	# The fight ends the moment a master dies: a death plays on in the frame's time.
	var ddt: float = dt if dt > 0.0 else (real if f.result != "" else 0.0)
	var i: int = _dying.size() - 1
	while i >= 0:
		var rig: Rig = _dying[i]
		rig.clock += ddt
		if _die(rig, ddt, rig.clock):
			_dying.remove_at(i)
			_free(rig)
		else:
			_draw(rig)
		i -= 1
	dying_n = _dying.size()
	glow.end()
	_prefetch(f)
	_feed()


func _make(f: Fight, e: Foe) -> Rig:
	var r: Rig = Rig.new()
	r.e = e
	r.id = e.id
	r.boss = e.boss
	r.seed = e.seed * 6.283
	r.px = e.x
	r.py = e.y
	r.yaw = atan2(_hx - e.x, _hy - e.y)
	r.node = Node3D.new()
	r.node.name = "Master%d" % e.id
	add_child(r.node)
	var die: Dictionary = ViewData.part(_data, "die")
	if e.boss:
		r.height = e.r * ViewData.num(_data, "height_k", 3.42)
		r.color = color_of(e)
		r.key = key_of(e)
		r.die_len = ViewData.num(die, "master", 1.7)
		_want(r.key)
	else:
		var rv: Dictionary = ViewData.part(_data, "rival")
		r.height = maxf(ViewData.num(rv, "min_height", 64.0), e.r * ViewData.num(rv, "height_k", 2.816))
		r.color = ViewData.col(rv, "color", Color("#ff7a6a"))
		r.die_len = ViewData.num(die, "rival", 0.8)
		r.hero = e.look
		if r.hero < 0 and f.ev != null and f.ev.rival == e:
			r.hero = int(FightData.num(f.ev.who, "hero"))
		r.hero = maxi(r.hero, 0)
	# The motes' numbers: the view's own stream (never the fight's), the same for the same foe.
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = hash(e.id * 7919 + 17)
	var n: int = MOTES_MASTER if e.boss else MOTES_RIVAL
	r.motes.resize(n * 4)
	for j: int in n:
		r.motes[j * 4] = rng.randf() * 6.283
		r.motes[j * 4 + 1] = 0.25 + rng.randf() * 0.75
		r.motes[j * 4 + 2] = 0.5 + rng.randf() * 0.8
		r.motes[j * 4 + 3] = rng.randf()
	return r


func _free(r: Rig) -> void:
	if r.node != null:
		r.node.queue_free()
	r.node = null
	r.body = null
	r.figure = null


## Puts the model on once its files have come: a master's body and props, a rival's hero model.
func _take_body(r: Rig) -> void:
	if r.boss:
		if r.body == null and ready(r.key):
			r.body = _build(r)
		return
	if r.figure != null and r.figure.has_model():
		return
	var file: String = LobbyScene.hero_model(r.hero)
	if file == "":
		return
	# Taken without asking when either loader has it; else asked of the rivals' loader only while it is idle or
	# already on this file, so two rivals copying different heroes never cut off each other's download.
	var src: HeroModels.Model = null
	if lobby != null and lobby.has(file):
		src = lobby.model(file)
	elif heroes != null:
		src = heroes.model(file)
		if src == null and (heroes.loading() == 0 or heroes.busy(file)) and heroes.may_try(file):
			src = heroes.want(file, LobbyScene.hero_clip(r.hero))
	if src == null:
		return
	if r.figure == null:
		r.figure = HeroFigure.new()
		r.figure.afterimages = false
		var rv: Dictionary = ViewData.part(_data, "rival")
		r.figure.dark = ViewData.col(rv, "dark", Color("#a96665"))
		r.node.add_child(r.figure)
	r.figure.reset(r.color, _look)
	if not r.figure.set_model(src):
		return
	if _moon:
		r.figure.set_moon(true)
	r.figure.set_fog(_fog.x, _fog.y)
	var s: float = r.height / HeroModels.HEIGHT
	r.figure.scale = Vector3(s, s, s)


## What the foe does this frame (r3bUpdate): its smoothed speed, its mode and the progress through it, its facing,
## its glow and its hit flash.
func _step(f: Fight, r: Rig, e: Foe, dt: float, t: float, struck: int) -> void:
	var dx: float = e.x - r.px
	var dy: float = e.y - r.py
	var jump: bool = dx * dx + dy * dy > JUMP * JUMP
	if dt > 0.0:
		var sp: float = 0.0 if jump else minf(1.0, sqrt(dx * dx + dy * dy) / dt / 120.0)
		r.speed += (sp - r.speed) * minf(1.0, dt * 8.0)
		if jump:
			r.burst = 0.6
	r.px = e.x
	r.py = e.y
	var fx: float = _hx - e.x
	var fy: float = _hy - e.y
	r.dash = false
	if r.boss:
		if e.wind > 0.0:
			r.mode = 3
			r.k = minf(1.0, 1.0 - e.wind / (e.wind_max if e.wind_max > 0.0 else 1.0))
			r.was_wind = true
		else:
			if r.was_wind:
				r.was_wind = false
				r.rel = 0.5
			if r.rel > 0.0:
				r.mode = 4
				r.k = 1.0 - r.rel / 0.5
			elif e.charging and e.charge > _every - _charge_for:
				r.mode = 2
				r.k = (_every - e.charge) / maxf(_charge_for, 0.001)
				r.dash = true
				fx = e.cvx
				fy = e.cvy
			elif e.charge < 0.6:
				r.mode = 1
				r.k = maxf(0.0, 1.0 - e.charge / 0.6)
			else:
				r.mode = 0
				r.k = 0.0
		r.rel -= dt
	elif e.phase == Foe.Duel.AIM or e.phase == Foe.Duel.DASH:
		fx = e.aim_x
		fy = e.aim_y
		r.dash = e.phase == Foe.Duel.DASH
	var want: float = atan2(fx, fy)
	var da: float = wrapf(want - r.yaw, -PI, PI)
	r.yaw += da * minf(1.0, dt * (30.0 if r.dash else 9.0))
	var q: float = _ease(clampf(r.k, 0.0, 1.0))
	var g: float = 0.0
	if r.boss:
		match r.mode:
			1:
				g = 0.5 * q
			2:
				g = 0.6
			3:
				g = q
			4:
				g = 1.0 - r.k
	r.gl += (g - r.gl) * minf(1.0, dt * (26.0 if r.mode == 4 or r.dash else 13.0))
	# A fresh hit flashes for 70 ms, at most every quarter second.
	r.flash_cd -= dt
	r.flash_t -= dt
	if struck > r.struck and r.flash_cd <= 0.0 and dt > 0.0:
		r.flash_t = 0.07
		r.flash_cd = 0.25
	r.struck = maxi(r.struck, struck)
	r.flash = 1.0 if r.flash_t > 0.0 else maxf(0.0, r.flash - dt * 14.0)
	r.stunned = e.statuses != null and e.statuses.has("stun")
	_apply(r, t, dt)
	r.node.position = Vector3(e.x, 0.0, e.y)


static func _ease(k: float) -> float:
	return k * k * (3.0 - 2.0 * k)


static func _smooth(x: float) -> float:
	var c: float = clampf(x, 0.0, 1.0)
	return c * c * (3.0 - 2.0 * c)


## The body and the shared effects (r3bApply), for a living or a dying figure.
func _apply(r: Rig, t: float, dt: float) -> void:
	var hh: float = r.height
	if r.figure != null and r.figure.has_model():
		var mode: String = "idle"
		if r.dying >= 0.0:
			mode = "defeat"
		elif r.e.phase == Foe.Duel.DASH:
			mode = "dash"
		elif r.e.phase == Foe.Duel.AIM:
			mode = "attack"
		elif r.speed > 0.12:
			mode = "run"
		r.figure.yaw = r.yaw
		r.figure.pose_mode(mode, dt)
	if r.body != null:
		_tick(r, r.body, dt)
	var pulse: float = 0.5 + 0.5 * sin(t * 3.0 + r.seed)
	r.aura_a = (0.3 if r.boss else 0.34) + pulse * 0.08 + r.gl * 0.3
	r.aura_s = hh * (2.0 + r.gl * 0.6 + pulse * 0.08)
	r.back_w = hh * (1.35 + r.gl * 0.5)
	r.back_h = hh * (1.6 + r.gl * 0.5)
	r.back_y = hh * 0.5
	r.back_z = -hh * 0.45
	r.blob_a = 0.62 if r.boss else 0.5
	r.wisp_a = 0.5
	r.streak += ((1.0 if r.dash else 0.0) - r.streak) * minf(1.0, dt * (30.0 if r.dash else 7.0))
	r.motes_k = -1.0
	if r.burst > 0.0:
		r.burst -= dt
		r.motes_k = 1.0 - maxf(0.0, r.burst) / 0.6
		r.motes_spread = 0.7


## A death (r3bDie): a flare, the defeat clip, the body fading, a shockwave, a pillar of light and the motes
## scattering. True when it is over.
func _die(r: Rig, dt: float, t: float) -> bool:
	r.dying += dt
	var k: float = minf(1.0, r.dying / maxf(r.die_len, 0.001))
	var hh: float = r.height
	var fade: float = maxf(0.0, (k - 0.4) / 0.6)
	r.gl = sin(minf(1.0, k / 0.5) * PI)
	r.speed *= 0.9
	r.flash = 1.0 if k < 0.12 else maxf(0.0, 0.6 - k * 2.0)
	r.mode = 0
	r.dash = false
	r.burst = 0.0
	_apply(r, t, dt)
	r.aura_s = hh * (2.0 + k * 5.0)
	r.aura_a = 0.7 * (1.0 - k)
	r.back_w = hh * (1.4 + k * 1.2) * (1.0 - fade * 0.6)
	r.back_h = hh * (1.7 + k * 3.0)
	r.back_y = hh * (0.55 + k * 0.8)
	r.back_z = 0.0
	r.blob_a = 0.5 * (1.0 - fade)
	r.wisp_a = 0.5 * (1.0 - fade)
	r.motes_k = maxf(0.0, (k - 0.3) / 0.7)
	r.motes_spread = 1.1
	r.stunned = false
	return k >= 1.0


## The effects of a figure this frame, through the world's batches (soft, ring) and the glow.
func _effects(r: Rig, soft: ViewBatch, ring: ViewBatch) -> void:
	var hh: float = r.height
	var x: float = r.node.position.x
	var z: float = r.node.position.z
	var c: Color = r.color
	soft.add(x, 1.0, z, hh * (1.25 if r.boss else 0.95), 1.0, hh * (1.25 if r.boss else 0.95), 0.0, Color(BLOB, r.blob_a))
	glow.add(x, 1.4, z, r.aura_s, 1.0, r.aura_s, 0.0, Color(c, clampf(r.aura_a, 0.0, 1.0)))
	_billboard(x, r.back_y, z + r.back_z, r.back_w, r.back_h, Color(c, 0.22))
	if r.boss and r.mode == 1 and r.dying < 0.0:
		var rc: Color = Color(CHARGE_RING, 0.35 + 0.6 * r.k)
		ring.add(x, 2.0, z, 56.0, 2.0, 56.0, 0.0, rc)
		var s2: float = 55.0 * (1.7 - 0.7 * r.k)
		ring.add(x, 2.0, z, s2, 2.0, s2, 0.0, rc)
	if r.streak > 0.03:
		var length: float = hh * (2.4 if r.boss else 3.2) * r.streak
		var w: float = hh * 0.75
		var b: Basis = Basis(Vector3.UP, r.yaw)
		var at: Vector3 = b * Vector3(0.0, 0.0, -length * 0.42)
		glow.add_basis(Basis(b.x * w, b.y, b.z * length), x + at.x, hh * 0.4, z + at.z, Color(c, 0.55 * r.streak),
				Color())
	if r.motes_k >= 0.0:
		var n: int = floori(r.motes.size() / 4.0)
		for i: int in n:
			var a: float = r.motes[i * 4] + r.motes_k * 2.5 * r.motes[i * 4 + 2]
			var rr: float = hh * (0.12 + r.motes_k * r.motes_spread * r.motes[i * 4 + 1])
			var lk: float = clampf(r.motes_k * 1.25 - r.motes[i * 4 + 3] * 0.25, 0.0, 1.0)
			if lk <= 0.0 or lk >= 1.0:
				continue
			var y: float = hh * (0.15 + r.motes[i * 4 + 3] * 0.6 + lk * r.motes[i * 4 + 2] * 0.9)
			var s: float = hh * 0.11 * (1.0 - lk) * (1.0 - lk) + 0.01
			_billboard(x + cos(a) * rr, y, z + sin(a) * rr, s, s, Color(c, 0.85))
	if r.stunned:
		var t: float = _t
		for j: int in 3:
			_billboard(x + cos(t * 6.0 + j * 2.1) * hh * 0.2, hh * 1.02 + sin(t * 9.0 + j) * 2.0,
					z + sin(t * 6.0 + j * 2.1) * hh * 0.2, hh * 0.13, hh * 0.13, Color(STAR, 1.0))
	if not r.boss:
		# "Your shadow": ink wisps curling up off the duelist.
		for j: int in WISPS:
			var ph: float = fposmod(_t * (0.5 + (j % 3) * 0.11) + j * 0.271 + r.seed, 1.0)
			var a2: float = j * 2.3 + r.seed + ph * 2.2
			var rr2: float = hh * (0.3 - 0.12 * ph)
			var wv: float = sin(ph * PI)
			var tb: Basis = _tilt
			soft.add_basis(Basis(tb.x * (hh * 0.3 * wv + 0.01), tb.y, tb.z * (hh * 0.42 * wv + 0.01)),
					x + cos(a2) * rr2 + ph * ph * hh * 0.2, hh * (0.1 + ph * 1.05), z + sin(a2) * rr2,
					Color(WISP, r.wisp_a), Color())


func _billboard(x: float, y: float, z: float, w: float, h: float, c: Color) -> void:
	var b: Basis = _tilt
	glow.add_basis(Basis(b.x * w, b.y, b.z * h), x, y, z, c, Color())


func _draw(r: Rig) -> void:
	if _soft != null and _ring != null:
		_effects(r, _soft, _ring)


# ---------------------------------------------------------------- a master's model

## A master's body from its loaded files (r3BossClipLoad): null when a clip, its hand or its head is missing.
func _build(r: Rig) -> Body:
	var m: Dictionary = ViewData.part(ViewData.part(_data, "models"), r.key)
	var src: HeroModels.Model = bosses.model(str(m.get("body", "")))
	if src == null or src.root == null:
		return null
	var holder: Node3D = src.root.duplicate() as Node3D
	var player: AnimationPlayer = holder.find_child("AnimationPlayer", true, false) as AnimationPlayer
	var clips: Dictionary = ViewData.part(_data, "clips")
	var need: Array = ViewData.list(clips, "modes").duplicate()
	need.append(str(clips.get("run", "Running")))
	need.append(str(clips.get("defeat", "Defeat")))
	var hand: Node3D = holder.find_child(str(m.get("hand", "WeaponGrip")), true, false) as Node3D
	var head: Node3D = holder.find_child(str(m.get("head", "Crown")), true, false) as Node3D
	var ok: bool = player != null and hand != null and head != null
	if ok:
		for c: Variant in need:
			if not player.has_animation(str(c)):
				ok = false
	if not ok:
		holder.free()
		print("MasterView: the model of %s lacks a clip, its hand or its head; drawn plain" % r.key)
		# Not asked again this fight.
		_wanted.erase(r.key)
		r.key = ""
		return null
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	player.stop()
	var bd: Body = Body.new()
	bd.key = r.key
	bd.player = player
	bd.head = head
	var root: Node3D = Node3D.new()
	root.name = "Body"
	var bscale: float = ViewData.num(m, "scale", 2.0)
	holder.scale = Vector3(bscale, bscale, bscale)
	holder.position = Vector3(0.0, ViewData.num(m, "ground", 0.9), 0.0)
	root.add_child(holder)
	var made: Dictionary = {}
	_dress(holder, made)
	for p: Variant in ViewData.list(m, "props"):
		var spec: Dictionary = p
		var ps: HeroModels.Model = bosses.model(str(spec.get("file", "")))
		if ps == null or ps.root == null:
			continue
		var role: String = str(spec.get("role", ""))
		var model: Node3D = ps.root.duplicate() as Node3D
		var sc: float = ViewData.num(spec, "scale", 1.0)
		if role == "weapon":
			var tv: Array = ViewData.list(spec, "turn")
			var turn: Quaternion = Quaternion(ViewData.to_num(tv[0], 0.0), ViewData.to_num(tv[1], 0.0),
					ViewData.to_num(tv[2], 0.0), ViewData.to_num(tv[3], 1.0)).normalized() if tv.size() == 4 \
					else Quaternion.IDENTITY
			var grip: Vector3 = ViewData.vec(spec, "grip", Vector3.ZERO)
			model.transform = Transform3D(Basis(turn).scaled(Vector3(sc, sc, sc)), -(turn * grip) * sc)
		else:
			var box: AABB = _box(model)
			var size: float = maxf(box.size.x, maxf(box.size.y, box.size.z))
			var k: float = sc / maxf(size, 0.0001)
			model.transform = Transform3D(Basis().scaled(Vector3(k, k, k)), -box.get_center() * k)
			if role == "orbit" and r.key == "qing":
				var axes: Quaternion = Quaternion(Vector3(-0.744, -0.203, 0.425).normalized(), Vector3.UP)
				model.transform = Transform3D(Basis(axes), Vector3.ZERO) * model.transform
		_dress(model, made)
		var count: int = maxi(1, int(ViewData.num(spec, "count", 1.0)))
		for j: int in count:
			var obj: Node3D = Node3D.new()
			obj.add_child(model if j == 0 else model.duplicate() as Node3D)
			if role == "weapon":
				hand.add_child(obj)
				obj.scale = Vector3.ONE / bscale
			else:
				root.add_child(obj)
				bd.props.append(obj)
				bd.roles.append(role)
				bd.js.append(j)
				bd.ns.append(count)
	for mv: Variant in made.values():
		bd.mats.append(mv as ShaderMaterial)
	bd.root = root
	r.node.add_child(root)
	for sm: ShaderMaterial in bd.mats:
		if _look != null:
			LookShader.set_stage(sm, _look)
			if _moon:
				LookShader.set_moon(sm, _look, true)
		LookShader.set_fog(sm, _fog.x, _fog.y)
	var s: float = r.height / 1.85
	root.scale = Vector3(s, s, s)
	_tick(r, bd, 0.0)
	return bd


## Every surface under n drawn with the fight's lit material (HeroFigure's: the stage's light, a flash, a fade).
static func _dress(n: Node3D, made: Dictionary) -> void:
	for c: Node in n.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = c
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.extra_cull_margin = 16384.0
		for s: int in mi.mesh.get_surface_count():
			var from: Material = mi.get_surface_override_material(s)
			if from == null:
				from = mi.mesh.surface_get_material(s)
			if not made.has(from):
				made[from] = HeroFigure._material(from as BaseMaterial3D)
			mi.set_surface_override_material(s, made[from] as ShaderMaterial)


## The resting box of a model's meshes in its own space.
static func _box(n: Node3D) -> AABB:
	var out: AABB = AABB()
	var first: bool = true
	for c: Node in n.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = c
		var t: Transform3D = Transform3D.IDENTITY
		var at: Node = mi
		while at != null and at != n:
			var a3: Node3D = at as Node3D
			if a3 != null:
				t = a3.transform * t
			at = at.get_parent()
		var b: AABB = t * mi.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out


## The master's clip and props this frame (r3BossClipTick): the mode's clip (a wind-up, a lunge or a release set to
## its progress, idle and running looping, the defeat to the death's), the props placed by their roles, the flash
## and the fade.
func _tick(r: Rig, b: Body, dt: float) -> void:
	var clips: Dictionary = ViewData.part(_data, "clips")
	var modes: Array = ViewData.list(clips, "modes")
	var dead: bool = r.dying >= 0.0
	var sel: String = str(clips.get("defeat", "Defeat")) if dead else (str(clips.get("run", "Running"))
			if r.mode == 0 and r.speed > 0.12 else str(modes[clampi(r.mode, 0, modes.size() - 1)]))
	var loop: bool = sel == str(modes[0]) or sel == str(clips.get("run", "Running"))
	if sel != b.active:
		b.active = sel
		b.clip_t = 0.0
		b.player.play(sel)
	var span: float = b.player.get_animation(sel).length
	var at: float
	if loop:
		b.clip_t += maxf(dt, 0.0)
		at = fmod(b.clip_t, span) if span > 0.0 else 0.0
	else:
		at = clampf(r.dying / r.die_len if dead else r.k, 0.0, 1.0) * span
	b.player.seek(at, true)
	b.root.rotation = Vector3(0.0, r.yaw, 0.0)
	var k: float = clampf(at / span, 0.0, 1.0) if span > 0.0 else 0.0
	var wind: bool = sel == str(modes[3])
	var release: bool = sel == str(modes[4])
	var tau: float = TAU
	var top: Vector3 = Vector3(0.0, 1.85, 0.0)
	var hq: Quaternion = Quaternion.IDENTITY
	if b.head.is_inside_tree():
		var inv: Transform3D = b.root.global_transform.affine_inverse() * b.head.global_transform
		top = inv.origin
		hq = inv.basis.get_rotation_quaternion()
	for i: int in b.props.size():
		var obj: Node3D = b.props[i]
		var role: String = b.roles[i]
		var j: int = b.js[i]
		var n: int = b.ns[i]
		var angle: float = j * tau / n
		var fall: float = _smooth((k - 0.13) / 0.5) if dead else 0.0
		match role:
			"hat":
				var pos: Vector3 = top
				var q: Quaternion = hq
				if b.key == "abbess":
					q = q * Quaternion(Vector3.RIGHT, -0.29)
				if fall > 0.0:
					pos = pos.lerp(Vector3(0.84 if b.key == "wan" else -0.86, 0.135, 0.45), fall)
					pos.y += sin(PI * fall) * 0.48
					q = q * Quaternion(Vector3.BACK, fall * 3.3) * Quaternion(Vector3.RIGHT, fall * 0.63)
				obj.transform = Transform3D(Basis(q), pos)
			"orbit":
				var sword: bool = b.key == "qing"
				var a: float = angle + (0.0 if wind or release else k * tau)
				var fan: float = (j - (n - 1) / 2.0) * 0.45
				var fk: float = 1.0 if release else (_smooth(k * 1.4) if wind else 0.0)
				var depart: float = clampf((k - 0.021 * j) * 1.7, 0.0, 1.0) if release else 0.0
				var pos: Vector3 = Vector3(sin(a) * 1.03, 1.21 + 0.2 * sin(2.0 * a), cos(a) * 0.83 - 0.17)
				var w5: float = a + 5.0 * (1.0 if release else k)
				var target: Vector3 = Vector3(1.17 * sin(fan), 1.18 + cos(fan) * 1.06, -0.41) if sword \
						else Vector3(0.56 * sin(w5), 1.24 + 0.54 * cos(w5), 0.25)
				pos = pos.lerp(target, fk)
				if release:
					pos += Vector3((fan if sword else sin(a)) * depart, 0.0, depart * (3.6 if sword else cos(a) * 2.0))
				var q: Quaternion = Quaternion(Vector3.UP, Vector3(0.18 * sin(a), 1.0 - fk * 0.99, 0.2 + fk).normalized())
				pos.y -= fall * 1.22
				var s: float = maxf(0.001, 1.0 - maxf(depart, fall))
				if release and k > 0.76:
					s = maxf(0.001, _smooth((k - 0.76) / 0.24))
					pos = Vector3(sin(angle) * 1.03, 1.21 + 0.2 * sin(2.0 * angle), cos(angle) * 0.83 - 0.17)
					q = Quaternion(Vector3.UP, Vector3(0.18 * sin(angle), 1.0, 0.2).normalized())
				obj.transform = Transform3D(Basis(q).scaled(Vector3(s, s, s)), pos)
			"bell":
				var y: float = 0.8
				if dead:
					y = 0.79 + 1.2 * _smooth(k * 3.0) - 1.51 * _smooth((k - 0.55) / 0.23)
				elif wind:
					y = 0.8 + k
				elif release:
					y = 1.8 - k
				var rz: float = sin(k * 35.0) * 0.15 if release else 0.0
				var s: float = 1.0 + 0.5 * fall if dead else 1.0
				var bb: Basis = (Basis(Vector3.RIGHT, -0.26) * Basis(Vector3.BACK, rz)).scaled(Vector3(s, s, s))
				obj.transform = Transform3D(bb, Vector3(0.99 * (1.0 - fall), y, -0.54 * (1.0 - fall)))
			"banner":
				obj.visible = wind or release or dead
				var s: float = maxf(0.001, 1.0 - _smooth((k - 0.7) / 0.3)) if dead else 1.0
				obj.transform = Transform3D(Basis(Vector3.UP, 1.1 + 0.1 * sin(k * 11.0)).scaled(Vector3(s, s, s)),
						Vector3(-1.01, 0.88, -0.58))
			_:
				obj.visible = wind or release
				var s: float = 1.0
				if wind:
					s = 1.0 + 0.105 * exp(-pow((k - 0.5) * 32.0, 2.0)) + 0.105 * exp(-pow((k - 0.85) * 32.0, 2.0))
				obj.transform = Transform3D(Basis().scaled(Vector3(s, s, s)), Vector3(1.1, 0.43, -0.62))
	var fade: float = 1.0 - clampf((k - 0.4) / 0.6, 0.0, 1.0) if dead else 1.0
	var fl: float = r.flash * 0.19
	for m: ShaderMaterial in b.mats:
		m.set_shader_parameter("flash", Vector3(fl, fl, fl))
		m.set_shader_parameter("fade", fade)


## A glow of each effect (the warm-up behind the lobby compiles the glow's shader); off: none.
func warm(on: bool) -> void:
	glow.begin()
	if on:
		glow.add(40.0, 30.0, 0.0, 20.0, 1.0, 20.0, 0.0, Color(0.2, 0.2, 0.2, 0.5))
	glow.end()
