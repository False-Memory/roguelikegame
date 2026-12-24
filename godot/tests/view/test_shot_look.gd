extends PortTest
## The shots and status marks in the fight (ShotView, data/view/shot_look.json): every look a weapon gives its shot
## is in the table, each kind of shot is drawn with its parts, a foe's shot as its missile, the marks of burn,
## venom, ice and chill over a foe, and drawing never changes the fight.

## Every look name the weapons give their shots (fight/arms*.gd).
const LOOKS: Array[String] = ["blade", "knife", "dragon", "talisman", "sunseal", "petal", "bloom",
		"thorn", "wave", "crescent", "myriad", "steel", "bluefire"]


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
	parts.append("%d|%d|%d|%.9f|%.9f|%.9f|%d|%d" % [f.steps, f.rng.state, f.rng.draws, h.x, h.y, h.hp,
			f.hero_shots.size(), f.attacks.size()])
	for e: Foe in f.foes:
		parts.append("%d:%.9f,%.9f,%.9f,%s,%s" % [e.id, e.x, e.y, e.hp, e.dead, e.gone])
	for a: Attack in f.hero_shots:
		parts.append("s%.9f,%.9f,%.9f,%s" % [a.x, a.y, a.life, a.ended])
	return "/".join(parts)


func test_every_shot_look_is_in_the_table() -> void:
	var v: ShotView = ShotView.new()
	var shots: Dictionary = ViewData.part(ViewData.read(ShotView.DATA), "shots")
	for id: String in LOOKS:
		ok(shots.has(id), "the look %s is in the table" % id)
	var s: Attack = Attack.new()
	s.look = "no-such-look"
	ok(v.look_of(s) == v.look_of(_shot("blade", "")), "an unknown look is drawn as a blade")
	s.look = "thorn"
	s.source = "briar"
	var briar: ShotView.Look = v.look_of(s)
	s.source = "thorn"
	ok(briar != v.look_of(s), "the briar's thorns have their own look")
	var f: Attack = Attack.new()
	f.source = "volley"
	eq(v.foe_look_of(f), "leaf", "a master's volley is leaves")
	f.source = "blink"
	eq(v.foe_look_of(f), "shard", "a blink's ring is shards")
	f.source = "arrow"
	eq(v.foe_look_of(f), "arrow", "an archer's shot is an arrow")
	v.free()


static func _shot(look: String, source: String) -> Attack:
	var s: Attack = Attack.new()
	s.look = look
	s.source = source
	return s


func test_shots_are_drawn_with_their_parts() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 3)
	var f: Fight = m.fight
	var w: WorldView = m.world
	var h: FightHero = f.heroes[0]
	f.hero_shots.clear()
	f.attacks.clear()
	# The test puts shots in flight (the view only reads them).
	for i: int in LOOKS.size():
		var s: Attack = Arms.shoot(f, h, h.x + 40.0 * i, h.y + 60.0, 0.3 * i, 300.0, 1.0, 10.0, 0.0, LOOKS[i], 0,
				LOOKS[i])
		ok(s != null, "a %s shot is put in flight" % LOOKS[i])
	ArmsCommon.lob(f, h, h.x, h.y, h.x + 200.0, h.y, 1.0, 20.0, "gourd", "gourd")
	f.shoot(h.x - 100.0, h.y, 0.0, 300.0, 1.0, "arrow")
	f.shoot(h.x - 100.0, h.y + 50.0, 0.0, 300.0, 1.0, "volley")
	f.shoot(h.x - 100.0, h.y - 50.0, 0.0, 300.0, 1.0, "blink")
	var before: String = _fingerprint(f)
	w.update(f, 0.016)
	eq(_fingerprint(f), before, "drawing the shots changes nothing in the fight")
	var sv: ShotView = w.shots
	eq(sv.shown_shots, LOOKS.size() + 4, "every shot is drawn")
	ok(sv.blade.n >= 2 * 4, "the blades with their ink outlines (%d)" % sv.blade.n)
	eq(sv.swords["gold"].n, 1, "a sword of Myriad Swords is the modelled one")
	ok(sv.trail.n >= 10, "the trails (%d)" % sv.trail.n)
	ok(sv.glow.n >= 8, "the glows (%d)" % sv.glow.n)
	ok(sv.solid.n >= 3, "the hilts, talismans and fletching (%d)" % sv.solid.n)
	# Off: the plain balls of before.
	var balls: int = w.ball.n
	sv.on = false
	w.update(f, 0.016)
	eq(sv.shown_shots, 0, "off: no shots drawn by the shot view")
	eq(sv.blade.n, 0, "off: no blades")
	ok(w.ball.n != balls, "off: the shots are plain balls again")
	m.free()


func test_status_marks_show_over_the_foes() -> void:
	var m: GameMain = _main()
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 3)
	var f: Fight = m.fight
	var w: WorldView = m.world
	var h: FightHero = f.heroes[0]
	var burning: Foe = f.spawn("bandit", false, 0.0, true)
	var frozen: Foe = f.spawn("bandit", false, 1.0, true)
	var poisoned: Foe = f.spawn("bandit", false, 2.0, true)
	var chilled: Foe = f.spawn("bandit", false, 3.0, true)
	for e: Foe in [burning, frozen, poisoned, chilled]:
		e.x = h.x + 120.0
		e.y = h.y
		ok(Afflict.track(f, e), "the foe is on the fight's list of the afflicted")
	burning.statuses.put("burn", 2.0, 1.0)
	frozen.statuses.put("ice", 2.0)
	poisoned.statuses.put("venom", 2.0, 9.0)
	chilled.statuses.put("chill", 2.0)
	var before: String = _fingerprint(f)
	w.update(f, 0.016)
	eq(_fingerprint(f), before, "drawing the marks changes nothing in the fight")
	var sv: ShotView = w.shots
	eq(sv.shown_marks, 4, "each afflicted foe has its marks")
	eq(sv.flame.n, 2, "a burning foe: a flame and its core")
	eq(sv.shard.n, 3, "a frozen foe: three ice shards")
	burning.burn_src = "wildfire"
	w.update(f, 0.016)
	eq(sv.flame.n, 2, "wildfire burns too (blue)")
	m.free()
