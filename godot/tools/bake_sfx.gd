extends SceneTree
## Renders every sound and variant in data/sound/sounds.json into one temporary PCM16 file for tools/qoa_pack.py
## to encode into res://art/sfx/baked.sfx (QOA). Run before exporting a web build so the browser loads pre-baked
## sound effects instead of synthesizing them on the main thread.
##
## Usage:
##   godot --headless --path godot -s res://tools/bake_sfx.gd -- <out_pcm_path>

const MAGIC: String = "SFXP"


func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var out_path: String = args[0] if not args.is_empty() else ProjectSettings.globalize_path("res://build/sfx-pcm.tmp")
	var base_dir: String = out_path.get_base_dir()
	if not base_dir.is_empty():
		DirAccess.make_dir_recursive_absolute(base_dir)
	var all: Dictionary = SoundSynth.sounds()
	var names: Array = all.keys()
	names.sort()
	var entries: Array = []
	for name_v: Variant in names:
		var name: String = str(name_v)
		var def: Dictionary = all[name]
		var vars: int = maxi(1, int(SoundSynth._fv(def.get("var", 1))))
		var lp: int = 1 if def.get("loop", false) == true else 0
		for v: int in vars:
			entries.append([name, v, def, lp])
	var sr: int = SoundSynth.rate()
	var f: FileAccess = FileAccess.open(out_path, FileAccess.WRITE)
	if f == null:
		push_error("bake_sfx: cannot open %s for writing" % out_path)
		quit(1)
		return
	var t0: int = Time.get_ticks_usec()
	f.store_buffer(MAGIC.to_ascii_buffer())
	f.store_32(sr)
	f.store_32(entries.size())
	var total_samples: int = 0
	for it: Variant in entries:
		var e: Array = it
		var key: String = "%s#%d" % [e[0], e[1]]
		var kb: PackedByteArray = key.to_utf8_buffer()
		var samples: PackedFloat32Array = SoundSynth.render(e[2] as Dictionary, e[1] as int)
		var n: int = samples.size()
		total_samples += n
		var pcm: PackedByteArray = PackedByteArray()
		pcm.resize(n * 2)
		for i: int in n:
			pcm.encode_s16(i * 2, roundi(clampf(samples[i], -1.0, 1.0) * 32767.0))
		f.store_16(kb.size())
		f.store_buffer(kb)
		f.store_8(e[3] as int)
		f.store_32(n)
		f.store_buffer(pcm)
	f.close()
	var ms: float = (Time.get_ticks_usec() - t0) / 1000.0
	print("bake_sfx: %d variants (%d samples, %.1f s @ %d Hz) rendered in %.0f ms -> %s" % [
			entries.size(), total_samples, float(total_samples) / float(sr), sr, ms, out_path])
	quit(0)
