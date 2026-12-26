extends PortTest


func test_pause_panes_and_stat_values() -> void:
	var hud: FightHud = FightHud.new()
	var f: Fight = Fight.new(12, 0, 0)
	hud.show_pause(f, 54)
	var areas: Array[Node] = []
	for col: VBoxContainer in hud.pause_cols:
		var pane: Node = col.get_parent()
		ok(pane is ScrollContainer and not areas.has(pane), "each pane scrolls independently")
		areas.append(pane)
	var stats: VBoxContainer = hud.pause_cols[1]
	var rows: Array = FightText.stat_rows(f)
	var at: int = 0
	for item: Node in stats.get_children():
		if item is HBoxContainer:
			var label: Label = item.get_child(0) as Label
			var value: Label = item.get_child(1) as Label
			eq(label.text, rows[at][0], "stat label")
			eq(value.text, rows[at][1], "stat value")
			eq(value.horizontal_alignment, HORIZONTAL_ALIGNMENT_RIGHT, "numeric column aligns right")
			at += 1
	eq(at, rows.size(), "all stats visible")
	hud.show_pause(f, 55)
	eq(hud.pause_cols[0].find_children("*", "GlyphIcon", true, false).size(), 1, "reopening keeps one starter icon")
	hud.free()
