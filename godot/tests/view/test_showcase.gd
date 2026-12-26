extends PortTest
## The lobby's scene (view/lobby/hero_showcase.gd, hero_models.gd, lobby_scenery.gd): every hero's figure comes
## from data, the portrait stands in while the model loads and when it cannot be had (and it is asked for again
## later), a drag turns the figure and a fling fades, the idle motion comes back, the figure never takes the menu's
## clicks and a finger dragged on it turns it rather than scrolling the page. Headless: the model is read on a worker
## thread from the repository's assets/heroes, and nothing is drawn.


func _main(acc: Dictionary = {}) -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.account = acc
	m.setup()
	m.scripted = true
	return m


## Polls hm until nothing is on its way (at most 30 s).
func _wait(hm: HeroModels) -> void:
	var until: int = Time.get_ticks_msec() + 30000
	while hm.loading() > 0 and Time.get_ticks_msec() < until:
		OS.delay_msec(2)
		hm.poll()


## A showcase outside the tree with hero i's model loaded (kind k).
func _loaded(i: int, k: String) -> HeroShowcase:
	var sc: HeroShowcase = HeroShowcase.new()
	sc.load_outside = true
	sc.show_hero(i, k, false)
	_wait(sc.models)
	sc.place(Rect2(0, 0, 300, 349), Rect2(0, 0, 300, 349), Rect2(0, 0, 300, 349), 1.0)
	return sc


func _free(sc: HeroShowcase) -> void:
	sc.grip.free()
	sc.free()


func test_every_hero_has_a_figure_from_data() -> void:
	var dir: String = ProjectSettings.globalize_path("res://").path_join("../assets/heroes").simplify_path()
	for i: int in TestAccount.heroes().size():
		var n: String = TestAccount.hero_name(i)
		var f: String = LobbyScene.hero_model(i)
		ok(f.ends_with(".glb"), "%s names a model file (%s)" % [n, f])
		ok(FileAccess.file_exists(dir.path_join(f)), "%s's model is in assets/heroes" % n)
		eq(LobbyScene.hero_clip(i), "Idle", "%s plays the idle clip" % n)
		var raw: Variant = TestAccount.hero(i).get("leaves", null)
		ok(raw is Array and (raw as Array).size() == 3, "%s has three leaf colours" % n)
		for c: Variant in (raw as Array if raw is Array else []):
			ok(Color.html_is_valid(str(c)), "%s's leaf colour %s is a colour" % [n, str(c)])
	var kinds: Dictionary = LobbyScene.part("kinds", LobbyScene.part("showcase"))
	ok(kinds.has("court") and kinds.has("hero"), "both places the figure stands are in lobby_scene.json")
	eq(LobbyScene.num(LobbyScene.part("hero", kinds), "spin", 0.0), 0.38, "the Wanderers figure turns by itself (r3lobby.js)")
	eq(LobbyScene.num(LobbyScene.part("court", kinds), "spin", 1.0), 0.0, "the Courtyard figure sways and does not turn")


func test_a_model_is_made_ready() -> void:
	var hm: HeroModels = HeroModels.new()
	var m: HeroModels.Model = HeroModels.read_file(hm.folders, LobbyScene.hero_model(2), "Idle")
	ok(m != null, "Shen Wu's model reads")
	if m != null:
		# The browser game measures Shen Wu at top 67.7, reach 40.0 (r3lMeasure; its reach from the staff's box).
		ok(m.top > 65.0 and m.top <= HeroModels.HEIGHT + 0.01, "scaled to %s tall at rest, measured posed (%f)" % [HeroModels.HEIGHT, m.top])
		ok(m.bot <= 0.0 and m.bot > -1.5, "its posed feet on the ground (%f)" % m.bot)
		ok(m.reach > 30.0 and m.reach < 42.0, "its reach measured, the staff included (%f)" % m.reach)
		ok(m.side > 10.0 and m.side <= m.reach, "and how far it reaches to the side facing the camera (%f)" % m.side)
		eq(m.player.get_animation("Idle").loop_mode, Animation.LOOP_LINEAR, "the idle clip loops")
		var mats: int = 0
		for n: Node in m.root.find_children("*", "MeshInstance3D", true, false):
			var mi: MeshInstance3D = n
			for s: int in mi.mesh.get_surface_count():
				var mat: StandardMaterial3D = mi.get_surface_override_material(s) as StandardMaterial3D
				ok(mat != null and mat.normal_enabled and mat.cull_mode == BaseMaterial3D.CULL_DISABLED, "every surface is drawn with the one lit material")
				if mat != null and mat.albedo_texture != null:
					ok(mat.albedo_texture.get_image().has_mipmaps(), "its picture has mipmaps")
				mats += 1
		ok(mats >= 2, "the body and the weapon (%d surfaces)" % mats)
		m.root.free()
	ok(HeroModels.read_file(hm.folders, "nobody.glb", "Idle") == null, "a missing model is null")
	hm.free()


