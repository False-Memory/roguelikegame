class_name SoundSynth
extends RefCounted
## The game's sound effects, made from data: data/sound/sounds.json (written from the JavaScript game by
## tests/godot/ref/sound_data.cjs) says what each sound is made of, and this renders it into samples, as sound.js
## sndRenderOne, sndLayer, sndBiquad, sndOsc and sndBed do. No audio files: a new sound is a new entry in that file.
## A variant is rendered on first use (render cost: see docs/port/godot-by-feature.md) and kept. render() makes one
## at once; make() is the same code as a coroutine that pauses whenever its Job's time is spent and goes on when
## the Job is resumed, so a build without threads can spread a long sound over many frames.
## The samples are float32 like the browser's Float32Array, the random numbers mulberry32 like sndRng, so a render
## matches the JavaScript one (tests/audio compares them sample by sample).

const PATH: String = "res://data/sound/sounds.json"
const TAU_JS: float = 6.2832

## How often (in samples) a render looks at the clock.
const SLICE_MASK: int = 255

static var _data: Dictionary = {}
static var _read: bool = false


## sounds.json, read once ({} when it is missing).
static func data() -> Dictionary:
	if not _read:
		_read = true
		var parsed: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(PATH))
		if parsed.ok and parsed.value is Dictionary:
			_data = parsed.value
		else:
			push_error("SoundSynth: data/sound/sounds.json is missing or not JSON")
	return _data


static func sounds() -> Dictionary:
	var s: Variant = data().get("sounds", {})
	return s if s is Dictionary else {}


static func sound(name: String) -> Dictionary:
	var d: Variant = sounds().get(name, null)
	return d if d is Dictionary else {}


static func rate() -> int:
	return int(_fv(data().get("sample_rate", 32000)))


## A number read from the data (JSON numbers come as int or float).
static func _fv(v: Variant) -> float:
	if v is int:
		var i: int = v
		return float(i)
	if v is float:
		var f: float = v
		return f
	return 0.0


static func _num(o: Dictionary, k: String, def: float) -> float:
	## JavaScript's o.k ?? def.
	var v: Variant = o.get(k, null)
	return def if v == null else _fv(v)


static func _or(o: Dictionary, k: String, def: float) -> float:
	## JavaScript's o.k || def.
	var v: Variant = o.get(k, null)
	if v == null:
		return def
	var f: float = _fv(v)
	return def if f == 0.0 else f


## A render in progress: it pauses (awaits go) once Time.get_ticks_usec() passes limit (0 = never pauses), and
## resume() lets it go on until a new limit.
class Job:
	signal go
	var limit: int = 0
	var done: bool = false
	var out: AudioStreamWAV = null

	func over() -> bool:
		return limit > 0 and Time.get_ticks_usec() >= limit

	## Runs the render on until the clock reaches until_us or it is done; true when done.
	func resume(until_us: int) -> bool:
		limit = until_us
		if not done:
			go.emit()
		return done


## sndRenderOne: variant v of a sound as samples in -peak..peak, at once.
static func render(def: Dictionary, v: int) -> PackedFloat32Array:
	var r: PackedFloat32Array = (_render as Callable).call(def, v, Job.new())
	return r


## Starts making variant v of a sound as a stream under job (job.limit set by the caller): it runs until the limit,
## and the caller resumes the job each frame until job.done; the stream is then job.out.
static func make(def: Dictionary, v: int, job: Job) -> void:
	var a: PackedFloat32Array = await _render(def, v, job)
	var lp: bool = def.get("loop", false) == true
	var w: AudioStreamWAV = await _stream(a, lp, job)
	job.out = w
	job.done = true


static func _render(def: Dictionary, v: int, j: Job) -> PackedFloat32Array:
	var sr: int = rate()
	var rnd: RngStream = RngStream.new(int(_or(def, "seed", 1.0)) * 7919 + v * 977)
	var n: int = maxi(64, roundi(_fv(def.get("len", 1.0)) * sr))
	var out: PackedFloat32Array
	if def.has("bed"):
		out = await _bed(sr, rnd, n, def["bed"] as Dictionary, j)
	else:
		out = PackedFloat32Array()
		out.resize(n)
		var jit: float = 1.0 + (rnd.next() - 0.5) * 0.05 if v != 0 else 1.0
		var tmp: PackedFloat32Array = PackedFloat32Array()
		tmp.resize(n)
		for l: Variant in def.get("layers", []):
			await _layer(out, tmp, l as Dictionary, rnd, jit, sr, j)
	var len_out: int = out.size()
	if def.get("loop", false) != true:
		var f: int = mini(len_out, roundi(sr * 0.01))
		for i: int in f:
			out[len_out - 1 - i] *= float(i) / f
	var pk: float = 0.0
	for i: int in len_out:
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		var a: float = absf(out[i])
		if a > pk:
			pk = a
	if pk > 1e-6:
		var s: float = _or(def, "peak", 0.8) / pk
		for i: int in len_out:
			if (i & SLICE_MASK) == 0 and j.over():
				await j.go
			out[i] *= s
	return out


