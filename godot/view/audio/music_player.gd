class_name MusicPlayer
extends Node
## The music, as music.js plays it in the browser game: a piece by what the game is doing (the lobby, a trial, its
## master, the Ascent, a run's win or loss and then the results), crossfaded when that changes. The lobby, trials,
## masters, Blood Moon and the Ascent play their recording (assets/music/<name>.mp3) through a pause
## or a level-up; the win and loss cadences and the results are composed as they play (MusicComposer), and so is
## any piece whose recording cannot be had. The composed music grows with the fight's danger (musDanger).
## Where the recordings come from: on the desktop, a folder "music" beside the program, else the repository's
## assets/music (running from the project); in a web build, music/<name>.mp3 beside the page, fetched when a piece
## first needs it (not part of the game's download); the composed piece plays until it has come.

const POLL: float = 0.24
const CAP: int = 18
const CACHE_MAX: int = 3500000
const KEEP_RECORDINGS: int = 2
const REC_IN: float = 2.5
## After a recording could not be had: asked for again on a piece opened this long after (ms); a missing file waits
## longer.
const RETRY_MS: int = 20000
const RETRY_MISSING_MS: int = 300000
## Notes made on worker threads at once, at most.
const NOTE_TASKS: int = 3

## A piece playing: the composer's deck, its fade, its recording, its sounding notes.
class Piece:
	extends RefCounted
	var key: String = ""
	var dk: MusicComposer.Deck = null
	var g0: float = 0.0
	var g1: float = 1.0
	var gt: float = 0.0
	var glen: float = 1.0
	var dead: float = -1.0
	## The recording's name ("" = composed only), its player once it plays, and when it began.
	var rec_name: String = ""
	var rec: AudioStreamPlayer = null
	var rec_t: float = -1.0
	var resume_at: float = 0.0
	## Notes sounding: [player, start, end, release time (-1 none), gain].
	var notes: Array = []

	func gain(t: float) -> float:
		var k: float = clampf((t - gt) / glen, 0.0, 1.0) if glen > 0.0 else 1.0
		return g0 + (g1 - g0) * k

	func rec_k(t: float) -> float:
		return 0.0 if rec == null else clampf((t - rec_t) / REC_IN, 0.0, 1.0)


var mixer: SoundMixer = null
## Off: no recordings are looked for (tests; the composed music only).
var recordings_on: bool = true
## The folders searched for recordings on the desktop (first found wins).
var folders: PackedStringArray = []
## Tests: every note started, as [key, instrument, midi, start]; every piece opened, as [key, fade].
var log_on: bool = false
var log: Array = []
var opened: Array = []
var pieces: Array[Piece] = []
## musEndKey, musI, musEvOn, musLow.
var end_key: String = ""
var intensity: float = 0.0
var event_on: bool = false
var low: int = 0
var notes_played: int = 0
var skipped: int = 0
var renders: int = 0
var render_ms: float = 0.0
var tick_us: int = 0
var ticks: int = 0

var _poll: float = -INF
## The stage interrupted by Blood Moon, to resume at its previous position.
var _resume_name: String = ""
var _resume_at: float = 0.0
var _cache: Dictionary = {}
var _cache_n: int = 0
var _pool: Array[AudioStreamPlayer] = []
var _recs: Dictionary = {}
var _rec_order: PackedStringArray = []
## A recording that failed: the time (ms, _ms) from which it may be asked for again.
var _failed: Dictionary = {}
var _fetching: Dictionary = {}
## The desktop's loads in progress: name -> [WorkerThreadPool task id, [the stream when done]].
var _loading: Dictionary = {}
## Tests: loads finished are not taken while this is on; the clock of may_try moved by this many ms.
var hold_loads: bool = false
var ms_skew: int = 0
## Notes are made ahead and off the frame (note_step): on worker threads on the desktop, in slices of a frame in a
## web build (no threads). A note due before it is made is skipped. notes_now (tests): made at once when due, the
## browser game's way.
var threaded: bool = not OS.has_feature("web")
var notes_now: bool = false
## The longest slice of note-making in a frame (web way), ms.
var note_worst_ms: float = 0.0
## The longest a fetched recording took to become a stream and start (web), ms.
var arrive_worst_ms: float = 0.0
var _note_q: Array = []
var _note_pend: Dictionary = {}
## key -> [WorkerThreadPool task id, [the stream, its ms when done]].
var _note_tasks: Dictionary = {}
var _note_job: SoundSynth.Job = null
var _note_job_k: String = ""