## Every hero's every surface is drawn by the one shader the warm-up compiles (HeroModels.lit): a surface whose
## material asked for anything else would compile another when first drawn, a stall of seconds in a web build.
func test_every_hero_is_drawn_by_the_one_warmed_shader() -> void:
	var hm: HeroModels = HeroModels.new()
	for i: int in TestAccount.heroes().size():
		var m: HeroModels.Model = HeroModels.read_file(hm.folders, LobbyScene.hero_model(i), "Idle")
		ok(m != null, "%s's model reads" % TestAccount.hero_name(i))
		if m == null:
			continue
		var odd: PackedStringArray = []
		for n: Node in m.root.find_children("*", "MeshInstance3D", true, false):
			var mi: MeshInstance3D = n
			for s: int in mi.mesh.get_surface_count():
				var mat: StandardMaterial3D = mi.get_surface_override_material(s) as StandardMaterial3D
				if mat == null or not mat.normal_enabled or mat.cull_mode != BaseMaterial3D.CULL_DISABLED \
						or mat.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED \
						or mat.metallic_texture_channel != BaseMaterial3D.TEXTURE_CHANNEL_BLUE \
						or mat.roughness_texture_channel != BaseMaterial3D.TEXTURE_CHANNEL_GREEN \
						or mat.albedo_texture == null or mat.normal_texture == null or mat.metallic_texture == null \
						or mat.roughness_texture == null:
					odd.append("%s/%d" % [mi.name, s])
		eq(odd, PackedStringArray(), "%s: every surface on the one lit shader" % TestAccount.hero_name(i))
		# The meshes go before the rest: freeing Gu Feng's whole figure at once makes the headless (dummy) renderer
		# print an error about a missing material, which a real renderer does not.
		for n: Node in m.root.find_children("*", "MeshInstance3D", true, false):
			n.get_parent().remove_child(n)
			n.free()
		m.root.free()
	hm.free()


func test_the_portrait_stands_in_while_loading_and_after_a_failure() -> void:
	var sc: HeroShowcase = HeroShowcase.new()
	sc.show_hero(1, "court", false)
	ok(sc.visible and sc.fallback != null and sc.fallback.visible, "outside the tree no model is asked for: the portrait shows")
	ok(not sc.live() and not sc.pic.visible, "and no figure")
	eq(sc.sub.render_target_update_mode, SubViewport.UPDATE_DISABLED, "nothing is drawn in 3D meanwhile")
	# Held: on its way, the portrait stays.
	sc.load_outside = true
	sc.models.hold = true
	sc.want_model()
	eq(sc.models.loading(), 1, "the model is asked for once")
	sc.want_model()
	eq(sc.models.loading(), 1, "and not again while it is on its way")
	var until: int = Time.get_ticks_msec() + 30000
	while Time.get_ticks_msec() < until and not WorkerThreadPool.is_task_completed(sc.models._loading[1] as int):
		OS.delay_msec(2)
	sc.models.poll()
	ok(not sc.live() and sc.fallback.visible, "a model read but not yet taken: still the portrait")
	sc.models.hold = false
	_wait(sc.models)
	ok(sc.live() and sc.pic.visible and not sc.fallback.visible, "once it has come the figure replaces the portrait")
	eq(sc.pop, 0.0, "and eases in")
	eq(sc.sub.render_target_update_mode, SubViewport.UPDATE_WHEN_PARENT_VISIBLE, "and is drawn")
	# A hero whose model cannot be had: the portrait, and a new try only after the wait.
	sc.models.folders = PackedStringArray([ProjectSettings.globalize_path("user://no-such-folder")])
	sc.show_hero(3, "court", false)
	_wait(sc.models)
	ok(not sc.live() and sc.fallback.visible and sc.fallback.hero == 3, "a model that cannot be had: the portrait stays")
	eq(sc.models.failed_n, 1, "the failure is counted")
	sc.want_model()
	eq(sc.models.loading(), 0, "not asked for again at once")
	sc.models.ms_skew = HeroModels.RETRY_MISSING_MS + 1
	sc.models.folders = HeroModels.new_folders()
	sc.want_model()
	eq(sc.models.loading(), 1, "asked for again after the wait")
	_wait(sc.models)
	ok(sc.live() and sc.model.file == LobbyScene.hero_model(3), "and shown once it comes")
	sc.show_hero(3, "", false)
	ok(not sc.visible and not sc.grip.visible and not sc.live(), "hidden off the two pages")
	_free(sc)


