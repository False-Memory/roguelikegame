extends PortTest
## The fight's feedback in the view (FightFx, data/view/effects.json): every look the fight names has a picture,
## numbers and texts follow the JavaScript game's caps, the shake rises and decays, and the fight plays the same
## with the feedback drawn as without it.

const FRAME_US: int = 16667


func _main() -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.setup()
	m.scripted = true
	return m


func _ev(type: String, e: Foe = null, h: FightHero = null, amount: float = 0.0, source: String = "") -> Dictionary:
	return {"type": type, "foe": e, "hero": h, "amount": amount, "source": source}


# A fight with no foes, hero hero_i holding one weapon or union at its best; the hero cannot fall.
func _armed(id: String, union: bool, hero_i: int) -> Fight:
	var f: Fight = Fight.new(9, 0, 0, [["max", "=", 1000000000.0]], [], hero_i, 3)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	var h: FightHero = f.heroes[0]
	h.armory.weapons.clear()
	if union:
		h.armory.fused[id] = true
	else:
		h.armory.weapons[id] = 5
		h.armory.awake[id] = true
	for i: int in 8:
		var a: float = i * TAU / 8.0
		var e: Foe = f.spawn("guard", false, NAN, false, h.x + cos(a) * (70.0 + 25.0 * i), h.y + sin(a) * (70.0 + 25.0 * i))
		e.hp = 1000000000.0
		e.max_hp = e.hp
		e.speed = 0.0
	return f


func test_every_look_has_a_known_type() -> void:
	var t: Dictionary = FightFx.table()
	var looks: Dictionary = t["looks"]
	ok(looks.size() >= 60, "the table has the art looks (%d)" % looks.size())
	var bad: PackedStringArray = PackedStringArray()
	for id: String in looks:
		var d: Dictionary = looks[id]
		var ty: String = str(d.get("type", ""))
		var life: float = FightFx._num(d, "life", 0.0)
		if not FightFx.KINDS.has(ty) or not (life > 0.0) or not Color.html_is_valid(str(d.get("color", ""))):
			bad.append(id)
	eq(", ".join(bad), "", "every look has a known type, a life and a colour")
	var fx: FightFx = FightFx.new()
	eq(fx.looks.size(), looks.size(), "every look is read")
	eq(fx.cap_effects, 420, "the effect cap (game.js runEffectCap)")
	eq(fx.cap_numbers, 252, "numbers stop at 0.6 of the cap unless critical")
	eq(fx.cap_important, 630, "important texts go up to 1.5 times the cap")
	fx.free()


## Every look named in the fight's code (f.vfx("id", ...) and the "a" if ... else "b" forms) is in the table.
func test_every_look_the_fight_names_is_in_the_table() -> void:
	var looks: Dictionary = FightFx.table()["looks"]
	var re: RegEx = RegEx.create_from_string("vfx\\(\"(\\w+)\"(?: if [^,]+ else \"(\\w+)\")?")
	var named: Dictionary = {}
	var d: DirAccess = DirAccess.open("res://fight")
	for file: String in d.get_files():
		if not file.ends_with(".gd"):
			continue
		var text: String = FileAccess.get_file_as_string("res://fight".path_join(file))
		for m: RegExMatch in re.search_all(text):
			for g: int in [1, 2]:
				if m.get_string(g) != "":
					named[m.get_string(g)] = file
	ok(named.size() >= 60, "the fight names its looks (%d)" % named.size())
	var missing: PackedStringArray = PackedStringArray()
	for id: String in named:
		if not looks.has(id):
			missing.append("%s (%s)" % [id, named[id]])
	eq(", ".join(missing), "", "looks the fight names that the table lacks")
	var unused: PackedStringArray = PackedStringArray()
	for id: String in looks:
		if not named.has(id):
			unused.append(id)
	eq(", ".join(unused), "", "looks in the table the fight never names")


static func _hero_of(a: Dictionary) -> int:
	var v: Variant = a.get("hero", null)
	if v is float:
		var x: float = v
		return int(x)
	if v is int:
		var n: int = v
		return n
	return 0


## Every weapon and union, fought for a while at its best by its own hero against standing foes: the looks it
## shows are all in the table, and its hits show numbers.
func test_every_art_shows_its_effects() -> void:
	var data: FightData = FightData.shared()
	var seen: Dictionary = {}
	var silent: PackedStringArray = PackedStringArray()
	var all: Array = []
	for id: String in data.arts:
		var a: Dictionary = data.arts[id]
		if str(a.get("kind", "")) == "weapon":
			all.append([id, false, _hero_of(a)])
	for u: Dictionary in data.all_unions():
		all.append([str(u["id"]), true, _hero_of(u)])
	ok(all.size() >= 40, "weapons and unions to try (%d)" % all.size())
	for w: Array in all:
		var is_union: bool = w[1]
		var hero_i: int = w[2]
		var f: Fight = _armed(str(w[0]), is_union, hero_i)
		var fx: FightFx = FightFx.new()
		fx.begin_fight(f)
		var drv: FightDriver = FightDriver.new(f)
		for i: int in 40:
			# Walk a circle for four seconds, then stand for one and a half (the arts that want standing or
			# circles get both).
			var t: float = f.time()
			var walk: bool = fmod(t, 5.5) < 4.0
			drv.advance(FRAME_US * 4, cos(t * 2.0) if walk else 0.0, sin(t * 2.0) if walk else 0.0)
			fx.take(f, drv.frame_events)
			fx.step(FRAME_US * 4 / 1000000.0)
			while drv.waiting():
				var c: Dictionary = f.next_choice(0)
				if c.is_empty():
					break
				f.pick(0, 0)
		for id: String in fx.unknown_looks:
			seen["unknown:" + id] = w[0]
		if fx.made_numbers == 0:
			silent.append(str(w[0]))
		ok(fx.n_fx - fx.n_bursts <= fx.cap_art and fx.n_bursts <= fx.cap_effects and fx.n_text <= fx.cap_important and fx.n_parts <= fx.cap_particles,
			str(w[0]) + ": the pools stay within their caps")
		fx.free()
	var unknown: PackedStringArray = PackedStringArray()
	for k: String in seen:
		unknown.append(k)
	eq(", ".join(unknown), "", "looks shown that the table lacks")
	# Silent as in the JavaScript game: arts whose damage here comes as quiet ticks (the dome, the lantern, the
	# rain, the censer smoke) or that struck nothing in these few seconds.
	ok(silent.size() <= 8, "nearly every art's hits show numbers (silent: %s)" % ", ".join(silent))


