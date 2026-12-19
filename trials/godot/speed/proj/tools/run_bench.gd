# godot --headless --path proj --script res://tools/run_bench.gd -- [warm] [n] [reps] [kinds,comma] [dump]
extends SceneTree

const Bench: GDScript = preload("res://bench.gd")


func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var warm: int = int(args[0]) if args.size() > 0 else 1000
	var n: int = int(args[1]) if args.size() > 1 else 10000
	var reps: int = int(args[2]) if args.size() > 2 else 1
	var kinds: PackedStringArray = (args[3] if args.size() > 3 else "obj,soa,soa_untyped").split(",")
	var dump: bool = args.size() > 4 and args[4] == "dump"
	for r: int in reps:
		for nh: int in [1, 4]:
			for kind: String in kinds:
				print(Bench.run("EDITOR rep=%d" % r, kind, nh, warm, n, dump and r == 0))
	print("EDITOR memory static_mb=%.1f" % (OS.get_static_memory_usage() / 1048576.0))
	print("ALL BENCH DONE")
	quit()