## A web download leaving the tree (the figure moves between the Courtyard and the Wanderers page) is cancelled by
## the engine without a word: it is forgotten, so the model is fetched again rather than waited for for ever.
func test_a_download_cut_by_a_move_is_asked_for_again() -> void:
	var hm: HeroModels = HeroModels.new()
	var req: HTTPRequest = HTTPRequest.new()
	hm.add_child(req)
	hm._fetching["lin-yue.glb"] = req
	ok(hm.busy("lin-yue.glb"), "a download on its way")
	# Headless tests have no tree to leave: what leaving it calls.
	hm._exit_tree()
	ok(not hm.busy("lin-yue.glb") and hm.loading() == 0, "moved out of the tree: forgotten")
	eq(hm._dropped.size(), 1, "and its request let go")
	hm.free()


## Only the hero last asked for is fetched: one download at a time, and the one for a hero no longer wanted is cut
## off with what it had brought. While paused (a fight runs) a finished load waits, and is taken once the lobby
## shows again.
func test_one_download_at_a_time_and_none_read_in_a_fight() -> void:
	var hm: HeroModels = HeroModels.new()
	var req: HTTPRequest = HTTPRequest.new()
	hm.add_child(req)
	hm._fetching["mei-lan.glb"] = req
	hm._bytes["gu-feng.glb"] = PackedByteArray([1, 2, 3])
	hm.want("lin-yue.glb", "Idle")
	ok(not hm.busy("mei-lan.glb") and not hm.busy("gu-feng.glb"), "another hero chosen: the other download and file are let go")
	eq(hm._dropped.size(), 1, "the cut request is freed at the next frame")
	eq(hm.cut_n, 1, "and counted")
	eq(hm.loading(), 1, "only the hero chosen is on its way")
	hm.want("mei-lan.glb", "Idle")
	ok(not hm.busy("mei-lan.glb"), "the desktop reads one at a time: the next waits for the worker")
	hm.paused = true
	var until: int = Time.get_ticks_msec() + 30000
	while Time.get_ticks_msec() < until and not WorkerThreadPool.is_task_completed(hm._loading[1] as int):
		OS.delay_msec(2)
	hm.poll()
	ok(not hm.has("lin-yue.glb") and hm.loading() == 1, "paused: the finished read is not taken")
	hm.paused = false
	hm.poll()
	ok(hm.has("lin-yue.glb") and hm.loading() == 0, "unpaused: it is taken")
	hm.free()


