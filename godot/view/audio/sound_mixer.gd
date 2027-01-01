class_name SoundMixer
extends Node
## Plays the game's sound effects as sound.js does: requests are merged per sound and frame (sndQ, sndFlush), a
## sound plays at most every def.min seconds, at most def.poly of it sound at once, and at most 28 voices in all, a
## new sound taking the voice of the lowest-priority oldest one (sndVoice). Buses as the browser game's: effects,
## interface, ambience and music under the output, with the effects eased down in a crowded fight (the density
## leveller), ducks (sndDuck), and pause, choice and lobby levels (sndApply). Ambience: a stage's looping bed and its
## random details (sndAmbStart, sndAmbDetails). The output goes through a compressor and a limiter like sndInit's.
## Its clock is its own (now, moved by tick); it hears nothing by itself: SoundCues tells it what to play.
## Differences from the browser (docs/port/godot-by-feature.md, "Known shifts"): pan in five steps (pan buses),
## sounds start on the frame instead of the sample, a stolen voice stops without its 5 ms fade.

const BUSES: PackedStringArray = ["Sfx", "Ui", "Amb", "Music"]
## The pan steps of the effects and ambience buses: index 0..4 for pan -0.75..0.75.
const PAN_STEPS: PackedFloat32Array = [-0.75, -0.375, 0.0, 0.375, 0.75]
const PAN_NAMES: PackedStringArray = ["L2", "L1", "", "R1", "R2"]
## Below this a level is silence (the bus is muted).
const QUIET: float = 0.0001
## A sound made on the spot when asked for before the warm-up reached it: samples × layers at most this.
const TINY: float = 4000.0
## The warm-up's order: the lobby's sounds, then the fight's common ones, the rarer fight sounds, then the rest.
const WARM_FIRST: PackedStringArray = ["ui_click", "ui_open", "ui_close", "ui_page", "page", "ui_error", "ui_buy",
	"ui_equip", "ui_upgrade", "ui_claim", "ui_star", "runstart", "hit", "crit", "kill", "killmany", "qi", "levelup",
	"card", "pick", "hurt", "dash", "ward", "heal", "lowhp", "jade", "w_*", "elite", "elitedie", "chest", "gear0",
	"evwarn", "evbegin", "bossin", "cast_*", "hit_*", "warn_*", "burst_*", "fissure", "quake", "whirl", "missile",
	"shard", "vortex", "bossdown", "victory", "defeat", "tally", "rankup", "union", "awaken", "u_*", "gust", "revive",
	"reroll", "banish"]

## A voice of the pool.
class Voice:
	extends RefCounted
	var player: AudioStreamPlayer = null
	var name: String = ""
	var prio: int = 0
	var start: float = -9.0
	var end: float = -9.0
	var bus: String = ""


## A sound's merged requests of this frame (sndQ's d.qn, d.qg, ...), and when it last played.
class Pending:
	extends RefCounted
	var n: int = 0
	var g: float = 0.0
	var pan: float = 0.0
	var rate: float = 0.0
	var v: int = -1
	var t: float = 0.0
	var last: float = -9.0


var settings: GameSettings = null
## The clock (seconds), moved by tick.
var now: float = 0.0
## What the game is doing: run, paused, choosing, lobby (sndPhase).
var phase: String = "lobby"
## Whether the window is hidden (document.hidden): the output is silent.
var hidden: bool = false
## Tests: every voice started, as [name, gain, pan, rate, variant, start].
var log_on: bool = false
var log: Array = []
## Counts (sndStats).
var plays: int = 0
var stolen: int = 0
var dropped: int = 0
var merged: int = 0
var renders: int = 0
var render_ms: float = 0.0
var tick_us: int = 0
var ticks: int = 0
var max_voices: int = 0

