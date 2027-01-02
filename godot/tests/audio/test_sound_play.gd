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
	ok(FileAccess.file_exists(dir.path_join(GameSettings.AUDIO_KEY + ".json")), "under this build's own key")
	ok(not FileAccess.file_exists(dir.path_join(GameSettings.OLD_AUDIO_KEY + ".json")), "never under the browser game's key")
	for f: String in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(f))
	DirAccess.remove_absolute(dir)
	# In a web build: the browser's storage (here its in-memory stand-in).
	var w: GameSettings = GameSettings.new()
	w.web = WebStorage.new()
	w.set_mute(true)
	eq(str(w.web.get_item(GameSettings.AUDIO_KEY)), '{"master":0.7,"music":0.55,"effects":0.7,"mute":true}', "localStorage, this build's key, same text")
	eq(w.web.get_item(GameSettings.OLD_AUDIO_KEY), null, "the browser game's key is not written")
	# The browser game's settings are carried over once, and left as they were.
	var c: GameSettings = GameSettings.new()
	c.web = WebStorage.new()
	var old_snd: String = '{"master":0.3,"music":0.2,"effects":0.4,"mute":false}'
	c.web.set_item(GameSettings.OLD_AUDIO_KEY, old_snd)
	c.load_all()
	eq(c.effects, 0.4, "the browser game's sound setting is read")
	eq(str(c.web.get_item(GameSettings.AUDIO_KEY)), old_snd, "copied to this build's key")
	c.set_volume("effects", 0.9)
	eq(str(c.web.get_item(GameSettings.OLD_AUDIO_KEY)), old_snd, "the browser game's key stays as it was")
	c.web.set_item(GameSettings.OLD_AUDIO_KEY, '{"master":0,"music":0,"effects":0,"mute":true}')
	c.load_all()
	eq(c.effects, 0.9, "once copied, this build's own setting wins")


func test_a_save_file_carries_the_sound() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	var text: String = SaveImport.file_text(acc, SaveImport.iso_text(1766200000000.0), "", null,
			{SaveImport.KEY_SND: {"master": 0.5, "music": 0.2, "effects": 1, "mute": false}})
	var p: JsJson.Parsed = JsJson.parse(text)
	var data: Dictionary = (p.value as Dictionary)["data"]
	eq(data.keys(), [SaveImport.KEY_ACC, SaveImport.KEY_SND], "the account, then the sound (savKeys' order)")
	ok(not data.has(GameSettings.PREFS_KEY) and not data.has(GameSettings.OLD_PREFS_KEY), "the gameplay preferences stay on the device, as in the browser game")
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
	eq(MusicPlayer.recording("master:3"), "reedmist-ferry-boss", "a master has its own stage recording")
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
	m.sound.baked_on = false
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


