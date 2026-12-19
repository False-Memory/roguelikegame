extends SliceTest
## The project around the fight: data files, input map, scenes.


func test_data_files_load() -> void:
	var d: FightData = FightData.load_default()
	check(d.heroes.size() == 7, "expected 7 heroes in data/heroes.json, got %d" % d.heroes.size())
	if d.heroes.size() > 0:
		check(d.heroes[0].display_name == "Lin Yue", "first hero is not Lin Yue")
		check_near(d.heroes[0].radius, 14.0, 0.0, "hero radius")
	var v: Dictionary = FightData.read_json("res://data/view.json")
	check(v.has("camera") and v.has("stage"), "data/view.json lacks camera or stage")


func test_input_map_has_keys_and_gamepad() -> void:
	var want: Dictionary[String, Array] = {
		"move_left": [KEY_A, KEY_LEFT], "move_right": [KEY_D, KEY_RIGHT],
		"move_up": [KEY_W, KEY_UP], "move_down": [KEY_S, KEY_DOWN]}
	for action: String in want:
		check(InputMap.has_action(action), "missing input action " + action)
		if not InputMap.has_action(action):
			continue
		var keys: Array[int] = []
		var has_stick: bool = false
		for e: InputEvent in InputMap.action_get_events(action):
			if e is InputEventKey:
				keys.append(int((e as InputEventKey).physical_keycode))
			elif e is InputEventJoypadMotion:
				has_stick = true
		for k: int in want[action]:
			check(keys.has(k), "%s lacks key %s" % [action, OS.get_keycode_string(k)])
		check(has_stick, action + " lacks a gamepad stick axis")


func test_scenes_instantiate() -> void:
	for path: String in ["res://view/main.tscn", "res://view/hero_placeholder.tscn"]:
		var ps: PackedScene = load(path) as PackedScene
		check(ps != null, "cannot load " + path)
		if ps == null:
			continue
		var n: Node = ps.instantiate()
		check(n != null, "cannot instantiate " + path)
		if n != null:
			n.free()
	var main: Node = (load("res://view/main.tscn") as PackedScene).instantiate()
	for child: String in ["FollowCamera", "Sun", "WorldEnvironment", "Floor", "Heroes", "Hud/Info", "Foes",
			"Foes/bandit", "Foes/scout", "Foes/guard"]:
		check(main.has_node(child), "main.tscn lacks node " + child)
	check(main.get_node("FollowCamera") is FollowCamera, "FollowCamera has the wrong script")
	check(main.get_node("Foes") is FoesView, "Foes has the wrong script")
	main.free()


func test_foes_view_draws_one_multimesh_per_kind() -> void:
	var main: Node = (load("res://view/main.tscn") as PackedScene).instantiate()
	var view: FoesView = main.get_node("Foes") as FoesView
	var data: FightData = FightData.load_default()
	view.setup(data.foes, data.foe_rules.foe_cap)
	var f: Fight = Fight.new(data, 3, PackedInt32Array([0]), false)
	f.spawning = false
	for i: int in 10:
		f.add_foe(i % 3, 100.0 + float(i) * 40.0, 0.0)
	var x_before: float = f.foe_x[0]
	view.draw(f, 1.0)
	var counts: PackedInt32Array = view.drawn_counts()
	check(counts.size() == 3 and counts[0] == 4 and counts[1] == 3 and counts[2] == 3,
		"expected 4/3/3 foes drawn per kind, got %s" % counts)
	var bandit: MultiMeshInstance3D = main.get_node("Foes/bandit") as MultiMeshInstance3D
	check(bandit.multimesh.instance_count == 220, "bandit MultiMesh should hold the 220 cap")
	check(bandit.multimesh.visible_instance_count == 4, "bandit MultiMesh shows %d, expected 4" % bandit.multimesh.visible_instance_count)
	check(bandit.multimesh.mesh is ArrayMesh, "bandit should use the imported foe_bandit.glb mesh")
	# (Not multimesh.get_instance_transform(): the headless dummy renderer keeps no instance data.)
	var pos: Vector3 = view.foe_transform(f, 0, 1.0).origin
	check(absf(pos.x - 100.0) < 0.01 and absf(pos.z) < 0.01, "bandit 0 drawn at %s, expected (100, 0, 0)" % pos)
	check(f.foe_x[0] == x_before, "drawing changed the fight")
	main.free()
