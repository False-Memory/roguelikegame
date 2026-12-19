extends Node3D

var frames: int = 0
var box: MeshInstance3D


func _ready() -> void:
	box = MeshInstance3D.new()
	box.mesh = BoxMesh.new()
	add_child(box)
	var t0: int = Time.get_ticks_usec()
	var s: float = 0.0
	for i: int in 1000000:
		s += sqrt(float(i))
	print("SMOKE ready sum=", s, " loop_usec=", Time.get_ticks_usec() - t0, " web=", OS.has_feature("web"), " renderer=", RenderingServer.get_video_adapter_name())


func _process(delta: float) -> void:
	box.rotate_y(delta)
	frames += 1
	if frames == 60:
		print("SMOKE 60 frames fps=", Engine.get_frames_per_second())
