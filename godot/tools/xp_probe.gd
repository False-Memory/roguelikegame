extends SceneTree
## Measures the in-run level-up pace with the stand-in player of tests/levels/support_bot.gd (headless):
## Godot --headless --path godot --script res://tools/xp_probe.gd -- <stages> <heroes> <seeds> [secs] [js]
## e.g. -- 0,2 0,1,2,3,4,5,6 1,2,3 360. One line per run, then nothing else.

const Bot: GDScript = preload("res://tests/levels/support_bot.gd")


func _init() -> void:
	# Through call(): a script error ends the probe, and quit() still runs (else headless Godot never exits).
	call("_go")
	quit(0)


func _go() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var stages: PackedStringArray = args[0].split(",")
	var heroes: PackedStringArray = args[1].split(",")
	var seeds: PackedStringArray = args[2].split(",")
	var secs: float = args[3].to_float() if args.size() > 3 else 360.0
	var js: bool = args.size() > 4 and args[4] == "js"
	# -- asc <stage> <hero> <seed> <from> <secs>: the Ascent mode from a checkpoint.
	if args[0] == "asc":
		var t1: int = Time.get_ticks_msec()
		var ra: Dictionary = Bot.call("run_ascent", args[3].to_int(), args[1].to_int(), args[2].to_int(), args[4].to_int(), args[5].to_float())
		print("ASCENT stage=%s hero=%s seed=%s from=%s start=%s floors=%s level=%s awk=%s ms=%d" % [args[1], args[2], args[3], args[4],
			str(ra["start"]), str(ra["floors"]), str(ra["level"]), str(ra["awk"]), Time.get_ticks_msec() - t1])
		return
	for s: String in stages:
		for hv: String in heroes:
			for sd: String in seeds:
				var t0: int = Time.get_ticks_msec()
				var r: Dictionary = Bot.call("run", sd.to_int(), s.to_int(), hv.to_int(), secs, js)
				var keys: PackedStringArray = PackedStringArray()
				for k: Variant in r:
					keys.append("%s=%s" % [str(k), str(r[k])])
				print("PROBE stage=%s hero=%s seed=%s %s ms=%d" % [s, hv, sd, " ".join(keys), Time.get_ticks_msec() - t0])
