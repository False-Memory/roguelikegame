class_name GameSettings
extends RefCounted
## The player's settings that are not progress: the sound (sound.js) and the gameplay preferences (hud.js), in the
## browser game's layouts, under this build's keys (the game's name, not mistbound: the owner, 22 December 2026):
##   sworntotheend.audio.v1  {"master":0.7,"music":0.55,"effects":0.7,"mute":false}   (sndSet, written whole)
##   sworntotheend.prefs.v1  {"autoBoon":"ginseng"|"pouch"|"stone"|"", "tutorial":"hall"|"done",
##                           "devAutoDodge":bool, "devDodgePaths":bool (the developers' rows)}  merged into what
##                           is there (hudPrefSave); tutorial (this build only) is absent until the player was asked
## On a start where this build has none of them yet, the browser game's (mistbound.audio.v1, mistbound.prefs.v1) are
## copied over once; the browser game's keys are only read, never written.
## Kept the way the port keeps the account: on the desktop a file per key in the user folder (<key>.json), in a web
## build the browser's localStorage under the key. The text is made and read with JsJson, never Godot's JSON.
## Made with no folder (tests) it keeps everything in memory.

const AUDIO_KEY: String = "sworntotheend.audio.v1"
const PREFS_KEY: String = "sworntotheend.prefs.v1"
## The browser game's keys for the same settings: read once, never written. OLD_AUDIO_KEY is also the sound's name
## inside a save file and the Undo record (saves.js savKeys), whose layout stays the browser game's.
const OLD_AUDIO_KEY: String = "mistbound.audio.v1"
const OLD_PREFS_KEY: String = "mistbound.prefs.v1"
## The browser game's 3D view settings (r3core.js r3Gfx), only read: the port draws its own way and does not write
## them (and the name inside a save file and the Undo record).
const GFX_KEY: String = "mistbound.gfx.v1"
## hud.js hudAutoBoons: the boons a maxed level-up can pick by itself.
const AUTO_BOONS: PackedStringArray = ["ginseng", "pouch", "stone"]
## hud.js hudAutoMeta: id -> [short, name, glyph, colour, gain].
const AUTO_META: Dictionary = {
	"ginseng": ["Ginseng", "Ginseng Root", "参", "#ff9a8a", "+30 health"],
	"pouch": ["Jade", "Jade Pouch", "玉", "#86dfbd", "+5 ◆"],
	"stone": ["Stone", "Spirit Stone", "◈", "#8fc8ff", "+1 ◈"],
}

## The folder of the desktop files ("" = in memory only).
var folder: String = ""
## The browser's storage in a web build (null elsewhere).
var web: WebStorage = null
## Tests: the items of a store in memory.
var memory: Dictionary = {}

var master: float = 0.7
var music: float = 0.55
var effects: float = 0.7
var mute: bool = false
## hud.js hudAutoBoon: "" (ask) or a boon id.
var auto_boon: String = ""
## How far the tutorial is: "" (not asked), "hall" or "done" (set_tutorial).
var tutorial: String = ""
## The developers' auto-dodge and its hazard paths (autododge.js; they count only where GameMain.dodge_allowed).
var auto_dodge: bool = false
var dodge_paths: bool = false
## r3Gfx.cine: the camera's moments (here the punch on big hits); off only when stored as false.
var cine: bool = true
## What the last write said ("" when it went through).
var last_error: String = ""


## The store for this build: the browser's storage on the web, the user folder on the desktop.
## carry false (the developers' gate): the browser game's settings are read in place, not copied over yet.
static func for_build(carry: bool = true) -> GameSettings:
	var s: GameSettings = GameSettings.new()
	if OS.has_feature("web"):
		s.web = WebStorage.browser()
	else:
		s.folder = "user://"
	s.load_all(carry)
	return s


func _path(key: String) -> String:
	return folder.path_join(key + ".json")


## The text stored under key ("" when none).
func read(key: String) -> String:
	if web != null:
		var v: Variant = web.get_item(key)
		if v is String:
			var t: String = v
			return t
		return ""
	if folder == "":
		return str(memory.get(key, ""))
	var p: String = _path(key)
	return FileAccess.get_file_as_string(p) if FileAccess.file_exists(p) else ""


## Stores text under key. "" when done, else why not.
func write(key: String, text: String) -> String:
	if text == "":
		return "nothing to write"
	if web != null:
		return web.set_item(key, text)
	if folder == "":
		memory[key] = text
		return ""
	return SaveStore.write_file(_path(key), text)


## Removes what is stored under key (nothing when there is none).
func remove(key: String) -> void:
	if web != null:
		web.remove_item(key)
	elif folder == "":
		memory.erase(key)
	elif FileAccess.file_exists(_path(key)):
		DirAccess.remove_absolute(_path(key))


func load_all(carry: bool = true) -> void:
	if carry:
		_carry(OLD_AUDIO_KEY, AUDIO_KEY)
		_carry(OLD_PREFS_KEY, PREFS_KEY)
	read_audio(read(AUDIO_KEY) if read(AUDIO_KEY) != "" or carry else read(OLD_AUDIO_KEY))
	read_prefs(read(PREFS_KEY) if read(PREFS_KEY) != "" or carry else read(OLD_PREFS_KEY))
	read_gfx(read(GFX_KEY))


