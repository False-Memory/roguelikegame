extends PortTest
## The sound as the game plays it: the settings kept in the browser game's layout, the mixer's merging and voice
## limits, the sounds a real fight makes, the music's pieces, auto-select at a level-up, and the sound's cost in a
## crowded fight. Headless and outside the tree: nothing is heard, the mixer's log says what would play.

const FRAME_US: int = 16667


func _main() -> GameMain:
	var scene: PackedScene = load("res://view/main.tscn") as PackedScene
	var m: GameMain = scene.instantiate() as GameMain
	m.setup()
	m.scripted = true
	m.music.recordings_on = false
	m.sound.log_on = true
	m.music.log_on = true
	return m


func _names(m: GameMain) -> Dictionary:
	var out: Dictionary = {}
	for e: Variant in m.sound.log:
		var n: String = (e as Array)[0]
		var had: int = out.get(n, 0)
		out[n] = had + 1
	return out


func test_settings_keep_the_browser_layout() -> void:
	var s: GameSettings = GameSettings.new()
	s.load_all()
	eq(s.audio_text(), '{"master":0.7,"music":0.55,"effects":0.7,"mute":false}', "the defaults, in sndSet's order")
	s.read_audio('{"master":2,"music":-1,"effects":"0.3","mute":"true"}')
	eq([s.master, s.music, s.effects, s.mute], [1.0, 0.0, 0.7, false], "clamped numbers; a string is not a number, mute only when true")
	s.read_audio('[1,2]')
	eq(s.master, 0.7, "not an object: the defaults")
	s.set_volume("music", 0.35)
	s.set_mute(true)
	eq(s.read(GameSettings.AUDIO_KEY), '{"master":0.7,"music":0.35,"effects":0.7,"mute":true}', "written whole")
	s.write(GameSettings.PREFS_KEY, '{"other":1,"autoBoon":"x"}')
	s.load_all()
	eq(s.auto_boon, "", "an unknown boon is Ask")
	s.set_auto_boon("pouch")
	eq(s.read(GameSettings.PREFS_KEY), '{"other":1,"autoBoon":"pouch"}', "merged into what was stored")
	s.write(GameSettings.PREFS_KEY, '"text"')
	s.set_auto_boon("stone")
	eq(s.read(GameSettings.PREFS_KEY), '{"autoBoon":"stone"}', "a stored value that is not an object is replaced")
	# On the desktop: a file per key in the folder.
	var dir: String = OS.get_cache_dir().path_join("sworn-settings-test")
	DirAccess.make_dir_recursive_absolute(dir)
	var d: GameSettings = GameSettings.new()
	d.folder = dir
	d.set_volume("effects", 0.25)
	d.set_auto_boon("ginseng")
	var again: GameSettings = GameSettings.new()
	again.folder = dir
	again.load_all()
	eq([again.effects, again.auto_boon], [0.25, "ginseng"], "read back from the files")
	ok(FileAccess.file_exists(dir.path_join("mistbound.audio.v1.json")), "under the browser game's key")
	for f: String in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(f))
	DirAccess.remove_absolute(dir)
	# In a web build: the browser's storage (here its in-memory stand-in).
	var w: GameSettings = GameSettings.new()
	w.web = WebStorage.new()
	w.set_mute(true)
	eq(str(w.web.get_item("mistbound.audio.v1")), '{"master":0.7,"music":0.55,"effects":0.7,"mute":true}', "localStorage, same key and text")


