class_name MusicComposer
extends RefCounted
## The music made in code (src/sound/music.js): the instruments rendered one note at a time into samples
## (musRender), and the pieces composed bar by bar from seeded motifs in pentatonic modes (musDeck, musPlan,
## musPhrase, musAcc, musPerc, musCadence, musBar). The browser game plays it in normal play for the short piece at
## the end of a run (a win or a loss) and the results screen after it, and in place of a recorded track that cannot
## be played (here: while the web build is still downloading it). What it is made of is data/sound/music.json.
## Composition is deterministic for a piece's name: tests/audio compares the notes and the samples with the game's.

const PATH: String = "res://data/sound/music.json"
const MASK: int = 0xFFFFFFFF

static var _data: Dictionary = {}
static var _read: bool = false
static var _tabs: Dictionary = {}


static func data() -> Dictionary:
	if not _read:
		_read = true
		var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(PATH))
		if parsed.ok and parsed.value is Dictionary:
			_data = parsed.value
		else:
			push_error("MusicComposer: data/sound/music.json is missing or not JSON")
	return _data


static func rate() -> int:
	return int(_fv(data().get("sample_rate", 22050)))


static func _fv(v: Variant) -> float:
	if v is int:
		var i: int = v
		return float(i)
	if v is float:
		var f: float = v
		return f
	return 0.0


static func _iv(v: Variant) -> int:
	return int(_fv(v))


static func _dict(d: Dictionary, k: String) -> Dictionary:
	var v: Variant = d.get(k, null)
	return v if v is Dictionary else {}


static func _arr(d: Dictionary, k: String) -> Array:
	var v: Variant = d.get(k, null)
	return v if v is Array else []


## Reads the data and makes the wave tables now, so notes can then be made on worker threads (which only read them).
static func prepare() -> void:
	for name: String in _dict(data(), "instruments"):
		var d: Dictionary = instrument(name)
		if str(d.get("kind", "")) == "bow":
			_tab("saw", [1, 0.5, 0.33, 0.25, 0.2, 0.17, 0.14, 0.12, 0.11, 0.1])
		elif str(d.get("kind", "")) == "wind":
			_tab(name, _arr(d, "harm"))


## An instrument's definition (musIns).
static func instrument(name: String) -> Dictionary:
	return _dict(_dict(data(), "instruments"), name)


## Math.round.
static func _round(x: float) -> float:
	return floorf(x + 0.5)


## musHash: FNV-1a over the text's UTF-16 units.
static func hash_text(s: String) -> int:
	var h: int = 2166136261
	for i: int in s.length():
		h = ((h ^ s.unicode_at(i)) * 16777619) & MASK
	return h


static func hz(m: float) -> float:
	return 440.0 * pow(2.0, (m - 69.0) / 12.0)


# ---------------------------------------------------------------- the instruments (one buffer per note)

## musBq: the five coefficients of an RBJ biquad.
static func _bq(type: String, f: float, q: float) -> PackedFloat64Array:
	var sr: float = float(rate())
	var w: float = 2.0 * PI * minf(f, sr * 0.45) / sr
	var cs: float = cos(w)
	var al: float = sin(w) / (2.0 * q)
	var b0: float
	var b1: float
	var b2: float
	var a0: float = 1.0 + al
	var a1: float = -2.0 * cs
	var a2: float = 1.0 - al
	if type == "bp":
		b0 = al
		b1 = 0.0
		b2 = -al
	elif type == "lp":
		b0 = (1.0 - cs) / 2.0
		b1 = 1.0 - cs
		b2 = b0
	else:
		b0 = (1.0 + cs) / 2.0
		b1 = -(1.0 + cs)
		b2 = b0
	return PackedFloat64Array([b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0])


## musFilt: src filtered, times g, added into dst (or written over it).
static func _filt(src: PackedFloat32Array, dst: PackedFloat32Array, c: PackedFloat64Array, g: float, replace: bool,
		j: SoundSynth.Job) -> void:
	var x1: float = 0.0
	var x2: float = 0.0
	var y1: float = 0.0
	var y2: float = 0.0
	var c0: float = c[0]
	var c1: float = c[1]
	var c2: float = c[2]
	var c3: float = c[3]
	var c4: float = c[4]
	for i: int in src.size():
		if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
			await j.go
		var x: float = src[i]
		var y: float = c0 * x + c1 * x1 + c2 * x2 - c3 * y1 - c4 * y2
		if y < 1e-18 and y > -1e-18:
			y = 0.0
		x2 = x1
		x1 = x
		y2 = y1
		y1 = y
		if replace:
			dst[i] = y * g
		else:
			dst[i] += y * g


## musTab: one cycle of a wave from its harmonics, normalised, 2048 points and one more.
static func _tab(key: String, harm: Array) -> PackedFloat32Array:
	if _tabs.has(key):
		return _tabs[key]
	var n: int = 2048
	var t: PackedFloat32Array = PackedFloat32Array()
	t.resize(n + 1)
	for i: int in n:
		var s: float = 0.0
		for k: int in harm.size():
			s += _fv(harm[k]) * sin(2.0 * PI * (k + 1) * i / n)
		t[i] = s
	var pk: float = 0.0
	for i: int in n:
		pk = maxf(pk, absf(t[i]))
	for i: int in n:
		t[i] /= pk
	t[n] = t[0]
	_tabs[key] = t
	return t