func _init(m: SoundMixer) -> void:
	mixer = m
	SoundMixer.ensure_buses()
	MusicComposer.prepare()
	for i: int in CAP + 4:
		var p: AudioStreamPlayer = AudioStreamPlayer.new()
		p.bus = "MusicNotes"
		add_child(p)
		_pool.append(p)
	var exe: String = OS.get_executable_path().get_base_dir().path_join("music")
	folders = [exe, ProjectSettings.globalize_path("res://").path_join("../assets/music").simplify_path()]


## musRecording: the recording a piece plays ("" = none: composed).
static func recording(key: String) -> String:
	var parts: PackedStringArray = key.split(":")
	var tracks: Dictionary = MusicComposer.data().get("tracks", {})
	if parts[0] in ["lobby", "bloodmoon"]:
		return str(tracks.get(parts[0], ""))
	if parts[0] == "trial" or parts[0] == "master" or parts[0] == "ascent":
		var st: Array = tracks.get("masters" if parts[0] == "master" else "stages", [])
		var i: int = int(parts[1]) if parts.size() > 1 else 0
		return str(st[i]) if i >= 0 and i < st.size() else ""
	return ""


## musTarget: the piece the game wants. state: running, paused, choosing, over or lobby.
func target(state: String, f: Fight) -> String:
	var s: int = f.look if f != null else 0
	if state == "running" or state == "paused" or state == "choosing":
		if f != null and f.master != null and not f.master.dead:
			return "master:%d" % s
		if f != null and f.moon:
			return "bloodmoon"
		if f != null and f.asc != null and f.asc.on:
			return "ascent:%d" % s
		return "trial:%d" % s
	if state == "over":
		return end_key if end_key != "" else "results"
	return "lobby"


## musDanger: how dangerous the fight is now (0..1).
func danger(f: Fight) -> float:
	if f == null or f.heroes.is_empty():
		return 0.0
	var el: int = 0
	var n: int = 0
	for e: Foe in f.foes:
		if not e.dead:
			n += 1
			if e.elite:
				el += 1
	var h: FightHero = f.heroes[0]
	var mx: float = h.stats.get_stat("max")
	low = 1 if mx > 0.0 and h.hp / mx < 0.3 and h.hp > 0.0 else 0
	return minf(1.0, minf(1.0, n / 70.0) * 0.6 + minf(0.3, el * 0.12) + (0.2 if event_on else 0.0) + (0.25 if low == 1 else 0.0))


## The run's events the music hears: a stage event's start and end (it ducks the music and adds danger).
func hear(events: Array) -> void:
	for ev: Variant in events:
		var t: String = (ev as Dictionary)["type"]
		var moon: bool = (ev as Dictionary).get("source", "") == "moon"
		if t == "event_warn" and moon and recordings_on:
			# Start the download during the warning, without changing the playing piece.
			var name: String = recording("bloodmoon")
			if name != "" and not _recs.has(name) and may_try(name):
				if OS.has_feature("web"):
					_fetch(name)
				else:
					_load(name)
		elif t == "event_begin":
			event_on = true
			if not moon:
				mixer.duck("music", 0.6, 1.0, 1.0)
		elif t == "event_end":
			event_on = false


## A run begins (on('start')) or ends (on('end')), or the lobby is back (on('lobby')).
func run_start() -> void:
	_resume_name = ""
	end_key = ""
	intensity = 0.0
	event_on = false


func run_end(won: bool, stage: int) -> void:
	end_key = ("win:%d" if won else "lose:%d") % stage