func test_a_save_file_carries_the_sound() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var text: String = SaveImport.file_text(acc, SaveImport.iso_text(1766200000000.0), "", null,
			{SaveImport.KEY_SND: {"master": 0.5, "music": 0.2, "effects": 1, "mute": false}})
	var p: JsJson.Parsed = JsJson.parse(text)
	var data: Dictionary = (p.value as Dictionary)["data"]
	eq(data.keys(), [SaveImport.KEY_ACC, SaveImport.KEY_SND], "the account, then the sound (savKeys' order)")
	ok(not data.has("mistbound.prefs.v1"), "the gameplay preferences stay on the device, as in the browser game")
	var back: SaveImport.Checked = SaveImport.check(text)
	ok(back.ok and back.data.has(SaveImport.KEY_SND), "loaded back with its sound setting")
	var s: GameSettings = GameSettings.new()
	s.apply_loaded_audio(str(back.data[SaveImport.KEY_SND]))
	eq([s.master, s.music, s.effects, s.mute], [0.5, 0.2, 1.0, false], "and used")
	eq(s.read(GameSettings.AUDIO_KEY), '{"master":0.5,"music":0.2,"effects":1,"mute":false}', "kept as the file had it")
	var none: String = SaveImport.file_text(acc, SaveImport.iso_text(1766200000000.0), "", null, {SaveImport.KEY_SND: null})
	ok(not none.contains(SaveImport.KEY_SND), "nothing stored: no key")


func test_the_mixer_merges_and_limits() -> void:
	var mx: SoundMixer = SoundMixer.new()
	mx.log_on = true
	for i: int in 5:
		mx.q("hit", 0.3)
	mx.tick(0.016)
	eq(mx.log.size(), 1, "five hits in a frame are one voice")
	var e: Array = mx.log[0]
	var vol: float = SoundSynth._fv(SoundSynth.sound("hit")["vol"])
	ok(absf(float(e[1] as float) - vol * minf(1.7, 1.0 + 0.22 * log(5.0) / log(2.0))) < 1e-9, "merged hits are louder")
	ok(absf(float(e[2] as float) - 0.3) < 1e-9, "at their pan")
	mx.q("hit")
	mx.tick(0.016)
	eq(mx.log.size(), 1, "a hit within its least gap waits")
	mx.tick(0.05)
	eq(mx.log.size(), 2, "then plays")
	# Polyphony: lowhp sounds once at a time; the global cap of 28 steals the least important.
	mx.log.clear()
	for i: int in 40:
		mx.q("w_gq%d" % (i % 7))
		mx.q("kill")
		mx.q("qi")
		mx.tick(0.07)
	ok(mx.active() <= 28, "never more than 28 voices (%d)" % mx.active())
	ok(mx.stolen > 0, "voices were taken over (%d)" % mx.stolen)
	# Ducks and the pause.
	mx.duck("music", 0.3, 2.0, 1.0)
	eq(mx.duck_of("music"), 0.3, "ducked")
	mx.tick(2.5)
	ok(absf(mx.duck_of("music") - 0.65) < 0.02, "half way back after half the release")
	mx.phase = "paused"
	for i: int in 60:
		mx.tick(0.05)
	ok(mx.level("sfx") < 0.01, "no effects while paused")
	ok(absf(mx.level("music") - 0.55 * 0.45) < 0.01, "the music lower while paused")
	mx.free()


func test_a_fight_makes_its_sounds() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 21)
	eq(m.sound.amb_index(), 0, "the first stage's ambience")
	for i: int in 3600:
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
		m.script_move = Vector2(cos(i / 90.0), sin(i / 90.0))
		m.frame(FRAME_US)
		if m.state == GameMain.State.RESULT:
			break
	var n: Dictionary = _names(m)
	for want: String in ["runstart", "hit", "qi", "levelup", "card"]:
		ok(n.has(want), "a fight plays %s (%s)" % [want, n.keys()])
	ok(n.has("kill") or n.has("killmany"), "kills are heard")
	var weapons: int = 0
	for k: String in n.keys():
		if k.begins_with("w_"):
			var c: int = n[k]
			weapons += c
	ok(weapons > 0, "the hero's weapons are heard (%d)" % weapons)
	ok(n.has("a_knock") or n.has("a_leaves"), "the stage's ambience details")
	var keys: Array = []
	for o: Variant in m.music.opened:
		keys.append((o as Array)[0])
	ok(keys.has("trial:0"), "the trial's piece (%s)" % [keys])
	ok(m.music.notes_played > 20, "its notes play (composed: no recordings in the test) (%d)" % m.music.notes_played)
	m.show_menu()
	m.frame(FRAME_US)
	eq(m.sound.amb_index(), -1, "the lobby stops the ambience")
	print("INFO audio fight: %d voices started, %d stolen, %d dropped, %d merged, %d renders %.1f ms; music %d notes, %d renders %.1f ms" % [
			m.sound.plays, m.sound.stolen, m.sound.dropped, m.sound.merged, m.sound.renders, m.sound.render_ms,
			m.music.notes_played, m.music.renders, m.music.render_ms])
	m.free()


