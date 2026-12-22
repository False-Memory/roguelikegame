extends SceneTree
## A picture of the fight HUD with a full build, for checking its look by eye (a developer tool; it needs a real
## window, so run it without --headless; it never reads or writes a save: the game's --smoke mode uses a fresh account).
## Godot --path godot --script res://tools/hud_shot.gd -- --smoke --shot=<file.png> [--few]
## (--few: one more art beside the starting weapon, so the empty slots show.)

var _m: GameMain
var _n: int = 0
var _out: String = ""
var _few: bool = false


func _initialize() -> void:
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--shot="):
			_out = a.substr(7)
	_few = OS.get_cmdline_user_args().has("--few")
	_m = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	root.add_child(_m)


func _process(_delta: float) -> bool:
	_n += 1
	if _n == 60 and _m.fight != null:
		var ar: Armory = _m.fight.heroes[0].armory
		var lv: int = 1
		var given: int = 0
		for id: Variant in _m.fight.data.arts:
			var sid: String = str(id)
			given += 1
			if _few and given > 2:
				break
			for i: int in lv:
				ar.grant(sid)
			lv = lv % 5 + 1
		for id: Variant in ar.weapons:
			ar.awake[str(id)] = true
			break
	if _n == 120:
		var img: Image = root.get_texture().get_image()
		img.save_png(_out)
		print("SHOT ", _out)
		quit()
	return false
