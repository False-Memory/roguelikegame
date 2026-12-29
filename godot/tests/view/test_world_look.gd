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


func test_qi_crystals_and_hinged_chests() -> void:
	var w: WorldView = WorldView.new()
	var f: Fight = Fight.new(9)
	var qi: Drop = Drop.new()
	qi.type = "qi"
	var chest: Drop = Drop.new()
	chest.type = "chest"
	chest.x = 70.0
	f.drops.clear()
	f.drops.append(qi)
	f.drops.append(chest)
	var before: String = _fingerprint(f)
	w.art.begin(w.camera)
	w._draw_drops(f)
	eq(w.crystal.mm.mesh.get_faces().size(), 24, "eight triangular faces on the crystal")
	eq(w.ball.n, 0, "no sphere for qi")
	eq(w.crystal.n, 6, "the qi crystal and its core plus four rising chest sparks")
	eq(w.box.n, 8, "chest, lid, four straps, lip and lining")
	eq(w.art.bill.n, 2, "both pickups glow")
	eq(w.art.sheets[ArtDraw.A].n, 1, "one chest beacon")
	var height: float = w.crystal._buf[7]
	var spin: float = w.crystal._buf[2]
	var pitch: float = w.box._buf[w.box.floats + 6]
	w._clock = 0.5
	w.fx.lite = true
	w.crystal.begin()
	w.box.begin()
	w.art.begin(w.camera)
	w._draw_drops(f)
	ok(w.crystal._buf[7] != height and w.crystal._buf[2] != spin, "qi bobs and spins")
	ok(pitch != 0.0 and w.box._buf[w.box.floats + 6] != pitch, "the tilted lid moves")
	eq(w.crystal.n, 2, "lite retains the crystal but omits sparks")
	eq(w.art.bill.n, 1, "lite keeps the chest halo")
	eq(_fingerprint(f), before, "drawing pickups leaves the fight untouched")
	w.free()


## Every kind of pickup is its own small model of several pieces with a glow (r3fx.js r3xDrops), not a plain ball or box.
func test_every_pickup_has_its_shape() -> void:
	var w: WorldView = WorldView.new()
	var f: Fight = Fight.new(9)
	var least: Dictionary[String, int] = {"qi": 2, "jade": 2, "stone": 2, "shard": 2, "page": 4, "bun": 2, "vortex": 8, "talisman": 3, "chest": 8, "merit": 3}
	for type: String in least:
		var d: Drop = Drop.new()
		d.type = type
		d.x = 50.0
		if type == "shard":
			d.item = {"type": "shard", "n": 1.0, "own": true}
		f.drops.clear()
		f.drops.append(d)
		for b: ViewBatch in w._batches:
			b.begin()
		w.art.begin(w.camera)
		var before: String = _fingerprint(f)
		w._draw_drops(f)
		var pieces: int = w.box.n + w.cyl.n + w.orb.n + w.crystal.n
		ok(pieces >= least[type], "%s is made of %d pieces" % [type, pieces])
		eq(w.ball.n + w.disc.n + w.ring.n, 0, "%s: no plain shape" % type)
		eq(w.art.bill.n, 1, "%s glows" % type)
		eq(_fingerprint(f), before, "%s: the fight is unchanged" % type)
	w.free()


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
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string("res://data/fight/terrain.json"))
	ok(p.ok, "terrain data reads")
	var ter: Dictionary = p.value
	var stages: Array = ViewData.list(ter, "stages")
	var scenery: StageScenery = StageScenery.new(ShaderMaterial.new())
	var types: int = 0
	var shaded: int = 0
	for i: int in stages.size():
		scenery.set_stage(i)
		eq(scenery.kinds.size(), 8, "stage %d: eight types" % (i + 1))
		for key: String in ["solids", "breaks"]:
			for t: Variant in ViewData.list(stages[i] as Dictionary, key):
				var type: String = str((t as Dictionary)["type"])
				types += 1
				var k: StageScenery.Kind = scenery.kinds.get(type, null)
				ok(k != null, "stage %d: %s has a model" % [i + 1, type])
				if k != null:
					shaded += 1 if k.shade != null else 0
					# The boxes and cylinders these replace had some dozens of faces.
					var faces: int = floori(k.batch.mm.mesh.get_faces().size() / 3.0)
					ok(k.batch.mm.mesh.get_surface_count() == 1 and faces >= 90, "%s is a whole model (%d triangles)" % [type, faces])
					var box: AABB = k.batch.mm.mesh.get_aabb()
					ok(box.position.y > -30.0 and box.end.y > 10.0, "%s stands on the ground" % type)
		for type: String in scenery.dress:
			ok(scenery.dress[type].batch.mm.mesh.get_faces().size() > 0, "stage %d: %s has faces" % [i + 1, type])
	eq(types, 48, "every stage's types were checked")
	ok(shaded == types, "all of them throw shadows (%d)" % shaded)
	var kinds: int = scenery.get_child_count()
	scenery.set_stage(0)
	ok(scenery.mats.size() < 20 and kinds > 0, "a stage's materials go with it (%d)" % scenery.mats.size())
	scenery.free()