var _voices: Array[Voice] = []
var _pend: Dictionary = {}
var _dirty: Array[String] = []
var _later: Array = []
var _ducks: Array = []
var _lvl: Dictionary = {}
var _dens: float = 0.0
var _dens_n: int = 0
var _dens_t: float = 0.0
var _streams: Dictionary = {}
var _rng: RandomNumberGenerator = RandomNumberGenerator.new()
var _amb: AudioStreamPlayer = null
var _amb_i: int = -1
var _amb_g: float = 0.0
var _amb_t0: float = 0.0
var _amb_vol: float = 0.0
var _amb_next: float = 0.0
var _fading: Array = []
var _warm: Array = []
var _thread: Thread = null
var _mutex: Mutex = Mutex.new()
var _done: Array = []
var _stop: bool = false
## The warm-up was started: sounds not made yet are left to it (ready_stream).
var _warm_on: bool = false
## Keys the thread has made.
var _made: Dictionary = {}
## Without threads: the render in progress (SoundSynth.make) and its key.
var _job: SoundSynth.Job = null
var _job_key: String = ""
## Pre-baked QOA sound archive (generated during web export/CI from data/sound/sounds.json by bake_sfx.gd + qoa_pack.py).
const BAKED_PATH: String = "res://art/sfx/baked.sfx"
const BAKED_MAGIC: int = 0x51584653 # "SFXQ" little-endian

static var _baked_checked: bool = false
static var _baked_bytes: PackedByteArray = PackedByteArray()
static var _baked_rate: int = 32000
static var _baked_index: Dictionary = {}

## Use pre-baked QOA archive when present (tests can set false to exercise runtime SoundSynth warm-up).
var baked_on: bool = true
var baked_loaded: int = 0
## On a thread (the desktop) or in slices each frame (the web, which has no threads).
var threaded: bool = not OS.has_feature("web")
## Plays skipped because their sound was not made yet.
var unready: int = 0
## The longest warm_step.
var warm_worst_ms: float = 0.0


func _init() -> void:
	_rng.randomize()
	ensure_buses()
	SoundSynth.data()
	for i: int in int(SoundSynth._fv(SoundSynth.data().get("voices", 28))):
		var v: Voice = Voice.new()
		v.player = AudioStreamPlayer.new()
		add_child(v.player)
		_voices.append(v)
	for k: String in ["out", "sfx", "ui", "amb", "music"]:
		_lvl[k] = -1.0


## The buses (once per program): Sfx, Ui, Amb, Music into the output, the pan buses of Sfx and Amb, and the music's
## own (MusicNotes, see MusicPlayer). The output gets sndInit's compressor and a limiter at 0.94.
static func ensure_buses() -> void:
	if AudioServer.get_bus_index("Sfx") >= 0:
		return
	for b: String in BUSES:
		_add_bus(b, "Master", 0.0)
	for b: String in ["Sfx", "Amb"]:
		for i: int in PAN_NAMES.size():
			if PAN_NAMES[i] != "":
				_add_bus(b + PAN_NAMES[i], b, PAN_STEPS[i])
	var notes: int = _add_bus("MusicNotes", "Music", 0.0)
	AudioServer.set_bus_volume_db(notes, linear_to_db(0.55))
	var verb: AudioEffectReverb = AudioEffectReverb.new()
	verb.room_size = 0.55
	verb.damping = 0.4
	verb.wet = 0.2
	verb.dry = 1.0
	verb.predelay_msec = 12.0
	AudioServer.add_bus_effect(notes, verb)
	_add_bus("MusicNotesL", "MusicNotes", -0.42)
	_add_bus("MusicNotesR", "MusicNotes", 0.42)
	var comp: AudioEffectCompressor = AudioEffectCompressor.new()
	comp.threshold = -14.0
	comp.ratio = 8.0
	comp.attack_us = 3000.0
	comp.release_ms = 180.0
	AudioServer.add_bus_effect(0, comp)
	var lim: AudioEffectHardLimiter = AudioEffectHardLimiter.new()
	lim.ceiling_db = linear_to_db(0.94)
	AudioServer.add_bus_effect(0, lim)


static func _add_bus(name: String, send: String, pan: float) -> int:
	var i: int = AudioServer.bus_count
	AudioServer.add_bus(i)
	AudioServer.set_bus_name(i, name)
	AudioServer.set_bus_send(i, send)
	if pan != 0.0:
		var p: AudioEffectPanner = AudioEffectPanner.new()
		p.pan = pan
		AudioServer.add_bus_effect(i, p)
	return i