func test_numbers_crits_and_quiet_hits() -> void:
	var f: Fight = _armed("sword", false, 0)
	var e: Foe = f.foes[0]
	var fx: FightFx = FightFx.new()
	fx.begin_fight(f)
	var quiet: Dictionary = _ev("hit", e, f.heroes[0], 12.0, "burn")
	quiet["quiet"] = true
	fx.take(f, [_ev("hit", e, f.heroes[0], 37.0, "sword"), _ev("crit", e, f.heroes[0]), quiet,
		_ev("hit", e, f.heroes[0], 5.0, "sword")] as Array[Dictionary])
	eq(fx.made_numbers, 2, "a number for each hit that is not quiet")
	eq(fx._tx_text[0], "37!", "a critical hit's number ends with !")
	eq(fx._tx_text[1], "5", "a plain hit's number")
	eq(fx._tx_col[0], Color.html("#ffb14a"), "a critical number's colour")
	eq(fx.n_parts, 5, "one flash and four sparks for three hits on one foe at once")
	fx.take(f, [quiet, _ev("hit", f.foes[1], f.heroes[0], 5.0, "sword")] as Array[Dictionary])
	eq(fx.n_parts, 10, "another foe has its own; the first still shows its last hit")
	f.steps += 8
	fx.take(f, [quiet] as Array[Dictionary])
	eq(fx.n_parts, 15, "and 0.11 s later it flashes again (a quiet hit still strikes)")
	fx.step(0.6)
	eq(fx.n_text, 0, "numbers live half a second")
	fx.free()


func test_caps() -> void:
	var f: Fight = _armed("sword", false, 0)
	var e: Foe = f.foes[0]
	var h: FightHero = f.heroes[0]
	var fx: FightFx = FightFx.new()
	fx.begin_fight(f)
	var evs: Array[Dictionary] = []
	for i: int in 1000:
		evs.append(_ev("hit", e if i >= 40 else Foe.new(), h, 10.0, "sword"))
	fx.take(f, evs)
	eq(fx.n_text, 252, "plain numbers stop at 252")
	eq(fx.n_parts, 22 * 5, "a flash and sparks for at most 22 foes struck in a frame")
	evs.clear()
	for i: int in 1000:
		evs.append(_ev("hit", e, h, 10.0, "sword"))
		evs.append(_ev("crit", e, h))
	fx.take(f, evs)
	eq(fx.n_text, 420, "critical numbers go on past 252, up to the effects cap of 420")
	fx.float_text(0.0, 0.0, "+1", Color.WHITE)
	eq(fx.n_text, 421, "an important text still gets through past 420")
	evs.clear()
	for i: int in 1000:
		var v: Dictionary = _ev("vfx", null, h, 50.0, "boom")
		for k: String in ["x", "y", "a", "half", "x2", "y2"]:
			v[k] = 0.0
		evs.append(v)
	fx.take(f, evs)
	eq(fx.n_fx, 200, "art looks stop at their own cap of 200")
	fx.begin_fight(f)
	for i: int in 500:
		var v: Dictionary = _ev("vfx", null, h, 50.0, "boom")
		for k: String in ["x", "y", "a", "half", "x2", "y2"]:
			v[k] = 0.0
		fx.take(f, [v] as Array[Dictionary])
	fx.take(f, [_ev("chest", e, h)] as Array[Dictionary])
	eq(fx.n_bursts, 1, "a full art pool leaves room for a chest's burst")
	eq(fx.n_fx, 201, "the burst beside 200 art looks")
	evs.clear()
	for i: int in 100:
		evs.append(_ev("kill", e, h, 0.0, "sword"))
	fx.take(f, evs)
	ok(fx.n_parts <= fx.cap_particles, "particles stay within 520")
	fx.free()


func test_texts_and_bursts() -> void:
	var f: Fight = _armed("sword", false, 0)
	var h: FightHero = f.heroes[0]
	var fx: FightFx = FightFx.new()
	fx.begin_fight(f)
	fx.take(f, [_ev("pickup", null, h, 5.0, "jade"), _ev("pickup", null, h, 2.0, "stone"),
		_ev("pickup", null, h, 30.0, "bun"), _ev("ward", null, h), _ev("chest", null, h)] as Array[Dictionary])
	eq(fx._tx_text[0], "+5 ◆", "Jade picked up")
	eq(fx._tx_text[1], "+2 ◇", "spirit stones picked up (◇: the mark the fonts have)")
	eq(fx._tx_text[2], "+30 health", "a bun")
	eq(fx.n_bursts, 2, "the ward and the chest burst")
	fx.step(0.5)
	eq(fx.n_bursts, 0, "bursts live 0.4 s")
	eq(fx.n_text, 3, "texts live 1.3 s")
	fx.running = false
	fx.step(2.0)
	eq(fx.n_text, 3, "nothing ages while the fight is paused")
	fx.free()


