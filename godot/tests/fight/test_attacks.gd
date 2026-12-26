extends PortTest
## Attacks, damage, Wind Step and how each kind of foe moves (godot/fight/attack.gd, foe_ai.gd, Fight.deal).


func _fight(seed32: int, stage_i: int = 0, mods: Array = []) -> Fight:
	var all: Array = [["max", "=", 1000000000.0]]
	all.append_array(mods)
	var f: Fight = Fight.new(seed32, stage_i, 0, all)
	_unarmed(f)
	for e: Foe in f.foes:
		f.vanish(e)
	f.foes.clear()
	return f


func _steps(f: Fight, n: int, log: Array[Dictionary]) -> void:
	for i: int in n:
		f.step()
		log.append_array(f.events)


func _count(log: Array[Dictionary], type: String, source: String = "") -> int:
	var c: int = 0
	for ev: Dictionary in log:
		if ev["type"] == type and (source == "" or ev["source"] == source):
			c += 1
	return c


func test_deal_crit_and_record() -> void:
	var f: Fight = _fight(1, 0, [["crit", "=", 1.0], ["dmg_mul", "=", 2.0]])
	var e: Foe = f.spawn("guard", false, NAN, false, 400.0, 0.0)
	var hp: float = e.hp
	eq(f.deal(e, 10.0, "test"), 30.0, "10 x 2 x 1.5 for a sure critical hit")
	eq(e.hp, hp - 30.0, "taken off its health")
	eq(f.damage_by["test"], 30.0, "recorded by source")
	var g: Fight = _fight(1, 0, [["crit", "=", 0.0]])
	var b: Foe = g.spawn("bandit", false, NAN, false, 400.0, 0.0)
	eq(g.deal(b, 100.0, "test"), 100.0, "no critical hit at 0 chance")
	ok(b.dead, "a foe at 0 health dies")
	eq(g.damage_by["test"], b.max_hp, "only the health it had counts as damage done")
	eq(g.kills, 1, "a kill")
	g.deal(b, 1.0, "test")
	eq(g.hits_by["test"], 1, "no repeat hit on a dead foe")
	eq(g.kills_by["test"], 1, "only the killing source gets a kill")
	ok(f.kills_by.is_empty(), "counters belong to the run")
	var h: FightHero = g.heroes[0]
	h.hp = h.stats.get_stat("max") - 2.0
	g.heal(h, 100.0, "bell")
	g.heal(h, 100.0, "bell")
	eq(g.support_by["bell"]["HP restored"], 2.0, "overhealing is excluded")


func test_passive_heal_and_ward_credit() -> void:
	var f: Fight = _fight(1)
	var h: FightHero = f.heroes[0]
	ok(h.armory.grant("dew"), "take Spring Dew at full health")
	f._armory_events(h)
	eq(f.support_by["dew"]["HP restored"], 20.0, "only the increase in maximum health can be restored")
	f.start_ward()
	ok(h.armory.grant("shield"), "take the shield while a rank ward is already up")
	f._armory_events(h)
	f.hurt(h, 10.0)
	ok(not f.support_by.has("shield"), "the existing rank ward belongs to no art")
	h.ward_t = 0.0
	f.step()
	h.inv = 0.0
	f.hurt(h, 10.0)
	f.hurt(h, 10.0)
	eq(f.support_by["shield"]["Ward blocks"], 1.0, "the shield gets its own recharge once")


func test_wind_step() -> void:
	var f: Fight = _fight(2)
	var h: FightHero = f.heroes[0]
	f.set_move(0, 1.0, 0.0)
	f.step()
	var x0: float = h.x
	ok(f.dash(0), "a Wind Step with a charge ready")
	ok(not f.dash(0), "no second one without a charge")
	eq(h.inv, 0.32, "a moment of not being hurt")
	for i: int in 11:
		f.step()
	# 11 steps of 1/60 s are inside 0.17 s, as in the JavaScript game: 11 x 820 / 60 = 150.3.
	ok(h.x - x0 > 150.0 and h.x - x0 < 151.0, "about 150 units in 0.17 s (%s)" % [h.x - x0])
	for i: int in 125:
		f.step()
	eq(h.charges, 1, "the charge is back after 2.2 s")


func test_knockback_fades() -> void:
	var f: Fight = _fight(3)
	var e: Foe = f.spawn("guard", false, NAN, false, 300.0, 0.0)
	f.knock(e, 0.0, 0.0, 40.0)
	var k0: float = e.kx
	eq(k0, 400.0, "force x 10, straight away from the source")
	var x0: float = e.x
	var log: Array[Dictionary] = []
	_steps(f, 5, log)
	ok(e.x > x0 + 10.0, "the push moves it back (%s -> %s)" % [x0, e.x])
	_steps(f, 55, log)
	ok(e.kx == 0.0, "and fades out")
	var el: Foe = f.spawn("guard", true, NAN, false, f.heroes[0].x + 300.0, f.heroes[0].y)
	f.knock(el, f.heroes[0].x, f.heroes[0].y, 40.0)
	eq(el.kx, 200.0, "elites are pushed half as hard")