## The samples as a Godot stream: 16-bit mono at the data's rate.
static func stream(samples: PackedFloat32Array, loop: bool) -> AudioStreamWAV:
	var w: AudioStreamWAV = (_stream as Callable).call(samples, loop, Job.new())
	return w


static func _stream(samples: PackedFloat32Array, loop: bool, j: Job) -> AudioStreamWAV:
	var n: int = samples.size()
	var bytes: PackedByteArray = PackedByteArray()
	bytes.resize(n * 2)
	for i: int in n:
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		bytes.encode_s16(i * 2, roundi(clampf(samples[i], -1.0, 1.0) * 32767.0))
	var w: AudioStreamWAV = AudioStreamWAV.new()
	w.format = AudioStreamWAV.FORMAT_16_BITS
	w.mix_rate = rate()
	w.stereo = false
	w.data = bytes
	if loop:
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_begin = 0
		w.loop_end = n
	return w


## A rendered sound's 16-bit samples hashed (FNV-1a over the values), for the tests.
static func hash16(samples: PackedFloat32Array) -> int:
	var h: int = 2166136261
	for i: int in samples.size():
		var q: int = roundi(clampf(samples[i], -1.0, 1.0) * 32767.0) & 0xFFFF
		h = ((h ^ q) * 16777619) & 0xFFFFFFFF
	return h


## sndEnv.
static func _env(a: float, d: float, tt: float) -> float:
	if tt < a:
		return tt / a
	return exp(-(tt - a) / d) if d != 0.0 else 1.0


