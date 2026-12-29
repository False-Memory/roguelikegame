extends SceneTree
## Pictures of the stages' fields without foes, for checking the scenery by eye (a developer tool; it needs a screen,
## so run it without --headless, for instance under xvfb-run). Every stage is drawn at the same spots of the same field
## (seed 7), which is also the field of the browser game with ter.testSeed = 7, so the two can be put side by side.
## It uses a fresh account and never reads or writes a save. The pictures are <out>/s<stage>-<spot>.png.
## Godot --path godot --script res://tools/world_shot.gd -- --smoke --out=<folder> [--stages=1,4] [--zoom=1]
## With --closeups each of a stage's solids and breakables is drawn alone instead, near by: <out>/s<stage>-<type>.png.

const SEED: int = 7
const SPOTS: Array[Vector2] = [Vector2(0, 0), Vector2(700, 500), Vector2(-900, 1300), Vector2(1900, -1400)]
## Frames drawn at a spot before its picture, so that what drifts and fades has settled.
const SETTLE: int = 40

var _m: GameMain
var _out: String = ""
var _zoom: float = 1.0
var _stages: PackedInt32Array = PackedInt32Array([1, 2, 3, 4, 5, 6])
var _at: int = -1
var _frame: int = 0
var _wait: int = 0
var _close: bool = false
## The closeups to come: a stage and a type each.
var _types: Array[PackedStringArray] = []


func _initialize() -> void:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			_out = a.substr(6)
		elif a.begins_with("--zoom="):
			_zoom = a.substr(7).to_float()
		elif a == "--closeups":
			_close = true
		elif a.begins_with("--stages="):
			_stages.clear()
			for s: String in a.substr(9).split(","):
				_stages.append(s.to_int())
	_m = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	root.add_child(_m)


func _process(_delta: float) -> bool:
	if _out == "":
		print("SHOT needs --out=<folder>")
		return true
	if _at < 0:
		if _m.is_processing():
			_m._smoke = false
			_m.set_process(false)
			_m.world.prewarm()
			return false
		if _m.world.warming > 0:
			_m.world.warm_frame()
			return false
		if _close:
			for st: int in _stages:
				for type: String in ViewData.part(StageScenery.numbers(st - 1), "types"):
					_types.append(PackedStringArray([str(st), type]))
		return _next()
	if _wait < 900 and not _close and not _m.world.figure.has_model():
		_wait += 1
		_m.menu.loads_while_hidden = true
		_m.menu.showcase.prefetch(_m.hero_i)
		_m.world.update(_m.fight, 0.2)
		return false
	if _close:
		return _closeup()
	if _frame == SETTLE:
		root.get_texture().get_image().save_png("%s/s%d-%d.png" % [_out, _stage(), _at % SPOTS.size()])
		return _next()
	_frame += 1
	var f: Fight = _m.fight
	for i: int in 2:
		f.foes.clear()
		f.drops.clear()
		f.attacks.clear()
		f.heroes[0].hp = 1.0e6
		f.step()
	_m.world.update(f, 1.0 / 30.0)
	return false


# Walks the field round by round until the type stands somewhere, and draws it there with the hero out of the way.
func _closeup() -> bool:
	if _types.is_empty():
		return true
	var st: int = _types[0][0].to_int()
	var type: String = _types[0][1]
	var f: Fight = _m.fight
	if _at != st:
		_at = st
		_m.start_fight(0, st - 1, 0, SEED)
		_m.hud.visible = false
		f = _m.fight
	_m.world.zoom = _zoom
	var h: FightHero = f.heroes[0]
	for i: int in 900:
		var r: float = 260.0 * sqrt(float(i))
		h.x = cos(i * 2.399) * r
		h.y = sin(i * 2.399) * r
		h.hp = 1.0e6
		f.foes.clear()
		f.step()
		for s: Terrain.Solid in f.terrain.solids:
			if s.type == type:
				return _draw_close(f, st, type, s.x, s.y, s.h)
		for b: Terrain.Breakable in f.terrain.breaks:
			if b.type == type and not b.dead:
				return _draw_close(f, st, type, b.x, b.y, b.h)
	print("SHOT stage %d: no %s found" % [st, type])
	_types.remove_at(0)
	return false


func _draw_close(f: Fight, st: int, type: String, x: float, y: float, tall: float) -> bool:
	var h: FightHero = f.heroes[0]
	h.x = x - 420.0
	h.y = y
	var w: WorldView = _m.world
	w.zoom = _zoom * clampf(tall / 330.0, 0.16, 0.6)
	w.scenery.reset()
	for i: int in 2:
		w._cam_x = x
		w._cam_y = y - tall * 0.45
		w._cam_ready = true
		w.update(f, 0.0)
	_frame += 1
	if _frame > 2:
		root.get_texture().get_image().save_png("%s/s%d-%s.png" % [_out, st, type])
		_types.remove_at(0)
		_frame = 0
	return false


func _stage() -> int:
	return _stages[floori(float(_at) / SPOTS.size())]


func _next() -> bool:
	_at += 1
	_frame = 0
	if _close:
		_at = 0
		return false
	if _at >= _stages.size() * SPOTS.size():
		return true
	if _at % SPOTS.size() == 0:
		_m.start_fight(0, _stage() - 1, 0, SEED)
		_m.hud.visible = false
		_m.world.zoom = _zoom
	var h: FightHero = _m.fight.heroes[0]
	h.x = SPOTS[_at % SPOTS.size()].x
	h.y = SPOTS[_at % SPOTS.size()].y
	_m.world._cam_ready = false
	return false