## musKS: a Karplus-Strong string, with an optional slide gl = [from semitones, start, time] and vibrato
## vb = [rate, depth, start].
static func _ks(o: PackedFloat32Array, f: float, d: Dictionary, rnd: RngStream, gl: Array, vb: Array, j: SoundSynth.Job) -> void:
	var sr: float = float(rate())
	var n: int = o.size()
	var m: int = 4095
	var ring: PackedFloat32Array = PackedFloat32Array()
	ring.resize(4096)
	var p0: float = sr / f
	var c: float = _fv(d["c"])
	var g: float = pow(10.0, -3.0 / (f * _fv(d["dec"])))
	var ex: int = ceili(p0 * (pow(2.0, -_fv(gl[0]) / 12.0) if not gl.is_empty() else 1.0))
	var lp: float = 0.0
	var prev: float = 0.0
	var w: int = 0
	var p: float = p0
	var br: float = _fv(d["br"])
	var moving: bool = not gl.is_empty() or not vb.is_empty()
	for i: int in n:
		if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
			await j.go
		if moving and (i & 15) == 0:
			var t: float = i / sr
			var s: float = 0.0
			if not gl.is_empty():
				var s0: float = _fv(gl[0])
				var ts: float = _fv(gl[1])
				var tg: float = _fv(gl[2])
				if t < ts:
					s = s0
				elif t < ts + tg:
					var u: float = (t - ts) / tg
					s = s0 * (1.0 - u * u * (3.0 - 2.0 * u))
			if not vb.is_empty() and t > _fv(vb[2]):
				s += _fv(vb[1]) * minf(1.0, (t - _fv(vb[2])) / 0.4) * sin(2.0 * PI * _fv(vb[0]) * (t - _fv(vb[2])))
			p = p0 * pow(2.0, -s / 12.0)
		var x: float = 0.0
		if i < ex:
			x = rnd.next() * 2.0 - 1.0
			lp += br * (x - lp)
			x = lp
		var rp: float = w - (p - c)
		var i0: int = floori(rp)
		var fr: float = rp - i0
		var a: float = ring[i0 & m]
		var s2: float = a + (ring[(i0 + 1) & m] - a) * fr
		var y: float = x + g * ((1.0 - c) * s2 + c * prev)
		if y < 1e-18 and y > -1e-18:
			y = 0.0
		prev = s2
		ring[w & m] = y
		w += 1
		o[i] = y


## musBody: the instrument's body resonances, then a low-pass.
static func _body(o: PackedFloat32Array, d: Dictionary, j: SoundSynth.Job) -> void:
	var t: PackedFloat32Array = PackedFloat32Array()
	t.resize(o.size())
	for i: int in o.size():
		if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
			await j.go
		t[i] = o[i] * 0.6
	for b_v: Variant in _arr(d, "body"):
		var b: Array = b_v as Array
		await _filt(o, t, _bq("bp", _fv(b[0]), _fv(b[1])), _fv(b[2]) * 2.0, false, j)
	await _filt(t, o, _bq("lp", _fv(d["lp"]), 0.7), 1.0, true, j)


## musPartials: decaying sinusoids by recursion, with an optional linear attack of at seconds.
static func _partials(o: PackedFloat32Array, parts: Array, at: float, j: SoundSynth.Job) -> void:
	var sr: float = float(rate())
	var n: int = o.size()
	for pa_v: Variant in parts:
		var pa: Array = pa_v as Array
		var f: float = _fv(pa[0])
		if f >= sr * 0.45:
			continue
		var w: float = 2.0 * PI * f / sr
		var k: float = 2.0 * cos(w)
		var dk: float = exp(-1.0 / (_fv(pa[2]) * sr))
		var s1: float = 0.0
		var s2: float = -sin(w)
		var amp: float = _fv(pa[1])
		var na: int = mini(n, ceili(at * sr)) if at != 0.0 else 0
		for i: int in na:
			var s: float = k * s1 - s2
			s2 = s1
			s1 = s
			amp *= dk
			o[i] += s * amp * i / na
		for i: int in range(na, n):
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			var s: float = k * s1 - s2
			s2 = s1
			s1 = s
			amp *= dk
			o[i] += s * amp
			if amp < 1e-5:
				break


## musRender: one note (instrument, MIDI pitch, variant) as samples peaking at 0.9.
## ks: 0 plain, 1 slide up a whole tone, 2 vibrato, 3 harmonic. pipa: 0 pluck, 1 tremolo. bow: v - 5 = portamento
## start in semitones. drums, wood, gong: 0/1 strokes.
static func render(ins: String, m: int, v: int) -> PackedFloat32Array:
	var r: PackedFloat32Array = (_render as Callable).call(ins, m, v, SoundSynth.Job.new())
	return r


## Starts making a note as a stream under job, as SoundSynth.make does a sound: the caller resumes the job each
## frame until job.done; the stream is then job.out.
static func make(ins: String, m: int, v: int, job: SoundSynth.Job) -> void:
	var a: PackedFloat32Array = await _render(ins, m, v, job)
	var w: AudioStreamWAV = await SoundSynth._stream(a, false, job)
	w.mix_rate = rate()
	job.out = w
	job.done = true