## The web makes a model on the main thread a step a frame: no step does the whole of it, its pictures are decoded
## one at a time after the scene is made, and the model is taken only once they all are.
func test_the_web_makes_a_model_a_step_a_frame() -> void:
	var hm: HeroModels = HeroModels.new()
	var f: String = LobbyScene.hero_model(0)
	hm._want = f
	hm._clips[f] = "Idle"
	hm._bytes[f] = FileAccess.get_file_as_bytes(hm.folders[1].path_join(f))
	ok(hm.busy(f), "a downloaded file is on its way")
	var steps: int = 0
	while hm.loading() > 0 and steps < 200:
		hm.poll()
		steps += 1
		if hm.loading() > 0:
			ok(not hm.has(f), "not taken before its last step")
	ok(hm.has(f), "made (%d steps)" % steps)
	ok(steps >= 6, "over several frames (%d)" % steps)
	var m: HeroModels.Model = hm.want(f, "Idle")
	ok(m != null and m.reach > 40.0 and m.top > 65.0, "and measured (top %f, reach %f)" % [m.top if m else 0.0, m.reach if m else 0.0])
	var big: int = 0
	if m != null:
		for n: Node in m.root.find_children("*", "MeshInstance3D", true, false):
			var mat: StandardMaterial3D = (n as MeshInstance3D).get_surface_override_material(0) as StandardMaterial3D
			if mat != null and mat.albedo_texture != null and mat.albedo_texture.get_width() > 1:
				big += 1
	ok(big >= 2, "its pictures replaced the stand-ins (%d)" % big)
	# Paused: a downloaded file waits as it came.
	hm.trim("", 0)
	hm._bytes[f] = PackedByteArray([1, 2, 3])
	hm.paused = true
	hm.poll()
	ok(hm._bytes.has(f) and hm._job == null, "paused: a downloaded file is not read")
	hm.free()


func test_a_hidden_figure_keeps_only_the_hero_on_show() -> void:
	var sc: HeroShowcase = _loaded(0, "court")
	sc.show_hero(1, "court", false)
	_wait(sc.models)
	sc.show_hero(2, "court", false)
	sc.models.hold = true
	sc.want_model()
	ok(sc.models.has(LobbyScene.hero_model(0)) and sc.models.has(LobbyScene.hero_model(1)), "two heroes' models kept while browsing")
	sc.show_hero(2, "", false)
	eq(sc.models._models.size(), 0, "hidden with the portrait shown: none kept through the fight")
	sc.models.hold = false
	_wait(sc.models)
	sc.show_hero(2, "court", false)
	ok(sc.live(), "back in the lobby, the hero comes")
	sc.show_hero(3, "court", false)
	_wait(sc.models)
	sc.show_hero(3, "", false)
	eq(sc.models._models.keys(), [LobbyScene.hero_model(3)], "hidden with a model shown: only it is kept")
	_free(sc)


## The Courtyard takes a drag only where the figure is drawn, not over its whole column.
func test_the_courtyard_grip_is_where_the_figure_stands() -> void:
	var sc: HeroShowcase = _loaded(0, "court")
	sc.place(Rect2(0, 0, 616, 650), Rect2(), Rect2(0, 0, 10, 10), 1.0)
	sc.step(0.0)
	var fb: Rect2 = sc.figure_box()
	ok(fb.has_area() and Rect2(0, 0, 616, 650).encloses(fb), "the figure's box lies inside its drawing (%s)" % fb)
	ok(fb.size.y < 650.0 * 0.8 and fb.position.y > 100.0, "from about its head down (%s)" % fb)
	ok(fb.size.x < 616.0 * 0.8 and absf(fb.get_center().x - 308.0) < 1.0, "centred, and narrower than its drawing (%s)" % fb)
	sc.show_hero(0, "", false)
	eq(sc.figure_box(), Rect2(), "nothing while hidden")
	_free(sc)


