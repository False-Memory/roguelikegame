extends SliceTest
## Same fight on every build: the fight must not use maths that differ between builds.


func test_det_math_matches_builtin_closely() -> void:
	var worst: float = 0.0
	for i: int in 20001:
		var x: float = -40.0 + float(i) * 0.004
		worst = maxf(worst, absf(DetMath.sin_d(x) - sin(x)))
		worst = maxf(worst, absf(DetMath.cos_d(x) - cos(x)))
	# (GDScript's % formatting has no %e: print the difference in units of 1e-12.)
	check(worst < 1e-10, "DetMath differs from sin/cos by %.1f x 1e-12" % (worst * 1e12))
	check(DetMath.sin_d(0.0) == 0.0, "DetMath.sin_d(0) is not 0")
	check_near(DetMath.cos_d(0.0), 1.0, 1e-11, "DetMath.cos_d(0)")


func test_fight_code_uses_no_platform_trig() -> void:
	# sin/cos/atan2/tan/exp/log/pow round differently on the desktop and web builds (see sim/det_math.gd).
	var re: RegEx = RegEx.create_from_string("(?<![\\w.])(sin|cos|tan|atan|atan2|asin|acos|exp|log|pow|sinh|cosh|tanh)\\(")
	for f: String in DirAccess.get_files_at("res://sim"):
		if not f.ends_with(".gd") or f == "det_math.gd" or f == "fight_check.gd":
			continue
		var lines: PackedStringArray = FileAccess.get_file_as_string("res://sim/" + f).split("\n")
		for n: int in lines.size():
			var code: String = lines[n].get_slice("#", 0)
			if code.strip_edges().begins_with("##"):
				continue
			var m: RegExMatch = re.search(code)
			check(m == null, "sim/%s line %d calls %s(): use DetMath" % [f, n + 1, m.get_string(1) if m != null else ""])