static func _render(ins: String, m: int, v: int, j: SoundSynth.Job) -> PackedFloat32Array:
	var d: Dictionary = instrument(ins)
	var sr: float = float(rate())
	var n: int = floori(_fv(d["len"]) * sr)
	var o: PackedFloat32Array = PackedFloat32Array()
	o.resize(n)
	var rnd: RngStream = RngStream.new(m * 131 + v * 7 + _iv(d["i"]) * 1009 + 17)
	var f: float = hz(m)
	var kind: String = str(d["kind"])
	if kind == "ks":
		if v == 3:
			await _partials(o, [[f, 1, 0.9], [f * 2, 0.25, 0.35], [f * 3, 0.08, 0.2]], 0.004, j)
		else:
			await _ks(o, f, d, rnd, [-2, 0.06, 0.16] if v == 1 else [], [4.8, 0.22, 0.35] if v == 2 else [], j)
			await _body(o, d, j)
	elif kind == "pipa":
		var pl: PackedFloat32Array = PackedFloat32Array()
		pl.resize(floori(0.5 * sr))
		await _ks(pl, f, d, rnd, [], [], j)
		await _body(pl, d, j)
		if v == 0:
			for i: int in mini(pl.size(), n):
				if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
					await j.go
				o[i] = pl[i]
		else:
			var t: float = 0.0
			var plen: int = pl.size()
			while t < _fv(d["len"]) - 0.1:
				var at: int = floori(t * sr)
				var a: float = 0.65 + 0.35 * rnd.next()
				var i: int = 0
				while i < plen and at + i < n:
					if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
						await j.go
					o[at + i] += pl[i] * a * (1.0 if i < plen - 400 else float(plen - i) / 400.0)
					i += 1
				t += 1.0 / (12.5 + 2.0 * rnd.next())
	elif kind == "wind" or kind == "bow":
		var bow: bool = kind == "bow"
		var tab: PackedFloat32Array = _tab("saw", [1, 0.5, 0.33, 0.25, 0.2, 0.17, 0.14, 0.12, 0.11, 0.1]) if bow else _tab(ins, _arr(d, "harm"))
		var vib: Array = _arr(d, "vib")
		var vr: float = _fv(vib[0])
		var vd: float = _fv(vib[1])
		var gl: float = float(v - 5) if bow else 0.0
		var at: float = 0.08 if bow else _fv(d["at"])
		var ph: float = 0.0
		var wob: float = 0.0
		var nz: PackedFloat32Array = PackedFloat32Array()
		nz.resize(n)
		for i: int in n:
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			nz[i] = rnd.next() * 2.0 - 1.0
		var nb: PackedFloat32Array = PackedFloat32Array()
		nb.resize(n)
		await _filt(nz, nb, _bq("bp", 2500.0 if bow else f * 2.1, 0.8 if bow else 1.3), 1.0, true, j)
		var inc: float = 0.0
		var env: float = 0.0
		var br: float = 0.0
		var bz: float = _fv(d.get("buzz", 0))
		var breath: float = _fv(d.get("breath", 0))
		for i: int in n:
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			if (i & 15) == 0:
				var t: float = i / sr
				var s: float
				if bow:
					s = gl * (1.0 - (t / 0.16) * (t / 0.16) * (3.0 - 2.0 * t / 0.16)) if t < 0.16 and gl != 0.0 else 0.0
				else:
					s = -0.35 * maxf(0.0, 1.0 - t / 0.07)
				var grow: float = minf(1.0, maxf(0.0, (t - 0.28) / 0.8))
				s += vd * grow * (1.0 + 0.25 * sin(0.9 * t)) * sin(2.0 * PI * vr * t + 0.4 * sin(1.3 * t))
				inc = f * (1.0 + s * 0.05776) / sr
				wob += (rnd.next() - 0.5) * 0.08
				wob *= 0.98
				env = minf(1.0, t / at) * (0.82 + 0.18 * minf(1.0, t / 0.9)) * (1.0 + wob)
				br = (0.05 if bow else breath * (1.0 + 2.5 * exp(-t / 0.06))) * 4.0
			ph += inc
			if ph >= 1.0:
				ph -= 1.0
			var pp: float = ph * 2048.0
			var i0: int = int(pp)
			var x: float = tab[i0] + (tab[i0 + 1] - tab[i0]) * (pp - i0)
			if bz != 0.0:
				var y: float = 2.4 * x
				var y2: float = y * y
				x = x * (1.0 - bz) + bz * maxf(-1.0, minf(1.0, y * (27.0 + y2) / (27.0 + 9.0 * y2)))
			o[i] = (x + nb[i] * br) * env
		if bow:
			var t2: PackedFloat32Array = PackedFloat32Array()
			t2.resize(n)
			for i: int in n:
				if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
					await j.go
				t2[i] = o[i] * 0.3
			await _filt(o, t2, _bq("bp", 720.0, 2.2), 1.1, false, j)
			await _filt(o, t2, _bq("bp", 1550.0, 3.0), 0.8, false, j)
			await _filt(o, t2, _bq("bp", 2700.0, 4.0), 0.45, false, j)
			await _filt(t2, o, _bq("lp", 5200.0, 0.7), 1.0, true, j)
	elif kind == "bell":
		await _partials(o, [[f, 1, 1.1], [f * 2.76, 0.45, 0.5], [f * 5.4, 0.22, 0.3], [f * 8.93, 0.1, 0.18], [f * 0.5, 0.12, 1.4]], 0.002, j)
		for i: int in 300:
			o[i] += (rnd.next() * 2.0 - 1.0) * 0.15 * (1.0 - i / 300.0)
	elif kind == "gong":
		var b: float = 140.0 if v != 0 else 92.0
		await _partials(o, [[b, 1, 2.2], [b * 1.47, 0.6, 1.6], [b * 1.98, 0.5, 1.3], [b * 2.61, 0.38, 1.1], [b * 3.2, 0.3, 0.9],
				[b * 3.96, 0.24, 0.8], [b * 4.7, 0.18, 0.7], [b * 5.63, 0.14, 0.6], [b * 6.7, 0.1, 0.5], [b * 0.51, 0.4, 2.6]], 0.06, j)
		var nz: PackedFloat32Array = PackedFloat32Array()
		nz.resize(n)
		for i: int in 4000:
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			nz[i] = (rnd.next() * 2.0 - 1.0) * exp(-i / 900.0)
		await _filt(nz, o, _bq("bp", 600.0, 1.0), 0.5, false, j)
	elif kind == "fdrum" or kind == "bdrum":
		var big: bool = kind == "bdrum"
		var f0: float = (120.0 if v != 0 else 52.0) if big else (170.0 if v != 0 else 88.0)
		var sw: float = (60.0 if v != 0 else 55.0) if big else (90.0 if v != 0 else 95.0)
		var dec: float = (0.12 if v != 0 else 0.45) if big else (0.08 if v != 0 else 0.2)
		var ph: float = 0.0
		for i: int in n:
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			var t: float = i / sr
			var fr: float = f0 + sw * exp(-t / 0.035)
			ph += fr / sr
			o[i] = sin(2.0 * PI * ph) * exp(-t / dec)
		var nz: PackedFloat32Array = PackedFloat32Array()
		nz.resize(n)
		var nd: float = 0.06 if big else 0.03
		for i: int in n:
			if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
				await j.go
			nz[i] = (rnd.next() * 2.0 - 1.0) * exp(-i / sr / nd)
		var ff: float = (1800.0 if v != 0 else 500.0) if big else (2200.0 if v != 0 else 1300.0)
		await _filt(nz, o, _bq("lp" if big else "bp", ff, 1.0), 0.6 if big else (0.8 if v != 0 else 0.45), false, j)
	elif kind == "wood":
		await _partials(o, [[760, 1, 0.04], [1240, 0.5, 0.025]] if v != 0 else [[1150, 1, 0.035], [1830, 0.45, 0.02]], 0.0, j)
		for i: int in 40:
			o[i] += (rnd.next() * 2.0 - 1.0) * 0.4 * (1.0 - i / 40.0)
	var pk: float = 0.0
	for i: int in n:
		if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
			await j.go
		var a: float = absf(o[i])
		if a > pk:
			pk = a
	var kk: float = 0.9 / pk if pk > 0.0 else 0.0
	var fd: int = mini(n, floori(0.03 * sr))
	for i: int in n:
		if (i & SoundSynth.SLICE_MASK) == 0 and j.over():
			await j.go
		o[i] *= kk
	for i: int in fd:
		o[n - 1 - i] *= float(i) / fd
	return o


