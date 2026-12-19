# Time per phase of the SoA fight (where the GDScript time goes).
extends SceneTree

const FightSoa: GDScript = preload("res://fight_soa.gd")


func _init() -> void:
	for nh: int in [1, 4]:
		var f: RefCounted = FightSoa.new(nh, 12345)
		for i: int in 300:
			f.call("tick")
		var names: PackedStringArray = PackedStringArray(["move_heroes", "move_foes", "weapons", "step_shots", "collect", "age_fx", "levels", "respawn", "refill"])
		var tot: PackedFloat64Array = PackedFloat64Array()
		tot.resize(names.size())
		var n: int = 1200
		for t: int in n:
			for k: int in names.size():
				var t0: int = Time.get_ticks_usec()
				f.call(names[k])
				tot[k] += float(Time.get_ticks_usec() - t0)
		var line: String = "PHASES heroes=%d" % nh
		for k: int in names.size():
			line += " %s=%.3f" % [names[k], tot[k] / n / 1000.0]
		print(line)
	var t1: int = Time.get_ticks_usec()
	var s: float = 0.0
	for i: int in 1000000:
		s += sqrt(float(i))
	print("TOYLOOP usec=", Time.get_ticks_usec() - t1, " sum=", s)
	print("ALL PHASES DONE")
	quit()
