extends PortTest
## What the heroes' own later weapons keep up in the fight (ArmsDraw, ArmsRoad): each weapon and union has its
## pieces, the awakened form its own, the Dome of Silence its shell in all its states, the drawing never changes the
## fight or its random numbers, and the warm-up shows every piece once.

const DT: float = 1.0 / 60.0


func _main(hero: int) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = {}
	m.setup()
	m.scripted = true
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(hero, 0, 0, 5)
	var h: FightHero = m.fight.heroes[0]
	h.stars = 5
	h.armory.weapons.clear()
	h.armory.fused.clear()
	h.armory.awake.clear()
	return m


static func _state(f: Fight) -> String:
	var h: FightHero = f.heroes[0]
	var out: String = "%d %d %d %s %s %s" % [f.steps, f.rng.state, f.rng.draws, h.x, h.y, h.hp]
	for e: Foe in f.foes:
		out += "|%s %s %s" % [e.x, e.y, e.hp]
	for id: Variant in h.ws:
		var w: WeaponState = h.ws[id]
		out += "|%s %s %s %s %s %d" % [id, w.t, w.grow, w.dome_r, w.charge, w.pins.size()]
	return out + "|%d %d" % [f.hero_zones.size(), f.hero_shots.size()]


# Plays n steps with the weapon, foes near and the hero walking a circle (or standing); returns the most pieces shown
# in a frame, counted by _alone. Every frame is checked to leave the fight alone.
func _play(m: GameMain, n: int, walk: bool) -> int:
	var f: Fight = m.fight
	var most: int = 0
	var same: bool = true
	for i: int in n:
		var h: FightHero = f.heroes[0]
		h.choices.clear()
		h.hand.clear()
		while f.foes.size() < 10:
			var a: float = f.foes.size() * 0.7
			var e: Foe = f.spawn("guard", false, NAN, false, h.x + cos(a) * 110.0, h.y + sin(a) * 110.0)
			if e == null:
				break
			e.hp = 1.0e7
			e.max_hp = 1.0e7
		f.set_move(0, cos(i * 0.03) if walk else 0.0, sin(i * 0.03) if walk else 0.0)
		f.step()
		m.world.note_events(f, f.events)
		if i % 4 == 0:
			var before: String = _state(f)
			m.world.update(f, DT * 4.0)
			same = same and _state(f) == before
			most = maxi(most, _alone(m))
			for b: ViewBatch in m.world.arms._all:
				if b.n > b.limit:
					same = false
	ok(same, "drawing changed nothing in the fight and kept within the caps")
	return most


# The pieces of the standing weapons alone, light and ink included, without the fight's other effects.
static func _alone(m: GameMain) -> int:
	var w: WorldView = m.world
	var h: FightHero = m.fight.heroes[0]
	w.art.begin(w.camera)
	w.arms.begin()
	w.arms.draw(m.fight, h, Vector3.ZERO, 0.0, m.fight.time())
	var n: int = w.arms.shown()
	for b: ViewBatch in w.art._all:
		n += b.n
	w.art.end()
	w.arms.finish()
	return n


func test_every_weapon_has_its_pieces() -> void:
	# hero, weapon or union, whether the hero walks
	var list: Array[Array] = [[0, "needle", true], [0, "loom", true], [1, "parasol", false], [1, "waltz", false],
		[2, "lantern", false], [2, "dawn", false], [3, "thorn", false], [3, "briar", false], [4, "chord", true],
		[4, "hush", false], [4, "echo", false], [4, "duet", true], [5, "writ", false], [5, "ledger", false],
		[0, "kite", false], [6, "gate", false], [6, "parry", false], [6, "gallop", true]]
	for row: Array in list:
		var hero: int = row[0]
		var id: String = row[1]
		var walk: bool = row[2]
		var m: GameMain = _main(hero)
		var arm: Armory = m.fight.heroes[0].armory
		var union: bool = ["loom", "waltz", "dawn", "briar", "echo", "duet", "ledger", "gate", "gallop"].has(id)
		if union:
			arm.fused[id] = true
		else:
			arm.weapons[id] = 5
		var plain: int = _play(m, 360, walk)
		# Shrike's Thorns shows only the pins of its hits (an effect) until it is awakened.
		ok(plain > 0 or id == "thorn", "%s shows its pieces (%d)" % [id, plain])
		if not union:
			arm.awake[id] = true
			ok(_play(m, 240, walk) > 0, "%s awakened shows them too" % id)
		# Taken away: nothing of it is left standing.
		arm.weapons.clear()
		arm.awake.clear()
		arm.fused.clear()
		m.fight.hero_zones.clear()
		m.fight.hero_shots.clear()
		m.world.fx.begin_fight(m.fight)
		# The dust of a charge settles first.
		for i: int in 90:
			m.fight.set_move(0, 0.0, 0.0)
			m.fight.step()
			m.world.update(m.fight, DT)
		eq(_alone(m), 0, "%s gone shows nothing" % id)
		m.free()