func test_hero_attacks_hit_foes() -> void:
	var f: Fight = _fight(4, 0, [["crit", "=", 0.0]])
	var a: Foe = f.spawn("guard", false, NAN, false, 200.0, 0.0)
	var b: Foe = f.spawn("guard", false, NAN, false, 260.0, 0.0)
	var s: Attack = Attack.new()
	s.side = Attack.Side.HERO
	s.shape = Attack.Shape.SHOT
	s.vx = 600.0
	s.r = 8.0
	s.life = 1.0
	s.dmg = 5.0
	s.pierce = 1
	s.source = "test-shot"
	s.status = "slow"
	s.status_secs = 2.0
	f.add_attack(s)
	var log: Array[Dictionary] = []
	_steps(f, 40, log)
	eq(_count(log, "hit", "test-shot"), 2, "a shot that pierces once hits two foes")
	ok(a.statuses.has("slow") and b.statuses.has("slow"), "and slows both")
	var ring: Attack = Attack.new()
	ring.side = Attack.Side.HERO
	ring.shape = Attack.Shape.RING
	ring.grow = 400.0
	ring.max_r = 500.0
	ring.band = 10.0
	ring.dmg = 3.0
	ring.source = "test-ring"
	f.add_attack(ring)
	_steps(f, 90, log)
	var on_ab: int = 0
	for ev: Dictionary in log:
		if ev["type"] == "hit" and ev["source"] == "test-ring" and (ev["foe"] == a or ev["foe"] == b):
			on_ab += 1
	eq(on_ab, 2, "a ring hits each foe once")
	ok(f.attacks.is_empty(), "finished attacks leave the list")


func test_archer_keeps_distance_and_shoots() -> void:
	var f: Fight = _fight(5)
	var e: Foe = f.spawn("archer", false, NAN, false, 300.0, 0.0)
	var log: Array[Dictionary] = []
	_steps(f, 60 * 5, log)
	ok(e.x > 249.0 and e.x <= 340.0, "stays between 250 and 340 (%s)" % [e.x])
	ok(_count(log, "hurt", "arrow") >= 1, "its arrows hurt the hero")
	ok(_count(log, "hurt", "archer") == 0, "without touching")


func test_rival_duels() -> void:
	var f: Fight = _fight(6)
	var e: Foe = f.spawn("rival", false, NAN, false, 300.0, 0.0)
	var phases: Dictionary = {}
	for i: int in 60 * 8:
		f.step()
		phases[e.phase] = true
	eq(phases.size(), 4, "chase, aim, dash and rest")
	ok(f.heroes[0].hp < 1000000000.0, "and it hurts")


func test_riders_ride_their_lane_and_leave() -> void:
	var f: Fight = _fight(7)
	var r: Foe = f.spawn("rider", false, NAN, false, -500.0, 300.0)
	r.ev = true
	r.lane_dx = 1.0
	r.life = 1.0
	f.step()
	eq(r.y, 300.0, "straight along the lane")
	ok(r.x > -500.0, "forward")
	for i: int in 60:
		f.step()
	ok(r.gone, "and leaves when its time is up")
	eq(f.kills, 0, "which is not a kill")


func test_every_master_uses_its_move() -> void:
	var want: Array[String] = ["volley", "quake", "blink", "whirl", "cross", "cavalry"]
	for st: int in 6:
		var f: Fight = _fight(20 + st, st)
		f.master = f.spawn("master", false, NAN, false, 300.0, 0.0)
		var log: Array[Dictionary] = []
		# Held where it stands: walking onto the hero, its touch would keep the hero in the safe moment after a hit.
		for i: int in 60 * 15:
			f.master.x = 300.0
			f.master.y = 0.0
			f.step()
			log.append_array(f.events)
		var fired: int = _count(log, "fire", want[st])
		ok(fired >= 1, "stage %d's master uses %s (%d times in 15 s)" % [st + 1, want[st], fired])
		eq(f.master.spec["attack"], want[st], "stage %d's master" % (st + 1))
		if want[st] == "cavalry":
			var riders: int = 0
			for ev: Dictionary in log:
				if ev["type"] == "spawn" and (ev["foe"] as Foe).kind.name == "rider":
					riders += 1
			ok(riders >= 12, "riders charge down three lanes (%d)" % riders)
		elif want[st] != "blink":
			ok(_count(log, "hurt", want[st]) >= 1, "%s hurts a hero who stands still" % want[st])


func test_revive_strikes_around() -> void:
	var f: Fight = Fight.new(8, 0, 0, [["lives", "=", 1.0], ["crit", "=", 0.0]])
	_unarmed(f)
	var h: FightHero = f.heroes[0]
	var near: Foe = f.spawn("bandit", false, NAN, false, 100.0, 0.0)
	f.hurt(h, 100000.0)
	eq(h.lives, 0, "the extra life is used")
	ok(near.dead, "a foe nearby is struck down")
	ok(f.damage_by.has("revive"), "by the revive")


func test_master_health_follows_damage() -> void:
	var f: Fight = _fight(9, 0, [["crit", "=", 0.0]])
	eq(f.spawn("master", false, NAN, false, 600.0, 0.0).hp, 2300.0, "2300 with no damage done")
	var dummy: Foe = f.spawn("warden", true, NAN, false, -900.0, 0.0)
	dummy.hp = 1.0e12
	for s: int in 35:
		for i: int in 60:
			f.step()
		f.deal(dummy, 10000.0, "test")
	ok(f.dps30() > 9000.0, "about 10,000 a second (%s)" % [f.dps30()])
	eq(f.spawn("master", false, NAN, false, 600.0, 0.0).hp, 3450.0, "raised, at most 1.5 x at tribulation 0")


# These tests are about moving, touching and the foes' own attacks: the hero holds no weapon, so nothing it fires
# changes what they measure (the weapons are tested in test_weapons.gd).
func _unarmed(f: Fight) -> void:
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()