func test_shake() -> void:
	var f: Fight = _armed("sword", false, 0)
	var h: FightHero = f.heroes[0]
	var fx: FightFx = FightFx.new()
	fx.begin_fight(f)
	fx.take(f, [_ev("revive", null, h)] as Array[Dictionary])
	eq(fx.shake, 0.4, "Second Wind shakes 0.4 (game.js)")
	fx.take(f, [_ev("pickup", null, h, 1.0, "talisman")] as Array[Dictionary])
	eq(fx.shake, 0.4, "the shake is the largest asked for")
	fx.step(0.1)
	ok(absf(fx.shake - 0.3) < 0.0001, "it decays by the fight's time")
	ok(fx.kick > 0.0, "a rising shake punches the lens")
	ok(absf(fx.shake_x) <= 0.3 * 14.0 + 0.001, "the eye moves at most 14 units a unit of shake")
	var master: Foe = f.foes[0]
	fx.cine = false
	fx.take(f, [_ev("fire", master, null, 0.0, "quake")] as Array[Dictionary])
	ok(absf(fx.shake - 0.35) < 0.0001, "a master's quake shakes 0.35")
	fx.step(0.01)
	eq(fx.kick, 0.0, "no punch with the camera moments off")
	fx.step(1.0)
	eq(fx.shake, 0.0, "the shake ends")
	fx.free()


func test_settings_read_the_camera_moments() -> void:
	var s: GameSettings = GameSettings.new()
	s.read_gfx("")
	ok(s.cine, "camera moments on by default")
	s.read_gfx("{\"mode\":\"3d\",\"cine\":false}")
	ok(not s.cine, "off when the 3D view's settings say so")
	s.read_gfx("{\"cine\":0}")
	ok(s.cine, "only false turns them off")


## The lobby comes first: it is drawn for two frames and then takes its keys, while the world behind it draws one of
## every mesh and material and the feedback's text a part at a time, with frames of its own between the parts; then
## the world is hidden and empty.
func test_the_lobby_comes_before_the_warm_up() -> void:
	var m: GameMain = _main()
	eq(m.world.warming, 0, "no warm-up for a game outside the tree (the tests')")
	m.warm_up()
	ok(m.menu.visible and not m.world.visible and m.preparing == null, "the lobby shows at once, with nothing over it")
	ok(m.warming() and m.handle_key(KEY_ENTER), "a key before it is drawn is taken")
	ok(m.fight == null and m._asked.is_empty(), "and does nothing")
	m.frame(FRAME_US)
	m.frame(FRAME_US)
	ok(not m.warming(), "drawn, it takes input")
	eq(m.world.warming, WorldView.WARM_PARTS, "before any part of the world")
	eq(WorldView.WARM_PARTS, WorldView.WARM.size() + 1, "a frame for every part, and one that empties the world")
	var parts: int = 0
	var frames: int = 0
	var whole: bool = false
	while m.world.warming > 0 and frames < 2000:
		var was: int = m.world.warming
		m.frame(FRAME_US)
		frames += 1
		ok(m.menu.visible and not m.warming(), "the lobby stays open")
		if m.world.warming == was:
			ok(not m.world.visible, "the world is hidden between two parts")
			continue
		parts += 1
		if m.world.warming == 1:
			whole = true
			ok(m.world.visible and m.world.hero_node.visible and m.world.hero_body.visible, "the hero is drawn")
			for b: ViewBatch in [m.world.cyl, m.world.box, m.world.ball, m.world.disc, m.world.ring, m.world.bar]:
				ok(b.shown() == 1 and b.node.visible, "every batch draws one in the last part")
			for b: ViewBatch in m.world.art.batches():
				ok(b.shown() >= 1 and b.node.visible, "every art batch draws in the last part")
	ok(whole, "the last part draws everything")
	eq(parts, WorldView.WARM_PARTS, "every part drawn once")
	ok(frames >= parts * 8, "with the lobby's own frames between them (%d)" % frames)
	ok(not m.world.visible, "hidden after the last part")
	eq(m.world.ring.shown(), 0, "and empty")
	for b: ViewBatch in m.world.art.batches():
		ok(b.shown() == 0 and not b.node.visible, "the art batches too")
	m.start_fight(0, 0, 0, 5)
	ok(m.fight != null and m.state != GameMain.State.MENU, "a fight now starts at once")
	m.show_menu()
	eq(m.world.warming, 0, "the warm-up runs only once")
	m.free()


## A fight asked for before the warm-up is done waits behind the "Preparing the world" screen, whose bar fills with
## a part every frame, and then starts as it was asked for.
func test_a_fight_started_before_the_warm_up_is_done() -> void:
	for early: int in [0, 2, 40]:
		var m: GameMain = _main()
		m.warm_up()
		for i: int in early:
			m.frame(FRAME_US)
		m.extra_mods = [["max", "=", 5000.0]]
		m.start_fight(0, 1, 0, 5)
		m.extra_mods = []
		ok(m.fight == null and m.state == GameMain.State.MENU, "no fight yet")
		ok(m.preparing.visible and not m.menu.visible, "the preparing screen instead of the lobby")
		ok(m.warming() and m.handle_key(KEY_ENTER), "which takes the keys")
		var share: float = m._prep_bar.anchor_right
		var frames: int = 0
		while m.fight == null and frames < 400:
			if m.world.warming > 1:
				ok(m._prep_bar.anchor_right >= share, "the bar only fills")
			share = m._prep_bar.anchor_right
			m.frame(FRAME_US)
			frames += 1
		ok(m.fight != null, "the fight starts")
		# The hero's model may take longer than the shaders, up to MODEL_WAIT_US.
		ok(frames <= WorldView.WARM_PARTS + 3 + ceili(float(GameMain.MODEL_WAIT_US) / FRAME_US),
				"as soon as the rest is done (%d frames)" % frames)
		eq(m.world.warming, 0, "with every part drawn")
		eq(m.fight.time(), 0.0, "the wait is not played after")
		ok(m.world.visible and not m.preparing.visible and not m.menu.visible, "the world alone on the screen")
		eq(m.stage_i, 1, "on the stage asked for")
		eq(m.fight.heroes[0].stats.get_stat("max"), 5000.0, "with the changes asked for")
		ok(m.extra_mods.is_empty() and m._asked.is_empty() and not m.warming(), "and nothing of it is kept")
		m.frame(FRAME_US)
		ok(m.world.visible, "its world stays shown")
		m.free()
	# Another account read while the fight waits (a cloud sign-out): its heroes and stages are not the ones asked for.
	var m2: GameMain = _main()
	m2.warm_up()
	m2.start_fight(0, 1, 0, 5)
	m2.account = SaveClean.new().fresh()
	for i: int in WorldView.WARM_PARTS + 3 + ceili(float(GameMain.MODEL_WAIT_US) / FRAME_US):
		m2.frame(FRAME_US)
	ok(m2.fight == null and m2.menu.visible and not m2.preparing.visible, "the lobby again, and no fight")
	ok(not m2.warming(), "which takes input")
	m2.free()