func lobby() -> void:
	end_key = ""


func silent() -> bool:
	var s: GameSettings = mixer.settings
	return mixer.hidden or (s != null and (s.mute or s.music <= 0.001))


## musTick, each frame: the wanted piece (every 0.24 s), the danger, the fades, the notes due.
func tick(state: String, f: Fight) -> void:
	var t0: int = Time.get_ticks_usec()
	var now: float = mixer.now
	var quiet: bool = silent()
	if not _loading.is_empty():
		_poll_loads()
	if now - _poll > POLL:
		_poll = now
		var want: String = target(state, f)
		var cur: Piece = pieces[pieces.size() - 1] if not pieces.is_empty() else null
		if cur != null and _ps(cur.dk.p, "once") != "" and cur.dk.done and want == cur.key:
			end_key = "results"
			want = "results"
		# Keep a shared stage recording across trial and Ascent when already playing.
		if cur == null or cur.dead >= 0.0 or (cur.key != want and not (cur.rec != null and cur.rec_name == recording(want))):
			var fade: float = 0.05 if quiet else 1.0 if want.begins_with("master") else 0.5 \
					if (want.begins_with("win") or want.begins_with("lose")) else 3.0 if want == "results" else 2.5
			if want == "bloodmoon":
				fade = 0.05 if quiet else 0.6
				if cur != null and cur.rec != null and (cur.key.begins_with("trial:") or cur.key.begins_with("ascent:")):
					_resume_name = cur.rec_name
					_resume_at = cur.rec.get_playback_position()
			elif cur != null and cur.key == "bloodmoon" and (want.begins_with("trial:") or want.begins_with("ascent:")):
				fade = 0.05 if quiet else 2.0
			open(want, fade)
			if want != "bloodmoon":
				_resume_name = ""
		var ph: String = mixer.phase
		if ph == "run":
			var d: float = danger(f)
			intensity += (d - intensity) * (0.35 if d > intensity else 0.12)
		elif ph == "lobby":
			intensity = 0.0
			low = 0
		var top: Piece = pieces[pieces.size() - 1] if not pieces.is_empty() else null
		if top != null:
			var fl: int = f.asc.n if f != null and f.asc != null and f.asc.on else 0
			var fight_piece: bool = top.key.begins_with("trial") or top.key.begins_with("ascent") or top.key.begins_with("master") or top.key == "bloodmoon"
			top.dk.intensity = maxf(maxf(_pf(top.dk.p, "floorI"), minf(0.9, 0.15 + 0.05 * fl) if _pf(top.dk.p, "asc") != 0.0 else 0.0),
					intensity if fight_piece else 0.0)
			top.dk.low = 1 if low == 1 and ph == "run" else 0
			top.dk.floor_n = fl
	var voices: int = 0
	for i: int in range(pieces.size() - 1, -1, -1):
		var pc: Piece = pieces[i]
		_notes_age(pc, now)
		if pc.dead >= 0.0 and now > pc.dead:
			_release(pc)
			pieces.remove_at(i)
			continue
		if pc.rec != null:
			pc.rec.volume_db = linear_to_db(maxf(pc.gain(now) * pc.rec_k(now), SoundMixer.QUIET))
		voices += pc.notes.size()
	for pc: Piece in pieces:
		if pc.dead >= 0.0 or (pc.rec != null and pc.rec_k(now) >= 1.0):
			continue
		if pc.rec != null:
			pc.dk.q.clear()
			continue
		var dk: MusicComposer.Deck = pc.dk
		if quiet or dk.bar_t < now - 1.0:
			# Muted, or the frames were held up: skip ahead on the beat grid.
			if dk.bar_t < now + 0.1:
				var k: int = ceili((now + 0.1 - dk.bar_t) / (4.0 * dk.beat))
				for j: int in k:
					if dk.done:
						break
					MusicComposer.bar(dk)
				dk.q.clear()
			continue
		MusicComposer.fill(dk, now + _pf(MusicComposer.data(), "compose"))
		var ahead: float = _pf(MusicComposer.data(), "ahead")
		var budget: int = Time.get_ticks_usec() + 2500
		var synced: bool = false
		for i: int in range(dk.q.size() - 1, -1, -1):
			var e: Array = dk.q[i]
			var et: float = e[0]
			var ins: String = e[1]
			var m: int = e[2]
			var vr: int = e[4]
			var pr: int = e[7]
			if et < now + 0.008:
				dk.q[i] = dk.q[dk.q.size() - 1]
				dk.q.pop_back()
				if et < now - 0.06:
					skipped += 1
					continue
				var had: bool = _cache.has(_key(ins, m, vr))
				var w: AudioStreamWAV = null
				if not ((voices >= CAP and pr < 2) or voices >= CAP + 4):
					w = note(ins, m, vr, pr >= 2 or not synced)
				if w != null and not had:
					synced = true
				if w == null:
					skipped += 1
				elif _play(pc, e, now, w):
					voices += 1
			elif not notes_now:
				ask_note(ins, m, vr)
			elif et < now + ahead and Time.get_ticks_usec() < budget and not _cache.has(_key(ins, m, vr)):
				note(ins, m, vr, true)
	tick_us += Time.get_ticks_usec() - t0
	ticks += 1