## sndLayer: adds one layer into out (tmp is scratch of out's length).
static func _layer(out: PackedFloat32Array, tmp: PackedFloat32Array, l: Dictionary, rnd: RngStream, jit: float, sr: int,
		j: Job) -> void:
	var srf: float = float(sr)
	var n: int = out.size()
	var t0: float = _or(l, "t", 0.0)
	var i0: int = mini(n, roundi(t0 * srf))
	var dur: float = _num(l, "dur", n / srf - t0)
	var i1: int = mini(n, i0 + roundi(dur * srf))
	if i1 <= i0:
		return
	for i: int in range(i0, i1):
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		tmp[i] = 0.0
	var k: String = str(l.get("k", ""))
	var f: float = _or(l, "f", 440.0) * jit
	var f1: float = _or(l, "f1", _or(l, "f", 440.0)) * jit
	var gl: float = _num(l, "gl", dur)
	var a: float = _num(l, "a", 0.002)
	var d: float = _or(l, "d", 0.0)
	if k == "tone":
		var ph: float = 0.0
		var w: String = str(l.get("w", "sine"))
		var wave: int = 0 if w == "sine" else 1 if w == "tri" else 2 if w == "saw" else 3
		var vib: Array = l.get("vib", []) as Array
		var vr: float = _fv(vib[0]) if vib.size() > 1 else 0.0
		var vd: float = _fv(vib[1]) if vib.size() > 1 else 0.0
		var ratio: float = f1 / f
		for i: int in range(i0, i1):
			if (i & SLICE_MASK) == 0 and j.over():
				await j.go
			var tt: float = (i - i0) / srf
			var fr: float = f * pow(ratio, minf(1.0, tt / gl)) * ((1.0 + vd * sin(TAU_JS * vr * tt)) if vd != 0.0 else 1.0)
			ph += fr / srf
			ph -= floorf(ph)
			var s: float
			if wave == 0:
				s = sin(TAU_JS * ph)
			elif wave == 1:
				s = 1.0 - 4.0 * absf(ph - 0.5)
			elif wave == 2:
				s = 2.0 * ph - 1.0
			else:
				s = 1.0 if ph < 0.5 else -1.0
			tmp[i] = s * _env(a, d, tt)
	elif k == "noise":
		var c: String = str(l.get("c", "white"))
		var col: int = 1 if c == "pink" else 2 if c == "brown" else 0
		var b0: float = 0.0
		var b1: float = 0.0
		var b2: float = 0.0
		var br: float = 0.0
		for i: int in range(i0, i1):
			if (i & SLICE_MASK) == 0 and j.over():
				await j.go
			var wn: float = rnd.next() * 2.0 - 1.0
			var s: float = wn
			if col == 1:
				b0 = 0.99765 * b0 + wn * 0.099
				b1 = 0.963 * b1 + wn * 0.2965
				b2 = 0.57 * b2 + wn * 1.0527
				s = (b0 + b1 + b2 + wn * 0.1848) * 0.25
			elif col == 2:
				br = (br + 0.02 * wn) / 1.02
				s = br * 3.5
			tmp[i] = s * _env(a, d, (i - i0) / srf)
	elif k == "pluck":
		var nn: int = maxi(2, roundi(srf / f))
		var ring: PackedFloat32Array = PackedFloat32Array()
		ring.resize(nn)
		var bright: float = _num(l, "bright", 0.5)
		var prev: float = 0.0
		for q: int in nn:
			var wn: float = rnd.next() * 2.0 - 1.0
			prev = prev + (wn - prev) * (0.25 + 0.75 * bright)
			ring[q] = prev
		var fb: float = pow(0.001, 1.0 / (_or(l, "d", 1.0) * srf / nn))
		var ri: int = 0
		for i: int in range(i0, i1):
			if (i & SLICE_MASK) == 0 and j.over():
				await j.go
			var nj: int = (ri + 1) % nn
			var y: float = ring[ri]
			ring[ri] = fb * (0.5 * (y + ring[nj]))
			tmp[i] = y
			ri = nj
	elif k == "bell":
		var parts: Array = l.get("parts", (data().get("parts", {}) as Dictionary).get("bell", [])) as Array
		var dd: float = _or(l, "d", 1.0)
		for pa_v: Variant in parts:
			var pa: Array = pa_v as Array
			var fr: float = f * _fv(pa[0])
			if fr > srf * 0.45:
				continue
			await _osc(tmp, i0, i1, j, 6.2832 * fr / srf, rnd.next() * 6.28, _fv(pa[1]), exp(-1.0 / (srf * dd * _fv(pa[2]))), roundi(srf * 0.002))
	elif k == "crack" or k == "jingle":
		var cnt: int = int(_or(l, "n", 8.0))
		var span: int = i1 - i0
		var skew: float = _or(l, "skew", 1.0)
		var ring_parts: Array = (data().get("parts", {}) as Dictionary).get("ring", []) as Array
		for m: int in cnt:
			if j.over():
				await j.go
			var s0: int = i0 + floori(pow(rnd.next(), skew) * span * 0.85)
			var amp: float = 0.35 + 0.65 * rnd.next()
			if k == "crack":
				var cl: int = roundi(srf * (0.0015 + rnd.next() * 0.005))
				var i: int = 0
				while i < cl and s0 + i < i1:
					tmp[s0 + i] += (rnd.next() * 2.0 - 1.0) * amp * exp(-i / (cl * 0.3))
					i += 1
			else:
				var fr: float = f * (1.0 + rnd.next() * 0.35)
				var ddj: float = 0.05 + rnd.next() * 0.08
				var jl: int = mini(i1 - s0, roundi(ddj * 5.0 * srf))
				for pa_v: Variant in ring_parts:
					var pa: Array = pa_v as Array
					if fr * _fv(pa[0]) > srf * 0.45:
						continue
					await _osc(tmp, s0, s0 + jl, j, 6.2832 * fr * _fv(pa[0]) / srf, 0.0, amp * _fv(pa[1]), exp(-1.0 / (srf * ddj * _fv(pa[2]))), 8)
		if d != 0.0:
			for i: int in range(i0, i1):
				if (i & SLICE_MASK) == 0 and j.over():
					await j.go
				tmp[i] *= exp(-(i - i0) / srf / d)
	var flt: String = str(l.get("flt", ""))
	if flt != "":
		var ff: float = _or(l, "ff", 1000.0)
		await _biquad(tmp, i0, i1, flt, ff, _or(l, "ff1", ff), _or(l, "q", 0.707), sr, j)
	var g: float = _num(l, "g", 1.0)
	var fade: int = mini(i1 - i0, roundi(srf * 0.004))
	for i: int in range(i0, i1):
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		var r: int = i1 - i
		out[i] += tmp[i] * g * (float(r) / fade if r < fade else 1.0)


