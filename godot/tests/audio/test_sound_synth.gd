extends PortTest
## The sound effects rendered from data/sound/sounds.json against the JavaScript game's own renders.
## tests/godot/expect/audio.cjs writes every sound's every variant as 16-bit samples into gen/snd/ before the run.
## A render counts as equal when no sample is more than 2 steps (of 32767) away: the sine, cosine and powers of the
## two engines may differ in the last bit, and the recursive filters carry that on. The counts and the worst
## difference are printed.

const GEN: String = "res://tests/audio/gen/snd/"


func _want(name: String, v: int) -> PackedByteArray:
	return FileAccess.get_file_as_bytes(GEN + "%s.%d.pcm" % [name, v])


func test_every_sound_renders_as_the_browser_game_does() -> void:
	var list: PackedStringArray = FileAccess.get_file_as_string(GEN + "list.txt").split("\n", false)
	ok(list.size() > 100, "the JavaScript renders are in gen/snd (%d)" % list.size())
	var exact: int = 0
	var worst: int = 0
	var worst_name: String = ""
	var total_ms: float = 0.0
	var slowest_ms: float = 0.0
	var slowest: String = ""
	var samples: int = 0
	for line: String in list:
		var p: PackedStringArray = line.split("\t")
		var def: Dictionary = SoundSynth.sound(p[0])
		ok(not def.is_empty(), p[0] + " is in sounds.json")
		var t0: int = Time.get_ticks_usec()
		var got: PackedFloat32Array = SoundSynth.render(def, int(p[1]))
		var ms: float = (Time.get_ticks_usec() - t0) / 1000.0
		total_ms += ms
		if ms > slowest_ms:
			slowest_ms = ms
			slowest = line.replace("\t", ".")
		var want: PackedByteArray = _want(p[0], int(p[1]))
		var n: int = got.size()
		samples += n
		if want.size() != n * 2:
			ok(false, "%s has %d samples, the game's %d" % [line, n, want.size() >> 1])
			continue
		var diff: int = 0
		for i: int in n:
			var g: int = roundi(clampf(got[i], -1.0, 1.0) * 32767.0)
			var d: int = absi(g - want.decode_s16(i * 2))
			if d > diff:
				diff = d
		if diff == 0:
			exact += 1
		if diff > worst:
			worst = diff
			worst_name = line.replace("\t", ".")
		ok(diff <= 2, "%s differs from the game's render by %d steps" % [line, diff])
	print("INFO audio renders=%d bit_exact=%d worst_diff=%d (%s) samples=%d render_total_ms=%.1f slowest=%s %.1f ms" % [
		list.size(), exact, worst, worst_name, samples, total_ms, slowest, slowest_ms])
	check("sound_renders", list.size())


func test_a_sound_becomes_a_godot_stream() -> void:
	var def: Dictionary = SoundSynth.sound("hit")
	var s: PackedFloat32Array = SoundSynth.render(def, 0)
	var w: AudioStreamWAV = SoundSynth.stream(s, false)
	eq(w.data.size(), s.size() * 2, "16-bit mono")
	eq(w.mix_rate, 32000, "at the game's rate")
	var bed: AudioStreamWAV = SoundSynth.stream(SoundSynth.render(SoundSynth.sound("amb0"), 0), true)
	eq(bed.loop_mode, AudioStreamWAV.LOOP_FORWARD, "an ambience bed loops")
	eq(bed.loop_end, 8 * 32000, "over its 8 seconds")