static func _pf(p: Dictionary, k: String) -> float:
	return MusicComposer._fv(p.get(k, 0))


static func _ps(p: Dictionary, k: String) -> String:
	var v: Variant = p.get(k, "")
	return v if v is String else ""


static func _key(ins: String, m: int, v: int) -> String:
	return "%s.%d.%d" % [ins, m, v]


## musBuf: a note as a stream, or null when it is not made yet (then it is asked for). With notes_now and sync it is
## rendered now. Kept, oldest dropped first.
func note(ins: String, m: int, v: int, sync: bool) -> AudioStreamWAV:
	var k: String = _key(ins, m, v)
	var got: Variant = _cache.get(k, null)
	if got is AudioStreamWAV:
		_cache.erase(k)
		_cache[k] = got
		return got
	if not (sync and notes_now):
		ask_note(ins, m, v)
		return null
	var t0: int = Time.get_ticks_usec()
	var w: AudioStreamWAV = make_note(ins, m, v)
	return _keep_note(k, w, (Time.get_ticks_usec() - t0) / 1000.0)


## A note as a stream, at once.
static func make_note(ins: String, m: int, v: int) -> AudioStreamWAV:
	var w: AudioStreamWAV = SoundSynth.stream(MusicComposer.render(ins, m, v), false)
	w.mix_rate = MusicComposer.rate()
	return w


## A note to be made by note_step (once).
func ask_note(ins: String, m: int, v: int) -> void:
	var k: String = _key(ins, m, v)
	if _note_pend.has(k) or _cache.has(k):
		return
	_note_pend[k] = true
	_note_q.append([ins, m, v])


func notes_left() -> int:
	return _note_q.size() + _note_tasks.size() + (1 if _note_job != null else 0)


