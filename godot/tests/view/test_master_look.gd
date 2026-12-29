extends PortTest
## The masters and the rivals in the fight (MasterView, data/view/master_look.json): every master has its model and
## weapon, a master plays the clip of what its clocks say, a missing model leaves a plain cylinder with the effects,
## a rival is the dark copy of its hero, and drawing never changes the fight.


func _main() -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = {}
	m.setup()
	m.scripted = true
	return m


static func _fingerprint(f: Fight) -> String:
	var h: FightHero = f.heroes[0]
	var parts: PackedStringArray = PackedStringArray()
	parts.append("%d|%d|%d|%.9f|%.9f|%.9f" % [f.steps, f.rng.state, f.rng.draws, h.x, h.y, h.hp])
	for e: Foe in f.foes:
		parts.append("%d:%.9f,%.9f,%.9f,%s,%s,%.9f,%.9f,%.9f,%d" % [e.id, e.x, e.y, e.hp, e.dead, e.gone, e.wind,
				e.charge, e.cast, e.phase])
	return "/".join(parts)


## The repository's folder of the masters' models (as the game's loader finds it running from the project).
static func _folders() -> PackedStringArray:
	return PackedStringArray([ProjectSettings.globalize_path("res://").path_join("../assets/bosses").simplify_path()])


## Reads key's files into the view's loader as if they had come (the test does not wait on a download).
static func _load(v: MasterView, key: String) -> bool:
	v.make_loaders()
	for file: String in v.files_of(key):
		if v.bosses.has(file):
			continue
		var m: HeroModels.Model = HeroModels.read_file(_folders(), file, "", false)
		if m == null:
			return false
		v.bosses._take(file, m, 0)
	return v.ready(key)


func test_every_master_has_its_model_and_weapon() -> void:
	var v: MasterView = MasterView.new()
	var fd: FightData = FightData.shared()
	var keys: Dictionary = {}
	for spec: Dictionary in fd.masters:
		var e: Foe = Foe.new()
		e.spec = spec
		var key: String = v.key_of(e)
		keys[key] = true
		var files: PackedStringArray = v.files_of(key)
		ok(files.size() >= 2, "%s is drawn as %s, a body and props" % [spec["name"], key])
		ok(v.color_of(e) != Color("#ffd27a"), "%s has its own colour" % spec["name"])
		for file: String in files:
			ok(FileAccess.file_exists(_folders()[0].path_join(file)), "%s is in assets/bosses" % file)
		var weapons: int = 0
		var md: Dictionary = ViewData.part(ViewData.part(ViewData.read(MasterView.DATA), "models"), key)
		for p: Variant in ViewData.list(md, "props"):
			var pd: Dictionary = p
			if str(pd.get("role", "")) == "weapon":
				weapons += 1
				eq(ViewData.list(pd, "turn").size(), 4, "%s's weapon is turned by a quaternion" % key)
		eq(weapons, 1, "%s holds one weapon" % key)
	eq(keys.size(), 6, "the six masters have six models")
	var odd: Foe = Foe.new()
	odd.spec = {"name": "Nobody", "attack": "quake"}
	eq(v.key_of(odd), "chiyan", "an unlisted master takes the model of its move")
	v.free()


## The Ascent asks for every master in turn: only the latest two masters' models stay loaded (master_look.json
## keep_models), and back in the lobby only the last one does.
func test_only_the_latest_masters_stay_loaded() -> void:
	var v: MasterView = MasterView.new()
	v.make_loaders()
	var fd: FightData = FightData.shared()
	var keys: Array[String] = []
	for spec: Dictionary in fd.masters:
		var e: Foe = Foe.new()
		e.spec = spec
		var key: String = v.key_of(e)
		if not keys.has(key):
			keys.append(key)
	eq(keys.size(), 6, "six masters to ask for")
	var peak: int = 0
	for i: int in keys.size():
		v._want(keys[i])
		for file: String in v.files_of(keys[i]):
			if not v.bosses.has(file):
				var m: HeroModels.Model = HeroModels.Model.new()
				m.root = Node3D.new()
				v.bosses._take(file, m, 0)
		ok(v.ready(keys[i]), "%s is ready once its files have come" % keys[i])
		peak = maxi(peak, v.bosses.count())
		if i > 0:
			var both: int = v.files_of(keys[i]).size() + v.files_of(keys[i - 1]).size()
			ok(v.bosses.count() <= both, "after %s at most the files of two masters are kept (%d <= %d)"
					% [keys[i], v.bosses.count(), both])
			for file: String in v.files_of(keys[i - 1]):
				ok(v.bosses.has(file), "the master before (%s) keeps %s" % [keys[i - 1], file])
			if i > 1:
				for file: String in v.files_of(keys[i - 2]):
					if not v.files_of(keys[i]).has(file) and not v.files_of(keys[i - 1]).has(file):
						ok(not v.bosses.has(file), "%s's %s is let go" % [keys[i - 2], file])
	var all: int = 0
	for k: String in keys:
		all += v.files_of(k).size()
	ok(peak < all, "never all six masters at once (%d of %d files)" % [peak, all])
	v.release()
	eq(v.bosses.count(), v.files_of(keys[keys.size() - 1]).size(), "back in the lobby only the last master stays")
	v.free()


