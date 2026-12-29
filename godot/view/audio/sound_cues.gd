class_name SoundCues
extends RefCounted
## Which sound the game makes for what happened, as sound.js sndListen and sndGame hear the browser game: it reads the
## fight's events of a frame and the fight's state (never writes to the fight) and asks the mixer for the sounds.
## The names come from data/sound/sounds.json (weapon_class, pick, ui, storm_look, penta, guqin), a weapon's own
## sound from its "sound" or "snd" in the fight's data.

var mixer: SoundMixer = null
var _d: Dictionary = {}
var _weap: Dictionary = {}
var _gq: int = 2
var kills: int = 0
var kill_x: float = NAN
var heal_sum: float = 0.0
var qi_streak: int = 0
var qi_t: float = -9.0
var low_beats: int = 0
var low_next: float = 0.0
var gust: bool = false
var tally_at: float = -1.0
var _rng: RandomNumberGenerator = RandomNumberGenerator.new()


func _init(m: SoundMixer) -> void:
	mixer = m
	_d = SoundSynth.data()
	_rng.randomize()


## The pan of a sound at world x, heard from the hero (sndQ: clamp((x - p.x) / 480, -1, 1) * 0.75).
static func pan_at(f: Fight, x: float) -> float:
	if f == null or f.heroes.is_empty() or is_nan(x):
		return NAN
	return clampf((x - f.heroes[0].x) / 480.0, -1.0, 1.0) * 0.75


func _map(k: String) -> Dictionary:
	var v: Variant = _d.get(k, {})
	return v if v is Dictionary else {}


## sndWeapon: the sound of a weapon or union: its tuning, else its data's sound or snd, else a blade.
func weapon_sound(f: Fight, id: String) -> String:
	var got: Variant = _weap.get(id, null)
	if got is String:
		return got
	var n: String = str(_map("weapon_class").get(id, ""))
	if n == "":
		var c: String = ""
		var def: Variant = f.data.arts.get(id, null) if f != null else null
		if def == null and f != null:
			for u: Dictionary in f.data.all_unions():
				if str(u.get("id", "")) == id:
					def = u
					break
		if def is Dictionary:
			var dd: Dictionary = def
			var s: Variant = dd.get("sound", null)
			if not (s is String):
				s = dd.get("snd", null)
			c = s if s is String else ""
		n = "w_" + c if SoundSynth.sound("w_" + c).size() > 0 else c if c != "" and SoundSynth.sound(c).size() > 0 else "w_blade"
	_weap[id] = n
	return n


## A run begins (on('start')): its first sounds and the stage's ambience.
func run_start(stage: int) -> void:
	_end_cues_off()
	low_beats = 0
	gust = false
	kills = 0
	heal_sum = 0.0
	mixer.q("runstart")
	var n: int = (_d.get("ambience", []) as Array).size()
	mixer.amb_start(clampi(stage, 0, n - 1))


## A run ends (on('end')): the victory or defeat, the music ducked, the tally 1.6 s later and the rank gong when the
## run raised the rank.
func run_end(won: bool, rank_before: int, rank_after: int) -> void:
	mixer.amb_stop()
	mixer.q("victory" if won else "defeat")
	mixer.duck("music", 0.3, 3.0, 2.0)
	tally_at = mixer.now + 1.6
	if rank_before >= 0 and rank_after > rank_before:
		mixer.play_at("rankup", 2.8, 0.0)


## A run left without its end (a restart, the lobby): the ambience stops, no end sounds.
func run_quiet() -> void:
	mixer.amb_stop()
	_end_cues_off()


## The end's cues still to come (the tally, the rank gong) and its music duck taken back.
func _end_cues_off() -> void:
	tally_at = -1.0
	mixer.cancel_later(PackedStringArray(["tally", "rankup"]))
	mixer.unduck("music", 0.3)


## Back at the lobby: the ambience stops.
func lobby() -> void:
	mixer.amb_stop()


## A lobby or menu sound (on('ui')).
func ui(kind: String) -> void:
	var n: String = str(_map("ui").get(kind, ""))
	if n != "":
		mixer.q(n)