## The bus a voice of bus b at pan plays on.
static func pan_bus(b: String, pan: float) -> String:
	if b != "Sfx" and b != "Amb":
		return b
	var i: int = clampi(roundi(pan / 0.375), -2, 2) + 2
	return b + PAN_NAMES[i]


static func _bus_of(def: Dictionary) -> String:
	match str(def.get("bus", "sfx")):
		"ui": return "Ui"
		"amb": return "Amb"
		"music": return "Music"
	return "Sfx"


func _exit_tree() -> void:
	finish_warm()


# ---------------------------------------------------------------- the rendered sounds

## Reads the pre-baked QOA archive once (if present in the pack). Returns true if any entries were loaded.
static func _ensure_baked(path: String = BAKED_PATH) -> bool:
	if path == BAKED_PATH and _baked_checked:
		return not _baked_index.is_empty()
	if path == BAKED_PATH:
		_baked_checked = true
	if not FileAccess.file_exists(path):
		return false
	return load_baked_bytes(FileAccess.get_file_as_bytes(path))


## Parses an "SFXQ" QOA archive buffer into the static baked cache (also callable directly by tests).
static func load_baked_bytes(bytes: PackedByteArray) -> bool:
	_baked_bytes = PackedByteArray()
	_baked_index = {}
	_baked_checked = true
	if bytes.size() < 16 or bytes.decode_u32(0) != BAKED_MAGIC:
		return false
	var sr: int = bytes.decode_u32(4)
	var idx_len: int = bytes.decode_u32(12)
	if sr <= 0 or idx_len <= 0 or 16 + idx_len > bytes.size():
		return false
	var parsed: JsJson.Parsed = JsJson.parse(bytes.slice(16, 16 + idx_len).get_string_from_utf8())
	if not parsed.ok or not (parsed.value is Dictionary):
		return false
	var data_start: int = 16 + idx_len
	var raw_index: Dictionary = parsed.value
	var valid_index: Dictionary = {}
	for k_v: Variant in raw_index:
		var row_v: Variant = raw_index[k_v]
		if not (row_v is Array):
			continue
		var row: Array = row_v
		if row.size() < 4:
			continue
		var off: int = int(SoundSynth._fv(row[0]))
		var length: int = int(SoundSynth._fv(row[1]))
		var lp: int = 1 if int(SoundSynth._fv(row[2])) != 0 else 0
		var samples: int = int(SoundSynth._fv(row[3]))
		if off < data_start or length <= 0 or off + length > bytes.size() or samples <= 0:
			continue
		valid_index[str(k_v)] = [off, length, lp, samples]
	if valid_index.is_empty():
		return false
	_baked_bytes = bytes
	_baked_rate = sr
	_baked_index = valid_index
	return true


## Clears the static baked cache (for tests).
static func clear_baked() -> void:
	_baked_checked = false
	_baked_bytes = PackedByteArray()
	_baked_index = {}


func _from_baked(key: String) -> AudioStreamWAV:
	if not baked_on or not _ensure_baked():
		return null
	var row_v: Variant = _baked_index.get(key, null)
	if not (row_v is Array):
		return null
	var row: Array = row_v
	if row.size() < 4:
		return null
	var off: int = int(SoundSynth._fv(row[0]))
	var length: int = int(SoundSynth._fv(row[1]))
	var lp: bool = int(SoundSynth._fv(row[2])) != 0
	var samples: int = int(SoundSynth._fv(row[3]))
	if off < 16 or length <= 0 or off + length > _baked_bytes.size():
		return null
	var w: AudioStreamWAV = AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_QOA
	w.mix_rate = _baked_rate
	w.stereo = false
	w.data = _baked_bytes.slice(off, off + length)
	if lp:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_begin = 0
		w.loop_end = samples
	_streams[key] = w
	baked_loaded += 1
	return w


