extends PortTest
## The Ascent as its own mode (AscentMode, FightAscent.start_mode, RunBank): the looks the Renown ranks open, the
## checkpoints every five floors (only a checkpoint floor cleared is a start), the climb in the fight with no
## trial, no master and no Tribulation, and what the bank keeps.


func _fresh() -> Dictionary:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	return acc


## A rich account (every look open) whose best floor in look s is best.
func _climber(s: int, best: float) -> Dictionary:
	var acc: Dictionary = _fresh()
	acc["fame"] = 2000000.0
	((acc["ascent"] as Dictionary)["best"] as Array)[s] = best
	return acc


static func _answer(f: Fight) -> void:
	var h: FightHero = f.heroes[0]
	for k: int in 40:
		if h.hand.is_empty():
			if h.choices.is_empty():
				return
			var c: Dictionary = h.choices[0]
			if str(c.get("kind", "")) == "gift" or str(c.get("kind", "")) == "summit":
				return
			f.next_choice(0)
		if h.hand.is_empty() or not f.pick(0, 0):
			h.hand = []


func test_checkpoints_are_every_fifth_floor_cleared() -> void:
	eq(AscentMode.every(), 5, "a checkpoint every five floors")
	var want: Array = [[0.0, 0], [4.0, 0], [5.0, 5], [7.0, 5], [9.0, 5], [10.0, 10], [14.0, 10], [23.0, 20]]
	for w: Variant in want:
		var row: Array = w
		var best: float = row[0]
		var top: int = row[1]
		var acc: Dictionary = _climber(2, best)
		eq(AscentMode.top_checkpoint(acc, 2), top, "best floor %d: the highest start is after floor %d" % [roundi(best), top])
	var seven: Dictionary = _climber(0, 7.0)
	ok(AscentMode.can_start(seven, 0, 0), "floor 1 is always a start")
	ok(AscentMode.can_start(seven, 0, 5), "floor 5 cleared: floor 6 is a start")
	ok(not AscentMode.can_start(seven, 0, 7), "floor 7 cleared gives no start of its own")
	ok(not AscentMode.can_start(seven, 0, 6), "nor does floor 6")
	ok(not AscentMode.can_start(seven, 0, 10), "floor 10 is not reached")
	ok(not AscentMode.can_start(seven, 1, 5), "the checkpoint is the look's own: none in stage 2's look")
	ok(not AscentMode.can_start(seven, 0, -5), "no start below floor 1")


func test_the_renown_ranks_open_the_looks() -> void:
	var c: AccountContent = AccountContent.shared()
	var low: Dictionary = _fresh()
	ok(not AscentMode.any_open(low), "a fresh account has no Ascent")
	var at: int = Ranks.ascent_rank(0)
	var acc: Dictionary = _fresh()
	acc["fame"] = AccountNum.f((c.realms[at] as Dictionary)["need"])
	ok(AscentMode.look_open(acc, 0), "the first Ascent rank opens stage 1's look")
	ok(not AscentMode.look_open(acc, 1), "but not stage 2's")
	ok(AscentMode.can_start(acc, 0, 0), "with no stage cleared: the ranks alone open it")
	var top: Dictionary = _climber(0, 0.0)
	for s: int in 6:
		ok(AscentMode.look_open(top, s), "the highest rank opens look %d" % (s + 1))
	ok(not AscentMode.look_open(top, 6), "there are six looks")
	# Checkpoints are never the ranks': one reached stays a start at any rank that opens the look.
	((acc["ascent"] as Dictionary)["best"] as Array)[0] = 15.0
	ok(AscentMode.can_start(acc, 0, 15), "floor 15 cleared is a start at the first Ascent rank")


func test_the_run_starts_the_mode_only_from_a_start_the_account_has() -> void:
	var acc: Dictionary = _climber(3, 12.0)
	var st: Dictionary = RunBank.start(acc, 0, 3, 10)
	var a: Dictionary = st["ascent"]
	ok(AccountNum.truthy(a["open"]) and AccountNum.truthy(a["mode"]) and AccountNum.f(a["from"]) == 10.0, "from floor 10 in stage 4's look")
	ok(not AccountNum.truthy((RunBank.start(acc, 0, 3, 15)["ascent"] as Dictionary)["open"]), "not from floor 15")
	ok(not AccountNum.truthy((RunBank.start(acc, 0, 3)["ascent"] as Dictionary)["open"]), "a stage run has none")


func test_the_climb_begins_at_once_with_no_master_and_no_summit() -> void:
	var f: Fight = Fight.new(9, 2, 0, [["max", "=", 1000000000.0]])
	f.ascent_rules(true, 3.0, 0.0, false, false)
	f.ascent_mode(0)
	ok(f.asc.mode and f.asc.began and f.asc.phase == "interlude", "the climb's interlude")
	eq(f.master_at(), INF, "no master is due")
	for i: int in 60 * 3:
		f.step()
		_answer(f)
	eq(f.asc.phase, "wave", "straight to the first floor's wave, no summit")
	eq(f.asc.n, 1, "floor 1")
	for c: Dictionary in f.heroes[0].choices:
		ok(str(c.get("kind", "")) != "summit", "no summit is offered")
	for i: int in 60 * 60:
		f.step()
		_answer(f)
	ok(f.asc.phase == "guardian" or f.asc.phase == "cleared" or f.asc.phase == "rest", "the floor's guardian came: " + f.asc.phase)
	eq(f.master_fell, false, "no trial master")


