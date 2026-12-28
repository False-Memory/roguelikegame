extends PortTest
## The fight's bars and Wind Step, the results' run log and graph, and the results' tiles.


func _main() -> GameMain:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.account = {}
	m.setup()
	m.scripted = true
	m.start_fight(0, 0, 0, 51)
	return m


func test_vital_bar_keeps_a_trail_of_the_blow() -> void:
	var b: VitalBar = VitalBar.make("bar_hp", 200.0, 20.0, true)
	b.restart(1.0)
	b.set_share(0.4, 0.1)
	eq(b.share, 0.4, "the fill drops at once")
	ok(b.trail > 0.9 and b.trail < 1.0, "the trail follows")
	b.set_share(0.4, 10.0)
	eq(b.trail, 0.4, "and never passes the fill")
	b.set_share(0.7)
	eq(b.trail, 0.7, "healing takes the trail along")
	b.restart(1.0)
	eq(b.trail, 1.0, "a new fight has no trail")
	b.free()


func test_wind_step_tells_when_it_changed() -> void:
	var w: WindStep = WindStep.new()
	ok(w.show_state(2, 3, 1.5, 4.0), "a charge spent")
	ok(not w.show_state(2, 3, 1.5, 4.0), "the same again draws nothing")
	eq(w.full, 3, "three charges")
	w.free()


func test_every_mark_has_a_picture() -> void:
	var marks: Dictionary = GlyphIcon.icons()["marks"]
	for name: Variant in marks:
		ok(GlyphIcon.mark_picture(str(name)) != null, "picture of the mark " + str(name))


func test_run_log_thins_itself_and_joins_stretches() -> void:
	var m: GameMain = _main()
	var l: RunLog = RunLog.new()
	for i: int in 1000:
		m.fight.steps = roundi(float(i) * 2.0 / m.fight.dt)
		m.fight.damage_total = float(i) * 200.0
		l.sample(m.fight)
	ok(l.t.size() < RunLog.MAX, "a long run keeps few samples: %d" % l.t.size())
	eq(l.t[0], 0.0, "from its start")
	m.fight.steps += roundi(1.0 / m.fight.dt)
	l.sample(m.fight, true)
	_near(l.t[l.t.size() - 1], m.fight.time(), "the end is always taken")
	var rows: Array[Dictionary] = l.stretches(60)
	ok(rows.size() <= 60 and rows.size() > 25, "%d stretches" % rows.size())
	_near(AccountNum.f(rows[0]["dps"]), 100.0, "damage a second")
	_near(AccountNum.f(rows[rows.size() - 1]["t1"]), m.fight.time(), "to the run's end")
	var one: RunLog = RunLog.new()
	for at: float in [0.0, 2.0, 4.0, 4.1]:
		m.fight.steps = roundi(at / m.fight.dt)
		m.fight.damage_total = 0.0 if at < 4.1 else 410.0
		one.sample(m.fight, at > 4.0)
	rows = one.stretches(60)
	eq(rows.size(), 2, "the last moment joins the stretch before it")
	_near(AccountNum.f(rows[1]["dps"]), 410.0 / 2.1, "so one last blow is no spike")
	_done(m)


func _near(a: float, b: float, what: String) -> void:
	ok(absf(a - b) < 0.01, "%s (got %f, expected %f)" % [what, a, b])


func test_chart_scale() -> void:
	eq(RunChart.nice_top(0.0), 1.0, "nothing")
	eq(RunChart.nice_top(180.0), 200.0, "180")
	eq(RunChart.nice_top(2300.0), 2500.0, "2300")
	eq(RunChart.nice_top(7000.0), 10000.0, "7000")


func test_results_show_the_gear_and_the_graph() -> void:
	var m: GameMain = _main()
	m.fight.damage_by = {"sword": 750.0, "gear": 250.0}
	m.fight.damage_total = 1000.0
	var rows: Array[Dictionary] = FightText.damage_rows(m.fight)
	eq(rows.size(), 2, "both sources")
	_near(AccountNum.f(rows[0]["share"]), 0.75, "the largest first")
	m.hud.run_log.clear()
	m.hud.run_log.sample(m.fight)
	m.fight.steps = roundi(10.0 / m.fight.dt)
	m.hud.run_log.sample(m.fight)
	m.fight.steps = roundi(20.0 / m.fight.dt)
	var kept: Dictionary = AccountRolls.make_item(m.account, RngStream.new(5), 2.0, 3.0)
	kept["id"] = 1.0
	var lost: Dictionary = kept.duplicate(true)
	lost["id"] = 2.0
	m.hud.show_result(m.fight, {"jade": 1.0, "items": [kept, lost], "salvaged": [lost], "salvageStones": 3.0, "shards": [2.0]}, m.account)
	var text: String = FightHud.panel_text(m.hud.result_panel)
	ok(text.contains("Equipment found") and text.contains("Salvaged"), "kept and salvaged gear")
	eq(text.count(str(kept["name"])), 2, "each named once")
	ok(text.contains("+2\n"), "the shards")
	ok(_has(m.hud.result_cols[1], func(n: Node) -> bool: return n is RunChart), "the graph is drawn")
	m.hud.show_result(m.fight, {}, m.account)
	eq(m.hud.result_tally.get_child_count(), 6, "shown again: no tiles left from before")
	_done(m)


func _has(n: Node, test: Callable) -> bool:
	if test.call(n):
		return true
	for c: Node in n.get_children():
		if _has(c, test):
			return true
	return false


func _done(m: GameMain) -> void:
	m.free()