## Makes the notes asked for: on the desktop, takes the ones the worker threads have made and starts the next; in a
## web build, makes them in slices until budget_us has gone. Returns the time it took (us).
func note_step(budget_us: int) -> int:
	var t0: int = Time.get_ticks_usec()
	if threaded:
		for k: String in _note_tasks.keys():
			var a: Array = _note_tasks[k]
			var id: int = a[0]
			if not WorkerThreadPool.is_task_completed(id):
				continue
			WorkerThreadPool.wait_for_task_completion(id)
			_note_tasks.erase(k)
			_note_pend.erase(k)
			var out: Array = a[1]
			var w: AudioStreamWAV = out[0]
			var ms: float = out[1]
			_keep_note(k, w, ms)
		while _note_tasks.size() < NOTE_TASKS and not _note_q.is_empty():
			var e: Array = _note_q.pop_front()
			var ins: String = e[0]
			var m: int = e[1]
			var v: int = e[2]
			var out: Array = []
			var id: int = WorkerThreadPool.add_task(func() -> void:
				var t1: int = Time.get_ticks_usec()
				out.append(MusicPlayer.make_note(ins, m, v))
				out.append((Time.get_ticks_usec() - t1) / 1000.0))
			_note_tasks[_key(ins, m, v)] = [id, out]
		return Time.get_ticks_usec() - t0
	var until: int = t0 + budget_us
	var worked: bool = false
	while Time.get_ticks_usec() < until:
		worked = true
		if _note_job == null:
			if _note_q.is_empty():
				break
			var e: Array = _note_q.pop_front()
			var ins: String = e[0]
			var m: int = e[1]
			var v: int = e[2]
			_note_job = SoundSynth.Job.new()
			_note_job.limit = until
			_note_job_k = _key(ins, m, v)
			(MusicComposer.make as Callable).call(ins, m, v, _note_job)
		else:
			_note_job.resume(until)
		if _note_job.done:
			_note_pend.erase(_note_job_k)
			_keep_note(_note_job_k, _note_job.out, 0.0)
			_note_job = null
	var used: int = Time.get_ticks_usec() - t0
	if worked:
		render_ms += used / 1000.0
		note_worst_ms = maxf(note_worst_ms, used / 1000.0)
	return used


func _finish_notes() -> void:
	for k: String in _note_tasks.keys():
		var a: Array = _note_tasks[k]
		var id: int = a[0]
		WorkerThreadPool.wait_for_task_completion(id)
	_note_tasks.clear()


func _keep_note(k: String, w: AudioStreamWAV, ms: float) -> AudioStreamWAV:
	_cache[k] = w
	_cache_n += roundi(w.get_length() * MusicComposer.rate())
	renders += 1
	render_ms += ms
	while _cache_n > CACHE_MAX and _cache.size() > 8:
		var k0: String = _cache.keys()[0]
		var w0: AudioStreamWAV = _cache[k0]
		_cache_n -= roundi(w0.get_length() * MusicComposer.rate())
		_cache.erase(k0)
	return w


## musDeckOpen: the piece faded in over fade seconds, every other one faded out.
func open(key: String, fade: float) -> Piece:
	var now: float = mixer.now
	var pc: Piece = Piece.new()
	pc.key = key
	pc.dk = MusicComposer.deck(key, now + 0.08)
	pc.g0 = 0.0
	pc.g1 = 1.0
	pc.gt = now + 0.08
	pc.glen = fade
	for e: Array in _note_q:
		var ins: String = e[0]
		var mi: int = e[1]
		var vi: int = e[2]
		_note_pend.erase(_key(ins, mi, vi))
	_note_q.clear()
	if recordings_on:
		pc.rec_name = recording(key)
		if pc.rec_name != "" and not may_try(pc.rec_name):
			pc.rec_name = ""
		if pc.rec_name != "":
			if pc.rec_name == _resume_name:
				pc.resume_at = _resume_at
			_want_recording(pc)
	for o: Piece in pieces:
		if o.dead < 0.0:
			close(o, fade)
	pieces.append(pc)
	if log_on:
		opened.append([key, fade])
	return pc


## musDeckClose: faded out from where it is; its composed notes not yet played are dropped.
func close(pc: Piece, fade: float) -> void:
	if pc.dead >= 0.0:
		return
	var now: float = mixer.now
	pc.g0 = pc.gain(now)
	pc.g1 = 0.0
	pc.gt = now
	pc.glen = fade
	pc.dead = now + fade + 0.1
	pc.dk.q.clear()


func _release(pc: Piece) -> void:
	if pc.rec != null:
		pc.rec.stop()
		pc.rec.queue_free()
		pc.rec = null
	for n: Variant in pc.notes:
		var pl: AudioStreamPlayer = (n as Array)[0]
		pl.stop()
	pc.notes.clear()