## Variant v of a sound as a stream: taken from the pre-baked QOA archive when present, else rendered now (sndBuffers).
func stream(name: String, v: int) -> AudioStreamWAV:
	var key: String = "%s#%d" % [name, v]
	var s: Variant = _streams.get(key, null)
	if s is AudioStreamWAV:
		return s
	var baked: AudioStreamWAV = _from_baked(key)
	if baked != null:
		return baked
	_take_warm()
	s = _streams.get(key, null)
	if s is AudioStreamWAV:
		return s
	var t0: int = Time.get_ticks_usec()
	var def: Dictionary = SoundSynth.sound(name)
	var lp: bool = def.get("loop", false) == true
	var w: AudioStreamWAV = SoundSynth.stream(SoundSynth.render(def, v), lp)
	render_ms += (Time.get_ticks_usec() - t0) / 1000.0
	renders += 1
	_streams[key] = w
	return w


## The stream to play now, or null: once the warm-up runs, a sound it has not made yet is not made on the spot
## (that would stop the frame for up to a quarter of a second, measured) unless it is tiny; it is moved to the
## front of the warm-up and this play is skipped (counted in unready).
func ready_stream(name: String, v: int) -> AudioStreamWAV:
	var key: String = "%s#%d" % [name, v]
	var s: Variant = _streams.get(key, null)
	if s is AudioStreamWAV:
		return s
	var baked: AudioStreamWAV = _from_baked(key)
	if baked != null:
		return baked
	_take_warm()
	s = _streams.get(key, null)
	if s is AudioStreamWAV:
		return s
	if _warm_on and not tiny(SoundSynth.sound(name)):
		want(name, v)
		unready += 1
		return null
	return stream(name, v)


func is_ready(name: String, v: int) -> bool:
	var key: String = "%s#%d" % [name, v]
	if _streams.has(key):
		return true
	return baked_on and _ensure_baked() and _baked_index.has(key)


## A sound cheap enough to make on the spot (about a millisecond or less, measured on the desktop): its samples
## times its layers at most TINY.
static func tiny(def: Dictionary) -> bool:
	var n: float = SoundSynth._fv(def.get("len", 1.0)) * SoundSynth.rate()
	return n * maxi(1, (def.get("layers", []) as Array).size()) <= TINY


## The order of the warm-up: the names (or name prefixes ending in *) in WARM_FIRST, then the other sounds, then
## the ambience beds (a stage's own bed is asked for when its fight starts).
static func warm_order() -> Array:
	var all: Dictionary = SoundSynth.sounds()
	var taken: Dictionary = {}
	var out: Array = []
	var groups: Array = [[], [], []]
	for pat: String in WARM_FIRST:
		for name: String in all:
			if taken.has(name):
				continue
			if name == pat or (pat.ends_with("*") and name.begins_with(pat.left(-1))):
				taken[name] = true
				(groups[0] as Array).append(name)
	for name: String in all:
		if not taken.has(name):
			var def: Dictionary = all[name]
			(groups[2 if def.get("loop", false) == true else 1] as Array).append(name)
	for g: Variant in groups:
		for name: String in (g as Array):
			var def: Dictionary = all[name]
			for v: int in maxi(1, int(SoundSynth._fv(def.get("var", 1)))):
				out.append([name, v])
	return out


## Starts making every sound ahead of use (sndWarmStart), in warm_order. On the desktop on a thread of its own; in
## a build without threads (the web) from warm_step, a slice of a render at a time under a time budget each frame.
func start_warm() -> void:
	if _warm_on:
		return
	_warm_on = true
	var all_order: Array = warm_order()
	if baked_on and _ensure_baked():
		_warm = []
		for it: Variant in all_order:
			var a: Array = it
			var key: String = "%s#%d" % [a[0], a[1]]
			if not _baked_index.has(key):
				_warm.append(a)
	else:
		_warm = all_order
	if threaded and not _warm.is_empty():
		_thread = Thread.new()
		_thread.start(_warm_all)