## The plants, stones and boards stand where the browser game puts them: scenery_tiles.json holds the sums of 64 tiles'
## places, turns, sizes and tints for every stage (tools/world_models.cjs).
func test_the_scenery_stands_where_the_browser_game_puts_it() -> void:
	var all: Array = JSON.parse_string(FileAccess.get_file_as_string("res://tests/view/scenery_tiles.json"))
	eq(all.size(), 6, "six stages")
	var laid: int = 0
	var off: PackedStringArray = PackedStringArray()
	for st: int in all.size():
		for row: Array in all[st]:
			var ti: int = int(ViewData.to_num(row[0], 0.0))
			var tj: int = int(ViewData.to_num(row[1], 0.0))
			var tile: StageDress = StageDress.new(st, ti, tj)
			if tile.things.size() != row.size() - 2:
				off.append("stage %d tile %d %d: %s" % [st + 1, ti, tj, ",".join(tile.things.keys() as Array[String])])
				continue
			for i: int in range(2, row.size()):
				var want: Array = row[i]
				var got: PackedFloat32Array = tile.things.get(str(want[0]), PackedFloat32Array())
				var n: int = floori(float(got.size()) / StageDress.NUMS)
				laid += n
				var same: bool = n == int(ViewData.to_num(want[1], -1.0))
				for k: int in StageDress.NUMS:
					var sum: float = 0.0
					for j: int in n:
						sum += got[j * StageDress.NUMS + k]
					same = same and absf(sum - ViewData.to_num(want[k + 2], INF)) < 0.2
				if not same:
					off.append("stage %d tile %d %d: %s" % [st + 1, ti, tj, want[0]])
	ok(off.is_empty(), "every tile as in the browser game (%d not: %s)" % [off.size(), "; ".join(off.slice(0, 6))])
	ok(laid > 5000, "%d things compared" % laid)


func test_a_missing_model_is_drawn_plain() -> void:
	# Without its data files the world still draws: the plain ground colour, the plain shapes, no plants.
	ViewData.put(StageLook.PATH, {})
	ViewData.put(StageScenery.PATH, {})
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	for i: int in 20:
		m.frame(16667)
	ok(m.world.look.ground == null, "no painting without the data")
	ok(m.world.shown_solids > 0, "the solids are still drawn (%d)" % m.world.shown_solids)
	var plain: int = m.world.scenery.plain[":cyl"].batch.n + m.world.scenery.plain[":box"].batch.n
	eq(plain, m.world.shown_solids + m.world.shown_breaks, "every solid and breakable is a plain shape")
	eq(m.world.scenery.shown_dress, 0, "nothing stands between them")
	ok(not m.world.air.motes.visible, "and nothing drifts in the air")
	m.world._warm_clear()
	ok(not m.world.air.back.visible, "no mountains, not even after the warm-up")
	m.free()
	ViewData.forget(StageLook.PATH)
	ViewData.forget(StageScenery.PATH)


func test_props_are_drawn_by_type() -> void:
	# The six stages, and two of the endless ones after them, which look like the second and the sixth.
	for stage: int in [0, 1, 2, 3, 4, 5, 7, 11]:
		var m: GameMain = _main()
		m.start_fight(0, stage, 0, 11 + stage)
		for i: int in 10:
			m.frame(16667)
		var sc: StageScenery = m.world.scenery
		var drawn: int = 0
		for type: String in sc.kinds:
			drawn += sc.kinds[type].batch.n
			eq(sc.kinds[type].shade.n, sc.kinds[type].batch.n, "%s: a shadow for each" % type)
		ok(m.world.shown_solids > 0, "stage %d: solids drawn (%d)" % [stage + 1, m.world.shown_solids])
		eq(drawn, m.world.shown_solids + m.world.shown_breaks, "stage %d: one model per solid and breakable" % (stage + 1))
		eq(sc.plain[":cyl"].batch.n + sc.plain[":box"].batch.n, 0, "stage %d: none drawn plain" % (stage + 1))
		ok(sc.shown_dress > 50, "stage %d: plants and stones between them (%d)" % [stage + 1, sc.shown_dress])
		ok(m.world.air.motes.visible and m.world.air.back.visible, "stage %d: mountains, and something in the air" % (stage + 1))
		for mat: ShaderMaterial in sc.mats:
			ok(m.world.look_mats.has(mat) and mat.get_shader_parameter("l_fog") != null, "stage %d: lit by the stage" % (stage + 1))
		m.free()