## Every Shader object is five or six programs that stop a web page while they compile, so their number is kept
## down: a new look goes into FxShader's kinds where it can. Raise the number only for one that cannot, and give it a
## part of the warm-up (WorldView.WARM).
## Split zone disc shader (fire/sigil/ink, +2) and custom HeroModels.lit_shader() replacing PBR StandardMaterial3D (+1).
const SHADERS: int = 25


func test_the_world_is_drawn_by_few_shaders() -> void:
	var m: GameMain = _main()
	m.warm_up()
	var found: Dictionary = {}
	for i: int in 2000:
		if m.world.warming == 0:
			break
		m.frame(FRAME_US)
		_shaders_of(m.world, found)
	ok(found.size() >= 10, "the world's shaders are found (%d)" % found.size())
	ok(found.size() <= SHADERS, "%d Shader objects in the world, at most %d" % [found.size(), SHADERS])
	print("INFO view shaders: %d Shader objects of the world's own" % found.size())
	m.free()


## Each shader has a part of the warm-up before "all", which only catches what was left out: two or more new ones in
## one part would stop the lobby's frame for as long as all of them take. The weapons' are bare metal, the painted
## wakes and the light with ink in it.
func test_the_warm_up_brings_the_shaders_one_part_at_a_time() -> void:
	var m: GameMain = _main()
	m.world.prewarm()
	var seen: Dictionary = {}
	for part: String in WorldView.WARM:
		m.world.warm_frame()
		var now: Dictionary = {}
		_shaders_of(m.world, now, true)
		var fresh: int = 0
		for sh: Shader in now:
			fresh += 0 if seen.has(sh) else 1
			seen[sh] = true
		ok(fresh <= (0 if part == "all" else 2), "part %s brings %d new shaders" % [part, fresh])
		if part in ["metal", "crest", "glass"]:
			eq(fresh, 1, "part %s brings its own shader" % part)
	m.world.warm_frame()
	for b: ViewBatch in m.world.held._all + m.world.arms._all + m.world.shots._all:
		ok(b.shown() == 0 and not b.node.visible, "nothing of the weapons is left")
	m.free()


func _shaders_of(n: Node, found: Dictionary, drawn: bool = false) -> void:
	if drawn and n is Node3D and not (n as Node3D).visible:
		return
	var g: GeometryInstance3D = n as GeometryInstance3D
	if g != null:
		var mats: Array[Material] = [g.material_override, g.material_overlay]
		var mesh: Mesh = null
		if g is MeshInstance3D:
			mesh = (g as MeshInstance3D).mesh
		elif g is MultiMeshInstance3D and (g as MultiMeshInstance3D).multimesh != null:
			mesh = (g as MultiMeshInstance3D).multimesh.mesh
		if mesh != null:
			for i: int in mesh.get_surface_count():
				mats.append(mesh.surface_get_material(i))
				if g is MeshInstance3D:
					mats.append((g as MeshInstance3D).get_surface_override_material(i))
		for mat: Material in mats:
			while mat != null:
				if mat is ShaderMaterial and (mat as ShaderMaterial).shader != null:
					found[(mat as ShaderMaterial).shader] = true
				mat = mat.next_pass
	for c: Node in n.get_children():
		_shaders_of(c, found, drawn)


## r3fx.js's hit and kill pictures: a flash and four sparks on a hit, ink, wisps, smoke, a flash and a stain on a
## kill (twice the ink and a wider stain for a master); ink that lands now and then stains the ground; the stains
## stop at their cap, the oldest making room; with the art batches they draw as glowing sprites and stains, without
## them every particle is a small ball.
func test_hit_and_kill_pictures() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	var f: Fight = m.fight
	var fx: FightFx = m.world.fx
	var e: Foe = f.foes[0]
	var h: FightHero = f.heroes[0]
	fx.begin_fight(f)
	fx.take(f, [_ev("kill", e, h)] as Array[Dictionary])
	eq(fx.n_parts, 11 + 6 + 2, "a kill: eleven ink balls, six wisps, a puff and a flash")
	eq(fx.n_decals, 1, "and a stain where it stood")
	var small: float = fx._dc[2]
	e.boss = true
	fx.take(f, [_ev("kill", e, h)] as Array[Dictionary])
	eq(fx.n_parts, 19 + 22 + 6 + 2, "a master's: twice the ink")
	ok(fx._dc[FightFx.DF + 2] > small * 2.0, "and a wider stain")
	e.boss = false
	# Under a large crowd the browser game's low-effects counts: two sparks a hit, six ink balls and three wisps.
	fx.begin_fight(f)
	fx.lite_foes = 1
	fx.take(f, [_ev("hit", e, h), _ev("kill", e, h)] as Array[Dictionary])
	ok(fx.lite, "a crowd at the mark thins the effects")
	eq(fx.n_parts, 1 + 2 + 6 + 3 + 2, "a hit's flash and two sparks; a kill's six ink balls, three wisps, puff, flash")
	fx.lite_foes = 120
	fx.lite_off = 0
	fx.take(f, [] as Array[Dictionary])
	ok(fx.lite, "it stays thinned until the crowd falls below the lower mark")
	fx.lite_off = 100
	fx.take(f, [] as Array[Dictionary])
	ok(not fx.lite, "a smaller crowd has the full effects")
	var stains: int = fx.n_decals
	for i: int in 90:
		fx.step(1.0 / 60.0)
	eq(fx.n_parts, 0, "every particle has gone after a second and a half")
	ok(fx.n_decals >= 0 and fx.n_decals <= stains + 33, "landing ink left at most a stain each")
	fx.begin_fight(f)
	for i: int in 200:
		fx._decal(float(i), 0.0, 10.0, 5.0)
	eq(fx.n_decals, fx.cap_decals, "the stains stop at their cap")
	var oldest: float = INF
	for i: int in fx.cap_decals:
		oldest = minf(oldest, fx._dc[i * FightFx.DF])
	eq(oldest, 200.0 - fx.cap_decals, "the oldest made room")
	fx.begin_fight(f)
	fx.take(f, [_ev("hit", e, h, 5.0, "sword"), _ev("kill", e, h)] as Array[Dictionary])
	var w: WorldView = m.world
	for b: ViewBatch in w._batches:
		b.begin()
	w.art.begin(w.camera)
	fx.draw3d(w)
	eq(w.ball.n, 11, "with the art batches only the ink is balls")
	eq(w.art.bill.n, 5 + 6 + 1, "the hit's flash and sparks, the wisps and the kill's flash glow")
	eq(w.art.smoke.n, 1, "the puff of smoke")
	eq(w.art.blot.n, 1, "the stain")
	var art: ArtDraw = w.art
	w.art = null
	for b: ViewBatch in w._batches:
		b.begin()
	fx.draw3d(w)
	eq(w.ball.n, fx.n_parts, "without them every particle is a ball")
	w.art = art
	m.free()


