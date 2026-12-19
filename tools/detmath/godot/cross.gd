extends SceneTree
## Reads <in.txt> (one case per line: "fn HHHHHHHHLLLLLLLL [HHHHHHHHLLLLLLLL]", bit patterns of 64-bit doubles),
## computes DetMathV8 and Godot's built-in function, writes <out.txt> ("detmath_bits builtin_bits" per line).
##   <godot> --headless --path tools/detmath/godot --script res://cross.gd -- <in.txt> <out.txt>
## (tools/detmath/proof.cjs runs it with both files in tests/out/detmath/.)

func _bits_to_f(h: String) -> float:
	var hi: int = h.substr(0, 8).hex_to_int()
	var lo: int = h.substr(8, 8).hex_to_int()
	var b := PackedByteArray()
	b.resize(8)
	b.encode_u32(0, lo)
	b.encode_u32(4, hi)
	return b.decode_double(0)

func _f_to_bits(x: float) -> String:
	var b := PackedByteArray()
	b.resize(8)
	b.encode_double(0, x)
	return "%08x%08x" % [b.decode_u32(4), b.decode_u32(0)]

func _init() -> void:
	var t0: int = Time.get_ticks_msec()
	var args: PackedStringArray = OS.get_cmdline_user_args()
	if args.size() < 2:
		print("CROSS FAILED: usage: --script res://cross.gd -- <in.txt> <out.txt>")
		quit(2)
		return
	var lines: PackedStringArray = FileAccess.get_file_as_string(args[0]).split("\n", false)
	var out := PackedStringArray()
	out.resize(lines.size())
	var i: int = 0
	for line: String in lines:
		var p: PackedStringArray = line.split(" ")
		var a: float = _bits_to_f(p[1])
		var b: float = _bits_to_f(p[2]) if p.size() > 2 else 0.0
		var r: float
		var g: float
		match p[0]:
			"sin":
				r = DetMathV8.sin_v8(a)
				g = sin(a)
			"cos":
				r = DetMathV8.cos_v8(a)
				g = cos(a)
			"atan2":
				r = DetMathV8.atan2_v8(a, b)
				g = atan2(a, b)
			"asin":
				r = DetMathV8.asin_v8(a)
				g = asin(a)
			"exp":
				r = DetMathV8.exp_v8(a)
				g = exp(a)
			"hypot":
				r = DetMathV8.hypot_v8(a, b)
				g = Vector2(a, b).length()
			"len":
				r = sqrt(a * a + b * b)
				g = r
		out[i] = _f_to_bits(r) + " " + _f_to_bits(g)
		i += 1
	var f := FileAccess.open(args[1], FileAccess.WRITE)
	f.store_string("\n".join(out) + "\n")
	f.close()
	print("CROSS DONE ", lines.size(), " cases in ", Time.get_ticks_msec() - t0, " ms")
	quit()