## Without its model (no loader: the tests' world) a master is a plain cylinder, and its effects still show.
func test_a_master_without_its_model_is_drawn_plain() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 3)
	var f: Fight = m.fight
	var e: Foe = f.spawn("master", false, NAN, true)
	ok(e != null and e.boss, "a master is there")
	for i: int in 4:
		m.frame(16667)
	ok(not m.world.masters.has_model(e), "it has no model")
	ok(m.world.shown_plain >= 1, "it is drawn plain")
	ok(m.world.masters.glow.n >= 2, "its aura and glow show (%d)" % m.world.masters.glow.n)
	m.free()


## A master's model plays the clip of what the fight's clocks say (r3boss-clips.js), holds its weapon, and fades
## through its defeat; the fight is unchanged by all of it.
func test_the_master_model_plays_what_the_master_does() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 3)
	var f: Fight = m.fight
	var w: WorldView = m.world
	ok(_load(w.masters, "qing"), "Master Qing's files are read")
	var e: Foe = f.spawn("master", false, NAN, true)
	var before: String = _fingerprint(f)
	w.update(f, 0.016)
	eq(_fingerprint(f), before, "drawing the master changes nothing in the fight")
	ok(w.masters.has_model(e), "the master is its model")
	var rig: MasterView.Rig = w.masters._rigs[e.id]
	ok(rig.body != null, "its body is made")
	var b: MasterView.Body = rig.body
	var weapon: bool = false
	for n: Node in b.root.find_children("*", "MeshInstance3D", true, false):
		var mi: MeshInstance3D = n
		var mat: ShaderMaterial = mi.get_surface_override_material(0) as ShaderMaterial
		ok(mat != null and mat.shader == HeroFigure.shader(), "each surface is drawn with the warmed shader")
		if mi.get_parent() != null and mi.find_parent("WeaponGrip") != null:
			weapon = true
	ok(weapon, "the sword is in its hand")
	eq(b.props.size(), 7, "seven spirit swords orbit it")
	var tall: float = rig.height
	ok(absf(tall - e.r * 3.42) < 0.01, "it stands %.1f tall (3.42 x its radius)" % tall)
	# The clocks, as foe_ai.gd runs them (the test sets them; the view only reads them).
	e.charge = 1.5
	e.wind = 0.0
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	ok(b.active == "Idle" or b.active == "Running", "between moves: Idle or Running (%s)" % b.active)
	e.charge = 0.3
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	eq(b.active, "Charge Windup", "just before a charge: its wind-up")
	var rings: int = w.ring.n
	w.ring.begin()
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	ok(w.ring.n >= 2, "and the warning rings (%d, %d before)" % [w.ring.n, rings])
	w.ring.end()
	e.charge = 2.8
	e.charging = true
	e.cvx = 1.0
	e.cvy = 0.0
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	eq(b.active, "Charge", "lunging: Charge")
	ok(rig.dash, "a lunge is a dash (its streak)")
	e.charge = 1.5
	e.wind = 0.5
	e.wind_max = 1.0
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	eq(b.active, "Special Windup", "winding up its move: Special Windup")
	ok(absf(rig.k - 0.5) < 0.01, "half way through it")
	e.wind = 0.0
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, {}, w.soft, w.ring)
	eq(b.active, "Special Release", "then the release")
	var hit_at: Dictionary = {e.id: f.steps}
	w.masters.update(f, 0.016, 0.016, 1.0, WorldView.PITCH, hit_at, w.soft, w.ring)
	ok(rig.flash > 0.0, "a fresh hit flashes")
	f.deal(e, 1.0e15)
	ok(e.dead, "the master falls")
	before = _fingerprint(f)
	w.masters.update(f, 0.5, 0.5, 2.0, WorldView.PITCH, {}, w.soft, w.ring)
	w.masters.update(f, 0.5, 0.5, 2.5, WorldView.PITCH, {}, w.soft, w.ring)
	eq(w.masters.dying_n, 1, "its death plays")
	eq(b.active, "Defeat", "its defeat")
	var fade: float = b.mats[0].get_shader_parameter("fade")
	ok(fade < 1.0, "fading (%.2f)" % fade)
	for i: int in 4:
		w.masters.update(f, 0.5, 0.5, 3.0, WorldView.PITCH, {}, w.soft, w.ring)
	eq(w.masters.dying_n, 0, "and is over")
	eq(_fingerprint(f), before, "the death changes nothing in the fight")
	m.free()