## The thread: takes the front of the queue until it is empty (want() may put a sound at the front meanwhile).
func _warm_all() -> void:
	while not _stop:
		_mutex.lock()
		var it: Variant = _warm.pop_front() if not _warm.is_empty() else null
		_mutex.unlock()
		if it == null:
			return
		var a: Array = it
		var name: String = a[0]
		var v: int = a[1]
		var key: String = "%s#%d" % [name, v]
		_mutex.lock()
		var have: bool = _made.has(key)
		_mutex.unlock()
		if have:
			continue
		var def: Dictionary = SoundSynth.sound(name)
		var t0: int = Time.get_ticks_usec()
		var lp: bool = def.get("loop", false) == true
		var w: AudioStreamWAV = SoundSynth.stream(SoundSynth.render(def, v), lp)
		var ms: float = (Time.get_ticks_usec() - t0) / 1000.0
		_mutex.lock()
		_made[key] = true
		_done.append([key, w, ms])
		_mutex.unlock()


## A sound wanted now: to the front of the warm-up.
func want(name: String, v: int) -> void:
	if not _warm_on:
		return
	var key: String = "%s#%d" % [name, v]
	if key == _job_key:
		return
	_mutex.lock()
	for i: int in _warm.size():
		var a: Array = _warm[i]
		if a[0] == name and a[1] == v:
			_warm.remove_at(i)
			break
	_warm.push_front([name, v])
	_mutex.unlock()


func _take_warm() -> void:
	if _thread == null:
		return
	_mutex.lock()
	var got: Array = _done
	_done = []
	_mutex.unlock()
	for it: Variant in got:
		var a: Array = it
		var key: String = a[0]
		if not _streams.has(key):
			_streams[key] = a[1]
			renders += 1
			var ms: float = a[2]
			render_ms += ms
	if not _thread.is_alive():
		_thread.wait_to_finish()
		_thread = null
		_take_warm_rest()


func _take_warm_rest() -> void:
	for it: Variant in _done:
		var a: Array = it
		var key: String = a[0]
		if not _streams.has(key):
			_streams[key] = a[1]
			renders += 1
	_done = []


## Without threads: goes on making the warm-up's sounds for budget_us microseconds (a render longer than that
## goes on at the next call, where it stopped). The time spent is counted in render_ms.
func warm_step(budget_us: int) -> void:
	if threaded or not _warm_on:
		return
	var t0: int = Time.get_ticks_usec()
	var end: int = t0 + budget_us
	while Time.get_ticks_usec() < end:
		if _job == null:
			if _warm.is_empty():
				break
			var a: Array = _warm.pop_front()
			var name: String = a[0]
			var v: int = a[1]
			if is_ready(name, v):
				continue
			_job = SoundSynth.Job.new()
			_job.limit = end
			_job_key = "%s#%d" % [name, v]
			(SoundSynth.make as Callable).call(SoundSynth.sound(name), v, _job)
		elif not _job.done:
			_job.resume(end)
		if _job.done:
			if not _streams.has(_job_key):
				_streams[_job_key] = _job.out
				renders += 1
			_job = null
			_job_key = ""
	var spent: float = (Time.get_ticks_usec() - t0) / 1000.0
	render_ms += spent
	if spent > warm_worst_ms:
		warm_worst_ms = spent


## Waits for the warm-up thread (when the game closes).
func finish_warm() -> void:
	if _thread != null:
		_stop = true
		_thread.wait_to_finish()
		_thread = null


## Sounds the warm-up has still to make (the one being made included).
func warm_left() -> int:
	_mutex.lock()
	var n: int = _warm.size()
	_mutex.unlock()
	return n + (1 if _job != null or _thread != null else 0)


# ---------------------------------------------------------------- playing

## sndQ: a request for a sound, merged with the others of this frame. pan -1..1 (NAN = the centre), g the gain, rate
## the playback rate (0 = 1), v the variant (-1 = any).
func q(name: String, pan: float = NAN, g: float = 1.0, rate: float = 0.0, v: int = -1) -> void:
	var def: Dictionary = SoundSynth.sound(name)
	if def.is_empty():
		return
	var p: Pending = _pend.get(name, null)
	if p == null:
		p = Pending.new()
		_pend[name] = p
	if p.n == 0:
		p.t = now
		p.pan = 0.0
		p.g = 0.0
		p.rate = 0.0
		p.v = -1
		if not _dirty.has(name):
			_dirty.append(name)
	p.n += 1
	p.pan += 0.0 if is_nan(pan) else pan
	if g > p.g:
		p.g = g
	if rate != 0.0:
		p.rate = rate
	if v >= 0:
		p.v = v


