extends PortTest
## The point remains visible and interactive independently of the branch and totals list.

func test_chart_pins_the_point_on_both_tabs() -> void:
	var m: GameMain = (load("res://view/main.tscn") as PackedScene).instantiate() as GameMain
	m.account = SaveClean.new().fresh()
	m.account_rng = RngStream.new(4242)
	m.settings = GameSettings.new()
	m.setup()
	var l: Lobby = m.menu
	l.open_page("tree")
	for branch: String in ["", "blade"]:
		LobbyChart.show_layer(l, branch)
		var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage
		var detail: VBoxContainer = st.detail
		ok(not st.sidebar.is_ancestor_of(detail), "scrolling the branches leaves the point in sight")
		ok(st.sidebar.is_ancestor_of(l.find_button("刃 Blade")), "branches are in the independent list")
		var id: String = "blade_t3_1" if branch == "" else "blade_p1"
		var target: Button = st.points[id]
		target.pressed.emit()
		ok(st.detail == detail and st.points[id] == target, "selection keeps the same panel and button")
		var sealed: Button = l.find_button("Sealed")
		ok(sealed != null and detail.is_ancestor_of(sealed) and sealed.disabled, "a locked point shows its reason in the panel")
		ok(sealed != null and sealed.autowrap_mode == TextServer.AUTOWRAP_WORD_SMART, "the price and reason can wrap")
	m.free()