# ---------------------------------------------------------------- composition

## A piece playing from t0: its plan, where it is, and the notes composed and not yet played (q).
class Deck:
	extends RefCounted
	var key: String = ""
	var p: Dictionary = {}
	var seed: int = 0
	var motifs: Array = []
	var beat: float = 1.0
	var t0: float = 0.0
	var bar_t: float = 0.0
	var bar: int = 0
	var cycle: int = 0
	var plan: Array = []
	var pi: int = 0
	var left: int = 0
	var si: int = 0
	var slot: Dictionary = {}
	## Notes: [t, instrument, midi, velocity, variant, duration, pan (-1, 0, 1), priority].
	var q: Array = []
	## The danger (0..1), low health and Ascent floor the battle layers grow with (musDanger).
	var intensity: float = 0.0
	var low: int = 0
	var floor_n: int = 0
	var prev: Dictionary = {}
	var done: bool = false
	var home: Dictionary = {}
	var rng: RngStream = null


## musPiece: a piece by key: lobby, results, trial:s, master:s, ascent:s, win:s, lose:s.
static func piece(key: String) -> Dictionary:
	var parts: PackedStringArray = key.split(":")
	var k: String = parts[0]
	var a: int = int(parts[1]) if parts.size() > 1 and parts[1].is_valid_int() else 0
	var s: int = posmod(a, 6)
	var stages: Array = _arr(data(), "stages")
	var t: Dictionary = (stages[s] as Dictionary).duplicate() if s < stages.size() else {}
	var base: Dictionary = _dict(data(), "base")
	var out: Dictionary
	if base.has(k):
		out = (base[k] as Dictionary).duplicate()
	elif k == "trial":
		out = t
	elif k == "master":
		var lead: String = str(t["lead"])
		if lead == "qin" or lead == "zheng" or lead == "xiao":
			lead = "erhu"
		out = t
		out.merge({"name": str(t["name"]) + " - Master", "bpm": maxf(112.0, _round(_fv(t["bpm"]) * 1.4)), "lead": lead,
			"ans": "erhu" if lead == "pipa" else "pipa", "acc": "ost", "perc": "battle", "rh": "fast", "orn": 0.25,
			"rest": 0.04, "floorI": 0.65}, true)
	elif k == "ascent":
		out = t
		out.merge({"name": str(t["name"]) + " - Ascent", "tonic": _fv(t["tonic"]) + 2.0, "bpm": _round(_fv(t["bpm"]) * 1.15),
			"lead": "dizi" if str(t["ans"]) == "bell" else str(t["ans"]), "ans": str(t["lead"]),
			"rh": "flow" if str(t["rh"]) == "calm" else str(t["rh"]), "asc": 1}, true)
	elif k == "win" or k == "lose":
		out = t
		out["once"] = k
	else:
		out = (base["lobby"] as Dictionary).duplicate()
	out["key"] = key
	return out


static func _pf(p: Dictionary, k: String) -> float:
	return _fv(p.get(k, 0))


static func _ps(p: Dictionary, k: String) -> String:
	var v: Variant = p.get(k, "")
	return v if v is String else ""


## musMidi: the MIDI pitch of scale index idx.
static func midi(p: Dictionary, idx: int) -> int:
	var md: Array = _arr(_dict(data(), "modes"), _ps(p, "mode"))
	var o: int = floori(idx / 5.0)
	return int(_pf(p, "tonic")) + 12 * o + _iv(md[idx - 5 * o])


## musHome: the scale index of the tonic nearest below an instrument's centre.
static func home_of(p: Dictionary, ins: String) -> int:
	var d: Dictionary = instrument(ins)
	var c: float = (_fv(d["lo"]) + _fv(d["hi"])) / 2.0 - 4.0
	return 5 * int(_round((c - _pf(p, "tonic")) / 12.0))


## musClampIdx: idx moved by octaves into the instrument's range.
static func clamp_idx(p: Dictionary, ins: String, idx: int) -> int:
	var d: Dictionary = instrument(ins)
	var hi: int = _iv(d["hi"])
	var lo: int = _iv(d["lo"])
	while midi(p, idx) > hi:
		idx -= 5
	while midi(p, idx) < lo:
		idx += 5
	return idx


static func _pick(r: RngStream, a: Array) -> Variant:
	return a[int(r.next() * a.size())]