## sndPlay with a delay or a pan: played as asked (no merging), delay seconds from now.
func play_at(name: String, delay: float, pan: float = 0.0, g: float = 1.0, rate: float = 1.0, v: int = -1) -> void:
	var def: Dictionary = SoundSynth.sound(name)
	if def.is_empty():
		return
	var r: float = rate * (1.0 + (_rng.randf() - 0.5) * 2.0 * SoundSynth._fv(def.get("pitch", 0.0)))
	var vol: float = SoundSynth._fv(def.get("vol", 0.4)) * g
	if delay <= 0.0:
		_voice(name, def, vol, pan, r, v)
	else:
		_later.append([now + delay, name, vol, pan, r, v])


## sndDuck: bus (sfx, ui, amb, music) down to level for hold seconds, then back over release seconds.
func duck(bus: String, level: float, hold: float, release: float) -> void:
	for d: Variant in _ducks:
		var a: Array = d
		if a[0] == bus and a[1] == level:
			var until: float = a[2]
			a[2] = maxf(until, now + hold)
			return
	_ducks.append([bus, level, now + hold, release])


## A duck of bus to level taken back at once.
func unduck(bus: String, level: float) -> void:
	for i: int in range(_ducks.size() - 1, -1, -1):
		var a: Array = _ducks[i]
		if a[0] == bus and a[1] == level:
			_ducks.remove_at(i)


## Delayed plays (play_at) of these sounds dropped.
func cancel_later(names: PackedStringArray) -> void:
	for i: int in range(_later.size() - 1, -1, -1):
		var a: Array = _later[i]
		var name: String = a[1]
		if names.has(name):
			_later.remove_at(i)


## sndDuckOf.
func duck_of(bus: String) -> float:
	var v: float = 1.0
	for i: int in range(_ducks.size() - 1, -1, -1):
		var a: Array = _ducks[i]
		var until: float = a[2]
		var rel: float = a[3]
		if now > until + rel:
			_ducks.remove_at(i)
			continue
		if a[0] != bus:
			continue
		var level: float = a[1]
		var k: float = level if now <= until else level + (1.0 - level) * (now - until) / rel
		if k < v:
			v = k
	return v


func active() -> int:
	var n: int = 0
	for s: Voice in _voices:
		if s.end > now:
			n += 1
	return n


## sndVoice: a voice for the sound, or false when every voice sounds something more important.
func _voice(name: String, def: Dictionary, gain: float, pan: float, rate: float, v: int) -> bool:
	var poly: int = int(SoundSynth._fv(def.get("poly", 3)))
	var prio: int = int(SoundSynth._fv(def.get("prio", 1)))
	var mine: int = 0
	var old_mine: Voice = null
	var free: Voice = null
	var victim: Voice = null
	for s: Voice in _voices:
		if s.end <= now:
			if free == null:
				free = s
			continue
		if s.name == name and s.start <= now:
			mine += 1
			if old_mine == null or s.start < old_mine.start:
				old_mine = s
		if victim == null or s.prio < victim.prio or (s.prio == victim.prio and s.start < victim.start):
			victim = s
	var n: int = maxi(1, int(SoundSynth._fv(def.get("var", 1))))
	var vi: int = v % n if v >= 0 else _rng.randi_range(0, n - 1)
	var w: AudioStreamWAV = ready_stream(name, vi)
	if w == null:
		return false
	var slot: Voice = free
	if mine >= poly and old_mine != null:
		slot = old_mine
	elif slot == null:
		if victim != null and victim.prio <= prio:
			slot = victim
		else:
			dropped += 1
			return false
	if slot.end > now:
		slot.player.stop()
		stolen += 1
	var bus: String = _bus_of(def)
	slot.name = name
	slot.prio = prio
	slot.start = now
	slot.end = now + w.get_length() / rate + 0.02
	slot.bus = bus
	slot.player.stream = w
	slot.player.bus = pan_bus(bus, pan)
	slot.player.pitch_scale = rate
	slot.player.volume_db = linear_to_db(maxf(gain, QUIET))
	if slot.player.is_inside_tree():
		slot.player.play()
	if bus == "Sfx":
		_dens_n += 1
	plays += 1
	if log_on:
		log.append([name, gain, pan, rate, vi, now])
	return true