func test_the_music_follows_the_game() -> void:
	var m: GameMain = _main()
	m.frame(FRAME_US)
	eq((m.music.opened[0] as Array)[0], "lobby", "the lobby's piece")
	eq(MusicPlayer.recording("lobby"), "sect-hall", "the lobby's recording")
	eq(MusicPlayer.recording("master:3"), "reedmist-ferry", "a master keeps its stage's recording")
	eq(MusicPlayer.recording("win:3"), "", "the endings are composed")
	m.start_fight(1, 2, 0, 5)
	for i: int in 20:
		m.frame(FRAME_US)
	eq((m.music.opened[m.music.opened.size() - 1] as Array), ["trial:2", 2.5], "the trial's piece, faded in over 2.5 s")
	m.fight.heroes[0].hp = 0.0
	for i: int in 200:
		m.frame(FRAME_US)
		if m.state == GameMain.State.RESULT:
			break
	eq(m.state, GameMain.State.RESULT, "the run ended")
	for i: int in 30:
		m.frame(FRAME_US)
	var keys: Array = []
	for o: Variant in m.music.opened:
		keys.append((o as Array)[0])
	ok(keys.has("lose:2"), "the loss's cadence (%s)" % [keys])
	for i: int in 900:
		m.frame(FRAME_US)
	keys.clear()
	for o: Variant in m.music.opened:
		keys.append((o as Array)[0])
	eq(keys[keys.size() - 1], "results", "then the results piece")
	ok(_names(m).has("defeat") and _names(m).has("tally"), "the defeat and the tally")
	m.free()


func test_auto_select_takes_a_boon() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 9)
	var h: FightHero = m.fight.heroes[0]
	var boons: Array[Dictionary] = [{"id": "ginseng", "kind": "boon", "level": 0}, {"id": "pouch", "kind": "boon", "level": 0},
			{"id": "stone", "kind": "boon", "level": 0}]
	# A hand of boons only: the choice offers auto-select; A, then a card, turns it on for that boon.
	h.hand = boons.duplicate(true)
	m.choice = {}
	m._open_choice()
	eq(m.state, GameMain.State.CHOOSING, "asked, auto-select is off")
	ok(m.hud.auto_button.visible and not m.hud.reroll_button.visible, "the Auto-select button instead of Reroll")
	m.handle_key(KEY_A)
	eq(m.hud.cards_title.text, "Choose a boon to auto-select", "choosing the boon")
	var jade: float = m.fight.jade
	m.handle_key(KEY_2)
	eq(m.settings.auto_boon, "pouch", "auto-select takes the Jade Pouch from now on")
	ok(m.fight.jade > jade, "and this one was taken")
	m.hud.update(m.fight, 0.0)
	ok(m.hud.auto_chip.visible and m.hud.auto_chip.text.contains("Auto · Jade"), "the HUD chip says so")
	# The next hand of boons is taken by itself.
	h.hand = boons.duplicate(true)
	jade = m.fight.jade
	m._open_choice()
	ok(m.state == GameMain.State.RUNNING and m.fight.jade > jade, "taken without asking")
	# A hand with an art in it asks.
	h.hand = [{"id": "ginseng", "kind": "boon", "level": 0}, {"id": "sword", "kind": "weapon", "level": 1}]
	m._open_choice()
	eq(m.state, GameMain.State.CHOOSING, "a hand with an art is asked")
	ok(not m.hud.auto_button.visible, "with no Auto-select button")
	m.choose(0)
	# The chip turns it off.
	m.hud.auto_chip.pressed.emit()
	eq(m.settings.auto_boon, "", "the chip turns it off")
	eq(m.settings.read(GameSettings.PREFS_KEY), '{"autoBoon":""}', "kept as the browser game keeps it")
	m.free()