func test_a_drag_turns_the_figure_and_the_fling_fades() -> void:
	var sc: HeroShowcase = _loaded(0, "hero")
	ok(sc.live(), "the model is on show")
	sc.step(0.0)
	var y0: float = sc.yaw
	sc.drag_press(100.0, 0)
	sc.drag_move(160.0, 16667)
	ok(is_equal_approx(sc.yaw - y0, 1.0), "60 pixels across a 300-wide figure turn it 1 radian (r3lobby.js: dx x 5 / width; %f)" % (sc.yaw - y0))
	sc.step(0.5)
	ok(is_equal_approx(sc.yaw - y0, 1.0), "held: it does not turn by itself")
	sc.drag_release(33333)
	eq(sc.vel, 7.0, "a quick flick is let go at the fastest turn")
	var y1: float = sc.yaw
	sc.step(0.1)
	ok(sc.yaw > y1 + 0.5, "the fling keeps turning it")
	for i: int in 60:
		sc.step(1.0 / 30.0)
	ok(absf(sc.vel) < 7.0 * 0.01, "and fades (%f after 2 s)" % sc.vel)
	var y2: float = sc.yaw
	for i: int in 60:
		sc.step(1.0 / 30.0)
	ok(sc.yaw - y2 > 0.38 * 1.5, "the idle turning comes back (%f in 2 s)" % (sc.yaw - y2))
	# Through the grip: the mouse's left button (and a finger, which Godot hands on as the mouse).
	var b: InputEventMouseButton = InputEventMouseButton.new()
	b.button_index = MOUSE_BUTTON_LEFT
	b.pressed = true
	b.position = Vector2(50.0, 100.0)
	sc.grip._gui_input(b)
	ok(sc.dragging, "a press on the figure starts a drag")
	var y3: float = sc.yaw
	var mm: InputEventMouseMotion = InputEventMouseMotion.new()
	mm.position = Vector2(20.0, 100.0)
	sc.grip._gui_input(mm)
	ok(sc.yaw < y3, "dragged left, it turns the other way")
	b.pressed = false
	sc.grip._gui_input(b)
	ok(not sc.dragging, "let go")
	var right: InputEventMouseButton = InputEventMouseButton.new()
	right.button_index = MOUSE_BUTTON_RIGHT
	right.pressed = true
	sc.grip._gui_input(right)
	ok(not sc.dragging, "the right button does not turn it")
	_free(sc)


func test_the_courtyard_figure_comes_home() -> void:
	var sc: HeroShowcase = _loaded(4, "court")
	sc.drag_press(0.0, 0)
	sc.drag_move(90.0, 500000)
	sc.drag_release(500000)
	var turned: float = sc.yaw
	ok(turned > 1.0, "dragged round")
	for i: int in 300:
		sc.step(1.0 / 30.0)
	ok(absf(sc.yaw) < turned * 0.05, "it eases back to face the front (%f)" % sc.yaw)
	# A new hero eases in, a new place starts the turntable afresh.
	sc.show_hero(5, "court", false)
	_wait(sc.models)
	eq(sc.pop, 0.0, "a new hero pops in")
	sc.drag_press(0.0, 0)
	sc.drag_move(90.0, 500000)
	sc.drag_release(500000)
	sc.show_hero(5, "hero", false)
	eq(sc.yaw, 0.0, "a new place: the turn is forgotten")
	ok(sc.live(), "the same hero stays on show")
	sc.show_hero(5, "hero", true)
	eq((sc.pic.material as ShaderMaterial).get_shader_parameter("grey"), 1.0, "a locked hero is drawn grey")
	_free(sc)


func test_the_figure_never_takes_the_menus_clicks() -> void:
	var m: GameMain = _main(SaveClean.new().fresh())
	var l: Lobby = m.menu
	var sc: HeroShowcase = l.showcase
	eq(sc.kind, "court", "the Courtyard shows the figure")
	eq(sc.mouse_filter, Control.MOUSE_FILTER_IGNORE, "its picture takes no input")
	eq(sc.pic.mouse_filter, Control.MOUSE_FILTER_IGNORE, "nor its 3D view")
	eq(sc.fallback.mouse_filter, Control.MOUSE_FILTER_IGNORE, "nor its portrait")
	ok(sc.get_parent() == l.under, "on the Courtyard it is drawn under the menu")
	ok(sc.grip.get_parent() == l.over, "its drag is taken over the menu")
	ok(sc.models == l.models and l.models.get_parent() == l.root and not sc.is_ancestor_of(l.models),
			"its models' loader stays on the lobby: moving the figure between pages cuts no download")
	ok(l.court_slot != null and l.court_slot.find_children("*", "BaseButton", true, false).is_empty(), "the figure's column holds no button")
	var buttons: Array[Node] = l.body.find_children("*", "BaseButton", true, false)
	ok(buttons.size() > 10, "the Courtyard's buttons are there (got %d)" % buttons.size())
	var inside: int = 0
	for b: Node in buttons:
		if l.court_slot.is_ancestor_of(b) or sc.grip.is_ancestor_of(b):
			inside += 1
	eq(inside, 0, "none lies under the figure's grip")
	# The grip covers only where it is placed; a point beside it is the menu's.
	sc.place(Rect2(0, 0, 600, 650), Rect2(100, 0, 440, 600), Rect2(200, 300, 200, 240), 1.0)
	eq(sc.grip.get_rect(), Rect2(100, 0, 440, 600), "the grip is where the figure stands")
	l.open_page("armory")
	ok(not sc.visible and not sc.grip.visible, "pages without the figure have no grip")
	l.open_page("heroes")
	ok(sc.visible and sc.grip.visible and sc.get_parent() == l.over, "the Wanderers page: drawn over the page, in its box")
	l.open_dialog("Test", "A dialog", "", [["Done", null, "primary"]])
	ok(l.dialog.get_index() > l.over.get_index(), "a dialog lies over the figure and its grip")
	m.free()


