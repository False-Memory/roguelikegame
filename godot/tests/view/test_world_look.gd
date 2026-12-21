extends PortTest
## The fight's 3D look (WorldView and its data under data/view/): every stage and terrain type has its look, a
## missing model falls back to a plain shape, and drawing the fight never changes it.


func _main() -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = {}
	m.setup()
	m.scripted = true
	return m


## What the fight holds that a careless view could change: positions, health, counts, the random stream.
static func _fingerprint(f: Fight) -> String:
	var h: FightHero = f.heroes[0]
	var parts: PackedStringArray = PackedStringArray()
	parts.append("%d|%d|%d|%.9f|%.9f|%.9f|%.9f|%.9f" % [f.steps, f.rng.state, f.rng.draws, h.x, h.y, h.hp, h.dx, h.dy])
	for e: Foe in f.foes:
		parts.append("%d:%.9f,%.9f,%.9f,%s,%s,%.9f,%.9f" % [e.id, e.x, e.y, e.hp, e.dead, e.gone, e.wind, e.charge])
	for a: Attack in f.attacks:
		parts.append("a%.9f,%.9f,%s" % [a.x, a.y, a.ended])
	for a: Attack in f.hero_shots:
		parts.append("s%.9f,%.9f,%s" % [a.x, a.y, a.ended])
	for d: Drop in f.drops:
		parts.append("d%.9f,%.9f" % [d.x, d.y])
	for b: Terrain.Breakable in f.terrain.breaks:
		parts.append("b%d,%s,%.9f" % [b.hit_step, b.dead, b.hp])
	for s: Terrain.Solid in f.terrain.solids:
		parts.append("t%s" % s.shattered)
	return "/".join(parts)


func test_every_stage_has_its_ground_and_light() -> void:
	var d: Dictionary = ViewData.read(StageLook.PATH)
	var n: int = ViewData.list(d, "stages").size()
	eq(n, 6, "six stages have a look")
	var skies: Dictionary = {}
	for i: int in n:
		var s: StageLook = StageLook.of(i)
		ok(s.ground != null, "stage %d: its ground painting loads" % (i + 1))
		ok(s.fog_far > s.fog_near, "stage %d: the fog ends after it starts" % (i + 1))
		ok(s.sun_from.y > 0.0, "stage %d: the sun is above the ground" % (i + 1))
		skies[s.sky.to_html()] = true
		eq(s.glyph.length(), 1, "stage %d: its medallion has a glyph" % (i + 1))
		eq(GameFont.missing(s.glyph), "", "stage %d: the font has the medallion's glyph" % (i + 1))
	eq(skies.size(), n, "each stage has its own sky")
	# A stage past the list (a later stage without data) uses the last one's look rather than failing.
	ok(StageLook.of(99).ground != null, "a stage past the list is drawn with the last look")


func test_the_medallion_glyph_is_lit_like_the_ground() -> void:
	# The label's colour comes from the shaders' tone mapping done on the CPU: black stays black, and white light
	# on white comes out near white (three.js's ACES at exposure 1.05 maps 1.0 to about 0.8 linear).
	var black: Vector3 = LookShader.finish(Vector3.ZERO, 1.05)
	ok(black.x < 0.01 and black.y < 0.01 and black.z < 0.01, "no light is black")
	var white: Vector3 = LookShader.finish(Vector3.ONE, 1.05)
	ok(white.x > 0.85 and white.x <= 1.0 and absf(white.x - white.z) < 0.02, "white light is near white and grey")
	var e: EmblemView = EmblemView.new()
	e.set_look(StageLook.of(0))
	eq(e.text.text, StageLook.of(0).glyph, "the medallion shows the stage's glyph")
	ok(e.text.modulate.a > 0.8, "and shows it")
	e.free()


func test_every_terrain_type_has_a_model() -> void:
	var props: PropModels = PropModels.new()
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string("res://data/fight/terrain.json"))
	ok(p.ok, "terrain data reads")
	var ter: Dictionary = p.value
	var types: int = 0
	for st: Variant in ViewData.list(ter, "stages"):
		var sd: Dictionary = st
		for key: String in ["solids", "breaks"]:
			for t: Variant in ViewData.list(sd, key):
				var td: Dictionary = t
				types += 1
				ok(props.meshes.has(str(td["type"])), "terrain type %s has a model" % str(td["type"]))
	ok(types >= 48, "every stage's types were checked (%d)" % types)
	for type: String in props.meshes:
		var m: Mesh = props.meshes[type]
		ok(m.get_surface_count() == 1 and m.get_faces().size() > 0, "model %s has faces" % type)


func test_a_missing_model_is_drawn_plain() -> void:
	var props: PropModels = PropModels.new()
	var plain_cyl: Mesh = props.meshes[":cyl"]
	var plain_box: Mesh = props.meshes[":box"]
	ok(props.mesh_for("no-such-prop", false) == plain_cyl, "an unknown round type is a cylinder")
	ok(props.mesh_for("no-such-prop", true) == plain_box, "an unknown box type is a box")
	eq(PropModels.build([["star", "#ffffff", 0, 0, 0, 1, 1, 1]]), null, "an unknown shape gives no mesh")
	eq(PropModels.build([["box", "#ffffff"]]), null, "a part too short gives no mesh")
	# Without its data file the world still draws: the plain ground colour, the plain shapes.
	ViewData.put(StageLook.PATH, {})
	ViewData.put(PropModels.PATH, {})
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	for i: int in 20:
		m.frame(16667)
	ok(m.world.look.ground == null, "no painting without the data")
	ok(m.world.shown_solids > 0, "the solids are still drawn (%d)" % m.world.shown_solids)
	var plain: int = (m.world.prop_batches[":cyl"] as ViewBatch).n + (m.world.prop_batches[":box"] as ViewBatch).n
	eq(plain, m.world.shown_solids + m.world.shown_breaks, "every solid and breakable is a plain shape")
	m.free()
	ViewData.forget(StageLook.PATH)
	ViewData.forget(PropModels.PATH)


func test_props_are_drawn_by_type() -> void:
	for stage: int in 6:
		var m: GameMain = _main()
		m.start_fight(0, stage, 0, 11 + stage)
		for i: int in 10:
			m.frame(16667)
		var drawn: int = 0
		for type: String in m.world.prop_batches:
			drawn += (m.world.prop_batches[type] as ViewBatch).n
		ok(m.world.shown_solids > 0, "stage %d: solids drawn (%d)" % [stage + 1, m.world.shown_solids])
		eq(drawn, m.world.shown_solids + m.world.shown_breaks, "stage %d: one model per solid and breakable" % (stage + 1))
		eq((m.world.prop_batches[":cyl"] as ViewBatch).n + (m.world.prop_batches[":box"] as ViewBatch).n, 0,
				"stage %d: none drawn plain" % (stage + 1))
		m.free()


## The view reads the fight and never writes it: drawing a frame many times, with the fight's events noted, leaves
## every value the fight holds as it was.
func test_drawing_never_changes_the_fight() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 2, 0, 23)
	for i: int in 40:
		m.fight.spawn("bandit" if i % 2 == 0 else "archer")
	for i: int in 240:
		m.frame(16667)
		if m.state == GameMain.State.CHOOSING:
			m.hud.visible = false
			break
	var f: Fight = m.fight
	var before: String = _fingerprint(f)
	for i: int in 30:
		m.world.note_events(f, f.events)
		m.world.update(f, 0.016)
	eq(_fingerprint(f), before, "the fight is unchanged by 30 drawn frames")
	m.free()