## The events of a frame (sndListen).
func hear(f: Fight, events: Array) -> void:
	var hx: float = f.heroes[0].x if not f.heroes.is_empty() else 0.0
	for i: int in events.size():
		var ev: Dictionary = events[i]
		var type: String = ev["type"]
		var e: Foe = ev.get("foe", null)
		var src: String = ev.get("source", "")
		match type:
			"fire":
				if e != null:
					_master_fire(f, e, src)
				elif src == "guqin":
					_gq = clampi(_gq + _rng.randi_range(0, 4) - 2, 0, 6)
					mixer.q("w_gq%d" % _gq)
				else:
					mixer.q(weapon_sound(f, src))
			"hit":
				mixer.q("crit" if _crit_next(events, i, e) else "hit", _pan(hx, e))
			"kill":
				if e == null or e.boss:
					if e != null:
						mixer.q("bossdown")
						mixer.duck("music", 0.3, 2.5, 2.0)
				elif e.elite:
					mixer.q("elitedie", _pan(hx, e))
				else:
					kills += 1
					kill_x = _pan(hx, e)
			"elite":
				mixer.q("elite", _pan(hx, e))
			"master":
				mixer.q("bossin")
				mixer.duck("music", 0.35, 2.5, 1.5)
				mixer.duck("amb", 0.4, 3.0, 2.0)
			"hurt":
				mixer.q("hurt")
			"ward":
				mixer.q("ward")
			"revive":
				mixer.q("revive")
				mixer.duck("music", 0.4, 1.5, 1.0)
			"heal":
				var a: float = ev.get("amount", 0.0)
				heal_sum += a
				if heal_sum >= 8.0:
					heal_sum = 0.0
					mixer.q("heal")
			"dash":
				mixer.q("dash")
			"levelup":
				mixer.q("levelup")
			"picked":
				mixer.q("card")
			"awaken":
				mixer.q("awaken")
				mixer.duck("music", 0.5, 1.5, 1.0)
			"union":
				mixer.q("union")
				mixer.duck("music", 0.35, 2.2, 1.5)
			"pickup":
				_pickup(src)
			"chest":
				mixer.q("chest")
			"storm":
				mixer.q("warn_" + _look(src))
			"storm_burst":
				mixer.q("burst_" + _look(src))
			"storm_catch":
				mixer.q("ward", NAN, 0.85)
			"attack":
				# A foe's arrow, a master's volley or blink shot (runShoot: a missile hazard).
				if src == "arrow" or src == "volley" or src == "blink":
					mixer.q("missile", _pan(hx, f.master) if src != "arrow" else NAN)
			"cast":
				if e != null:
					var at: String = str(e.spec.get("attack", ""))
					if SoundSynth.sound("cast_" + at).size() > 0:
						mixer.q("cast_" + at, _pan(hx, e))
			"event_warn":
				mixer.q("evwarn")
			"event_begin":
				mixer.q("evbegin")


## A hit that is a critical one: the fight gives "crit" after the "hit" of the same blow (terrain may come between).
static func _crit_next(events: Array, i: int, e: Foe) -> bool:
	for j: int in range(i + 1, mini(events.size(), i + 6)):
		var ev: Dictionary = events[j]
		var t: String = ev["type"]
		if t == "crit":
			return ev.get("foe", null) == e
		if t == "hit":
			return false
	return false


func _pan(hx: float, e: Foe) -> float:
	if e == null:
		return NAN
	return clampf((e.x - hx) / 480.0, -1.0, 1.0) * 0.75


func _look(l: String) -> String:
	var m: Dictionary = _map("storm_look")
	return str(m[l]) if m.has(l) else "fire"


## A master's attack let loose: its impact sound (sndG.castAt: hit_<attack> after the wind-up), and the hazard it
## makes (a quake ring, a whirlpool, frost fissures, the second ones later).
func _master_fire(f: Fight, e: Foe, name: String) -> void:
	var hx: float = f.heroes[0].x if not f.heroes.is_empty() else 0.0
	if SoundSynth.sound("hit_" + name).size() > 0:
		mixer.q("hit_" + name, _pan(hx, e))
	match name:
		"quake", "whirl":
			mixer.q(name, _pan(hx, e))
		"cross":
			mixer.q("fissure", NAN)
			var then: float = FightData.num(FoeAi._move_of(f, e), "then")
			mixer.play_at("fissure", then, 0.0, 1.0, 1.0)


func _pickup(kind: String) -> void:
	if kind == "qi":
		var t: float = mixer.now
		qi_streak = mini(qi_streak + 1, 20) if t - qi_t < 0.6 else 0
		qi_t = t
		var penta: Array = _d.get("penta", [0])
		var step: float = SoundSynth._fv(penta[mini(qi_streak >> 1, 7)])
		mixer.q("qi", NAN, 1.0, pow(2.0, step / 12.0))
		return
	if kind == "merit":
		# A merit seal (what a gear drop was): the plainest gear sound.
		mixer.q("gear0")
		return
	var n: String = str(_map("pick").get(kind, ""))
	if n != "":
		mixer.q(n)


## Every frame (sndGame): the merged kills, the tally, the low-health heartbeat and the desert gust.
func frame(f: Fight, running: bool) -> void:
	if kills > 0:
		mixer.q("killmany" if kills >= 6 else "kill", kill_x, minf(1.4, 0.8 + kills * 0.03) if kills >= 6 else 1.0)
		kills = 0
	if tally_at > 0.0 and mixer.now >= tally_at:
		tally_at = -1.0
		for i: int in 10:
			mixer.play_at("tally", i * 0.085, 0.0, 1.0, 1.0 + i * 0.06)
	if not running or f == null or f.heroes.is_empty():
		return
	var h: FightHero = f.heroes[0]
	var mx: float = h.stats.get_stat("max")
	var low: bool = mx > 0.0 and h.hp > 0.0 and h.hp / mx < 0.25
	if not low:
		if mx > 0.0 and h.hp / mx > 0.4:
			low_beats = 0
	elif mixer.now >= low_next:
		if low_beats < 3:
			low_beats += 1
			low_next = mixer.now + 1.1
			mixer.q("lowhp", NAN, 1.0)
		else:
			low_next = mixer.now + 9.0
			mixer.q("lowhp", NAN, 0.7)
	var g: bool = f.gust_on
	if g and not gust:
		mixer.q("gust")
	gust = g
