extends PortTest


func test_desktop_grows_the_canvas_and_the_type_together() -> void:
	eq(GameMain.ui_canvas(Vector2(1280, 720)), Vector2i(1280, 720), "reference window")
	eq(GameMain.ui_canvas(Vector2(1600, 900)), Vector2i(1440, 810), "roomier laptop")
	eq(GameMain.ui_canvas(Vector2(1920, 1080)), Vector2i(1600, 900), "full HD")
	eq(GameMain.ui_canvas(Vector2(3840, 2160)), Vector2i(1600, 900), "bounded on a large monitor")
	eq(GameMain.ui_canvas(Vector2(2560, 720)), Vector2i(1280, 720), "ultrawide respects height")
	eq(GameMain.ui_canvas(Vector2(1024, 1024)), Vector2i(1280, 720), "square respects width")


func test_short_windows_allow_more_room_for_touch_targets() -> void:
	eq(GameMain.ui_canvas(Vector2(844, 390)), Vector2i(1280, 600), "landscape phone")
	eq(GameMain.ui_canvas(Vector2(1024, 600)), Vector2i(1280, 660), "short tablet")
	var hud: FightHud = FightHud.new()
	hud.root.set_anchors_preset(Control.PRESET_TOP_LEFT)
	var pause: Control = hud.pause_cols[0].get_parent().get_parent() as Control
	var results: Control = hud.result_cols[0].get_parent().get_parent() as Control
	hud.root.size = Vector2(1298, 600)
	hud.root.resized.emit()
	eq(pause.custom_minimum_size.y, 210.0, "pause gives actions room")
	eq(results.custom_minimum_size.y, 290.0, "results give actions room")
	hud.root.size = Vector2(1600, 900)
	hud.root.resized.emit()
	eq(pause.custom_minimum_size.y, 330.0, "pause restores the full list")
	eq(results.custom_minimum_size.y, 410.0, "results restore the full list")
	hud.free()
