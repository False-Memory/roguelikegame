## test_saves.gd - parts 1 to 3 of the save trial, headless:
##   godot --headless --path proj --script res://tools/test_saves.gd
## Last line "ALL SAVE CHECKS PASSED" or "SAVE CHECKS FAILED (n)".
extends SceneTree

const SJ := preload("res://save/save_json.gd")
const MP := preload("res://save/meta_port.gd")
const Store := preload("res://save/save_store.gd")

## Folders (from the project folder trials/godot/saves/proj/): JS fixtures in ../fixtures/, today's JS output in ../refjs/,
## files this test writes in trials/godot/out/saves/ (not committed).
var TRIAL: String = ProjectSettings.globalize_path("res://").path_join("..").simplify_path() + "/"
var FIX: String = TRIAL + "fixtures/"
var OUT: String = TRIAL.path_join("../out/saves").simplify_path() + "/"
const OLD: Array[String] = ["old-v1", "old-v2", "old-v3pre", "old-v3final", "old-v4pre", "old-v5pre"]
const NAMES: Array[String] = ["old-v1", "old-v2", "old-v3pre", "old-v3final", "old-v4pre", "old-v5pre", "now", "empty"]

var fails: int = 0
var passes: int = 0


func ok(c: bool, msg: String) -> void:
	if c:
		passes += 1
	else:
		fails += 1
		print("FAIL: ", msg)


func read_text(p: String) -> String:
	return FileAccess.get_file_as_string(p)


func write_text(p: String, t: String) -> void:
	DirAccess.make_dir_recursive_absolute(p.get_base_dir())
	var f: FileAccess = FileAccess.open(p, FileAccess.WRITE)
	f.store_string(t)
	f.close()


func parse_obj(t: String) -> Dictionary:
	var r: Dictionary = SJ.parse(t)
	return r["value"] if r["ok"] and r["value"] is Dictionary else {}


## Value-by-value differences (numbers compared as numbers, so 5 and 5.0 are equal; key order ignored).
func diff(a: Variant, b: Variant, p: String, out: PackedStringArray) -> void:
	var num_a: bool = MP.is_num(a)
	var num_b: bool = MP.is_num(b)
	if num_a and num_b:
		if float(a) != float(b):
			out.append(p + ": " + SJ.write(a) + " -> " + SJ.write(b))
		return
	if typeof(a) != typeof(b):
		out.append(p + ": " + SJ.write(a) + " -> " + SJ.write(b))
		return
	if a is Array:
		var x: Array = a
		var y: Array = b
		for i: int in maxi(x.size(), y.size()):
			diff(x[i] if i < x.size() else "<missing>", y[i] if i < y.size() else "<missing>", p + "[" + str(i) + "]", out)
		return
	if a is Dictionary:
		var x: Dictionary = a
		var y: Dictionary = b
		var keys: Array = x.keys()
		for k: Variant in y.keys():
			if not keys.has(k):
				keys.append(k)
		for k: Variant in keys:
			diff(x.get(k, "<missing>"), y.get(k, "<missing>"), p + "." + str(k), out)
		return
	if a != b:
		out.append(p + ": " + SJ.write(a) + " -> " + SJ.write(b))


func diffs(a: Variant, b: Variant) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	diff(a, b, "", out)
	return out


func show(d: PackedStringArray) -> String:
	if d.is_empty():
		return ""
	return " (" + str(d.size()) + " diffs: " + "; ".join(d.slice(0, 5)) + ")"


## What today's game must produce: the frozen gold + v:1 as the first key (+ the 12 kept arts for a pre-wave-8 save).
func expected(n: String) -> Dictionary:
	var g: Dictionary = parse_obj(read_text(FIX + "gold-" + n + ".json"))
	var e: Dictionary = {"v": 1.0}
	for k: Variant in g.keys():
		e[k] = g[k]
	if OLD.has(n):
		var ars: Dictionary = (g["arsenal"] as Dictionary).duplicate()
		ars["keep"] = MP.KEEP.duplicate()
		e["arsenal"] = ars
	return e