func test_settings_rows_change_the_sound() -> void:
	var m: GameMain = _main()
	m.menu.settings_dialog()
	var rows: Node = m.menu.dialog_extra.find_child("SettingsRows", true, false)
	ok(rows != null, "the lobby's Settings dialog has the rows")
	var music: HSlider = rows.find_child("VolMusic", true, false) as HSlider
	music.value = 0.2
	music.value_changed.emit(0.2)  # outside the tree a Range keeps its signal to itself
	eq(m.settings.music, 0.2, "the music slider sets the music volume")
	var fx: HSlider = rows.find_child("VolEffects", true, false) as HSlider
	m.sound.log.clear()
	fx.value = 0.5
	fx.value_changed.emit(0.5)
	m.frame(FRAME_US)
	ok(_names(m).has("ui_click"), "the effects slider plays a click")
	(rows.find_child("SoundOn", true, false) as CheckButton).button_pressed = false
	ok(m.settings.mute, "the Sound switch mutes")
	(rows.find_child("AutoStone", true, false) as Button).pressed.emit()
	eq(m.settings.auto_boon, "stone", "Maxed level-up: Stone")
	m.start_fight(0, 0, 0, 3)
	m.pause()
	ok(m.hud.pause_auto.visible and m.hud.pause_auto_label.text.contains("Spirit Stone"), "the pause shows auto-select")
	ok(m.hud.pause_settings.find_child("VolMaster", true, false) != null, "and the settings rows")
	m.free()


## The sound's own cost in a crowded fight (about 200 foes), beside the whole frame: measured headless, outside the
## tree, so the mixing of the voices (Godot's audio thread) is not in it.
func test_sound_cost_in_a_crowd() -> void:
	var m: GameMain = _main()
	m.sound.log_on = false
	var w0: int = Time.get_ticks_usec()
	m.sound.start_warm()  # as _ready does: every sound made before the fight (a thread on the desktop)
	while m.sound.warm_left() > 0:
		m.sound._take_warm()
		OS.delay_msec(5)
	var warm_ms: float = (Time.get_ticks_usec() - w0) / 1000.0
	m.extra_mods = [["max", "=", 100000000.0]]
	m.start_fight(0, 0, 0, 41)
	for i: int in 204:
		m.fight.spawn("bandit")
	for i: int in 30:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	var s0: int = m.sound.tick_us
	var n0: int = m.sound.ticks
	var mu0: int = m.music.tick_us
	ok(m.sound.renders >= 241, "the warm-up made every sound (%d)" % m.sound.renders)
	var r0: float = m.sound.render_ms + m.music.render_ms
	var total: int = 0
	var cue_us: int = 0
	var spare_mixer: SoundMixer = SoundMixer.new()
	var spare: SoundCues = SoundCues.new(spare_mixer)
	var frames: int = 0
	for i: int in 300:
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
		var t0: int = Time.get_ticks_usec()
		m.frame(FRAME_US)
		total += Time.get_ticks_usec() - t0
		var t1: int = Time.get_ticks_usec()
		spare.hear(m.fight, m.driver.frame_events)
		spare.frame(m.fight, true)
		cue_us += Time.get_ticks_usec() - t1
		frames += 1
	var n: int = m.sound.ticks - n0
	ok(m.fight.alive_count() >= 150, "a crowd (%d foes)" % m.fight.alive_count())
	print("INFO audio crowd: %d frames, %d foes: mixer tick %.3f ms, music tick %.3f ms, cues %.3f ms a frame (renders inside: %.1f ms in all); whole frame %.3f ms; %d voices at most; warm-up %.0f ms" % [
			frames, m.fight.alive_count(), (m.sound.tick_us - s0) / 1000.0 / n, (m.music.tick_us - mu0) / 1000.0 / n,
			cue_us / 1000.0 / frames, m.sound.render_ms + m.music.render_ms - r0, total / 1000.0 / frames, m.sound.max_voices, warm_ms])
	spare_mixer.free()
	m.free()
