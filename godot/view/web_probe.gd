class_name WebProbe
extends Node
## Numbers for the headless browser check (tests/godot/web-check.cjs), only in a web build opened with ?probe in
## its address. It prints to the browser console: WEBPROBE once at start (with which characters the default font
## can draw), WEBSTATE at each change of GameMain's state, WEBSLOW for a frame over 0.25 s, and every 5 s a WEBSTAT line: frame time and the time
## spent in fight steps over those 5 s. It reads GameMain and its FightDriver and changes nothing.

const EVERY_US: int = 5000000
## A frame longer than this is printed on its own (WEBSLOW).
const SLOW_US: int = 250000
## Characters the menus and the HUD use beyond plain ASCII, and the game's Chinese title.
const CHARS: String = "■□◆…·—生死与共"

var main: GameMain
var _last_us: int = 0
var _win_start: int = 0
var _frames: int = 0
var _frame_us: int = 0
var _frame_max: int = 0
var _driver: FightDriver = null
var _steps0: int = 0
var _step_us0: int = 0
var _state: int = -1
## window.swornProbe(command), for the check to reach the Save page's web buttons (see _call).
var _callback: JavaScriptObject = null


## Adds the probe under main when the page's address asks for it (web builds only).
static func attach(m: GameMain) -> void:
	if not OS.has_feature("web"):
		return
	var q: Variant = JavaScriptBridge.eval("location.search", true)
	if not (q is String) or not (q as String).contains("probe"):
		return
	var p: WebProbe = WebProbe.new()
	p.main = m
	m.add_child(p)


func _ready() -> void:
	var font: Font = ThemeDB.fallback_font
	var parts: PackedStringArray = PackedStringArray()
	for i: int in CHARS.length():
		parts.append("%s=%s" % [CHARS[i], "yes" if font.has_char(CHARS.unicode_at(i)) else "no"])
	_callback = JavaScriptBridge.create_callback(_call)
	(JavaScriptBridge.get_interface("window") as JavaScriptObject).set("swornProbe", _callback)
	print("WEBPROBE ready font=%s glyphs %s" % [font.get_font_name(), " ".join(parts)])


## The check's commands: "save_page" opens the Save page, "download" and "pick" press its two web buttons,
## "dialog" prints the dialog's title, "confirm" presses the dialog's first button. Each prints a WEBCALL line.
func _call(args: Array) -> void:
	var cmd: String = str(args[0]) if args.size() > 0 else ""
	var l: Lobby = main.menu
	match cmd:
		"save_page":
			main.handle_key(KEY_9)
		"download":
			LobbySaves.download_file(l)
		"pick":
			WebFiles.pick(l)
		"confirm":
			if l.dialog_open() and not l.dialog_buttons.is_empty():
				l.dialog_buttons[0].pressed.emit()
	print("WEBCALL %s dialog=%s title=%s" % [cmd, l.dialog_open(), l.dialog_title.text])


func _process(_delta: float) -> void:
	var now: int = Time.get_ticks_usec()
	if _last_us > 0:
		var us: int = now - _last_us
		_frames += 1
		_frame_us += us
		_frame_max = maxi(_frame_max, us)
		if us > SLOW_US:
			print("WEBSLOW frame_ms=%.1f state=%s fight_s=%.2f" % [us / 1000.0, GameMain.State.keys()[main.state],
					main.fight.time() if main.fight != null else 0.0])
	else:
		_win_start = now
	_last_us = now
	if main.state != _state:
		_state = main.state
		print("WEBSTATE %s" % GameMain.State.keys()[_state])
	if main.driver != _driver:
		_driver = main.driver
		_steps0 = _driver.steps_run if _driver != null else 0
		_step_us0 = _driver.step_us if _driver != null else 0
	if now - _win_start < EVERY_US or _frames == 0:
		return
	var steps: int = 0
	var step_us: int = 0
	var step_max: int = 0
	if _driver != null:
		steps = _driver.steps_run - _steps0
		step_us = _driver.step_us - _step_us0
		step_max = _driver.step_us_max
		_steps0 = _driver.steps_run
		_step_us0 = _driver.step_us
		_driver.step_us_max = 0
	var f: Fight = main.fight
	print("WEBSTAT state=%s fight_s=%.1f frames=%d frame_avg_ms=%.2f frame_max_ms=%.1f steps=%d step_avg_ms=%.3f step_max_ms=%.3f world_ms=%.3f foes=%d" % [
		GameMain.State.keys()[main.state], f.time() if f != null else 0.0, _frames, _frame_us / 1000.0 / _frames,
		_frame_max / 1000.0, steps, step_us / 1000.0 / steps if steps > 0 else 0.0, step_max / 1000.0,
		main.world.last_ms if main.world != null else 0.0, f.alive_count() if f != null else 0])
	_win_start = now
	_frames = 0
	_frame_us = 0
	_frame_max = 0