## musPlay: a note on a free player of the pool, at its pan.
func _play(pc: Piece, e: Array, now: float, w: AudioStreamWAV) -> bool:
	var pl: AudioStreamPlayer = null
	for p: AudioStreamPlayer in _pool:
		if not _busy(p):
			pl = p
			break
	if pl == null:
		skipped += 1
		return false
	var ins: String = e[1]
	var v: float = e[3]
	var dur: float = e[5]
	var pan: int = e[6]
	var d: Dictionary = MusicComposer.instrument(ins)
	var g: float = v * MusicComposer._fv(d.get("g", 1.0))
	var et: float = e[0]
	var t: float = maxf(et, now)
	var length: float = w.get_length()
	var end: float = t + length
	var rel: float = -1.0
	if MusicComposer._fv(d.get("sus", 0)) != 0.0 and dur > 0.0 and dur < length - 0.4:
		rel = t + dur
		end = rel + 0.4
	pl.stream = w
	pl.bus = "MusicNotesL" if pan < 0 else "MusicNotesR" if pan > 0 else "MusicNotes"
	pl.volume_db = linear_to_db(maxf(g * pc.gain(now) * (1.0 - pc.rec_k(now)), SoundMixer.QUIET))
	if pl.is_inside_tree():
		pl.play()
	pl.set_meta("until", end)
	pc.notes.append([pl, t, end, rel, g])
	notes_played += 1
	if log_on:
		log.append([pc.key, ins, e[2], t])
	return true


func _busy(p: AudioStreamPlayer) -> bool:
	var until: float = p.get_meta("until", -1.0)
	return until > mixer.now


## The notes of a piece: the ended ones let go, the others at the piece's fade (and released when held).
func _notes_age(pc: Piece, now: float) -> void:
	var dg: float = pc.gain(now) * (1.0 - pc.rec_k(now))
	for i: int in range(pc.notes.size() - 1, -1, -1):
		var n: Array = pc.notes[i]
		var pl: AudioStreamPlayer = n[0]
		var end: float = n[2]
		if end < now:
			pl.stop()
			pl.set_meta("until", -1.0)
			pc.notes.remove_at(i)
			continue
		var rel: float = n[3]
		var g: float = n[4]
		var k: float = exp(-(now - rel) / 0.07) if rel >= 0.0 and now > rel else 1.0
		pl.volume_db = linear_to_db(maxf(g * dg * k, SoundMixer.QUIET))


# ---------------------------------------------------------------- recordings

## Whether a recording may be asked for now: not after a failure until its wait is over (music.js asks again on
## every piece it opens; the wait keeps a missing file from being asked for every few seconds).
func may_try(name: String) -> bool:
	var at: int = _failed.get(name, 0)
	return _ms() >= at


func _ms() -> int:
	return Time.get_ticks_msec() + ms_skew


## The recording of a piece: played now when it is at hand, else loaded (the desktop: read and decoded on a worker
## thread; the web: fetched), the piece composed until it has come.
func _want_recording(pc: Piece) -> void:
	var s: AudioStreamMP3 = _recs.get(pc.rec_name, null)
	if s != null:
		_start_rec(pc, s, true)
	elif OS.has_feature("web"):
		_fetch(pc.rec_name)
	else:
		_load(pc.rec_name)


func _start_rec(pc: Piece, s: AudioStreamMP3, at_once: bool) -> void:
	pc.rec = AudioStreamPlayer.new()
	pc.rec.bus = "Music"
	pc.rec.stream = s
	pc.rec.volume_db = linear_to_db(SoundMixer.QUIET)
	add_child(pc.rec)
	if pc.rec.is_inside_tree():
		pc.rec.play(pc.resume_at)
	# At once: the piece's own fade in; after a wait (a load) it comes in over the composed music.
	pc.rec_t = -INF if at_once else mixer.now
	pc.dk.q.clear()


## A recording has come: kept, and played by the pieces waiting for it.
func _arrived(name: String, s: AudioStreamMP3) -> void:
	s.loop = true
	_keep(name, s)
	for pc: Piece in pieces:
		if pc.rec_name == name and pc.rec == null and pc.dead < 0.0:
			_start_rec(pc, s, false)