func test_a_finger_on_the_figure_turns_it_and_not_the_page() -> void:
	var m: GameMain = _main(SaveClean.new().fresh())
	var l: Lobby = m.menu
	var sc: HeroShowcase = l.showcase
	m.set_touch(true)
	# Outside the tree nothing is laid out: the page and the grip are placed by hand.
	l.over.position = Vector2(114.0, 60.0)
	l.over.size = Vector2(1150.0, 650.0)
	l.scroll.position = Vector2.ZERO
	l.scroll.size = Vector2(1280.0, 720.0)
	sc.grip.position = Vector2(0.0, 0.0)
	sc.grip.size = Vector2(440.0, 650.0)
	eq(TouchInput.list_under(l, Vector2(300.0, 300.0)), null, "a finger on the figure: no list to scroll")
	ok(TouchInput.list_under(l, Vector2(900.0, 300.0)) == l.scroll, "a finger on the menu beside it scrolls the page")
	var t: InputEventScreenTouch = InputEventScreenTouch.new()
	t.index = 0
	t.position = Vector2(300.0, 300.0)
	t.pressed = true
	m.touch_event(t)
	ok(m.touch.scroll == null, "the finger's press on the figure holds no list")
	# Godot hands the finger on as the emulated mouse, which the grip turns the figure by.
	var b: InputEventMouseButton = InputEventMouseButton.new()
	b.device = InputEvent.DEVICE_ID_EMULATION
	b.button_index = MOUSE_BUTTON_LEFT
	b.pressed = true
	b.position = Vector2(186.0, 240.0)
	ok(not m.touch_event(b), "the finger's mouse press goes on to the figure")
	sc.grip._gui_input(b)
	var y0: float = sc.yaw
	var mm: InputEventMouseMotion = InputEventMouseMotion.new()
	mm.device = InputEvent.DEVICE_ID_EMULATION
	mm.position = Vector2(286.0, 240.0)
	mm.relative = Vector2(100.0, 0.0)
	m.touch_event(mm)
	sc.grip._gui_input(mm)
	ok(sc.yaw > y0, "dragged right, the figure turns (%f)" % (sc.yaw - y0))
	eq(l.scroll.scroll_vertical, 0, "and the page did not scroll")
	t.pressed = false
	m.touch_event(t)
	b.pressed = false
	sc.grip._gui_input(b)
	ok(not sc.dragging, "the finger lifted ends the drag")
	m.free()