## sndFlush: the merged requests of this frame played.
func _flush() -> void:
	var names: Array[String] = _dirty
	_dirty = []
	for name: String in names:
		var p: Pending = _pend[name]
		if p.n == 0:
			continue
		var def: Dictionary = SoundSynth.sound(name)
		if now - p.last < SoundSynth._fv(def.get("min", 0.06)):
			if now - p.t > 0.25:
				merged += p.n
				p.n = 0
			else:
				_dirty.append(name)
			continue
		var n: int = p.n
		var gain: float = SoundSynth._fv(def.get("vol", 0.4)) * p.g * minf(1.7, 1.0 + 0.22 * log(float(n)) / log(2.0))
		var rate: float = (p.rate if p.rate != 0.0 else 1.0) * (1.0 + (_rng.randf() - 0.5) * 2.0 * SoundSynth._fv(def.get("pitch", 0.0))) \
				* (0.97 if n > 3 else 1.0)
		if _voice(name, def, gain, p.pan / n, rate, p.v):
			p.last = now
		merged += n - 1
		p.n = 0


# ---------------------------------------------------------------- each frame

## One frame of dt seconds: the delayed sounds due, the merged requests, the ambience's details, the bus levels.
func tick(dt: float) -> void:
	var t0: int = Time.get_ticks_usec()
	now += dt
	_take_warm()
	for i: int in range(_later.size() - 1, -1, -1):
		var a: Array = _later[i]
		var at: float = a[0]
		if at <= now:
			_later.remove_at(i)
			var name: String = a[1]
			var g: float = a[2]
			var pan: float = a[3]
			var rate: float = a[4]
			var v: int = a[5]
			_voice(name, SoundSynth.sound(name), g, pan, rate, v)
	_flush()
	_amb_details()
	_amb_levels()
	apply(dt)
	var n: int = active()
	if n > max_voices:
		max_voices = n
	tick_us += Time.get_ticks_usec() - t0
	ticks += 1


## The level of each bus (sndApply), eased toward it as setTargetAtTime does.
func apply(dt: float) -> void:
	var s: GameSettings = settings if settings != null else GameSettings.new()
	_level("out", "Master", 0.0 if s.mute or hidden else s.master, 0.05 if hidden else 0.08, dt)
	var ddt: float = now - _dens_t
	if ddt >= 0.05:
		_dens += (_dens_n / ddt - _dens) * minf(1.0, ddt / 1.5)
		_dens_n = 0
		_dens_t = now
	var lev: float = maxf(0.56, sqrt(14.0 / _dens)) if _dens > 14.0 else 1.0
	var fx: float = s.effects
	_level("sfx", "Sfx", fx * lev * (0.0 if phase == "paused" else 1.0) * duck_of("sfx"), 0.05, dt)
	_level("ui", "Ui", fx * duck_of("ui"), 0.05, dt)
	var amb: float = 1.0 if phase == "run" else 0.55 if phase == "choosing" else 0.3 if phase == "paused" else 0.0
	_level("amb", "Amb", fx * 0.9 * amb * duck_of("amb"), 0.35, dt)
	var mus: float = 0.45 if phase == "paused" else 0.8 if phase == "choosing" else 1.0
	_level("music", "Music", s.music * mus * duck_of("music"), 0.25, dt)