## musDeck: a piece starting at t0; seed -1 = the hash of its key.
static func deck(key: String, t0: float, seed: int = -1) -> Deck:
	var dk: Deck = Deck.new()
	dk.key = key
	dk.p = piece(key)
	dk.seed = hash_text(key) if seed < 0 else seed & MASK
	var r: RngStream = RngStream.new(dk.seed)
	var rh: Dictionary = _dict(_dict(data(), "rhythms"), _ps(dk.p, "rh"))
	var steps: Array = _arr(data(), "steps")
	for k: int in 3:
		var pat: Array = _pick(r, _arr(rh, "m")) as Array
		var st: Array = []
		for j: int in range(1, pat.size()):
			st.append(_iv(_pick(r, steps)))
		var start: int = [0, 2, 3, 1, 4][int(r.next() * 5)]
		dk.motifs.append({"rh": pat, "st": st, "start": start})
	dk.beat = 60.0 / _pf(dk.p, "bpm")
	dk.t0 = t0
	dk.bar_t = t0
	dk.intensity = _pf(dk.p, "floorI")
	dk.rng = RngStream.new(dk.seed ^ 0x9e3779b9)
	for i: Variant in _arr(data(), "pitched"):
		dk.home[str(i)] = home_of(dk.p, str(i))
	_plan(dk)
	return dk


## musPlan: the slots of one cycle of the piece.
static func _plan(dk: Deck) -> void:
	var p: Dictionary = dk.p
	var c: int = dk.cycle
	var r: RngStream = RngStream.new((dk.seed * 31 + c * 7919 + 1) & MASK)
	var tfs: Array = _arr(data(), "transforms")
	var tf: Callable = func() -> String: return str(_pick(r, tfs))
	var pl: Array = []
	var once: String = _ps(p, "once")
	if once == "win":
		pl.append({"k": "win", "bars": 3})
	elif once == "lose":
		pl.append({"k": "lose", "bars": 4})
	else:
		pl.append({"k": "intro", "bars": 2 if c != 0 else (2 if _ps(p, "acc") == "ost" else 4)})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 0, "tf": "", "end": "half"})
		pl.append({"k": "mel", "bars": 2, "who": 1, "m": 0, "tf": tf.call() if c != 0 else "", "end": "tonic"})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 1, "tf": "", "end": "half"})
		pl.append({"k": "mel", "bars": 2, "who": 1, "m": 1, "tf": "orn" if c != 0 else "", "end": "tonic"})
		pl.append({"k": "rest", "bars": 1})
		var reg: int = -1 if c % 3 == 1 else 2
		pl.append({"k": "mel", "bars": 2, "who": 1, "m": 2, "tf": tf.call(), "end": "open", "reg": reg})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 0, "tf": tf.call(), "end": "half", "reg": reg})
		pl.append({"k": "mel", "bars": 2, "who": 1, "m": 2, "tf": tf.call(), "end": "half"})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 1, "tf": tf.call(), "end": "tonic"})
		pl.append({"k": "rest", "bars": 1})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 0, "tf": "orn" if c % 2 != 0 else "", "end": "half"})
		pl.append({"k": "mel", "bars": 2, "who": 1, "m": 0, "tf": "seq" if c != 0 else "", "end": "half"})
		pl.append({"k": "mel", "bars": 2, "who": 0, "m": 1, "tf": "", "end": "tonic", "cad": 1})
		pl.append({"k": "rest", "bars": 3 if _pf(p, "quiet") != 0.0 else 2})
	dk.plan = pl
	dk.pi = 0
	dk.left = 0


## musEv.
static func _ev(dk: Deck, t: float, ins: String, m: int, v: float, vr: int, dur: float, pan: int, pr: int) -> void:
	dk.q.append([t, ins, m, v, vr, dur, pan, pr])


static func _sum(a: Array) -> float:
	var s: float = 0.0
	for x: Variant in a:
		s += _fv(x)
	return s


