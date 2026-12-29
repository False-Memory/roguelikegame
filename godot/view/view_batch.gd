class_name ViewBatch
extends RefCounted
## Many copies of one mesh drawn in one call (a MultiMeshInstance3D), refilled every frame: begin(), add() for
## each copy, end(). The copies' transforms and colours go into one float buffer that grows by doubling and is
## never shrunk, so a frame allocates nothing once the fight has reached its size. A batch made with custom = true
## also carries four numbers per copy for its shader (INSTANCE_CUSTOM: a foe's pose, a prop's flash). It grows
## to limit copies at most; copies past it in a frame are not drawn.

var floats: int = 16

var node: MultiMeshInstance3D
var mm: MultiMesh
var n: int = 0
var cap: int = 0
## The most copies it grows to (a runaway loop then costs a few dropped copies, not all the memory).
var limit: int = 16384
var _buf: PackedFloat32Array = PackedFloat32Array()
var _shown: int = -1


func _init(parent: Node3D, mesh: Mesh, mat: Material, start_cap: int = 64, custom: bool = false) -> void:
	mm = MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = custom
	floats = 20 if custom else 16
	mm.mesh = mesh
	node = MultiMeshInstance3D.new()
	node.multimesh = mm
	node.material_override = mat
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# Hidden until it holds a copy: a shown batch is drawn, and its shader compiled, before anything is in it.
	node.visible = false
	parent.add_child(node)
	_grow(maxi(1, start_cap))


func _grow(c: int) -> void:
	cap = c
	mm.instance_count = c
	if _shown < 0:
		mm.visible_instance_count = 0
	_buf.resize(c * floats)


func begin() -> void:
	n = 0


## One copy at (x, y, z) in the 3D world (the fight's x, height, the fight's y), scaled by (sx, sy, sz) and turned
## by yaw about the vertical (yaw = -a puts the mesh's +x along the fight's angle a).
func add(x: float, y: float, z: float, sx: float, sy: float, sz: float, yaw: float, col: Color) -> void:
	if n >= cap:
		if cap >= limit:
			return
		_grow(mini(cap * 2, limit))
	var o: int = n * floats
	var c: float = cos(yaw)
	var s: float = sin(yaw)
	_buf[o] = c * sx
	_buf[o + 1] = 0.0
	_buf[o + 2] = s * sz
	_buf[o + 3] = x
	_buf[o + 4] = 0.0
	_buf[o + 5] = sy
	_buf[o + 6] = 0.0
	_buf[o + 7] = y
	_buf[o + 8] = -s * sx
	_buf[o + 9] = 0.0
	_buf[o + 10] = c * sz
	_buf[o + 11] = z
	_buf[o + 12] = col.r
	_buf[o + 13] = col.g
	_buf[o + 14] = col.b
	_buf[o + 15] = col.a
	if floats == 20:
		_buf[o + 16] = 0.0
		_buf[o + 17] = 0.0
		_buf[o + 18] = 0.0
		_buf[o + 19] = 0.0
	n += 1


## One copy placed by a full basis (turned any way and scaled) at (x, y, z), with its shader's four numbers (a
## batch made without custom drops them).
func add_basis(b: Basis, x: float, y: float, z: float, col: Color, cu: Color) -> void:
	if n >= cap:
		if cap >= limit:
			return
		_grow(mini(cap * 2, limit))
	var o: int = n * floats
	_buf[o] = b.x.x
	_buf[o + 1] = b.y.x
	_buf[o + 2] = b.z.x
	_buf[o + 3] = x
	_buf[o + 4] = b.x.y
	_buf[o + 5] = b.y.y
	_buf[o + 6] = b.z.y
	_buf[o + 7] = y
	_buf[o + 8] = b.x.z
	_buf[o + 9] = b.y.z
	_buf[o + 10] = b.z.z
	_buf[o + 11] = z
	_buf[o + 12] = col.r
	_buf[o + 13] = col.g
	_buf[o + 14] = col.b
	_buf[o + 15] = col.a
	if floats == 20:
		_buf[o + 16] = cu.r
		_buf[o + 17] = cu.g
		_buf[o + 18] = cu.b
		_buf[o + 19] = cu.a
	n += 1


func end() -> void:
	if n == 0 and _shown == 0:
		return
	if n > 0:
		mm.buffer = _buf
	mm.visible_instance_count = n
	# An empty batch is hidden, so that the renderer neither culls nor counts it (many looks are idle most frames).
	if _shown < 0 or (n > 0) != (_shown > 0):
		node.visible = n > 0
	_shown = n


## Copies drawn since the last end().
func shown() -> int:
	return maxi(_shown, 0)
