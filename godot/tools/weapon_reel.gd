extends SceneTree
## Pictures of every weapon in a real fight, for checking their look by eye (a developer tool; it needs a screen, so
## run it without --headless, for instance under xvfb-run). It plays the scenes of tools/weapon_reel.json, each with
## one weapon held, and saves the frames as <out>/<scene>/0001.jpg and on, 30 for each second of the fight. The same
## seed and steps give the same frames. It uses a fresh account and never reads or writes a save.
## Godot --path godot --script res://tools/weapon_reel.gd -- --smoke --out=<folder> [--only=hush,echo] [--every=1]

const FPS: int = 30
const SEED: int = 7
const START: Vector2 = Vector2(420.0, 330.0)
const ZOOM: float = 0.72

var _m: GameMain
var _scenes: Array[Dictionary] = []
var _at: int = -1
var _frame: int = 0
var _wait: int = 0
var _out: String = ""
var _every: int = 1
var _left: int = -1


func _initialize() -> void:
	var only: PackedStringArray = PackedStringArray()
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			_out = a.substr(6)
		elif a.begins_with("--only="):
			only = a.substr(7).split(",")
		elif a.begins_with("--every="):
			_every = maxi(1, int(a.substr(8)))
	var list: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tools/weapon_reel.json"))
	for v: Variant in list:
		var d: Dictionary = v
		if only.is_empty() or only.has(str(d["id"])):
			_scenes.append(d)
	_m = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	root.add_child(_m)


func _process(_delta: float) -> bool:
	if _out == "" or _scenes.is_empty():
		print("REEL needs --out=<folder> and a scene")
		return true
	if _at < 0:
		# --smoke started a fight of its own; from here the frames are stepped by hand. First the warm-up every player's
		# game runs behind the lobby, a part a frame, so that the pictures show what follows it.
		if _m.is_processing():
			_m._smoke = false
			_m.set_process(false)
			_m.world.prewarm()
			return false
		if _m.world.warming > 0:
			_m.world.warm_frame()
			return false
		_next()
		return _at >= _scenes.size()
	var d: Dictionary = _scenes[_at]
	if _wait < 900 and not _m.world.figure.has_model():
		# The hero's model is read a slice a frame by the lobby's loader.
		_wait += 1
		_m.menu.loads_while_hidden = true
		_m.menu.showcase.prefetch(_m.hero_i)
		_m.world.update(_m.fight, 0.2)
		if _wait == 900:
			print("REEL no model for hero %d" % _m.hero_i)
		return false
	if _left == 0:
		_next()
		return _at >= _scenes.size()
	if _left < 0:
		var pre: float = d["pre"]
		for i: int in roundi(pre * FPS):
			_tick(d)
		var secs: float = d["secs"]
		_left = roundi(secs * FPS)
		_frame = 0
		return false
	# The picture of the frame drawn since the last call.
	if _frame > 0 and _frame % _every == 0:
		root.get_texture().get_image().save_jpg("%s/%s/%04d.jpg" % [_out, d["id"], floori(float(_frame) / _every)], 0.93)
	_tick(d)
	_frame += 1
	_left -= 1
	return false


func _next() -> void:
	_at += 1
	_left = -1
	_wait = 0
	if _at >= _scenes.size():
		return
	var d: Dictionary = _scenes[_at]
	DirAccess.make_dir_recursive_absolute("%s/%s" % [_out, d["id"]])
	var hero: int = d["hero"]
	_m.start_fight(hero, 0, 0, SEED)
	_m.hud.visible = false
	var h: FightHero = _m.fight.heroes[0]
	# Away from the emblem in the middle of the stage, and a little nearer than in play.
	h.x = START.x
	h.y = START.y
	_m.world._cam_ready = false
	var zoom: float = d.get("zoom", ZOOM)
	_m.world.zoom = zoom
	h.stars = 5
	var ar: Armory = h.armory
	ar.stars = 5
	ar.weapons = (d["weapons"] as Dictionary).duplicate()
	for k: Variant in ar.weapons:
		var lv: int = ar.weapons[k]
		ar.weapons[k] = lv
	for id: Variant in (d["awake"] as Array):
		ar.awake[str(id)] = true
	for id: Variant in (d["fused"] as Array):
		ar.fused[str(id)] = true
	h.ws.clear()
	print("REEL ", d["id"])


func _tick(d: Dictionary) -> void:
	var f: Fight = _m.fight
	var h: FightHero = f.heroes[0]
	var evs: Array[Dictionary] = []
	for i: int in 2:
		h.choices.clear()
		h.hand.clear()
		h.hp = 1.0e6
		# In a scene with "hurt" the foes' blows land, as in play (a raised guard answers them).
		if not d.has("hurt"):
			h.inv = 1.0
		var t: float = f.steps * f.dt
		var way: Vector2 = Vector2.ZERO
		match str(d["move"]):
			"walk":
				# A few steps one way, a stand, and back.
				var leg: float = fmod(t, 4.0)
				way = Vector2(1.0, 0.25) if leg < 1.2 else (Vector2(-1.0, -0.25) if leg >= 2.0 and leg < 3.2 else Vector2.ZERO)
			"circle":
				way = Vector2(cos(t * 1.9), sin(t * 1.9))
			"run":
				way = Vector2(1.0, 0.0) if fmod(t, 6.0) < 3.0 else Vector2(-1.0, 0.0)
		f.set_move(0, way.x, way.y)
		_foes(d, f, h)
		f.step()
		evs.append_array(f.events)
		for ev: Dictionary in f.events:
			if ev["type"] == "vfx" and ev["source"] == "riposte":
				print("REELHIT riposte at ", f.steps)
		if d.has("shells") and (f.steps == 270 or f.steps == 520):
			Storms.volley(f, t)
	_m.world.note_events(f, evs)
	_m.world.update(f, 1.0 / FPS)


# Fourteen foes around the hero, held to walking so that they do not crowd the weapon out of the picture.
func _foes(d: Dictionary, f: Fight, h: FightHero) -> void:
	if f.steps == 0:
		f.foes.clear()
	var kinds: PackedStringArray = PackedStringArray(["bandit", "scout", "guard"])
	var n: int = 0
	for e: Foe in f.foes:
		if e.hp > 0.0:
			n += 1
	while n < 14:
		var a: float = n * 2.4 + f.steps * 0.01
		var r: float = 130.0 + (n % 5) * 38.0
		var e: Foe = f.spawn(kinds[n % 3], false, NAN, false, h.x + cos(a) * r, h.y + sin(a) * r * 0.8)
		if e == null:
			return
		if not d.has("soft"):
			e.max_hp = 1.0e6
			e.hp = 1.0e6
		e.speed *= 0.0 if d.has("stay") else 0.35
		n += 1