## musPhrase: a two-bar phrase of the lead (who 0) or the answer (who 1) from a motif, landing on its target.
static func _phrase(dk: Deck, sl: Dictionary, t0: float) -> void:
	var p: Dictionary = dk.p
	var r: RngStream = dk.rng
	var beat: float = dk.beat
	var mo: Dictionary = dk.motifs[_iv(sl["m"])]
	var ins: String = _ps(p, "ans") if _iv(sl.get("who", 0)) != 0 else _ps(p, "lead")
	var home: int = _iv(dk.home[ins])
	var rhs: Dictionary = _dict(_dict(data(), "rhythms"), _ps(p, "rh"))
	var notes: Array = []
	var rh: Array = (mo["rh"] as Array).duplicate()
	var st: Array = (mo["st"] as Array).duplicate()
	var tfn: String = str(sl.get("tf", ""))
	if tfn == "inv":
		st = st.map(func(x: Variant) -> int: return -_iv(x))
	if tfn == "ret":
		st.reverse()
		st = st.map(func(x: Variant) -> int: return -_iv(x))
	var idx: int = home + _iv(mo["start"]) + _iv(sl.get("reg", 0)) + (2 if tfn == "seq" else 0)
	if tfn == "aug":
		rh = rh.map(func(x: Variant) -> float: return _fv(x) * 2.0)
		var s: float = 0.0
		var k: int = 0
		while k < rh.size() and s + _fv(rh[k]) <= 6.0:
			s += _fv(rh[k])
			k += 1
		rh = rh.slice(0, maxi(1, k))
	var pos: float = 0.0
	for k: int in rh.size():
		if k != 0:
			idx += _iv(st[k - 1])
		notes.append([pos, _fv(rh[k]), idx])
		pos += _fv(rh[k])
	var cr: Array = _pick(r, _arr(rhs, "c")) as Array
	var off: float = 8.0 - pos
	var end: String = str(sl.get("end", ""))
	var tgt: int = 0 if end == "tonic" else 3 if end == "half" else (2 if r.next() < 0.5 else 1)
	var target: int = home + tgt
	for o: int in [5, -5]:
		if absi(home + tgt + o - idx) < absi(target - idx):
			target = home + tgt + o
	var crs: Array = cr
	var cs: float = _sum(cr)
	if cs != off:
		if off >= 4.0:
			crs = cr.map(func(x: Variant) -> float: return _fv(x) * off / cs)
		else:
			crs = [off]
	pos = 8.0 - _sum(crs)
	for k: int in crs.size():
		var rem: int = crs.size() - 1 - k
		if rem == 0:
			idx = target
		else:
			var dlt: int = target - idx
			var sg: int = signi(dlt)
			if sg == 0:
				sg = 1 if r.next() < 0.5 else -1
			if absi(dlt) > rem:
				idx += sg * mini(2, ceili(absi(dlt) / float(rem + 1)))
			else:
				idx += sg if r.next() < 0.6 else -sg
		notes.append([pos, _fv(crs[k]), idx])
		pos += _fv(crs[k])
	if tfn == "orn":
		for k: int in range(notes.size() - 2, -1, -1):
			var nn: Array = notes[k]
			if _fv(nn[1]) >= 1.0:
				nn[1] = _fv(nn[1]) / 2.0
				notes.insert(k + 1, [_fv(nn[0]) + _fv(nn[1]), nn[1], _iv(nn[2]) + (1 if r.next() < 0.5 else -1)])
	var d: Dictionary = instrument(ins)
	var dkind: String = str(d["kind"])
	var ks: bool = dkind == "ks"
	var pan: int = 1 if _iv(sl.get("who", 0)) != 0 else -1
	var vb: float = 0.55 if _pf(p, "quiet") != 0.0 else 0.72
	var prev_m: int = _iv(dk.prev.get(ins, 0))
	var rest: float = _pf(p, "rest")
	var orn: float = _pf(p, "orn")
	var dlen: float = _fv(d["len"])
	for k: int in notes.size():
		var note: Array = notes[k]
		var b: float = _fv(note[0])
		var ln: float = _fv(note[1])
		var last: bool = k == notes.size() - 1
		if not last and k != 0 and r.next() < rest:
			continue
		var i: int = clamp_idx(p, ins, _iv(note[2]))
		var m: int = midi(p, i)
		var t: float = t0 + b * beat
		var v: float = vb + 0.18 * sin(PI * (b + ln / 2.0) / 8.0) + (r.next() - 0.5) * 0.08
		if last:
			v *= 0.85
		var vr: int = 0
		var dur: float = minf(dlen - 0.5, ln * beat * (1.15 if last else 0.92))
		if ks:
			if ln >= 1.5 and r.next() < 0.45:
				vr = 2
			elif r.next() < orn * 0.5:
				vr = 1
		elif dkind == "bow":
			var iv: int = prev_m - m if prev_m != 0 else 0
			vr = iv + 5 if iv != 0 and absi(iv) <= 4 and r.next() < 0.55 else 5
		elif dkind == "pipa":
			vr = 1 if ln * beat >= 0.7 else 0
		if (dkind == "wind" or dkind == "bow") and ln >= 1.0 and r.next() < orn:
			var gi: int = clamp_idx(p, ins, i + (1 if r.next() < 0.7 else -1))
			_ev(dk, t - 0.07, ins, midi(p, gi), v * 0.55, 5 if dkind == "bow" else 0, 0.08, pan, 1)
		if dkind == "bell" and ln >= 2.0:
			_ev(dk, t + beat, ins, midi(p, clamp_idx(p, ins, i + 5)), v * 0.35, 0, 0.0, -pan, 0)
		_ev(dk, t, ins, m, v, vr, dur, pan, 2)
		prev_m = m
	dk.prev[ins] = prev_m


## musAcc: the accompaniment of one bar.
static func _acc(dk: Deck, t0: float, kind: String, bar_n: int) -> void:
	var p: Dictionary = dk.p
	var r: RngStream = dk.rng
	var beat: float = dk.beat
	var acc: String = _ps(p, "acc")
	var ins: String = str(_dict(data(), "acc_instrument").get(acc, "zheng"))
	var home: int = _iv(dk.home[ins]) - 5
	var intensity: float = dk.intensity
	var roots: Array = [0, 0, -2, 0, 3, 0, -1, 0]
	var root: int = 0 if kind == "cad" else roots[bar_n % 8]
	var v: float = (0.3 if _pf(p, "quiet") != 0.0 else 0.38) + 0.12 * intensity
	var nt: Callable = func(j: int) -> int: return midi(p, clamp_idx(p, ins, home + root + j))
	if acc == "arp":
		var pat: Array = [0, 3, 5, 3, 7, 5, 3, 1]
		var step: float = 0.5 if intensity > 0.3 or _ps(p, "rh") == "flow" else 1.0
		var b: float = 0.0
		while b < 4.0:
			var bi: int = int(b / step)
			var j: int = pat[bi % 8]
			var mj: int = nt.call(j)
			_ev(dk, t0 + b * beat, ins, mj, v * (1.0 if b == 0.0 else 0.75), 0, 0.0, 1 if bi % 2 != 0 else -1, 0 if b != 0.0 else 1)
			b += step
	elif acc == "pulse":
		for b: int in 4:
			var mp: int = nt.call(5 if b % 2 != 0 else 0)
			_ev(dk, t0 + b * beat, ins, mp, v * (0.7 if b != 0 else 1.0), 0, 0.0, 0, 0 if b != 0 else 1)
		if intensity > 0.4:
			var m3: int = nt.call(3)
			_ev(dk, t0 + 3.5 * beat, ins, m3, v * 0.6, 0, 0.0, 1, 0)
	elif acc == "sparse":
		if bar_n % 2 == 0:
			var m0: int = nt.call(0)
			_ev(dk, t0, ins, m0, v, 2, 0.0, -1, 1)
		if bar_n % 4 == 1:
			var m8: int = nt.call(8 if r.next() < 0.5 else 10)
			_ev(dk, t0 + 2.0 * beat, ins, m8, v * 0.7, 3, 0.0, 1, 0)
	elif acc == "drone":
		var md: int = nt.call(0)
		_ev(dk, t0, ins, md, v * 1.1, 2, 0.0, 0, 1)
		if r.next() < 0.6:
			var m: int = nt.call(3 if r.next() < 0.5 else 5)
			_ev(dk, t0 + 2.0 * beat, ins, m, v * 0.7, 3 if r.next() < 0.3 else 0, 0.0, 1, 0)
	elif acc == "ost":
		var pa: Array = [0, 0, 3, 2] if bar_n % 2 != 0 else [0, 0, 3, 5]
		for b: int in 4:
			var mo: int = nt.call(pa[b])
			_ev(dk, t0 + b * beat, ins, mo, v * (0.7 if b != 0 else 1.0), 1 if b == 3 else 0,
					beat * 0.95 if b == 3 else beat * 0.5, 1 if b % 2 != 0 else -1, 0 if b != 0 else 1)