func test_the_courtyard_shows_the_sect_hall() -> void:
	var s: LobbyScenery = LobbyScenery.new()
	ok(s.mouse_filter == Control.MOUSE_FILTER_IGNORE and s.view.mouse_filter == Control.MOUSE_FILTER_IGNORE and s.petals.mouse_filter == Control.MOUSE_FILTER_IGNORE,
			"the landscape takes no input")
	eq(s.petals.count, 58, "58 petals (peaks.js vista)")
	ok(s.view.picture != null, "the sect hall picture is loaded")
	if s.view.picture != null:
		eq(s.view.picture.get_size(), Vector2(1672, 941), "the whole picture, not a shrunk copy")
	eq(s.view.fill, Color("#0b1719"), "the fill behind it")
	# peaks.js vista on a wide screen: it covers the screen, its cut shared out at 27% across and 81% down.
	var a: float = 1672.0 / 941.0
	var r: Rect2 = s.view.place(Vector2(1280, 720), a)
	ok(r.size.x >= 1280.0 and r.size.y >= 720.0 and r.position.x <= 0.0 and r.position.y <= 0.0
			and r.end.x >= 1280.0 and r.end.y >= 720.0, "it covers a 1280 x 720 screen")
	r = s.view.place(Vector2(1280, 1000), a)
	_near(r.size.x, 1000.0 * a, 0.01, "a taller screen: as wide as the height needs")
	_near(r.position.x, (1280.0 - 1000.0 * a) * 0.27, 0.01, "cut 27% on the left")
	r = s.view.place(Vector2(1600, 720), a)
	_near(r.position.y, (720.0 - 1600.0 / a) * 0.81, 0.01, "a wider screen: cut 81% at the top")
	# 760 pixels or fewer: a band 38% of the height at the top.
	ok(s.view.narrow(760.0) and not s.view.narrow(761.0), "narrow at 760 pixels")
	r = s.view.place(Vector2(400, 800), a)
	_near(r.size.x, maxf(400.0, 304.0 * a), 0.01, "the band's picture")
	_near(r.position.x, minf(0.0, 200.0 - r.size.x * 0.26), 0.01, "placed as the browser game places it")
	_near(r.position.y, (304.0 - r.size.y) * 0.8, 0.01, "and down")
	s.free()
	var m: GameMain = _main(SaveClean.new().fresh())
	ok(m.menu.scenery.visible and not m.menu.backdrop.visible, "the Courtyard shows the landscape")
	m.menu.open_page("records")
	ok(not m.menu.scenery.visible and m.menu.backdrop.visible, "the other pages the plain backdrop")
	m.free()


func _near(a: float, b: float, tol: float, what: String) -> void:
	ok(absf(a - b) <= tol, "%s (got %s, expected %s)" % [what, str(a), str(b)])


func test_wanderer_turns_fit_the_figure_and_weapon_above_the_caption() -> void:
	for i: int in TestAccount.heroes().size():
		var sc: HeroShowcase = _loaded(i, "hero")
		var m: HeroModels.Model = sc.model
		var name: String = TestAccount.hero_name(i)
		sc.pop = 1.0
		sc.dragging = true
		var edge: float = INF
		var head: float = INF
		var feet: float = INF
		for k: int in 72:
			sc.yaw = float(k) * TAU / 72.0
			sc.step(0.0)
			var cam: Camera3D = sc._camera
			var pixels: float = sc.size.y / cam.size
			var posed: Transform3D = cam.transform.affine_inverse() * sc._turn.transform
			# Check the whole posed footprint at both heights, including the idle bob.
			for p: Vector2 in m.footprint:
				var hi: Vector3 = posed * Vector3(p.x, m.top + 0.5, p.y)
				var lo: Vector3 = posed * Vector3(p.x, m.bot - 0.5, p.y)
				edge = minf(edge, sc.size.x * 0.5 - absf(hi.x) * pixels)
				head = minf(head, sc.size.y * 0.5 - hi.y * pixels)
				feet = minf(feet, sc.caption.position.y - (sc.size.y * 0.5 - lo.y * pixels))
		ok(sc._camera.projection == Camera3D.PROJECTION_ORTHOGONAL, name + " uses the turntable camera")
		ok((m.top - m.bot) / sc._camera.size >= 0.74, name + " fills at least 74% of the frame")
		ok(edge > 8.0 and head > 3.0 and feet > 3.0, "%s has room at edges %.1f, head %.1f and caption %.1f" % [name, edge, head, feet])
		sc.show_hero(i, "court", false)
		sc.step(0.0)
		eq(sc._camera.projection, Camera3D.PROJECTION_PERSPECTIVE, name + " returns to the Courtyard camera")
		eq(sc._camera.position.x, 0.0, "the camera returns to centre")
		_free(sc)