## sndBiquad: an RBJ filter over buf[i0..i1) whose frequency sweeps from f0 to f1 (exponentially, every 32 samples).
static func _biquad(buf: PackedFloat32Array, i0: int, i1: int, type: String, f0: float, f1: float, q: float, sr: int,
		j: Job) -> void:
	var x1: float = 0.0
	var x2: float = 0.0
	var y1: float = 0.0
	var y2: float = 0.0
	var b0: float = 0.0
	var b1: float = 0.0
	var b2: float = 0.0
	var a1: float = 0.0
	var a2: float = 0.0
	var srf: float = float(sr)
	var n: int = maxi(1, i1 - i0)
	var ratio: float = f1 / f0
	var kind: int = 0 if type == "lp" else 1 if type == "hp" else 2
	for i: int in range(i0, i1):
		if ((i - i0) & 31) == 0:
			if ((i - i0) & SLICE_MASK) == 0 and j.over():
				await j.go
			var fq: float = minf(srf * 0.45, f0 * pow(ratio, float(i - i0) / n))
			var w: float = 2.0 * PI * fq / srf
			var cs: float = cos(w)
			var al: float = sin(w) / (2.0 * q)
			var a0: float = 1.0 + al
			if kind == 0:
				b0 = (1.0 - cs) / 2.0 / a0
				b1 = (1.0 - cs) / a0
				b2 = b0
			elif kind == 1:
				b0 = (1.0 + cs) / 2.0 / a0
				b1 = -(1.0 + cs) / a0
				b2 = b0
			else:
				b0 = al / a0
				b1 = 0.0
				b2 = -al / a0
			a1 = -2.0 * cs / a0
			a2 = (1.0 - al) / a0
		var x: float = buf[i]
		var y: float = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
		x2 = x1
		x1 = x
		y2 = y1
		y1 = y
		buf[i] = y


## sndOsc: adds amp*sin(ph+w*i)*dk^i (by rotation) with a short linear attack.
static func _osc(buf: PackedFloat32Array, i0: int, i1: int, j: Job, w: float, ph: float, amp: float, dk: float,
		att: int) -> void:
	var c: float = cos(ph)
	var s: float = sin(ph)
	var e: float = amp
	var cw: float = cos(w)
	var sw: float = sin(w)
	for i: int in range(i0, i1):
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		var k: int = i - i0
		buf[i] += s * e * (float(k) / att if k < att else 1.0)
		var nc: float = c * cw - s * sw
		s = s * cw + c * sw
		c = nc
		e *= dk
		if e < 1e-5:
			break


## sndBed: an ambience bed of len samples that loops without a seam (noise, slow swells, filters, crossfade).
static func _bed(sr: int, rnd: RngStream, len: int, o: Dictionary, j: Job) -> PackedFloat32Array:
	var srf: float = float(sr)
	var xf: int = roundi(srf * 0.5)
	var n: int = len + xf
	var a: PackedFloat32Array = PackedFloat32Array()
	a.resize(n)
	var secs: float = len / srf
	var b0: float = 0.0
	var b1: float = 0.0
	var b2: float = 0.0
	var br: float = 0.0
	var brown: bool = o.get("brown", false) == true
	for i: int in n:
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		var w: float = rnd.next() * 2.0 - 1.0
		b0 = 0.99765 * b0 + w * 0.099
		b1 = 0.963 * b1 + w * 0.2965
		b2 = 0.57 * b2 + w * 1.0527
		br = (br + 0.02 * w) / 1.02
		a[i] = br * 3.5 if brown else (b0 + b1 + b2 + w * 0.1848) * 0.25
	var env: PackedFloat32Array = PackedFloat32Array()
	env.resize(len)
	env.fill(1.0)
	for sw_v: Variant in o.get("swell", []):
		var sw: Array = sw_v as Array
		var w: float = 6.2832 * _fv(sw[0]) / secs / srf
		var depth: float = _fv(sw[1])
		var ph: float = _fv(sw[2])
		for i: int in len:
			if (i & SLICE_MASK) == 0 and j.over():
				await j.go
			env[i] += depth * sin(w * i + ph)
	for i: int in n:
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		a[i] *= maxf(0.05, env[i % len])
	if o.has("lp"):
		await _biquad(a, 0, n, "lp", _fv(o["lp"]), _fv(o["lp"]), 0.7, sr, j)
	if o.has("bp"):
		await _biquad(a, 0, n, "bp", _fv(o["bp"]), _fv(o["bp"]), _or(o, "q", 0.8), sr, j)
	if o.has("hp"):
		await _biquad(a, 0, n, "hp", _fv(o["hp"]), _fv(o["hp"]), 0.7, sr, j)
	var out: PackedFloat32Array = a.slice(0, len)
	for i: int in xf:
		if (i & SLICE_MASK) == 0 and j.over():
			await j.go
		var k: float = float(i) / xf
		out[i] = a[i] * k + a[len + i] * (1.0 - k)
	return out