## One stroke of unpitched percussion at beat t of the bar.
static func _hit(dk: Deck, t0: float, t: float, ins: String, v: float, vr: int = 0, pr: int = 0) -> void:
	_ev(dk, t0 + t * dk.beat, ins, 36, v, vr, 0.0, 0, pr)


## musPerc: the piece's own percussion plus the battle layer that grows with the danger, low health and the floor.
static func _perc(dk: Deck, t0: float, bar_n: int, kind: String) -> void:
	var p: Dictionary = dk.p
	var b: float = dk.beat
	var intensity: float = dk.intensity
	var r: RngStream = dk.rng
	var pc: String = _ps(p, "perc")
	if pc == "wood":
		_hit(dk, t0, 0, "wood", 0.28, 0, 1)
		if bar_n % 2 != 0:
			_hit(dk, t0, 2, "wood", 0.18)
	elif pc == "drum":
		_hit(dk, t0, 0, "fdrum", 0.32, 0, 1)
		_hit(dk, t0, 2.5, "fdrum", 0.2)
		_hit(dk, t0, 3, "fdrum", 0.16, 1)
	elif pc == "bells":
		if bar_n % 2 == 0:
			var h: int = _iv(dk.home["bell"])
			var step: int = [0, 2, 3][int(r.next() * 3)]
			_ev(dk, t0, "bell", midi(p, clamp_idx(p, "bell", h + step)), 0.3, 0, 0.0, 1, 0)
	elif pc == "temple":
		for k: int in 4:
			_hit(dk, t0, k, "wood", 0.14 if k != 0 else 0.22, 1)
		if bar_n % 8 == 0:
			_hit(dk, t0, 0, "gong", 0.32, 1, 1)
	elif pc == "march":
		_hit(dk, t0, 0, "bdrum", 0.42, 0, 1)
		_hit(dk, t0, 2, "bdrum", 0.28)
		_hit(dk, t0, 3.5, "bdrum", 0.18, 1)
	elif pc == "battle":
		_hit(dk, t0, 0, "bdrum", 0.62, 0, 2)
		_hit(dk, t0, 1.5, "bdrum", 0.4)
		_hit(dk, t0, 2, "bdrum", 0.55, 0, 1)
		_hit(dk, t0, 3, "bdrum", 0.4)
		for k: int in 8:
			_hit(dk, t0, k * 0.5, "fdrum", 0.24 if k % 2 != 0 else 0.16, 1 if k % 4 == 3 else 0)
		_hit(dk, t0, 0, "wood", 0.26)
		_hit(dk, t0, 1.5, "wood", 0.22)
		_hit(dk, t0, 3, "wood", 0.22)
		if bar_n % 8 == 0:
			_hit(dk, t0, 0, "gong", 0.5, 0, 2)
		if bar_n % 4 == 3:
			for k: int in 8:
				_hit(dk, t0, 2 + k * 0.25, "fdrum", 0.15 + 0.03 * k, 1)
	if kind == "intro" and bar_n == 0 and _ps(p, "acc") == "ost":
		_hit(dk, t0, 0, "gong", 0.55, 0, 2)
	if pc != "battle":
		if intensity > 0.12:
			_hit(dk, t0, 0, "fdrum", 0.25 + 0.3 * intensity, 0, 1)
			_hit(dk, t0, 2, "fdrum", 0.2 + 0.25 * intensity)
		if intensity > 0.3 and pc != "march":
			_hit(dk, t0, 0, "bdrum", 0.3 + 0.25 * intensity, 0, 1)
			_hit(dk, t0, 1.5, "bdrum", 0.22 + 0.18 * intensity)
		if intensity > 0.3:
			for k: int in [1, 3, 5, 7]:
				if r.next() < intensity:
					_hit(dk, t0, k * 0.5, "wood", 0.12 + 0.1 * intensity)
		if intensity > 0.5:
			_hit(dk, t0, 3, "fdrum", 0.25, 1)
			_hit(dk, t0, 3.5, "fdrum", 0.22, 1)
			if bar_n % 2 == 0:
				var pi: int = clamp_idx(p, "pipa", home_of(p, "pipa") - 5)
				_ev(dk, t0, "pipa", midi(p, pi), 0.22 + 0.2 * intensity, 1, b * 1.9, -1, 1)
		if intensity > 0.75:
			if bar_n % 4 == 0:
				_hit(dk, t0, 0, "gong", 0.3 + 0.2 * intensity, 0, 1)
			if bar_n % 4 == 3:
				for k: int in 4:
					_hit(dk, t0, 3 + k * 0.25, "fdrum", 0.18 + 0.05 * k, 1)
	if dk.low != 0:
		_hit(dk, t0, 0.3, "bdrum", 0.26, 1)
		_hit(dk, t0, 2.3, "bdrum", 0.22, 1)
		if intensity <= 0.3:
			_hit(dk, t0, 0, "bdrum", 0.32, 0, 1)
			_hit(dk, t0, 2, "bdrum", 0.28)
	if _pf(p, "asc") != 0.0:
		var f: int = dk.floor_n
		if f >= 3 and bar_n % 2 == 1:
			var h: int = _iv(dk.home["bell"])
			_ev(dk, t0 + 3.0 * b, "bell", midi(p, clamp_idx(p, "bell", h + ((bar_n >> 1) % 5))), 0.18 + 0.02 * mini(f, 8), 0, 0.0, -1, 0)
		if f >= 6:
			for k: int in [1, 3]:
				_hit(dk, t0, k, "bdrum", 0.16 + 0.015 * mini(f, 12), 1)
		if f >= 10 and bar_n % 4 == 0:
			_hit(dk, t0, 0, "gong", 0.35, 1, 1)