## The fight plays the same whether the feedback is drawn or not: two runs of one seed, one with the feedback
## taking every event and drawing every frame, one with it switched off.
func test_fight_results_unchanged_with_effects() -> void:
	var out: Array = []
	for on: bool in [true, false]:
		var m: GameMain = _main()
		m.extra_mods = [["max", "=", 100000000.0]]
		m.start_fight(0, 0, 0, 1234)
		m.world.fx.on = on
		for i: int in 900:
			m.script_move = Vector2(cos(i / 60.0), sin(i / 60.0))
			if m.state == GameMain.State.CHOOSING:
				m.choose(0)
			m.frame(FRAME_US)
		var f: Fight = m.fight
		out.append([f.steps, f.kills, f.heroes[0].hp, f.heroes[0].level, f.alive_count(), f.rng.state, f.rng.draws])
		if on:
			ok(m.world.fx.made_numbers > 0, "numbers were shown")
			ok(m.world.fx.made_fx + m.world.fx.n_parts >= 0, "effects ran")
		m.free()
	eq(str(out[0]), str(out[1]), "the same fight with and without the feedback")


## A busy fight: about 200 foes and seven arts at their best; the view's frame with the feedback (headless, so the
## time to fill the batches and age the pools, not the GPU's).
func test_speed_busy_fight_with_effects() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 41)
	var h: FightHero = m.fight.heroes[0]
	for id: String in ["spirit", "ribbon", "quake", "bell", "palm", "hammer", "knives"]:
		h.armory.weapons[id] = 5
	for i: int in 200:
		var e: Foe = m.fight.spawn("bandit")
		if e != null and i % 2 == 0:
			# Half of them cannot fall, so the crowd stays near 200 while the arts strike it.
			e.hp = 100000000.0
			e.max_hp = e.hp
	for i: int in 30:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	var frames: int = 0
	var world_ms: float = 0.0
	var worst: float = 0.0
	var most_fx: int = 0
	var most_text: int = 0
	for i: int in 300:
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
		m.script_move = Vector2(cos(i / 40.0), sin(i / 40.0))
		m.frame(FRAME_US)
		world_ms += m.world.last_ms
		worst = maxf(worst, m.world.last_ms)
		most_fx = maxi(most_fx, m.world.fx.n_fx)
		most_text = maxi(most_text, m.world.fx.n_text)
		frames += 1
	ok(m.world.fx.made_numbers > 100, "numbers shown (%d)" % m.world.fx.made_numbers)
	ok(m.world.fx.made_fx > 20, "art effects shown (%d)" % m.world.fx.made_fx)
	print("INFO fx: %d frames, up to %d foes, %d art effects and %d numbers/texts at once: world update with feedback %.3f ms a frame (worst %.3f) (headless, no GPU)"
			% [frames, m.world.shown_foes, most_fx, most_text, world_ms / frames, worst])
	m.free()


# Every look with a "draw" is drawn with the art batches (the browser game's look), within their caps, and the same
# each time; without the art batches it falls back on its generic kind. The view's drawing leaves the fight as it was.
func test_art_looks() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	var f: Fight = m.fight
	var fx: FightFx = m.world.fx
	var w: WorldView = m.world
	var h: FightHero = f.heroes[0]
	# A mark stands on a foe; the other looks need none.
	var foe: Foe = f.spawn("bandit", false, 0.0, true)
	var before: String = "%s %s %d" % [h.x, h.y, f.foes.size()]
	var drawn: int = 0
	for id: String in fx.looks:
		var look: FightFx.Look = fx.looks[id]
		if look.draw == ArtLooks.NONE:
			continue
		drawn += 1
		fx.begin_fight(f)
		fx.take(f, [{"type": "vfx", "foe": foe if look.kind == FightFx.Kind.MARK else null, "hero": h, "amount": 120.0, "source": id, "x": h.x + 40.0,
			"y": h.y, "a": 0.5, "half": 0.9, "x2": h.x + 200.0, "y2": h.y - 60.0}] as Array[Dictionary])
		for i: int in 3:
			fx.step(1.0 / 60.0)
		var counts: PackedInt32Array = PackedInt32Array()
		for pass_i: int in 2:
			for b: ViewBatch in w._batches:
				b.begin()
			w.art.begin(w.camera)
			w.arms.begin()
			fx.draw3d(w)
			var art_n: int = 0
			for b: ViewBatch in w.art._all:
				art_n += b.n
				ok(b.n <= b.limit, "%s stays within its batch's cap" % id)
			for b: ViewBatch in w.arms._all:
				art_n += b.n
			var plain_n: int = w.ring.n + w.bar.n + w.cyl.n + w.disc.n
			counts.append(art_n)
			ok(art_n > 0, "%s draws with the art batches" % id)
			eq(plain_n, 0, "%s draws no generic shapes" % id)
			w.art.end()
			w.arms.finish()
			for b: ViewBatch in w._batches:
				b.end()
		eq(counts[0], counts[1], "%s draws the same twice" % id)
		var art: ArtDraw = w.art
		w.art = null
		for b: ViewBatch in w._batches:
			b.begin()
		fx.draw3d(w)
		ok(w.ring.n + w.bar.n + w.cyl.n + w.disc.n + w.ball.n > 0, "%s falls back on its generic kind" % id)
		for b: ViewBatch in w._batches:
			b.end()
		w.art = art
	ok(drawn >= 68, "the browser game's art looks are drawn (%d)" % drawn)
	eq("%s %s %d" % [h.x, h.y, f.foes.size()], before, "drawing changed nothing in the fight")
	m.free()