## A rival is the dark copy of its hero's model, running, aiming and dashing as it duels.
func test_the_rival_is_a_dark_copy_of_its_hero() -> void:
	var hm: HeroModels = HeroModels.new()
	var src: HeroModels.Model = HeroModels.read_file(hm.folders, LobbyScene.hero_model(2), LobbyScene.hero_clip(2))
	ok(src != null, "Shen Wu's model reads")
	if src == null:
		hm.free()
		return
	hm._take(LobbyScene.hero_model(2), src, 0)
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 4)
	var f: Fight = m.fight
	var w: WorldView = m.world
	w.masters.lobby = hm
	var e: Foe = f.spawn("rival", false, NAN, true)
	e.look = 2
	var before: String = _fingerprint(f)
	w.update(f, 0.016)
	ok(w.masters.has_model(e), "the rival is its hero's model")
	var rig: MasterView.Rig = w.masters._rigs[e.id]
	var fig: HeroFigure = rig.figure
	ok(fig != null and fig.ghosts.is_empty(), "with no afterimages")
	var dark: bool = false
	for mat: ShaderMaterial in fig.mats:
		var c: Color = mat.get_shader_parameter("tint")
		if c.r < 0.7:
			dark = true
	ok(dark, "darkened")
	ok(absf(fig.scale.y * HeroModels.HEIGHT - rig.height) < 0.01, "as tall as the rival (%.1f)" % rig.height)
	eq(_fingerprint(f), before, "drawing the rival changes nothing in the fight")
	e.phase = Foe.Duel.DASH
	w.update(f, 0.016)
	eq(fig.active, "Dash", "dashing: Dash")
	e.phase = Foe.Duel.AIM
	w.update(f, 0.016)
	eq(fig.active, "Idle", "aiming: stands")
	m.free()
	hm.free()


func test_encounter_streaming_holds_until_ready_or_unavailable() -> void:
	var m: GameMain = _main()
	var v: MasterView = m.world.masters
	v.stream_encounters = true
	m.start_fight(0, 0, 0, 3)
	var f: Fight = m.fight
	ok(v.heroes.loading() > 0, "a rival is requested before the first duel")
	ok(v.bosses.loading() > 0, "the master is requested before the fight's first step")
	f._master_at = 0.0
	m.frame(66667)
	eq(f.steps, 1, "a long frame stops at the master's spawn step")
	var e: Foe = f.master
	ok(v.pending.has(e.id), "master is waiting for its body and props")
	eq(m.world.shown_plain, 0, "no placeholder while the master is loading")
	var before: String = _fingerprint(f)
	m.frame(66667)
	eq(_fingerprint(f), before, "combat cannot advance while the model is pending")
	ok(_load(v, v.key_of(e)), "the delayed master arrives")
	m.frame(16667)
	ok(v.pending.is_empty() and v.has_model(e), "the first visible frame shows the loaded master")
	eq(_fingerprint(f), before, "the model is visible before combat resumes")
	m.frame(16667)
	eq(f.steps, 2, "resume without catch-up steps")
	var rival: Foe = f.spawn("rival", false, NAN, true)
	rival.look = 2
	m.world.update(f, 0.0)
	ok(v.pending.has(rival.id), "the rival also holds combat")
	v.heroes._take(LobbyScene.hero_model(2), null, HeroModels.RETRY_MISSING_MS)
	m.frame(16667)
	ok(v.pending.is_empty() and m.world.shown_plain == 1, "a missing rival has a visible fallback")
	var echo: Foe = f.spawn("rival", false, NAN, true)
	echo.look = 3
	m.world.update(f, MasterView.MAX_HOLD)
	m.frame(16667)
	ok(v.pending.is_empty() and m.world.shown_plain == 2, "a stuck request cannot stall combat forever")
	m.free()