## A render spread over many short slices (the web build's way, SoundSynth.make) gives the same stream as one made at
## once, and no slice runs much past its time.
## Each sound and note made in slices of 0.3 ms is the same as made at once, and the slices keep to their time.
## Timing on a shared PC has hiccups (the system can stop the program for a few ms at any moment), so the time
## check is on all the slices together: the median well under 1 ms, at most 1 in 100 past 3 ms, and none past 20 ms.
## A slice that ignored its time would run a whole sound (tens to hundreds of ms) and fail all three.
func test_a_sliced_render_is_the_same() -> void:
	var worst_us: int = 0
	var took: PackedInt32Array = PackedInt32Array()
	for it: Array in [["victory", 0], ["hit", 1], ["w_bell", 1], ["amb0", 0], ["bossdown", 0]]:
		var name: String = it[0]
		var v: int = it[1]
		var def: Dictionary = SoundSynth.sound(name)
		var lp: bool = def.get("loop", false) == true
		var want: AudioStreamWAV = SoundSynth.stream(SoundSynth.render(def, v), lp)
		var job: SoundSynth.Job = SoundSynth.Job.new()
		job.limit = Time.get_ticks_usec() + 300
		var t0: int = Time.get_ticks_usec()
		(SoundSynth.make as Callable).call(def, v, job)
		took.append(Time.get_ticks_usec() - t0)
		var slices: int = 1
		while not job.done and slices < 100000:
			var t1: int = Time.get_ticks_usec()
			job.resume(t1 + 300)
			took.append(Time.get_ticks_usec() - t1)
			slices += 1
		ok(job.done, "%s made in slices" % name)
		ok(job.out != null and job.out.data == want.data, "%s#%d: the same samples in %d slices" % [name, v, slices])
		eq(job.out.loop_mode, want.loop_mode, "%s: the same loop" % name)
		if name == "victory":
			ok(slices > 20, "a long sound takes many slices (%d)" % slices)
	for it: Array in [["pipa", 64, 1], ["erhu", 62, 7], ["gong", 0, 1], ["dizi", 74, 0], ["bdrum", 0, 0], ["qin", 60, 2], ["bell", 72, 0]]:
		var ins: String = it[0]
		var mi: int = it[1]
		var v: int = it[2]
		if MusicComposer.instrument(ins).is_empty():
			continue
		var want: AudioStreamWAV = MusicPlayer.make_note(ins, mi, v)
		var job: SoundSynth.Job = SoundSynth.Job.new()
		job.limit = Time.get_ticks_usec() + 300
		var t0: int = Time.get_ticks_usec()
		(MusicComposer.make as Callable).call(ins, mi, v, job)
		took.append(Time.get_ticks_usec() - t0)
		var slices: int = 1
		while not job.done and slices < 100000:
			var t1: int = Time.get_ticks_usec()
			job.resume(t1 + 300)
			took.append(Time.get_ticks_usec() - t1)
			slices += 1
		ok(job.done and job.out.data == want.data and job.out.mix_rate == want.mix_rate,
				"the note %s.%d.%d: the same samples in %d slices" % [ins, mi, v, slices])
	took.sort()
	worst_us = took[took.size() - 1]
	var median_us: int = took[took.size() >> 1]
	var late: int = 0
	for us: int in took:
		if us > 3000:
			late += 1
	ok(median_us < 1000, "the median slice of 0.3 ms took under 1 ms (%d us)" % median_us)
	ok(late * 100 <= took.size(), "at most 1 in 100 slices ran past 3 ms (%d of %d)" % [late, took.size()])
	ok(worst_us < 20000, "no slice ran past 20 ms (%d us)" % worst_us)
	print("INFO audio slices: %d slices of a 0.3 ms budget, median %.2f ms, longest %.2f ms" % [took.size(), median_us / 1000.0, worst_us / 1000.0])


## Without threads: the warm-up made in slices under its budget; a sound asked for before it is made is skipped and
## made next (a tiny one is made on the spot); the stage's bed starts when it is made.
func test_warm_up_without_threads() -> void:
	var mx: SoundMixer = SoundMixer.new()
	mx.baked_on = false
	mx.threaded = false
	mx.log_on = true
	mx.start_warm()
	eq((mx._warm[0] as Array)[0], "ui_click", "the lobby's sounds first")
	mx.q("victory")
	mx.q("ui_click")
	mx.tick(0.016)
	eq(mx.log.size(), 1, "only the tiny click played")
	eq((mx.log[0] as Array)[0], "ui_click", "the click")
	eq(mx.unready, 1, "the victory was skipped")
	eq((mx._warm[0] as Array), ["victory", 0], "and is made next")
	mx.amb_start(2)
	eq(mx.amb_index(), 2, "the stage's ambience is on")
	ok(mx._amb == null, "its bed waits to be made")
	eq((mx._warm[0] as Array), ["amb2", 0], "the bed is wanted first now")
	var steps: int = 0
	while not mx.is_ready("victory", 0) and steps < 10000:
		mx.warm_step(2000)
		mx.tick(0.016)
		steps += 1
	ok(mx.is_ready("amb2", 0), "the bed and the victory made first (%d steps)" % steps)
	ok(mx.warm_left() > 200, "before the rest (%d left)" % mx.warm_left())
	ok(mx._amb != null, "the bed plays once made")
	while mx.warm_left() > 0 and steps < 100000:
		mx.warm_step(2000)
		steps += 1
	eq(mx.renders, SoundSynth.sounds().size() + _extra_variants(), "every sound made")
	# One step's worst is a wall-clock time, so a busy PC can stretch it; a step that ignored its budget would make a
	# whole long sound at once (victory or bossdown, about 130 ms), so 40 ms still catches that.
	ok(mx.warm_worst_ms < 40.0, "no step of 2 ms ran past 40 ms (%.2f ms)" % mx.warm_worst_ms)
	print("INFO audio warm-up without threads: %d steps of 2 ms, longest %.2f ms, %.0f ms in all" % [steps, mx.warm_worst_ms, mx.render_ms])
	mx.free()