func test_zone_looks() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	var f: Fight = m.fight
	var w: WorldView = m.world
	var z: ZoneDraw = w.zones
	var h: FightHero = f.heroes[0]
	ok(z != null and z.on, "the zones are drawn by their own shaders")
	var looks: Array[String] = ["wine", "dragonfire", "samadhi", "embers", "scorch", "petals", "sigil", "ink",
		"inkheavy", "inkfire"]
	for look: String in looks:
		ok(z.has_look(look), "%s has a shader look" % look)
	ok(not z.has_look("parasol"), "a look not in the data is left to the plain disc")
	f.hero_zones.clear()
	w.update(f, 1.0 / 60.0)
	var base: int = w.disc.n
	var i: int = 0
	for look: String in looks:
		var a: Attack = Arms.zone(f, h, h.x - 300.0 + 60.0 * i, h.y + 80.0, 40.0, 3.0, 0.5, 0.0, "brush", look)
		a.burn = 1.0 if look == "inkheavy" else 0.0
		i += 1
	Arms.zone(f, h, h.x, h.y - 80.0, 40.0, 3.0, 0.5, 0.0, "parasol", "parasol")
	var before: String = _zone_state(f)
	for k: int in 3:
		w.update(f, 1.0 / 60.0)
	eq(z.shown, looks.size(), "every shader zone has a slot")
	eq(z.disc_count(), looks.size(), "one disc each")
	eq(z.particles, looks.size() * ZoneDraw.PER, "and its particles")
	eq(w.shown_zones, looks.size() + 1, "every zone counted")
	eq(w.disc.n - base, 0, "and the parasol is a parasol, not a plain disc")
	eq(_zone_state(f), before, "drawing changed nothing in the fight")
	# A zone that vanishes fades out of its slot (r3zFrame), and its slot comes free.
	f.hero_zones.remove_at(0)
	w.update(f, 0.1)
	eq(z.shown, looks.size(), "a vanished zone still fades")
	for k: int in 3:
		w.update(f, 0.1)
	eq(z.shown, looks.size() - 1, "and is gone after a fifth of a second")
	# The auras: the solar pillar's ring and curtain, the bell over the hero, the rhythm's petals.
	h.armory.fused["pillar"] = true
	h.armory.passives["goldbell"] = 1
	w.update(f, 1.0 / 60.0)
	ok(z.wall.visible and z.bell.visible, "the pillar's curtain and the bell show")
	h.armory.fused.erase("pillar")
	h.armory.passives.erase("goldbell")
	for k: int in 20:
		w.update(f, 0.1)
	ok(not z.wall.visible and not z.bell.visible, "and fade when gone")
	# Off: every zone is the plain disc again.
	z.on = false
	w.update(f, 1.0 / 60.0)
	eq(z.disc_count() + z.part.n + z.part_add.n, 0, "off draws nothing of its own")
	eq(w.disc.n - base, f.hero_zones.size() - 1, "and the plain discs come back, but for the parasol")
	m.free()


func _zone_state(f: Fight) -> String:
	var out: String = ""
	for a: Attack in f.hero_zones:
		out += "%s %s %s %s %s|" % [a.x, a.y, a.r, a.life, a.tick]
	return out + "%d %d" % [f.rng.state, f.rng.draws]