## A broken breakable throws its pieces, dust and a flash; a lamp nearby lights the ground; none of it is in the fight.
func test_breaking_and_lamps() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 1, 0, 23)
	for i: int in 10:
		m.frame(16667)
	var f: Fight = m.fight
	var h: FightHero = f.heroes[0]
	ok(not f.terrain.breaks.is_empty(), "something to break")
	if f.terrain.breaks.is_empty():
		m.free()
		return
	var b: Terrain.Breakable = f.terrain.breaks[0]
	for s: Terrain.Solid in f.terrain.solids:
		if s.type == "brazier" and not s.shattered:
			h.x = s.x + s.r + 60.0
			h.y = s.y
			break
	m.world._cam_ready = false
	var before: String = _fingerprint(f)
	m.world.update(f, 0.016)
	var sc: StageScenery = m.world.scenery
	ok(sc.lamps[0].w > 0.2, "a brazier nearby lights the ground (%s)" % sc.lamps[0])
	eq(sc._bits.n, 0, "no pieces yet")
	m.world.note_events(f, [{"type": "ter_break", "hero": null, "foe": null, "amount": float(b.id), "source": b.effect}])
	m.world.update(f, 0.016)
	ok(sc._bits.n >= 14, "it breaks into pieces (%d)" % sc._bits.n)
	var smoke: int = m.world.art.smoke.n
	ok(smoke >= 6, "and dust (%d)" % smoke)
	eq(_fingerprint(f), before, "the fight is unchanged by it")
	for i: int in 120:
		m.world.update(f, 0.016)
	eq(sc._bits.n, 0, "the pieces are gone after two seconds")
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
	ok(m.world.shown_models > 0, "the foes were drawn as their models (%d)" % m.world.shown_models)
	m.free()


## The hero's model in the fight: a copy of the lobby's, drawn with the fight's shader, playing the clip of what the
## hero does (r3hero-clips.js r3ClipModes), and the fight is unchanged by it.
func test_the_hero_model_plays_what_the_hero_does() -> void:
	var hm: HeroModels = HeroModels.new()
	var src: HeroModels.Model = HeroModels.read_file(hm.folders, LobbyScene.hero_model(2), "Idle")
	ok(src != null, "Shen Wu's model reads")
	if src == null:
		hm.free()
		return
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(2, 0, 0, 5)
	var w: WorldView = m.world
	ok(w.figure.set_model(src), "the model is taken")
	ok(w.figure.has_model(), "and shown")
	for n: Node in w.figure.model.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		for s: int in mi.mesh.get_surface_count():
			var mat: ShaderMaterial = mi.get_surface_override_material(s) as ShaderMaterial
			ok(mat != null and mat.shader == HeroFigure.shader(), "each surface is drawn with the warmed shader")
	var f: Fight = m.fight
	var h: FightHero = f.heroes[0]
	var before: String = _fingerprint(f)
	w.update(f, 0.016)
	ok(not w.hero_node.visible, "the capsule is hidden")
	eq(w.figure.active, "Idle", "standing: Idle")
	var fp: HeroFigure = HeroFigure.new()
	fp.reset(Color.WHITE, w.look)
	ok(fp.set_model(src), "a second copy")
	var fake: FightHero = FightHero.new()
	fake.hp = 100.0
	fake.moving = true
	fake.dx = 1.0
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	eq(fp.active, "Steady Run", "moving: Steady Run")
	ok(absf(wrapf(fp.yaw - PI * 0.5, -PI, PI)) < 0.01, "turned to its way (+x is a quarter turn)")
	fake.dash = 0.2
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	eq(fp.active, "Dash", "dashing: Dash")
	fake.dash = 0.0
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.4)
	eq(fp.active, "Running Attack", "the weapon fires while running: a running strike")
	fake.moving = false
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	eq(fp.active, "Running Attack", "the strike plays out before the pose returns")
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.4)
	eq(fp.active, "Attacking", "standing, the first standing strike")
	for i: int in 40:
		fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.4)
	eq(fp.active, "Attacking 2", "the next standing strike is the second clip")
	fake.hp = 50.0
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	eq(fp.active, "Knocked Back", "hurt: Knocked Back")
	for i: int in 40:
		fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	eq(fp.active, "Idle", "and back to Idle after it")
	fake.dash = 0.2
	fake.moving = true
	for i: int in 6:
		fp.pose(f, fake, 0.05, 0.05, 0.0, 0.0)
	var shown: int = 0
	for g: Node3D in fp.ghosts:
		if g.visible:
			shown += 1
	ok(shown >= 2, "a dash leaves afterimages (%d)" % shown)
	fake.ward = true
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	ok(fp.ward.visible, "a ward shows its bubble")
	fake.ward = false
	fp.pose(f, fake, 0.016, 0.016, 0.0, 0.0)
	ok(fp.ward.visible and fp.pop > 0.0, "and pops when it breaks")
	fp.free()
	eq(_fingerprint(f), before, "drawing the model changes nothing in the fight")
	ok(h.alive(), "the hero stands")
	m.free()
	src.root.free()
	hm.free()