func _extra_variants() -> int:
	var n: int = 0
	for name: String in SoundSynth.sounds():
		var def: Dictionary = SoundSynth.sounds()[name]
		n += maxi(1, int(SoundSynth._fv(def.get("var", 1)))) - 1
	return n


## The frames while the sounds are made at start (headless, outside the tree, so the frame has no drawing): in the
## lobby and the first ten seconds of a fight, with the warm-up on its thread (the desktop) and in slices (the web),
## the frames paced at 60 a second.
func test_frames_while_the_sounds_are_made() -> void:
	for threaded: bool in [true, false]:
		var m: GameMain = _main()
		m.sound.baked_on = false
		m.sound.log_on = false
		m.sound.threaded = threaded
		m.sound.start_warm()
		m.music.threaded = threaded
		var real0: int = Time.get_ticks_usec()
		var lobby_worst: int = 0
		for i: int in 120:
			var t0: int = Time.get_ticks_usec()
			m.frame(FRAME_US)
			lobby_worst = maxi(lobby_worst, Time.get_ticks_usec() - t0)
			OS.delay_usec(maxi(0, FRAME_US - (Time.get_ticks_usec() - t0)))
		m.start_fight(0, 3, 0, 17)
		var fight_worst: int = 0
		var total: int = 0
		for i: int in 600:
			if m.state == GameMain.State.CHOOSING:
				m.choose(0)
			m.script_move = Vector2(cos(i / 70.0), sin(i / 70.0))
			var t0: int = Time.get_ticks_usec()
			m.frame(FRAME_US)
			var dt: int = Time.get_ticks_usec() - t0
			total += dt
			fight_worst = maxi(fight_worst, dt)
			OS.delay_usec(maxi(0, FRAME_US - dt))
		print("INFO audio frames (%s): lobby worst %.1f ms over 120 frames; fight worst %.1f ms, average %.2f ms over 600 frames; in %.1f s of real time %d plays skipped as not made yet, %d sounds still to make, %d notes made, %d skipped" % [
				"threads" if threaded else "slices", lobby_worst / 1000.0, fight_worst / 1000.0, total / 1000.0 / 600,
				(Time.get_ticks_usec() - real0) / 1000000.0, m.sound.unready, m.sound.warm_left(), m.music.renders, m.music.skipped])
		if not threaded:
			# Wall-clock worst cases: loose enough for a busy PC, tight enough to catch a whole sound or note made at once.
			ok(m.sound.warm_worst_ms < 40.0, "the slices kept near their budget (%.2f ms)" % m.sound.warm_worst_ms)
			ok(m.music.note_worst_ms < 40.0, "the notes' too (%.2f ms)" % m.music.note_worst_ms)
		m.sound.finish_warm()
		m.free()