func test_dome_of_silence() -> void:
	var m: GameMain = _main(4)
	var f: Fight = m.fight
	var h: FightHero = f.heroes[0]
	var a: ArmsDraw = m.world.arms
	h.armory.weapons["hush"] = 5
	_play(m, 60, false)
	var w: WeaponState = h.ws["hush"]
	m.world.update(f, DT)
	ok(w.grow > 0.0 and a.dome_hush.visible, "standing still raises the dome")
	ok(not a.dome_echo.visible, "the Hall of Echoes' is not there")
	ok(absf(a.dome_hush.position.x - w.dome_x) < 0.01, "it stands where the fight has it")
	ok(absf(a.dome_hush.scale.x - w.dome_r) < 0.01, "as wide as the fight has it")
	var small: float = a.dome_hush.scale.x
	var petal: float = a._hush_mat.get_shader_parameter("petal")
	eq(petal, 0.0, "plain before the awakening")
	_play(m, 240, false)
	ok(a.dome_hush.scale.x >= small, "it grows")
	h.armory.awake["hush"] = true
	m.world.update(f, DT)
	petal = a._hush_mat.get_shader_parameter("petal")
	ok(petal > 0.0, "awakened, its petals are drawn")
	# The shell has no floor: every face looks up or out.
	var arr: Array = a.dome_hush.mesh.surface_get_arrays(0)
	var ns: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var low: float = 1.0
	for n: Vector3 in ns:
		low = minf(low, n.y)
	ok(low > -0.01, "the shell is open below")
	# A falling shell meets it: the dome breaks, with its own look.
	var broke: bool = false
	Storms.volley(f, f.time())
	for i: int in 180:
		f.step()
		for ev: Dictionary in f.events:
			if ev["type"] == "vfx" and str(ev["source"]).begins_with("hushbreak"):
				broke = true
				var more: Dictionary = ev.get("more", {})
				ok(more.has("smashed"), "it says how it broke")
		m.world.note_events(f, f.events)
		m.world.update(f, DT)
	ok(broke, "a storm's shell shatters the dome")
	m.free()


## A union of the wider arsenal keeps both its weapons striking, so both must be seen as they are when awake.
func test_parts_of_wide_unions_are_seen() -> void:
	for row: Array in [[0, "u_spirit_kite"], [3, "u_shade_knives"], [4, "u_chord_cymbals"], [5, "u_loop_sealstamp"],
			[6, "u_ram_spear"], [0, "hookwhirl"]]:
		var hero: int = row[0]
		var id: String = row[1]
		var m: GameMain = _main(hero)
		var arm: Armory = m.fight.heroes[0].armory
		arm.fused[id] = true
		var shown: int = _play(m, 200, true)
		var d: HeldDraw = m.world.held
		match id:
			"u_spirit_kite":
				ok(d.model["gold"].n > 0 and m.world.arms.kite.n > 0, "the golden swords and the kites")
			"u_shade_knives":
				ok(d.armour.n > 0 and d.knife.n > 0, "the armoured clones and the ring of blades")
			"hookwhirl":
				eq(d.knife.n, 4, "the ring of blades")
			"u_chord_cymbals":
				ok(m.world.arms.aura.visible, "the chord's ring")
			_:
				var first: String = "loop" if hero == 5 else "ram"
				ok(ArmsDraw.state(m.fight.heroes[0], first) != null and shown > 0, "%s of %s (%d)" % [first, id, shown])
		m.free()
	var arm: Armory = _bare_armory()
	ok(not Wielded.has(arm, "spirit") and not Wielded.awake(arm, "spirit"), "nothing held, nothing seen")
	arm.fused["myriad"] = true
	ok(not Wielded.has(arm, "spirit"), "Myriad Swords draws its own swords, not its parts'")


static func _bare_armory() -> Armory:
	return Armory.new(FightData.shared(), StatSheet.new(), 0, 1)


func test_warm_up_shows_every_piece() -> void:
	var m: GameMain = _main(0)
	var a: ArmsDraw = m.world.arms
	a.warm(true)
	for b: ViewBatch in a._all:
		ok(b.mm.visible_instance_count >= 1, "every batch draws once")
	for n: MeshInstance3D in a._single:
		ok(n.visible, "every single piece draws once")
	a.warm(false)
	eq(a.shown(), 0, "and nothing stays")
	m.free()