func test_a_model_without_the_fight_clips_is_refused() -> void:
	var src: HeroModels.Model = HeroModels.Model.new()
	src.root = Node3D.new()
	var p: AnimationPlayer = AnimationPlayer.new()
	src.root.add_child(p)
	src.player = p
	ok(not HeroFigure.usable(src), "no clips: not usable")
	var fp: HeroFigure = HeroFigure.new()
	ok(not fp.set_model(src), "and not taken")
	ok(not fp.has_model(), "the capsule stays")
	fp.free()
	src.root.free()


func test_the_capsule_stands_in_without_a_model() -> void:
	var m: GameMain = _main()
	m.world.models = null
	m.start_fight(0, 0, 0, 3)
	m.world.update(m.fight, 0.016)
	ok(not m.world.figure.has_model(), "no loader: no model")
	ok(m.world.hero_node.visible, "the capsule is drawn")
	m.free()


## Every ordinary kind of foe the fight has is drawn as its baked model: both files of each kind read, and the
## shaders' numbers are those of the file.
func test_every_foe_kind_has_its_model() -> void:
	var node: Node3D = Node3D.new()
	var crowd: FoeCrowd = FoeCrowd.new(node)
	var fd: FightData = FightData.shared()
	for kn: Variant in fd.kinds:
		var kname: String = str(kn)
		if kname == "rival" or kname == "master":
			continue
		var k: FoeCrowd.Kind = crowd.kinds.get(kname, null)
		ok(k != null and k.ok(), "%s has its model" % kname)
		if k == null or not k.ok():
			continue
		for i: int in 3:
			var mesh: Mesh = k.batches[i].mm.mesh
			ok(mesh.get_surface_count() == 1 and mesh.get_faces().size() > 0, "%s: model %d has faces" % [kname, i])
		var lay: Vector4 = k.mats[0].get_shader_parameter("pose_layout")
		ok(lay.x > 100.0 and lay.y >= 16.0 and lay.z < lay.y + 1.0 and lay.w == 1024.0,
				"%s: the pose picture's layout (%s)" % [kname, lay])
		ok(k.mats[0].next_pass != null, "%s: drawn with its outline" % kname)
	ok(crowd.fallback != null and crowd.fallback.name == "bandit", "an unknown kind is drawn as a bandit")
	node.free()


## A kind whose model cannot be read is drawn as the plain cylinder; the others keep their models.
func test_a_foe_without_its_model_is_drawn_plain() -> void:
	var d: Dictionary = ViewData.read(FoeCrowd.PATH).duplicate(true)
	var ks: Dictionary = d["kinds"]
	(ks["bandit"] as Dictionary)["file"] = "no-such-foe"
	d["fallback_kind"] = "no-such-kind"
	ViewData.put(FoeCrowd.PATH, d)
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 7)
	for i: int in 12:
		m.fight.spawn("bandit" if i % 2 == 0 else "scout", false, NAN, true)
	for i: int in 3:
		m.frame(16667)
	ok(not (m.world.crowd.kinds["bandit"] as FoeCrowd.Kind).ok(), "the bandit has no model")
	ok(m.world.shown_plain >= 6, "the bandits are drawn plain (%d)" % m.world.shown_plain)
	ok(m.world.shown_models >= 6, "the scouts keep their models (%d)" % m.world.shown_models)
	m.free()
	ViewData.forget(FoeCrowd.PATH)