## Leaving a run by a restart or the lobby banks it without its end's sounds; a new run drops an end's tally.
func test_leaving_a_run_is_quiet() -> void:
	var m: GameMain = _main()
	m.start_fight(0, 0, 0, 7)
	for i: int in 60:
		m.frame(FRAME_US)
	var runs: int = int(AccountNum.f(AccountNum.at(m.account["totals"], "runs")))
	m.pause()
	m.sound.log.clear()
	m.handle_key(KEY_R)
	for i: int in 300:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	var n: Dictionary = _names(m)
	ok(not n.has("defeat") and not n.has("tally") and not n.has("victory"), "a restart plays no end (%s)" % [n.keys()])
	eq(int(AccountNum.f(AccountNum.at(m.account["totals"], "runs"))), runs + 1, "and banks the run")
	m.pause()
	m.sound.log.clear()
	m.handle_key(KEY_M)
	for i: int in 300:
		m.frame(FRAME_US)
	n = _names(m)
	ok(not n.has("defeat") and not n.has("tally"), "the lobby plays no end (%s)" % [n.keys()])
	# A run that ended (the defeat and its tally 1.6 s later), restarted at once: no tally in the new run.
	m.start_fight(0, 0, 0, 8)
	m.fight.heroes[0].hp = 0.0
	for i: int in 60:
		m.frame(FRAME_US)
		if m.state == GameMain.State.RESULT:
			break
	eq(m.state, GameMain.State.RESULT, "the run ended")
	m.frame(FRAME_US)
	ok(_names(m).has("defeat"), "with its defeat")
	m.sound.log.clear()
	m.handle_key(KEY_R)
	for i: int in 300:
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	ok(not _names(m).has("tally"), "the new run has no tally")
	eq(m.sound.duck_of("music"), 1.0, "nor the end's music duck")
	m.free()


## Recordings: read on a worker thread on the desktop; one that cannot be had is asked for again after a wait; the
## master gets its own recording even if the stage is still loading.
func test_recordings_load_and_retry() -> void:
	var mx: SoundMixer = SoundMixer.new()
	var mu: MusicPlayer = MusicPlayer.new(mx)
	mu.log_on = true
	var empty: String = OS.get_cache_dir().path_join("sworn-no-music")
	DirAccess.make_dir_recursive_absolute(empty)
	var real: PackedStringArray = mu.folders
	mu.folders = [empty]
	mu.open("trial:0", 1.0)
	_wait_loads(mu)
	ok(not mu.may_try(MusicPlayer.recording("trial:0")), "a missing recording is not asked for again at once")
	eq(mu.pieces[mu.pieces.size() - 1].rec_name, "", "its piece is composed")
	mu.open("trial:0", 1.0)
	ok(mu._loading.is_empty(), "nor on the next piece")
	mu.ms_skew = MusicPlayer.RETRY_MISSING_MS + 1
	mu.folders = real
	var t0: int = Time.get_ticks_usec()
	var pc: MusicPlayer.Piece = mu.open("trial:0", 1.0)
	var open_ms: float = (Time.get_ticks_usec() - t0) / 1000.0
	ok(not mu._loading.is_empty(), "asked for again after the wait")
	_wait_loads(mu)
	ok(pc.rec != null, "and played once read")
	ok(open_ms < 5.0, "opening the piece does not read the file (%.2f ms)" % open_ms)
	print("INFO audio recording: the piece opened in %.2f ms with the file read on a worker thread" % open_ms)
	DirAccess.remove_absolute(empty)
	mu.free()
	mx.free()
	# A master while the trial's recording is still loading: the master's own piece opens (and takes the recording).
	var m: GameMain = _main()
	m.music.recordings_on = true
	m.music.hold_loads = true
	m.start_fight(0, 0, 0, 5)
	for i: int in 30:
		m.frame(FRAME_US)
	m.fight.set_master_at(m.fight.time() + 0.05)
	for i: int in 30:
		m.frame(FRAME_US)
	var top: MusicPlayer.Piece = m.music.pieces[m.music.pieces.size() - 1]
	eq(top.key, "master:0", "the master's piece while the recording loads")
	m.music.hold_loads = false
	for i: int in 200:
		if not m.music._loading.is_empty():
			OS.delay_msec(5)
		m.frame(FRAME_US)
		if m.state == GameMain.State.CHOOSING:
			m.choose(0)
	top = m.music.pieces[m.music.pieces.size() - 1]
	ok(top.rec != null and top.rec_name == MusicPlayer.recording("master:0"), "which plays the recording once read")
	m.free()


func _wait_loads(mu: MusicPlayer) -> void:
	for i: int in 400:
		if mu._loading.is_empty():
			return
		OS.delay_msec(5)
		mu._poll_loads()


