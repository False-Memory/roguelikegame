extends SceneTree
## Makes art/world/*.res, the scenery's models, of the shapes tools/world_models.cjs took out of the browser game (one
## mesh of one surface each, packed). A point's colour is kept as the encoded sRGB colour; its alpha is what it does
## (StageScenery.SHADER): (glow + 1) / 3, or 1 for the ink outline.
## Godot --headless --path godot --script res://tools/world_models.gd -- --from=<folder>


func _initialize() -> void:
	var from: String = ""
	for a: String in OS.get_cmdline_user_args():
		if a.begins_with("--from="):
			from = a.substr(7)
	var all: Variant = JSON.parse_string(FileAccess.get_file_as_string(from.path_join("models.json")))
	if not (all is Dictionary):
		print("needs --from=<folder> with models.json")
		quit(1)
		return
	var shapes: Dictionary = all
	var bytes: int = 0
	for id: String in shapes:
		var d: Dictionary = shapes[id]
		var v: PackedFloat32Array = PackedFloat32Array(d["v"] as Array)
		var idx: PackedInt32Array = PackedInt32Array(d["idx"] as Array)
		var n: int = floori(v.size() / 10.0)
		var pos: PackedVector3Array = PackedVector3Array()
		var nor: PackedVector3Array = PackedVector3Array()
		var col: PackedColorArray = PackedColorArray()
		for i: int in n:
			var o: int = i * 10
			pos.append(Vector3(v[o], v[o + 1], v[o + 2]))
			nor.append(Vector3(v[o + 3], v[o + 4], v[o + 5]).normalized())
			var glow: float = v[o + 9]
			col.append(Color(v[o + 6] / 255.0, v[o + 7] / 255.0, v[o + 8] / 255.0, 1.0 if glow > 2.0 else (glow + 1.0) / 3.0))
		var arr: Array = []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = pos
		arr[Mesh.ARRAY_NORMAL] = nor
		arr[Mesh.ARRAY_COLOR] = col
		arr[Mesh.ARRAY_INDEX] = idx
		var m: ArrayMesh = ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		var path: String = "res://art/world/%s.res" % id
		var err: int = ResourceSaver.save(m, path, ResourceSaver.FLAG_COMPRESS)
		if err != OK:
			print("could not save ", path, " ", err)
			continue
		bytes += FileAccess.get_file_as_bytes(path).size()
	print("WORLD_MODELS %d shapes, %d kB" % [shapes.size(), floori(bytes / 1024.0)])
	quit()
