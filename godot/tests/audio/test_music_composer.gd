extends PortTest
## The music made in code against the JavaScript game's own (tests/godot/expect/audio.cjs writes them into gen/mus/):
## the notes a piece composes (every time, pitch, loudness, variant, length, side and priority) and the samples of
## single notes of every instrument.

const GEN: String = "res://tests/audio/gen/mus/"


func test_every_piece_composes_the_same_notes() -> void:
	var pieces: PackedStringArray = FileAccess.get_file_as_string(GEN + "pieces.txt").split("\n", false)
	ok(pieces.size() >= 5, "the pieces are in gen/mus")
	for line: String in pieces:
		var p: PackedStringArray = line.split("\t")
		var want: PackedStringArray = FileAccess.get_file_as_string(GEN + p[0].replace(":", "_") + ".txt").split("\n", false)
		var dk: MusicComposer.Deck = MusicComposer.deck(p[0], 0.0)
		var got: Array = []
		var g: int = 0
		while dk.bar_t < float(p[1]) and not dk.done and g < 500:
			g += 1
			MusicComposer.bar(dk)
			got.append_array(dk.q)
			dk.q.clear()
		eq(got.size(), want.size(), p[0] + ": as many notes")
		var first_bad: String = ""
		for i: int in mini(got.size(), want.size()):
			var e: Array = got[i]
			var w: PackedStringArray = want[i].split(" ")
			var same: bool = absf(MusicComposer._fv(e[0]) - w[0].to_float()) < 2e-6 and str(e[1]) == w[1] and MusicComposer._iv(e[2]) == w[2].to_int() \
					and absf(MusicComposer._fv(e[3]) - w[3].to_float()) < 2e-6 and MusicComposer._iv(e[4]) == w[4].to_int() \
					and absf(MusicComposer._fv(e[5]) - w[5].to_float()) < 2e-6 and MusicComposer._iv(e[6]) == w[6].to_int() and MusicComposer._iv(e[7]) == w[7].to_int()
			if not same:
				first_bad = "%s note %d: got %s, the game %s" % [p[0], i, str(e), want[i]]
				break
		ok(first_bad == "", first_bad)
	check("music_pieces", pieces.size())


func test_every_instrument_sounds_as_the_browser_game_does() -> void:
	var notes: PackedStringArray = FileAccess.get_file_as_string(GEN + "notes.txt").split("\n", false)
	var worst: int = 0
	var exact: int = 0
	var total_ms: float = 0.0
	for line: String in notes:
		var p: PackedStringArray = line.split("\t")
		var t0: int = Time.get_ticks_usec()
		var got: PackedFloat32Array = MusicComposer.render(p[0], p[1].to_int(), p[2].to_int())
		total_ms += (Time.get_ticks_usec() - t0) / 1000.0
		var want: PackedByteArray = FileAccess.get_file_as_bytes(GEN + "%s.%s.%s.pcm" % [p[0], p[1], p[2]])
		if want.size() != got.size() * 2:
			ok(false, "%s: %d samples, the game's %d" % [line, got.size(), want.size() >> 1])
			continue
		var diff: int = 0
		for i: int in got.size():
			var d: int = absi(roundi(clampf(got[i], -1.0, 1.0) * 32767.0) - want.decode_s16(i * 2))
			if d > diff:
				diff = d
		if diff == 0:
			exact += 1
		worst = maxi(worst, diff)
		ok(diff <= 2, "%s differs from the game's note by %d steps" % [line, diff])
	print("INFO audio music_notes=%d bit_exact=%d worst_diff=%d render_total_ms=%.1f" % [notes.size(), exact, worst, total_ms])
	check("music_notes", notes.size())