## The volume a slider stores is the browser's: the step's decimal (0.35), not 7 × 0.05.
func test_a_slider_stores_the_browsers_number() -> void:
	eq(SettingsRows.step_value(7 * 0.05), 0.35, "0.35")
	eq(SettingsRows.step_value(0.551), 0.55, "the nearest step")
	var m: GameMain = _main()
	m.menu.settings_dialog()
	var music: HSlider = m.menu.dialog_extra.find_child("VolMusic", true, false) as HSlider
	music.value = 0.35
	music.value_changed.emit(music.value)
	eq(m.settings.read(GameSettings.AUDIO_KEY), '{"master":0.7,"music":0.35,"effects":0.7,"mute":false}', "stored as the browser stores it")
	m.free()


func test_music_event_recordings_and_priority() -> void:
	var mx: SoundMixer = SoundMixer.new()
	var mu: MusicPlayer = MusicPlayer.new(mx)
	for i: int in 6:
		var name: String = MusicPlayer.recording("master:%d" % i)
		eq(name, MusicPlayer.recording("trial:%d" % i) + "-boss", "boss cut for stage %d" % i)
		ok(MusicPlayer.read_file(mu.folders, name) != null, "decodes %s" % name)
	var f: Fight = Fight.new(7, 0, 0)
	mu.tick("running", f)
	_wait_loads(mu)
	var trial: MusicPlayer.Piece = mu.pieces.back()
	ok(trial.rec != null, "stage recording is already playing")
	StageEvents.begin(f, "moon")
	mu.hear(f.events)
	_wait_loads(mu)
	ok(mu._recs.has("blood-moon"), "the warning preloads Blood Moon")
	eq(mu.target("running", f), "trial:0", "warning does not start the track")
	StageEvents._fire(f, f.ev)
	mx.now += 0.3
	mu.tick("running", f)
	var moon: MusicPlayer.Piece = mu.pieces.back()
	eq(moon.rec_name, "blood-moon", "Blood Moon replaces the stage")
	ok(moon.rec != null and moon.rec.bus == "Music", "recording uses the music volume bus")
	eq(moon.dk.p["name"], "Crimson Eclipse", "distinct composed fallback")
	for state: String in ["paused", "choosing"]:
		mx.now += 0.3
		mu.tick(state, f)
		ok(mu.pieces[mu.pieces.size() - 1] == moon, "same piece while %s" % state)
	StageEvents.finish(f, f.ev, "timeout")
	mx.now += 0.3
	mu.tick("running", f)
	var back: MusicPlayer.Piece = mu.pieces.back()
	ok(back.rec != null and back.rec_name == trial.rec_name, "stage recording resumes after the event")
	f.master = f.spawn("master", false, 0.0)
	f.moon = true
	mx.now += 0.3
	mu.tick("running", f)
	_wait_loads(mu)
	var boss: MusicPlayer.Piece = mu.pieces.back()
	ok(boss.rec != null and boss.rec_name == "bamboo-court-boss", "master supersedes moon and an already playing stage")
	eq(mu.target("paused", f), "master:0", "boss stays through pause")
	mu.run_end(true, 0)
	eq(mu.target("over", f), "win:0", "the ending takes priority")
	eq(mu.target("lobby", f), "lobby", "lobby clears the encounter")
	mu.free()
	mx.free()


