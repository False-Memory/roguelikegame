extends SceneTree
## Makes the compact weapon shapes of art/weapons from the browser game's models (assets/weapons/*.glb): the mesh
## alone, compressed, with fewer triangles than the browser game's (they stand about a hundred pixels long in the
## fight, and many fly at once): the body, and a coarser one, -shell, for the shell of qi round it.
## Its pictures lie beside it as smaller WebP files (tools/weapon_pictures.py). Run once after a model changes:
## Godot --headless --path godot --script res://tools/weapon_models.gd

const BODY_TRIS: int = 1800
const SHELL_TRIS: int = 700


func _initialize() -> void:
	for n: String in ["flying-sword-jade", "flying-sword-sovereign", "meteor-hammer-iron", "meteor-hammer-star"]:
		var doc: GLTFDocument = GLTFDocument.new()
		var state: GLTFState = GLTFState.new()
		var path: String = ProjectSettings.globalize_path("res://").path_join("../assets/weapons/%s.glb" % n)
		if doc.append_from_file(path, state) != OK:
			print("no model ", path)
			continue
		var src: ImporterMesh = state.meshes[0].mesh
		src.generate_lods(60.0, 25.0, [])
		var from: Array = src.get_surface_arrays(0)
		for part: Array in [["", BODY_TRIS], ["-shell", SHELL_TRIS]]:
			var most: int = part[1]
			var idx: PackedInt32Array = from[Mesh.ARRAY_INDEX]
			for l: int in src.get_surface_lod_count(0):
				var less: PackedInt32Array = src.get_surface_lod_indices(0, l)
				if absi(int(less.size() / 3.0) - most) < absi(int(idx.size() / 3.0) - most):
					idx = less
			var m: ArrayMesh = _only(from, idx)
			var suffix: String = part[0]
			print(n, suffix, " ", ResourceSaver.save(m, "res://art/weapons/%s%s.res" % [n, suffix], ResourceSaver.FLAG_COMPRESS),
					" triangles ", int(idx.size() / 3.0), " of ", int((from[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3.0),
					" ", m.get_aabb())
	quit()


# The mesh of these triangles alone, without the points they leave unused.
static func _only(from: Array, idx: PackedInt32Array) -> ArrayMesh:
	var at: Dictionary[int, int] = {}
	var v: PackedVector3Array = from[Mesh.ARRAY_VERTEX]
	var nn: PackedVector3Array = from[Mesh.ARRAY_NORMAL]
	var uv: PackedVector2Array = from[Mesh.ARRAY_TEX_UV]
	var ov: PackedVector3Array = PackedVector3Array()
	var on: PackedVector3Array = PackedVector3Array()
	var ou: PackedVector2Array = PackedVector2Array()
	var oi: PackedInt32Array = PackedInt32Array()
	for i: int in idx:
		if not at.has(i):
			at[i] = ov.size()
			ov.append(v[i])
			on.append(nn[i])
			ou.append(uv[i])
		oi.append(at[i])
	var arr: Array = []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = ov
	arr[Mesh.ARRAY_NORMAL] = on
	arr[Mesh.ARRAY_TEX_UV] = ou
	arr[Mesh.ARRAY_INDEX] = oi
	var m: ArrayMesh = ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	return m
