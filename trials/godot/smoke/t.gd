extends SceneTree

func _init() -> void:
	var t0 := Time.get_ticks_usec()
	var s := 0.0
	for i in 1000000:
		s += sqrt(float(i))
	print("sum ", s, " usec ", Time.get_ticks_usec() - t0)
	print(Engine.get_version_info()["string"])
	quit()