## A pre-baked QOA archive ("SFXQ") serves sounds immediately as FORMAT_QOA streams and skips warming them.
func test_baked_qoa_archive_loads_and_skips_warm_up() -> void:
	# Minimal valid 20-sample mono 32 kHz QOA ("qoaf") stream (40 bytes).
	var qoa: PackedByteArray = PackedByteArray()
	qoa.resize(40)
	qoa[0] = 0x71; qoa[1] = 0x6f; qoa[2] = 0x61; qoa[3] = 0x66
	qoa[7] = 20
	qoa[8] = 1
	qoa[9] = 0x00; qoa[10] = 0x7d; qoa[11] = 0x00
	qoa[12] = 0x00; qoa[13] = 20
	qoa[14] = 0x00; qoa[15] = 32
	var base: int = 16
	var idx_json: PackedByteArray = PackedByteArray()
	for _it: int in 4:
		idx_json = ('{"victory#0":[%d,40,0,20],"amb2#0":[%d,40,1,20]}' % [base, base + 40]).to_utf8_buffer()
		var next_base: int = 16 + idx_json.size()
		if next_base == base:
			break
		base = next_base
	var hdr: PackedByteArray = PackedByteArray()
	hdr.resize(16)
	hdr.encode_u32(0, SoundMixer.BAKED_MAGIC)
	hdr.encode_u32(4, 32000)
	hdr.encode_u32(8, 2)
	hdr.encode_u32(12, idx_json.size())
	var buf: PackedByteArray = PackedByteArray()
	buf.append_array(hdr)
	buf.append_array(idx_json)
	buf.append_array(qoa)
	buf.append_array(qoa)
	ok(SoundMixer.load_baked_bytes(buf), "SFXQ archive parses")
	var mx: SoundMixer = SoundMixer.new()
	mx.threaded = false
	mx.start_warm()
	ok(mx.is_ready("victory", 0), "baked non-loop sound is ready immediately")
	ok(mx.is_ready("amb2", 0), "baked loop bed is ready immediately")
	var total_all: int = SoundSynth.sounds().size() + _extra_variants()
	eq(mx.warm_left(), total_all - 2, "baked sounds are omitted from the runtime warm queue")
	var w1: AudioStreamWAV = mx.ready_stream("victory", 0)
	ok(w1 != null and w1.format == AudioStreamWAV.FORMAT_QOA and w1.loop_mode == AudioStreamWAV.LOOP_DISABLED,
			"victory loads as non-looping QOA")
	ok(absf(w1.get_length() - 20.0 / 32000.0) < 0.0001 and w1.instantiate_playback() != null, "QOA stream plays")
	var w2: AudioStreamWAV = mx.ready_stream("amb2", 0)
	ok(w2 != null and w2.format == AudioStreamWAV.FORMAT_QOA and w2.loop_mode == AudioStreamWAV.LOOP_FORWARD
			and w2.loop_end == 20, "amb2 loads as looping QOA with exact loop_end")
	eq(mx.renders, 0, "zero GDScript renders for baked sounds")
	eq(mx.baked_loaded, 2, "both streams counted as baked")
	mx.free()
	# Corrupt / out-of-bounds entries are discarded at load time so they fall back cleanly to SoundSynth.
	var bad_idx: PackedByteArray = ('{"victory#0":[%d,40,0,20],"hit#0":[4,40,0,20],"qi#0":[9999,40,0,20],"crit#0":[%d,0,0,20]}' % [base + 48, base + 48]).to_utf8_buffer()
	var bad_base: int = 16
	for _it2: int in 4:
		bad_idx = ('{"victory#0":[%d,40,0,20],"hit#0":[4,40,0,20],"qi#0":[9999,40,0,20],"crit#0":[%d,0,0,20]}' % [bad_base, bad_base]).to_utf8_buffer()
		var nb: int = 16 + bad_idx.size()
		if nb == bad_base:
			break
		bad_base = nb
	var bad_hdr: PackedByteArray = PackedByteArray()
	bad_hdr.resize(16)
	bad_hdr.encode_u32(0, SoundMixer.BAKED_MAGIC)
	bad_hdr.encode_u32(4, 32000)
	bad_hdr.encode_u32(8, 4)
	bad_hdr.encode_u32(12, bad_idx.size())
	var bad_buf: PackedByteArray = PackedByteArray()
	bad_buf.append_array(bad_hdr)
	bad_buf.append_array(bad_idx)
	bad_buf.append_array(qoa)
	ok(SoundMixer.load_baked_bytes(bad_buf), "archive with partial bad rows loads valid rows")
	var mx2: SoundMixer = SoundMixer.new()
	mx2.threaded = false
	mx2.start_warm()
	ok(mx2.is_ready("victory", 0), "valid row kept")
	ok(not mx2.is_ready("hit", 0), "offset inside header rejected")
	ok(not mx2.is_ready("qi", 0), "out-of-bounds offset rejected")
	ok(not mx2.is_ready("crit", 0), "zero-length row rejected")
	eq(mx2.warm_left(), total_all - 1, "rejected rows remain in warm queue for SoundSynth fallback")
	mx2.free()
	ok(not SoundMixer.load_baked_bytes(PackedByteArray([1, 2, 3, 4])), "truncated archive rejected")
	SoundMixer.clear_baked()