## The crowd's own state: a struck foe flashes, a stunned one sways under its stars, an elite glows, a fallen one
## topples and leaves a splash, and none of it is written to the fight.
func test_the_crowd_shows_what_happens_to_the_foes() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 9)
	var f: Fight = m.fight
	var a: Foe = f.spawn("guard", false, NAN, true)
	var b: Foe = f.spawn("guard", true, NAN, true)
	for i: int in 50:
		m.frame(16667)
	ok(m.world.crowd.glow.n >= 1, "the elite glows")
	var elite_b: ViewBatch = (m.world.crowd.kinds["guard"] as FoeCrowd.Kind).batches[FoeCrowd.ELITE]
	eq(elite_b.n, 1, "the elite is drawn with its own colours")
	b.statuses.afflict("stun", 5.0)
	var balls: int = m.world.ball.n
	m.world.update(f, 0.016)
	ok(m.world.ball.n >= balls + 3, "a stunned foe has its stars")
	f.deal(a, 1.0e12)
	ok(a.dead, "the guard falls")
	var before: String = _fingerprint(f)
	m.world.update(f, 0.016)
	m.world.update(f, 0.016)
	ok(m.world.crowd.fallen >= 1, "the fallen guard is drawn toppling")
	eq(_fingerprint(f), before, "and the fight is unchanged by it")
	m.free()


func _entrance_frame(w: WorldView, f: Fight, e: Foe, t: float, hit: float = INF) -> ViewBatch:
	var h: FightHero = f.heroes[0]
	w.soft.begin()
	w.crowd.begin(f, t, 0.04, h.x, h.y, h.x, h.y, 1280.0, 720.0, w.soft, w.ball, WorldView.PITCH)
	w.crowd.add(e, hit, false, false)
	w.crowd.finish()
	return w.crowd.kind_of(e).batches[FoeCrowd.HI]


func test_foes_rise_in_place_before_their_first_stride() -> void:
	var w: WorldView = WorldView.new()
	var f: Fight = Fight.new(1)
	var h: FightHero = f.heroes[0]
	var start: float = h.x + 320.0
	var e: Foe = f.spawn("guard", false, NAN, false, start, h.y)
	var b: ViewBatch = _entrance_frame(w, f, e, 0.0)
	eq(b.n, 1, "the guard enters")
	eq(w.soft.n, 0, "no shadow before the rise")
	var foot: float = b._buf[7]
	var stride: float = b._buf[16]
	e.x -= 5.0
	var before: String = _fingerprint(f)
	_entrance_frame(w, f, e, 0.08)
	eq(_fingerprint(f), before, "the entrance leaves the simulation alone")
	eq(b._buf[3], start, "the model stays at its entrance while emerging")
	ok(b._buf[7] > foot and b._buf[7] < -1.0, "the feet are rising")
	eq(b._buf[16], stride, "no stride while rising")
	eq(b._buf[17], 0.0, "rest pose while rising")
	eq(w.soft._buf[3], start, "the shadow stays under the model")
	var opacity: float = w.soft._buf[15]
	e.x -= 5.0
	_entrance_frame(w, f, e, 0.16)
	ok(opacity > 0.0 and opacity < w.soft._buf[15], "the shadow fades in")
	ok(absf(b._buf[7]) < 1.0, "the feet are planted by 160 ms")
	e.x -= 5.0
	_entrance_frame(w, f, e, 0.24)
	ok(b._buf[3] < start and b._buf[3] > e.x and b._buf[17] > 0.0, "the first stride closes the gap")
	_entrance_frame(w, f, e, 0.32)
	eq(b._buf[3], e.x, "the model has caught up")
	w.crowd.reset()
	e.x = h.x + e.r
	_entrance_frame(w, f, e, 0.0)
	ok(absf(b._buf[7]) < 1.0, "a foe in touch range is immediately visible")
	e.x = start
	_entrance_frame(w, f, e, 0.04)
	ok(absf(b._buf[7]) < 1.0, "it stays visible when the danger passes")
	w.crowd.reset()
	_entrance_frame(w, f, e, 0.0, 0.0)
	ok(absf(b._buf[7]) < 1.0, "a struck foe is immediately visible")
	var bow: Foe = f.spawn("archer", false, NAN, false, start, h.y)
	bow.cd = 0.15
	var archer: ViewBatch = _entrance_frame(w, f, bow, 0.0)
	ok(absf(archer._buf[7]) < 1.0 and archer._buf[18] > 0.0, "a drawing archer is visible")
	w.free()
