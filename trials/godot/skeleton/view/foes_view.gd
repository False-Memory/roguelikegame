class_name FoesView
extends Node3D
## Draws every foe of the fight: one MultiMeshInstance3D child per foe kind, named like the kind's id in
## data/foes.json ("bandit", "scout", "guard"). One draw call per kind, however many foes there are.
## Drawing only: it reads the fight's foe arrays and never writes to the fight.
##
## Looks: the bandit uses the exported model `bandit_model` (assets/foe_bandit.glb, from the JS game's 3D view) when
## it holds a mesh; every other kind uses the child's placeholder mesh (a unit capsule), stretched to the kind's
## radius and height and painted in the kind's colour from data/foes.json.

## A scene (e.g. an imported .glb) whose first MeshInstance3D becomes the bandit's mesh. Empty = placeholder.
@export var bandit_model: PackedScene
## The model's own radius in world units (game.js runKinds bandit r = 18); instances are scaled by r / this.
@export var bandit_model_radius: float = 18.0

var _layers: Array[MultiMeshInstance3D] = []   # index = foe kind
var _uses_model: Array[bool] = []
var _defs: Array[FoeDef] = []
var _counts: PackedInt32Array = PackedInt32Array()


## Builds one MultiMesh per kind for up to `cap` foes. Call once after the fight exists.
func setup(defs: Array[FoeDef], cap: int) -> void:
	_defs = defs
	_layers.clear()
	_uses_model.clear()
	for k: FoeDef in defs:
		var layer: MultiMeshInstance3D = get_node_or_null(k.id) as MultiMeshInstance3D
		if layer == null:
			push_error("FoesView: no MultiMeshInstance3D child named '%s'" % k.id)
			layer = MultiMeshInstance3D.new()
			layer.name = k.id
			add_child(layer)
		var mm: MultiMesh = layer.multimesh
		if mm == null:
			mm = MultiMesh.new()
		else:
			mm = mm.duplicate() as MultiMesh   # one per scene instance, never shared with the .tscn's resource
		mm.transform_format = MultiMesh.TRANSFORM_3D
		var model: bool = false
		if k.id == "bandit" and bandit_model != null:
			var mesh: Mesh = _first_mesh(bandit_model)
			if mesh != null:
				mm.mesh = mesh
				model = true
		if mm.mesh == null:
			var cap_mesh: CapsuleMesh = CapsuleMesh.new()
			cap_mesh.radius = 1.0
			cap_mesh.height = 2.0
			mm.mesh = cap_mesh
		if not model:
			var mat: StandardMaterial3D = StandardMaterial3D.new()
			mat.albedo_color = k.color
			mat.roughness = 0.8
			layer.material_override = mat
		mm.instance_count = cap
		mm.visible_instance_count = 0
		layer.multimesh = mm
		_layers.append(layer)
		_uses_model.append(model)
	_counts.resize(defs.size())


## Places every foe. alpha blends between the position before the last step (foe_px/py) and now.
func draw(fight: Fight, alpha: float) -> void:
	_counts.fill(0)
	for e: int in fight.foe_count():
		var kind: int = fight.foe_kind[e]
		var layer: MultiMeshInstance3D = _layers[kind]
		var slot: int = _counts[kind]
		if slot >= layer.multimesh.instance_count:
			continue
		_counts[kind] = slot + 1
		layer.multimesh.set_instance_transform(slot, foe_transform(fight, e, alpha))
	for k: int in _layers.size():
		_layers[k].multimesh.visible_instance_count = _counts[k]


## Where and how foe e is drawn. (A separate function so tests can check it: with --headless the dummy renderer
## keeps no MultiMesh instance data, get_instance_transform() returns the identity there.)
func foe_transform(fight: Fight, e: int, alpha: float) -> Transform3D:
	var kind: int = fight.foe_kind[e]
	var x: float = lerpf(fight.foe_px[e], fight.foe_x[e], alpha)
	var y: float = lerpf(fight.foe_py[e], fight.foe_y[e], alpha)
	# Face the hero it chases (r3foes.js: angle -atan2(fy, fx), +X forward, the same as the hero placeholder).
	var angle: float = 0.0
	var h: int = fight.nearest_hero(x, y)
	if h >= 0:
		angle = atan2(-(fight.hero_y[h] - y), fight.hero_x[h] - x)
	var r: float = fight.foe_r[e]
	var b: Basis = Basis(Vector3.UP, angle)
	var lift: float = 0.0
	if _uses_model[kind]:
		b = b.scaled(Vector3.ONE * (r / bandit_model_radius))
	else:
		var half_h: float = _defs[kind].height * 0.5
		b = b * Basis.from_scale(Vector3(r, half_h, r))
		lift = half_h
	return Transform3D(b, Vector3(x, lift, y))


## How many foes of each kind were drawn last frame (for tests).
func drawn_counts() -> PackedInt32Array:
	return _counts


static func _first_mesh(scene: PackedScene) -> Mesh:
	var root: Node = scene.instantiate()
	var found: Mesh = null
	var stack: Array[Node] = [root]
	while not stack.is_empty() and found == null:
		var n: Node = stack.pop_back()
		var mi: MeshInstance3D = n as MeshInstance3D
		if mi != null and mi.mesh != null:
			found = mi.mesh
		for c: Node in n.get_children():
			stack.append(c)
	root.free()
	return found
