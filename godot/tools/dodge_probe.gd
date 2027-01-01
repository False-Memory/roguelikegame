extends SceneTree
## Measures the developers' auto-dodge (AutoDodge), headless: hits taken, and what the steering costs a step.
## Godot --headless --path godot --script res://tools/dodge_probe.gd -- <stage 0-5> <secs> <mode> <seed> [steps between looks]
## mode: 0 a hero walking in a circle, 1 auto-dodge.

const Dodge: GDScript = preload("res://tests/levels/support_dodge.gd")


func _init() -> void:
	# Through call(): a script error ends the probe, and quit() still runs (else headless Godot never exits).
	call("_go")
	quit(0)


func _go() -> void:
	var a: PackedStringArray = OS.get_cmdline_user_args()
	var r: Array[float] = Dodge.call("run", a[3].to_int(), a[0].to_int(), a[1].to_int(), a[2].to_int(), a[2] == "0",
			a[4].to_int() if a.size() > 4 else 2)
	print("DODGE stage=%s mode=%s seed=%s secs=%d hits=%d damage=%.0f steer_us=%.0f worst_us=%.0f last_minute: steer_us=%.0f fight_us=%.0f" % [a[0], a[2], a[3],
			int(r[5] / 60.0), int(r[0]), r[1], r[2], r[6], r[7], r[8]])