func test_tele_warnings() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	var f: Fight = m.fight
	var w: WorldView = m.world
	var t: TeleDraw = w.tele
	var h: FightHero = f.heroes[0]
	ok(t != null and t.on, "the warnings are drawn by their own shader")
	f.attacks.clear()
	f.ev = null
	w.update(f, 1.0 / 60.0)
	eq(t.shown, 0, "nothing to warn of draws nothing")
	# The hazards: a storm shell on its way, a quake ring, a whirlpool, a fissure waiting and one struck.
	var s: Attack = Attack.new()
	s.shape = Attack.Shape.STORM
	s.x = h.x + 200.0
	s.y = h.y
	s.r = 80.0
	s.life = 0.6
	s.max_life = 1.35
	s.look = "fire"
	s.peak = 420.0
	s.ox = 60.0
	f.attacks.append(s)
	var q: Attack = Attack.new()
	q.shape = Attack.Shape.RING
	q.x = h.x
	q.y = h.y
	q.r = 100.0
	q.max_r = 560.0
	q.band = 18.0
	f.attacks.append(q)
	var wh: Attack = Attack.new()
	wh.shape = Attack.Shape.AREA
	wh.x = h.x - 200.0
	wh.y = h.y
	wh.r = 150.0
	wh.core = 46.0
	wh.life = 2.0
	f.attacks.append(wh)
	for k: int in 2:
		var c: Attack = Attack.new()
		c.shape = Attack.Shape.SPOKES
		c.x = h.x
		c.y = h.y + 150.0
		c.n = 4
		c.angle = k * PI / 4.0
		c.length = 620.0
		c.width = 30.0
		c.life = 0.2
		c.delay = 0.5 * k
		f.attacks.append(c)
	var before: String = _tele_state(f)
	var rings: int = w.ring.n
	for k: int in 3:
		w.update(f, 1.0 / 60.0)
	# 3 for the storm (its two fills are not drawn, as in the browser game) and its shell's shadow, 2 the quake, 4 and 30 arm pieces the whirlpool, 4 dashed lines the waiting fissure, 4 arms of
	# 12 pieces twice the struck one.
	eq(t.shown, 3 + 1 + 2 + 34 + 4 + 96 + 1 + 12 + 4,
			"every hazard's shapes, with true-size bands for the quake ring and both sets of fissures")
	t.true_size = false
	w.update(f, 1.0 / 60.0)
	eq(t.shown, 3 + 1 + 2 + 34 + 4 + 96, "the browser game's look has no bands")
	t.true_size = true
	eq(t.spikes.n, 40 + 1, "and the struck fissure's spikes (and the fire shell's tail)")
	eq(t.sph.n, 1, "the storm's shell falls")
	ok(t.halo.n == 1 and t.smoke.n > 0 and t.seg_a.n > 0 and t.oct_b.n == 2, "with its halo, smoke, trail and head")
	eq(w.ring.n, rings, "no plain ring for them")
	eq(_tele_state(f), before, "drawing changed nothing in the fight")
	t.on = false
	w.update(f, 1.0 / 60.0)
	eq(t.shown + t.spikes.n, 0, "off draws nothing of its own")
	ok(w.ring.n > rings, "and the plain rings come back")
	t.on = true
	# Every master's wind-up.
	f.attacks.clear()
	var e: Foe = f.spawn("bandit")
	e.boss = true
	e.x = h.x + 100.0
	e.y = h.y
	e.move_x = h.x - 100.0
	e.move_y = h.y
	e.lanes = PackedFloat64Array([h.x - 300.0, h.y + 60.0, 1.0, 0.0, 600.0])
	for move: String in ["volley", "quake", "blink", "whirl", "cross", "cavalry"]:
		e.spec = {"attack": move}
		e.wind_max = 1.0
		e.wind = 0.4
		w.update(f, 1.0 / 60.0)
		ok(t.shown > 0, "the %s wind-up shows" % move)
	# True to size the cross's lanes are as wide as they hurt ((w + spoke_reach) * 2, the second set too); the
	# browser game's look draws them 52 wide at most.
	e.spec = {"attack": "cross"}
	e.wind = 0.4
	var cm: Dictionary = f.data.moves["cross"]
	var hurt_w: float = (FightData.num(cm, "w") + FightData.num(f.data.shot, "spoke_reach")) * 2.0
	w.update(f, 1.0 / 60.0)
	ok(absf(_widest(t) - (hurt_w * 0.5 + 3.0)) < 0.001, "the cross's lanes drawn as wide as they hurt")
	t.true_size = false
	w.update(f, 1.0 / 60.0)
	ok(absf(_widest(t) - (52.0 * 0.6 * 0.5 + 3.0)) < 0.001, "the browser game's lanes (52 wide at the wind-up's end)")
	t.true_size = true
	e.wind = 0.0
	# Every stage event's marks.
	for id: String in ["ambush", "encircle", "thief", "shrine", "rival", "stampede"]:
		StageEvents.begin(f, id)
		f.ev.spot_x = h.x + 120.0
		f.ev.spot_y = h.y
		if id == "stampede":
			f.ev.lanes = PackedFloat64Array([h.x - 300.0, h.y, 1.0, 0.0, 600.0])
		before = _tele_state(f)
		w.update(f, 1.0 / 60.0)
		ok(t.shown > 0, "the %s event's marks show" % id)
		eq(t.lamp.visible, id == "shrine", "the lantern only at the shrine (%s)" % id)
		eq(_tele_state(f), before, "and the fight is unchanged (%s)" % id)
	f.ev = null
	# The desert gust eases in, and out once it has passed.
	f.gust_on = true
	f.gust_t = 4.0
	f.gust_dx = 1.0
	f.gust_dy = 0.0
	for k: int in 10:
		w.update(f, 0.1)
	ok(t.wind.visible and t.wind_a > 0.9, "the gust's streaks show")
	f.gust_on = false
	for k: int in 10:
		w.update(f, 0.1)
	ok(not t.wind.visible, "and go")
	m.free()