## The game warms up behind the lobby before every session, with every piece shrunk to a speck: afterwards the pieces
## that are only moved (the beams, the chord's ring) must have their own size again.
func test_full_size_after_the_warm_up() -> void:
	for id: String in ["lantern", "dawn", "chord", "hush"]:
		var m: GameMain = _main(2 if id == "lantern" or id == "dawn" else 4)
		var a: ArmsDraw = m.world.arms
		m.world.prewarm()
		while m.world.warming > 0:
			m.world.warm_frame()
		for n: MeshInstance3D in a._single:
			eq(n.transform, Transform3D.IDENTITY, "the warm-up leaves nothing shrunk or moved")
		m.world.visible = true
		var ar: Armory = m.fight.heroes[0].armory
		if id == "dawn":
			ar.fused[id] = true
		else:
			ar.weapons[id] = 5
		_play(m, 240, false)
		var piece: MeshInstance3D = {"lantern": a.beam, "dawn": a.beam_dawn, "chord": a.aura, "hush": a.dome_hush}[id]
		if id == "hush":
			ok(piece.scale.x > 20.0, "the dome is as wide as its reach (%s)" % piece.scale)
		else:
			ok(piece.scale.is_equal_approx(Vector3.ONE), "%s has its full size (%s)" % [id, piece.scale])
		m.free()


## Myriad Swords Homecoming flies the modelled swords: gold home-comers and, every second volley of a three-star Lin
## Yue, a jade ring; none of them the plain dart.
func test_myriad_swords_fly_as_models() -> void:
	var m: GameMain = _main(0)
	m.fight.heroes[0].armory.fused["myriad"] = true
	var v: ShotView = m.world.shots
	var gold: int = 0
	var jade: int = 0
	var darts: int = 0
	for i: int in 60:
		_play(m, 8, false)
		gold = maxi(gold, v.swords["gold"].n)
		jade = maxi(jade, v.swords["jade"].n)
		darts = maxi(darts, v.blade.n)
		eq(v.swords["gold"].n, v.swords["gold-shell"].n, "each sword has its shell of qi")
	ok(gold >= 8 and jade >= 6, "golden and jade swords fly (%d, %d)" % [gold, jade])
	eq(darts, 0, "and no plain dart")
	m.free()


## Incense Censer: a censer and its haze for each zone, its smoke drawn, and the world's plain disc left out.
func test_incense_censer_is_drawn() -> void:
	for awake: bool in [false, true]:
		var m: GameMain = _main(4)
		var ar: Armory = m.fight.heroes[0].armory
		ar.weapons["censer"] = 5
		if awake:
			ar.awake["censer"] = true
		var a: ArmsDraw = m.world.arms
		var most: int = 0
		for i: int in 40:
			_play(m, 8, false)
			eq(a.censer.n, a.haze.n, "a haze for each censer")
			most = maxi(most, a.censer.n)
		ok(most > 0 and a.has_look("smoke"), "the censer stands (%d)" % most)
		m.free()


## What keeps the web build at 60 frames a second: light models, and batches Godot does not measure anew each frame.
func test_weapons_stay_cheap_to_draw() -> void:
	for id: String in WeaponModels.SPECS:
		var body: int = _tris(WeaponModels.mesh(id))
		var shell: int = _tris(WeaponModels.mesh(id, true))
		ok(body > 0 and body <= 2100, "%s: %d triangles" % [id, body])
		ok(shell > 0 and shell <= 1100, "%s's shell: %d triangles" % [id, shell])
	var m: GameMain = _main(3)
	var all: Array[ViewBatch] = []
	all.append_array(m.world.arms._all)
	for id: String in m.world.shots.own:
		all.append(m.world.shots.own[id])
	for id: String in m.world.shots.swords:
		all.append(m.world.shots.swords[id])
	for b: ViewBatch in all:
		ok(b.mm.custom_aabb.size.x > 1.0e5, "a box of its own")
	var ar: Armory = m.fight.heroes[0].armory
	for id: String in ["spirit", "hammer", "shade", "knives"]:
		ar.weapons[id] = 5
		ar.awake[id] = true
	_play(m, 240, false)
	var strokes: int = m.world.held.paint.n
	ok(strokes > 100 and strokes <= 560, "all four awakened weapons' strokes at once: %d pieces" % strokes)
	m.free()


static func _tris(m: Mesh) -> int:
	return int((m.surface_get_arrays(0)[Mesh.ARRAY_INDEX] as PackedInt32Array).size() / 3.0) if m != null else 0


func test_own_shot_shapes() -> void:
	var m: GameMain = _main(0)
	var v: ShotView = m.world.shots
	ok(not v.own.is_empty(), "shots with shapes of their own have batches")
	for id: String in v.own:
		ok((v.own[id] as ViewBatch).mm.mesh != null, "%s has its mesh" % id)
	m.free()