## A recording could not be had: asked for again after wait_ms; its pieces stay composed.
func _failed_now(name: String, wait_ms: int) -> void:
	_failed[name] = _ms() + wait_ms
	for pc: Piece in pieces:
		if pc.rec_name == name and pc.rec == null:
			pc.rec_name = ""


## The desktop: the file read and decoded on a worker thread (about 18 ms a recording on the owner's PC, measured).
func _load(name: String) -> void:
	if _loading.has(name):
		return
	var out: Array = []
	var dirs: PackedStringArray = folders
	var id: int = WorkerThreadPool.add_task(func() -> void: out.append(read_file(dirs, name)))
	_loading[name] = [id, out]


## Each frame: the loads finished.
func _poll_loads() -> void:
	if hold_loads:
		return
	for name: String in _loading.keys():
		var a: Array = _loading[name]
		var id: int = a[0]
		if not WorkerThreadPool.is_task_completed(id):
			continue
		WorkerThreadPool.wait_for_task_completion(id)
		_loading.erase(name)
		var out: Array = a[1]
		var s: AudioStreamMP3 = out[0] if not out.is_empty() else null
		if s == null:
			_failed_now(name, RETRY_MISSING_MS)
		else:
			_arrived(name, s)


## Waits for the loads still running (the node is going away).
func _finish_loads() -> void:
	for name: String in _loading.keys():
		var a: Array = _loading[name]
		var id: int = a[0]
		WorkerThreadPool.wait_for_task_completion(id)
	_loading.clear()


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_finish_loads()
		_finish_notes()


static func read_file(dirs: PackedStringArray, name: String) -> AudioStreamMP3:
	for dir: String in dirs:
		var path: String = dir.path_join(name + ".mp3")
		if FileAccess.file_exists(path):
			var bytes: PackedByteArray = FileAccess.get_file_as_bytes(path)
			var s: AudioStreamMP3 = AudioStreamMP3.load_from_buffer(bytes) if not bytes.is_empty() else null
			if s != null:
				s.loop = true
				return s
	return null


func _keep(name: String, s: AudioStreamMP3) -> void:
	_recs[name] = s
	var i: int = _rec_order.find(name)
	if i >= 0:
		_rec_order.remove_at(i)
	_rec_order.append(name)
	while _rec_order.size() > KEEP_RECORDINGS:
		var old: String = _rec_order[0]
		var used: bool = false
		for pc: Piece in pieces:
			if pc.rec_name == old:
				used = true
		if used:
			break
		_rec_order.remove_at(0)
		_recs.erase(old)


## Web: music/<name>.mp3 next to the page. A missing file (404) is asked for again after RETRY_MISSING_MS, any
## other failure after RETRY_MS.
func _fetch(name: String) -> void:
	if _fetching.has(name) or not is_inside_tree():
		return
	var req: HTTPRequest = HTTPRequest.new()
	add_child(req)
	_fetching[name] = req
	req.request_completed.connect(func(result: int, code: int, _h: PackedStringArray, body: PackedByteArray) -> void:
		_fetching.erase(name)
		req.queue_free()
		var s: AudioStreamMP3 = null
		var t0: int = Time.get_ticks_usec()
		if result == HTTPRequest.RESULT_SUCCESS and code == 200 and not body.is_empty():
			s = AudioStreamMP3.load_from_buffer(body)
		if s == null:
			_failed_now(name, RETRY_MISSING_MS if code == 404 else RETRY_MS)
		else:
			_arrived(name, s)
		arrive_worst_ms = maxf(arrive_worst_ms, (Time.get_ticks_usec() - t0) / 1000.0))
	if req.request(_page_dir() + "music/" + name + ".mp3") != OK:
		_fetching.erase(name)
		req.queue_free()
		_failed_now(name, RETRY_MS)


static func _page_dir() -> String:
	if not OS.has_feature("web"):
		return ""
	var href: Variant = JavaScriptBridge.eval("location.href.split('#')[0].split('?')[0]", true)
	var s: String = href if href is String else ""
	return s.substr(0, s.rfind("/") + 1)