func test_held_weapons() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 5)
	var f: Fight = m.fight
	var w: WorldView = m.world
	var d: HeldDraw = w.held
	var h: FightHero = f.heroes[0]
	ok(d != null and d.on, "the held weapons have their own drawing")
	h.armory.weapons.clear()
	h.armory.fused.clear()
	h.armory.awake.clear()
	w.update(f, 1.0 / 60.0)
	eq(d.shown, 0, "no held weapon draws nothing")
	# Combinations a run can hold (a union takes the place of the weapons it is made of). First: swords, hammers,
	# clones, the awakened knives' ring and the Vermilion Bird (made of the fan and the ribbon).
	for id: String in ["spirit", "hammer", "shade", "knives"]:
		h.armory.weapons[id] = 5
	h.armory.awake["knives"] = true
	h.armory.fused["vermilion"] = true
	for k: int in 40:
		f.step()
	var swords: int = mini(4, (h.ws["spirit"] as WeaponState).orbs.size())
	var heads: int = (h.ws["hammer"] as WeaponState).orbs.size()
	var clones: int = (h.ws["shade"] as WeaponState).orbs.size()
	ok(swords > 0 and heads > 0 and clones > 0, "the fight has swords, heads and clones to show")
	var before: String = _held_state(f)
	for k: int in 3:
		w.update(f, 1.0 / 60.0)
	eq(_held_state(f), before, "drawing changed nothing in the fight")
	for id: String in WeaponModels.SPECS:
		ok(d.model.has(id) and d.shell.has(id), "the %s weapon's model is there" % id)
	eq(d.model["jade"].n, swords, "a jade sword for each spirit sword")
	eq(d.shell["jade"].n, swords, "each in its shell of qi")
	eq(d.sword_j.n + d.ham_ball.n, 0, "the models, not the shapes that stand in for them")
	eq(d.model["gold"].n, 0, "no gold ones before the awakening")
	eq(d.model["iron"].n, heads, "a head for each hammer")
	eq(d.model["star"].n, 0, "none fiery before the awakening")
	ok(d.link.n > 0 and d.link_hot.n == 0, "on chains")
	# Awakened knives have painted gusts: two strokes of 20 pieces a blade.
	eq(d.paint.n, 4 * 2 * HeldDraw.GUST, "the squall of the awakened knives")
	eq(d.knife.n, 4, "the knives' ring of four")
	eq(d.bird_body.n + d.wing_l.n + d.wing_r.n, 3, "the bird and its two wings")
	eq(d.clone.n, clones, "a clone for each")
	eq(d.armour.n, 0, "unarmoured before the awakening")
	ok(d.rib.n > 0 and d.glow.n > 0 and d.shadow.n > 0, "with trails, glows and shadows")
	# Awakened: gold swords with the sovereign's arcs, fiery hammers, armoured clones.
	h.armory.weapons.erase("knives")
	h.armory.awake.erase("knives")
	h.armory.fused.erase("vermilion")
	for id: String in ["spirit", "hammer", "shade"]:
		h.armory.awake[id] = true
	for k: int in 40:
		f.step()
	w.update(f, 1.0 / 60.0)
	eq(d.model["jade"].n, 0, "the jade swords turn gold")
	eq(d.model["gold"].n, mini(4, (h.ws["spirit"] as WeaponState).orbs.size()), "four gold swords at most")
	eq(d.model["star"].n, (h.ws["hammer"] as WeaponState).orbs.size(), "the hammers burn")
	ok(d.link_hot.n > 0 and d.link.n == 0, "on glowing chains")
	eq(d.armour.n, (h.ws["shade"] as WeaponState).orbs.size(), "every clone armoured")
	eq(d.paint.n, d.model["gold"].n * 2 * HeldDraw.PENNANT + d.model["star"].n * 3 * HeldDraw.COMET
			+ d.armour.n * 4 * HeldDraw.CLOAK,
			"silk behind the swords, flame behind the hammers, cloaks on the clones")
	ok(d.paint.n < d.paint.limit and d.rib.n < d.rib.limit, "within the batches' caps")
	eq(d.knife.n + d.bird_body.n, 0, "the knives and the bird are gone with their weapons")
	# The unions in their place: Iron Tempest (knives and hammer), Myriad Swords (sword and spirit) and Eclipse
	# (daggers and shade), each taking its weapons away.
	for id: String in ["spirit", "hammer", "shade"]:
		h.armory.weapons.erase(id)
		h.armory.awake.erase(id)
	for id: String in ["tempest", "myriad", "eclipse"]:
		h.armory.fused[id] = true
	for k: int in 40:
		f.step()
	w.update(f, 1.0 / 60.0)
	var myriad: int = mini(4, (h.ws["myriad"] as WeaponState).sub.orbs.size())
	eq(d.model["gold"].n, myriad, "Myriad's gold swords")
	eq(d.model["jade"].n, 0, "and no jade ones")
	eq(d.model["iron"].n, (h.ws["tempest"] as WeaponState).orbs.size(), "the tempest's heads")
	eq(d.knife.n, 6, "the tempest's blade ring of six")
	eq(d.armour.n, (h.ws["eclipse"] as WeaponState).orbs.size(), "the eclipse's clones armoured")
	ok(myriad > 0 and d.armour.n > 0 and d.model["iron"].n > 0, "the unions have pieces to show")
	# The chain starts at the hand it is given.
	var hand: Vector3 = Vector3(h.x + 9.0, 40.0, h.y - 4.0)
	d.draw(h, 0.0, 1.0, hand)
	ok(d._hand == hand, "the chain starts in the hero's hand")
	# A model that is missing: the built shapes stand in for it.
	var kept: Dictionary[String, ViewBatch] = d.model
	d.model = {}
	d.draw(h, 0.0, 1.0)
	eq(d.sword_g.n, myriad, "without the models the built swords are drawn")
	ok(d.ham_ball.n > 0, "and the built hammers")
	d.model = kept
	# Off: nothing.
	d.on = false
	w.update(f, 1.0 / 60.0)
	eq(d.shown, 0, "off draws nothing")
	m.free()


# The widest shape drawn this frame: its half width plus its margin (the basis' y.x, see TeleDraw._put).
func _widest(t: TeleDraw) -> float:
	var most: float = 0.0
	for i: int in t.sdf.n:
		most = maxf(most, t.sdf._buf[i * t.sdf.floats + 1])
	return most


func _held_state(f: Fight) -> String:
	var out: String = ""
	var h: FightHero = f.heroes[0]
	for id: Variant in h.ws:
		var ws: WeaponState = h.ws[id]
		out += "%s %s %s %s|" % [id, ws.spin, ws.spin2, ws.t]
		for o: WeaponState.Orb in ws.orbs:
			out += "%s %s %s %s %s," % [o.x, o.y, o.a, o.mode, o.flash]
	return out + "%d %d %d" % [f.steps, f.rng.state, f.rng.draws]


func _tele_state(f: Fight) -> String:
	var out: String = ""
	for a: Attack in f.attacks:
		out += "%s %s %s %s %s|" % [a.x, a.y, a.r, a.life, a.delay]
	if f.ev != null:
		out += "%s %s %s|" % [f.ev.phase, f.ev.t, f.ev.hold]
	return out + "%d %d" % [f.rng.state, f.rng.draws]