## The browser game's setting copied under this build's key, once: when this build has none and that game has one.
func _carry(old: String, key: String) -> void:
	if read(key) != "":
		return
	var text: String = read(old)
	if text != "":
		write(key, text)


## r3core.js r3Gfx: cine is on unless it is stored as false.
func read_gfx(text: String) -> void:
	cine = true
	var p: JsJson.Parsed = JsJson.parse(text) if text != "" else null
	if p == null or not p.ok or not (p.value is Dictionary):
		return
	cine = not ((p.value as Dictionary).get("cine", null) is bool and (p.value as Dictionary)["cine"] == false)


## sound.js sndLoad: each volume when it is a finite number (clamped to 0..1), mute only when it is true.
func read_audio(text: String) -> void:
	master = 0.7
	music = 0.55
	effects = 0.7
	mute = false
	var p: JsJson.Parsed = JsJson.parse(text) if text != "" else null
	if p == null or not p.ok or not (p.value is Dictionary):
		return
	var o: Dictionary = p.value
	master = _vol(o.get("master", null), master)
	music = _vol(o.get("music", null), music)
	effects = _vol(o.get("effects", null), effects)
	mute = o.get("mute", null) is bool and o["mute"] == true


static func _vol(v: Variant, def: float) -> float:
	var x: float
	if v is float:
		x = v
	elif v is int:
		var i: int = v
		x = float(i)
	else:
		return def
	if is_nan(x) or is_inf(x):
		return def
	return clampf(x, 0.0, 1.0)


## sound.js sndSave: the whole setting, in sndSet's key order.
func audio_text() -> String:
	return JsJson.write({"master": master, "music": music, "effects": effects, "mute": mute})


func save_audio() -> void:
	last_error = write(AUDIO_KEY, audio_text())


## sound.js sndSetVol / sndMute.
func set_volume(which: String, v: float) -> void:
	var x: float = clampf(v, 0.0, 1.0) if not is_nan(v) else 0.0
	match which:
		"master": master = x
		"music": music = x
		"effects": effects = x
	save_audio()


func set_mute(m: bool) -> void:
	mute = m
	save_audio()


## hud.js hudPrefLoad: autoBoon only when it names a boon.
func read_prefs(text: String) -> void:
	auto_boon = ""
	tutorial = ""
	auto_dodge = false
	dodge_paths = false
	var p: JsJson.Parsed = JsJson.parse(text) if text != "" else null
	if p == null or not p.ok or not (p.value is Dictionary):
		return
	var t: Variant = (p.value as Dictionary).get("tutorial", null)
	if t is String and (t as String) in ["hall", "done"]:
		tutorial = t
	auto_dodge = is_same((p.value as Dictionary).get("devAutoDodge", null), true)
	dodge_paths = is_same((p.value as Dictionary).get("devDodgePaths", null), true)
	var v: Variant = (p.value as Dictionary).get("autoBoon", null)
	if v is String:
		var id: String = v
		if AUTO_BOONS.has(id):
			auto_boon = id


## hud.js hudPrefSave: autoBoon merged into the stored object (a stored value that is not an object is replaced).
func set_auto_boon(id: String) -> void:
	auto_boon = id if AUTO_BOONS.has(id) else ""
	_set_pref("autoBoon", auto_boon)


## How far the tutorial is (Tutorial): "hall" when its run is done and the Sect Hall's part waits, "done" when it was
## finished or skipped. Written only when it changes.
func set_tutorial(v: String) -> void:
	if v == tutorial:
		return
	tutorial = v
	_set_pref("tutorial", v)


func set_auto_dodge(on: bool) -> void:
	auto_dodge = on
	_set_pref("devAutoDodge", on)


func set_dodge_paths(on: bool) -> void:
	dodge_paths = on
	_set_pref("devDodgePaths", on)


func _set_pref(key: String, v: Variant) -> void:
	var o: Dictionary = {}
	var text: String = read(PREFS_KEY)
	var p: JsJson.Parsed = JsJson.parse(text) if text != "" else null
	if p != null and p.ok and p.value is Dictionary:
		o = p.value
	o[key] = v
	last_error = write(PREFS_KEY, JsJson.write(o))


## saves.js savApply for the sound: a save file's mistbound.audio.v1 (its stored text) is kept under AUDIO_KEY and used.
func apply_loaded_audio(text: String) -> void:
	if text == "":
		return
	last_error = write(AUDIO_KEY, text)
	read_audio(text)


## saves.js savUndo for a record that held no sound setting: the stored one is removed and the defaults played, as
## the browser game does after its reload.
func clear_audio() -> void:
	remove(AUDIO_KEY)
	read_audio("")


## saves.js savPayload: the stored sound setting as a value for a save file's data ({} when none is stored, so
## nothing is added: the browser game adds the key only when it is stored and is a JSON object).
func stored_audio() -> Variant:
	var text: String = read(AUDIO_KEY)
	var p: JsJson.Parsed = JsJson.parse(text) if text != "" else null
	if p == null or not p.ok or not (p.value is Dictionary or p.value is Array):
		return null
	return p.value