func _level(key: String, bus: String, target: float, tc: float, dt: float) -> void:
	var cur: float = _lvl[key]
	cur = target if cur < 0.0 or dt <= 0.0 else cur + (target - cur) * (1.0 - exp(-dt / tc))
	_lvl[key] = cur
	var i: int = AudioServer.get_bus_index(bus)
	if i < 0:
		return
	AudioServer.set_bus_mute(i, cur < QUIET)
	AudioServer.set_bus_volume_db(i, linear_to_db(maxf(cur, QUIET)))


## A bus's level now (0..1).
func level(key: String) -> float:
	var v: float = _lvl.get(key, 0.0)
	return maxf(0.0, v)


# ---------------------------------------------------------------- ambience

## sndAmbStart: stage i's bed, faded in over 2.5 s from a random point, its first detail 2 s later. A bed the
## warm-up has not made yet is asked for first and starts when it is made (_amb_levels).
func amb_start(i: int) -> void:
	amb_stop()
	var ambs: Array = SoundSynth.data().get("ambience", [])
	if i < 0 or i >= ambs.size():
		return
	var a: Dictionary = ambs[i]
	var name: String = a["sound"]
	var def: Dictionary = SoundSynth.sound(name)
	_amb_i = i
	_amb_vol = SoundSynth._fv(def.get("vol", 0.28))
	_amb_g = 0.0
	_amb_next = now + 2.0
	_amb_t0 = now
	if _warm_on and not is_ready(name, 0):
		want(name, 0)
		return
	_amb_play(stream(name, 0))


func _amb_play(w: AudioStreamWAV) -> void:
	_amb = AudioStreamPlayer.new()
	_amb.bus = "Amb"
	_amb.stream = w
	_amb.volume_db = linear_to_db(QUIET)
	add_child(_amb)
	if _amb.is_inside_tree():
		_amb.play(fmod(_rng.randf() * 7.0, maxf(0.01, w.get_length())))
	_amb_t0 = now


## sndAmbStop: the bed fades out (time constant 0.5 s) and stops 2.5 s later.
func amb_stop() -> void:
	_amb_i = -1
	if _amb == null:
		return
	_fading.append([_amb, _amb_g, now])
	_amb = null


func amb_index() -> int:
	return _amb_i


func _amb_levels() -> void:
	if _amb == null and _amb_i >= 0:
		var name: String = ((SoundSynth.data().get("ambience", []) as Array)[_amb_i] as Dictionary)["sound"]
		if is_ready(name, 0):
			_amb_play(stream(name, 0))
	if _amb != null:
		_amb_g = _amb_vol * minf(1.0, (now - _amb_t0) / 2.5)
		_amb.volume_db = linear_to_db(maxf(_amb_g, QUIET))
	for i: int in range(_fading.size() - 1, -1, -1):
		var a: Array = _fading[i]
		var pl: AudioStreamPlayer = a[0]
		var g0: float = a[1]
		var t0: float = a[2]
		var t: float = now - t0
		if t >= 2.5:
			pl.stop()
			pl.queue_free()
			_fading.remove_at(i)
		else:
			pl.volume_db = linear_to_db(maxf(g0 * exp(-t / 0.5), QUIET))


## sndAmbDetails: in a run, a random detail of the stage's every few seconds, panned at random.
func _amb_details() -> void:
	if _amb_i < 0 or now < _amb_next or phase != "run":
		return
	var a: Dictionary = (SoundSynth.data().get("ambience", []) as Array)[_amb_i]
	var every: Array = a["every"]
	var lo: float = SoundSynth._fv(every[0])
	var hi: float = SoundSynth._fv(every[1])
	_amb_next = now + lo + _rng.randf() * (hi - lo)
	var det: Array = a["details"]
	var name: String = det[_rng.randi_range(0, det.size() - 1)]
	var def: Dictionary = SoundSynth.sound(name)
	if def.is_empty():
		return
	_voice(name, def, SoundSynth._fv(def.get("vol", 0.4)) * (0.6 + _rng.randf() * 0.5), (_rng.randf() * 2.0 - 1.0) * 0.8,
			1.0 + (_rng.randf() - 0.5) * 2.0 * SoundSynth._fv(def.get("pitch", 0.0)), -1)