## musCadence: the short piece of a win (3 bars) or a loss (4 bars).
static func _cadence(dk: Deck, t0: float, kind: String, bi: int) -> void:
	var p: Dictionary = dk.p
	var b: float = dk.beat
	if kind == "win":
		if bi == 0:
			var h: int = _iv(dk.home["zheng"]) - 5
			for k: int in 11:
				_ev(dk, t0 + k * b * 0.25, "zheng", midi(p, clamp_idx(p, "zheng", h + k)), 0.3 + 0.03 * k, 0, 0.0, 1 if k % 2 != 0 else -1, 1)
			_ev(dk, t0 + 3.0 * b, "bell", midi(p, clamp_idx(p, "bell", _iv(dk.home["bell"]))), 0.45, 0, 0.0, 1, 2)
		elif bi == 1:
			_ev(dk, t0, "gong", 36, 0.5, 0, 0.0, 0, 2)
			_ev(dk, t0, "qin", midi(p, clamp_idx(p, "qin", _iv(_iv(dk.home["qin"])) - 5)), 0.6, 2, 0.0, -1, 2)
			var l: String = "dizi" if _ps(p, "lead") == "bell" else _ps(p, "lead")
			_ev(dk, t0, l, midi(p, clamp_idx(p, l, _iv(dk.home[l]))), 0.6, 5 if l == "erhu" else 1 if l == "pipa" else 0, minf(1.7, b * 4.0), 0, 2)
			_ev(dk, t0 + 2.0 * b, "bell", midi(p, clamp_idx(p, "bell", _iv(_iv(dk.home["bell"])) + 5)), 0.3, 0, 0.0, 1, 1)
	else:
		var e: String = "erhu" if _ps(p, "lead") == "erhu" or _ps(p, "ans") == "erhu" else "xiao"
		var h: int = home_of(p, e)
		if bi < 3:
			var seq: Array = [[4, 3], [3, 2], [1, 0]][bi]
			_ev(dk, t0, e, midi(p, clamp_idx(p, e, h + _iv(seq[0]))), 0.5, 5 if e == "erhu" else 0, b * 1.9, 0, 2)
			_ev(dk, t0 + 2.0 * b, e, midi(p, clamp_idx(p, e, h + _iv(seq[1]))), 0.45, ((6 if bi == 2 else 5) if e == "erhu" else 0),
					b * (3.6 if bi == 2 else 1.9), 0, 2)
			_ev(dk, t0, "qin", midi(p, clamp_idx(p, "qin", home_of(p, "qin") - 5 + (-2 if bi == 1 else 0))), 0.45, 2, 0.0, -1, 1)
		if bi == 2:
			_ev(dk, t0 + 2.0 * b, "gong", 36, 0.28, 0, 0.0, 0, 1)


## musBar: composes one bar at the deck's bar time.
static func bar(dk: Deck) -> void:
	if dk.left == 0:
		if dk.pi >= dk.plan.size():
			if _ps(dk.p, "once") != "":
				dk.done = true
				dk.bar_t = INF
				return
			dk.cycle += 1
			dk.rng = RngStream.new(dk.seed ^ ((dk.cycle * 0x85ebca6b) & MASK))
			_plan(dk)
		dk.slot = dk.plan[dk.pi]
		dk.pi += 1
		dk.left = _iv(dk.slot["bars"])
		dk.si = 0
	var sl: Dictionary = dk.slot
	var t: float = dk.bar_t
	var k: String = str(sl["k"])
	var p: Dictionary = dk.p
	if k == "win" or k == "lose":
		_cadence(dk, t, k, dk.si)
	else:
		var cad: bool = _iv(sl.get("cad", 0)) != 0
		if k == "mel" and dk.si == 0:
			_phrase(dk, sl, t)
		var kind: String = "intro" if k == "intro" else ("cad" if cad and dk.si == 1 else "mel")
		_acc(dk, t, kind, dk.bar)
		if k == "intro" and dk.bar % 2 == 0 and _pf(p, "quiet") == 0.0 and _ps(p, "acc") != "ost":
			_ev(dk, t + 2.0 * dk.beat, "qin", midi(p, clamp_idx(p, "qin", _iv(dk.home["qin"]))), 0.35, 3, 0.0, 1, 0)
		if cad and dk.si == 1 and _ps(p, "perc") != "battle":
			_ev(dk, t, "bell", midi(p, clamp_idx(p, "bell", _iv(dk.home["bell"]))), 0.22, 0, 0.0, 1, 0)
		_perc(dk, t, dk.bar, k)
	dk.si += 1
	dk.left -= 1
	dk.bar += 1
	dk.bar_t += 4.0 * dk.beat


## musFill: composes until the next bar would start at or after horizon.
static func fill(dk: Deck, horizon: float) -> void:
	var g: int = 0
	while dk.bar_t < horizon and not dk.done and g < 64:
		g += 1
		bar(dk)