func _init() -> void:
	var t0: int = Time.get_ticks_usec()
	print("== 1 every fixture against its gold (values) and against today's JS output (bytes)")
	for n: String in NAMES:
		var raw: String = read_text(FIX + n + ".json")
		var old: Dictionary = parse_obj(raw)
		var before: String = SJ.write(old)
		var got: Dictionary = MP.restore(old)
		var text: String = SJ.write(got)
		var d: PackedStringArray = diffs(expected(n), got)
		print(n, ": ", "SAME VALUES as gold" if d.is_empty() else "DIFFERS" + show(d))
		ok(d.is_empty(), n + ": restore = gold + v:1" + show(d))
		var js: String = read_text(TRIAL + "refjs/" + n + ".json")
		ok(text == js, n + ": written text byte-identical to today's JS JSON.stringify(metaRestore(..)) (" + str(text.length()) + " vs " + str(js.length()) + " chars)")
		if text != js:
			for i: int in mini(text.length(), js.length()):
				if text[i] != js[i]:
					print("   first byte difference at ", i, ": godot ...", text.substr(maxi(0, i - 40), 80), "\n   js    ...", js.substr(maxi(0, i - 40), 80))
					break
		ok(got.keys()[0] == "v" and float(got["v"]) == 1.0, n + ": v:1 is the first key")
		ok(SJ.write(MP.restore(parse_obj(text))) == text, n + ": restoring the result again changes nothing (byte-identical)")
		ok(SJ.write(old) == before, n + ": the parsed input is not changed")
		write_text(OUT + "godot-written/" + n + ".json", text)

	print("== 1b through the store, as the game loads at start (Mem backend)")
	for n: String in NAMES:
		var raw: String = read_text(FIX + n + ".json")
		var mem: Store.Mem = Store.Mem.new()
		mem.data[Store.SAVE_KEY] = raw
		var st: Store = Store.new(mem)
		st.now_ms = func() -> float: return 1797600000000.0
		var acc: Dictionary = st.load_account()
		var has_ranks: bool = parse_obj(raw).has("ranks")
		var want: PackedStringArray = PackedStringArray([Store.SAVE_KEY + ".v0"])
		if has_ranks:
			want.append(Store.SAVE_KEY)
		ok(st.hold == "", n + " stored: no hold (" + st.hold + ")")
		ok(mem.writes == want, n + " stored: load writes only " + str(want) + " (wrote " + str(mem.writes) + ")")
		ok(mem.data.get(Store.SAVE_KEY + ".v0") == raw, n + " stored: the old text kept under .v0 exactly")
		var dd: PackedStringArray = diffs(expected(n).duplicate(true).merged({"sav": acc["sav"]}, true), acc)
		ok(dd.is_empty(), n + " stored: account = gold + v:1 (sav stamp aside)" + show(dd))
		ok(st.save() and str(mem.data[Store.SAVE_KEY]).begins_with("{\"v\":1,"), n + " stored: save() writes, text starts {\"v\":1,")

	print("== 2 a save Godot changed (played) - written for the JS check")
	var mem2: Store.Mem = Store.Mem.new()
	mem2.data[Store.SAVE_KEY] = read_text(FIX + "now.json")
	var st2: Store = Store.new(mem2)
	var a: Dictionary = st2.load_account()
	a["jade"] = float(a["jade"]) + 12345.0
	(a["heroes"] as Array)[3]["shards"] = 1001.0
	var bag: Array = a["bag"]
	bag.append({"id": a["nextId"], "slot": "charm", "rarity": 3.0, "tier": 9.0, "plus": 0.0, "spent": 0.0,
		"affixes": [["crit", 1.07], ["luck", 0.3333333333333333], ["dash", float(SJ.parse("1.9999999999999998")["value"])]],
		"name": "Ember Heart Charm “炎心” 😀", "unique": "ember", "locked": false, "fresh": true})
	a["nextId"] = float(a["nextId"]) + 1.0
	a["equip"]["charm"] = float(bag[bag.size() - 1]["id"])
	a["totals"]["kills"] = 1797529479998.0
	(a["daily"]["stats"] as Dictionary)["seconds"] = float(SJ.parse("2450.8166666666653")["value"])
	a["note"] = "unknown field: tab\t quote\" backslash\\ ctrl\u0001 line\u2028 铁"
	ok(st2.save(), "played save written")
	write_text(OUT + "godot-written/played.json", str(mem2.data[Store.SAVE_KEY]))
	var plain: String = JSON.stringify(a)
	write_text(OUT + "godot-plain-stringify/played.json", plain)
	print("   plain JSON.stringify of the same account: ", plain.length(), " chars; ours ", str(mem2.data[Store.SAVE_KEY]).length())

	print("== 3 future.json: hold 'newer', stored text untouched, nothing written (Files backend on disk)")
	var fut: String = read_text(FIX + "future.json")
	var dir: String = OUT + "store-future"
	if DirAccess.dir_exists_absolute(dir):
		for f: String in DirAccess.get_files_at(dir):
			DirAccess.remove_absolute(dir.path_join(f))
	var fb: Store.Files = Store.Files.new(dir)
	write_text(dir.path_join(Store.SAVE_KEY + ".json"), fut)
	fb.writes.clear()
	var st3: Store = Store.new(fb)
	var fa: Dictionary = st3.load_account()
	ok(st3.hold == "newer" and st3.hold_v == 99.0, "future: hold newer, version 99 (" + st3.hold + " " + str(st3.hold_v) + ")")
	ok(float(fa["v"]) == 99.0 and fa.has("guild") and (fa["heroes"] as Array).size() == 8, "future: in memory v stays 99, guild and 8th hero kept")
	ok(not st3.save(), "future: save() returns false")
	fa["jade"] = float(fa["jade"]) + 1e7
	ok(not st3.save(), "future: save() after a change returns false")
	var on_disk: String = read_text(dir.path_join(Store.SAVE_KEY + ".json"))
	ok(on_disk == fut, "future: stored file byte-identical (" + str(on_disk.length()) + " bytes)")
	ok(fb.writes.is_empty(), "future: no write to any key " + str(fb.writes))
	ok(DirAccess.get_files_at(dir).size() == 1, "future: no other file in the folder " + str(DirAccess.get_files_at(dir)))
	var tf: Dictionary = parse_obj(read_text(FIX + "today-future.json"))
	var fd: PackedStringArray = diffs(tf.merged({"v": 99.0}, true), MP.restore(parse_obj(fut)))
	print("   in memory (what this code plays with) vs today's JS in memory (today-future.json): ", "SAME" if fd.is_empty() else show(fd))

	print("== 3b version values that count as 0 / newer")
	var base: Dictionary = parse_obj(read_text(FIX + "old-v3final.json"))
	for vt: String in ["\"1\"", "-1", "1.5", "null", "{}", "true", "[]", "\"abc\"", "0", "-0", "1e400"]:
		var t: String = "{\"v\":" + vt + "," + SJ.write(base).substr(1)
		var o: Dictionary = parse_obj(t)
		var r: Dictionary = MP.restore(o)
		ok(MP.ver(o) == 0.0 and float(r["v"]) == 1.0 and (r["arsenal"]["keep"] as Array).size() == 12, "v " + vt + ": counts as 0, upgraded once to v:1 with 12 kept arts")
	ok(MP.ver(parse_obj("{\"v\":2}")) == 2.0, "v:2 is read as 2 (newer)")
	ok(not MP.sav_id_ok("abc\n") and MP.sav_id_ok("abc123"), "sav id check: 'abc\\n' refused as in JavaScript")
	var rx: RegEx = RegEx.create_from_string("^[a-z0-9]{1,24}$")
	print("   Godot RegEx ^[a-z0-9]{1,24}$ on 'abc\\n' matches: ", rx.search("abc\n") != null, " (JavaScript: false)")

	print("time for all checks: ", (Time.get_ticks_usec() - t0) / 1000, " ms")
	print("checks: ", passes, " passed, ", fails, " failed")
	if fails > 0:
		print("SAVE CHECKS FAILED (", fails, ")")
	else:
		print("ALL SAVE CHECKS PASSED")
	quit()