func test_a_climb_from_a_checkpoint() -> void:
	var f: Fight = Fight.new(9, 0, 0, [["max", "=", 1000000000.0]])
	f.ascent_rules(true, 3.0, 0.0, false, false)
	var hp0: float = f.world.get_stat("foe_hp")
	f.ascent_mode(10)
	eq(f.asc.n, 10, "ten floors behind the start")
	eq(f.asc.cleared, 10, "counted as cleared")
	ok(absf(f.world.get_stat("foe_hp") - hp0 * Fight._power(1.2, 10)) < 1e-9, "foes as strong as on floor 10")
	var levels: int = 0
	for c: Dictionary in f.heroes[0].choices:
		if str(c.get("kind", "")) == "level":
			levels += 1
	eq(f.heroes[0].level, 21, "two levels for each floor behind it")
	ok(levels >= 1, "the level-ups wait to be picked")
	for i: int in 60 * 3:
		f.step()
		_answer(f)
	eq(f.asc.n, 11, "the climb begins on floor 11")
	var rec: Dictionary = f.asc.record()
	var rec_mode: bool = rec["mode"] == true
	var rec_from: float = AccountNum.f(rec["from"])
	ok(rec_mode and rec_from == 10.0, "the record says where it began")


func test_the_bank_keeps_the_best_floor_and_the_purse() -> void:
	var acc: Dictionary = _climber(1, 7.0)
	(acc["peril"] as Array)[1] = 2.0
	var st: Dictionary = RunBank.start(acc, 0, 1, 5)
	var f: Fight = Fight.new(9, 1, 0, [["max", "=", 1000000000.0]])
	f.ascent_rules(true, 3.0, 0.0, false, false)
	f.ascent_mode(5)
	for i: int in 60 * 3:
		f.step()
		_answer(f)
	# Floors 6, 7 and 8 cleared, then a fall on floor 9.
	for k: int in 3:
		f.asc._floor_clear(f)
		f.asc.n += 1
	f.asc.cleared = 8
	f.heroes[0].hp = 0.0
	f.heroes[0].lives = 0
	f.step()
	eq(f.result, "won", "the climb is over")
	var run: Dictionary = RunBank.summary(f, 0, st)
	eq(run["mode"], "ascent", "an Ascent mode run")
	eq(run["won"], false, "with no trial won")
	# What end-of-run drops read: the start, the highest floor cleared, floor by floor, kills by kind.
	eq(run["ascent_from"], 5.0, "the run began at the checkpoint 5")
	eq(run["ascent_top"], 8.0, "and cleared up to floor 8")
	eq(run["ascent_floors_cleared"], 3.0, "three floors cleared this run")
	eq(JsJson.write(run["ascent_floors"]), JsJson.write([{"floor": 6.0, "guardian_down": true}, {"floor": 7.0, "guardian_down": true},
		{"floor": 8.0, "guardian_down": true}, {"floor": 9.0, "guardian_down": false}]), "floor by floor: 6 to 8 cleared, 9 not")
	eq(run["stage_number"], 2.0, "in stage 2's look")
	eq(run["tribulation"], 0.0, "with no Tribulation")
	eq(AccountNum.f(run["kills_grunts"]) + AccountNum.f(run["kills_elites"]) + AccountNum.f(run["kills_bosses"]), run["kills"],
			"grunts, elites and bosses make the kills")
	var r: AccountActions.Result = RunBank.bank(acc, AccountCtx.new(RngStream.new(3), "2026-12-21", 0.0), run)
	var a: Dictionary = r.account
	eq(a["wins"], acc["wins"], "no win is counted")
	eq(a["peril"], acc["peril"], "no Tribulation opens")
	var rec: Dictionary = a["ascent"]
	eq((rec["best"] as Array)[1], 8.0, "the best floor in stage 2's look is 8")
	eq(rec["floors"], AccountNum.f((acc["ascent"] as Dictionary)["floors"]) + 3.0, "three floors climbed past the checkpoint")
	eq(rec["climbs"], AccountNum.f((acc["ascent"] as Dictionary)["climbs"]) + 1.0, "one climb")
	eq(AscentMode.top_checkpoint(a, 1), 5, "floor 8 cleared: the checkpoint is still 5")
	var v: Dictionary = r.value
	var asc: Dictionary = v["ascent"]
	ok(AccountNum.f((asc["purse"] as Dictionary)["jade"]) > 0.0, "the floors paid a purse")
	var fell: bool = asc["fell"] == true
	ok(AccountNum.f((asc["kept"] as Dictionary)["jade"]) > 0.0 and fell, "part of it kept after the fall")
	# The save keeps the best floor through a write and a read.
	var again: Dictionary = SaveClean.new().read(JsJson.write(a)).account
	eq(((again["ascent"] as Dictionary)["best"] as Array)[1], 8.0, "the best floor is saved")
	# Floor 10 cleared opens the checkpoint 10.
	var b: Dictionary = a.duplicate(true)
	((b["ascent"] as Dictionary)["best"] as Array)[1] = 10.0
	ok(AscentMode.can_start(b, 1, 10), "floor 10 cleared: a climb may begin on floor 11")


func test_a_master_no_longer_opens_the_climb() -> void:
	var acc: Dictionary = _climber(0, 0.0)
	var st: Dictionary = RunBank.start(acc, 0, 0)
	var f: Fight = Fight.new(3, 0, 0, [["max", "=", 1000000000.0]])
	var a: Dictionary = st["ascent"]
	f.ascent_rules(AccountNum.truthy(a["open"]), 3.0, 0.0, false, false)
	ok(not f.asc.open, "the Ascent is not offered when a stage's master falls")
	ok(not f.asc.gate(f, null), "the master's fall ends the run as before")
