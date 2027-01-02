extends SceneTree
## Batch image resizer & WebP encoder used by tools/optimize-boss-glbs.py via Godot 4.8's built-in Image API.
## Usage: godot --headless --path godot -s res://tools/reencode_img.gd -- <manifest.json>
## Manifest JSON: [ { "in": path, "out": path, "max_dim": int, "quality": float }, ... ]


func _init() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	if args.is_empty():
		push_error("reencode_img: missing manifest path")
		quit(1)
		return
	var text: String = FileAccess.get_file_as_string(args[0])
	var parsed: Variant = JSON.parse_string(text)
	if not (parsed is Array):
		push_error("reencode_img: bad manifest JSON")
		quit(1)
		return
	var items: Array = parsed
	var ok_n: int = 0
	for it: Variant in items:
		var d: Dictionary = it
		var in_p: String = str(d["in"])
		var out_p: String = str(d["out"])
		var max_dim_v: Variant = d["max_dim"]
		var max_dim: int = int(max_dim_v as float) if max_dim_v is float else (max_dim_v as int if max_dim_v is int else 0)
		var q_v: Variant = d["quality"]
		var q: float = q_v as float if q_v is float else (float(q_v as int) if q_v is int else 0.84)
		var raw: PackedByteArray = FileAccess.get_file_as_bytes(in_p)
		var img: Image = Image.new()
		var mime: String = str(d["mime"])
		var err: Error = ERR_SKIP
		if mime == "image/png":
			err = img.load_png_from_buffer(raw)
		elif mime == "image/webp":
			err = img.load_webp_from_buffer(raw)
		elif mime == "image/jpeg":
			err = img.load_jpg_from_buffer(raw)
		if err != OK:
			push_error("reencode_img: failed to decode %s (%s)" % [in_p, mime])
			quit(1)
			return
		var w: int = img.get_width()
		var h: int = img.get_height()
		var webp: PackedByteArray
		if mime == "image/webp" and (max_dim <= 0 or (w <= max_dim and h <= max_dim)):
			# Already WebP within target dimensions: keep original bytes to avoid lossy re-encode generation loss.
			webp = raw
		else:
			if max_dim > 0 and (w > max_dim or h > max_dim):
				var scale: float = float(max_dim) / float(maxi(w, h))
				var nw: int = maxi(1, roundi(float(w) * scale))
				var nh: int = maxi(1, roundi(float(h) * scale))
				img.resize(nw, nh, Image.INTERPOLATE_LANCZOS)
			webp = img.save_webp_to_buffer(true, q)
		if webp.is_empty():
			push_error("reencode_img: save_webp_to_buffer failed for %s" % in_p)
			quit(1)
			return
		var f: FileAccess = FileAccess.open(out_p, FileAccess.WRITE)
		if f == null:
			push_error("reencode_img: cannot open %s for writing" % out_p)
			quit(1)
			return
		f.store_buffer(webp)
		f.close()
		ok_n += 1
	print("reencode_img: encoded %d images" % ok_n)
	quit(0)
