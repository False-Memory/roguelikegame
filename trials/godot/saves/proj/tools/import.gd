## import.gd - part 5: bringing a browser save into the standalone build, from the two things today's game gives the
## player (saves.js): the exported save file (savText: {app, format, saved, summary, data:{<key>: account}}) and the
## save code ("W1" + base64url(gzip(the same JSON)), or "W0" + base64url(JSON)).
extends SceneTree
const SJ := preload("res://save/save_json.gd")
const MP := preload("res://save/meta_port.gd")
const KEY: String = "mistbound.survival.v1"
## Today's JS output in trials/godot/saves/refjs/, the JS fixtures in trials/godot/saves/fixtures/.
var TRIAL: String = ProjectSettings.globalize_path("res://").path_join("..").simplify_path() + "/"
var REF: String = TRIAL + "refjs/"


## saves.js savUncode, ported. Returns the file text, or "" when the code is not valid.
static func uncode(code: String) -> String:
	var c: String = code.strip_edges().replace("\n", "").replace(" ", "")
	if c.length() < 3 or not (c.begins_with("W0") or c.begins_with("W1")):
		return ""
	var b64: String = c.substr(2).replace("-", "+").replace("_", "/")
	while b64.length() % 4 != 0:
		b64 += "="
	var bytes: PackedByteArray = Marshalls.base64_to_raw(b64)
	if c.begins_with("W1"):
		bytes = bytes.decompress_dynamic(4000000, FileAccess.COMPRESSION_GZIP)
	return bytes.get_string_from_utf8()


## saves.js savCheck, the parts that decide: app, format, a newer save refused, then metaRestore.
static func check(text: String) -> Dictionary:
	var r: Dictionary = SJ.parse(text)
	if not r["ok"] or not (r["value"] is Dictionary):
		return {"ok": false, "err": "not a save file"}
	var f: Dictionary = r["value"]
	if f.get("app") != "wuxia-survivors-save":
		return {"ok": false, "err": "not a save file from this game"}
	var fmt: Variant = f.get("format")
	if not MP.is_finite_num(fmt) or float(fmt) != floorf(float(fmt)) or float(fmt) < 1.0:
		return {"ok": false, "err": "damaged"}
	if float(fmt) > 1.0:
		return {"ok": false, "err": "made by a newer version"}
	var a: Variant = MP.get_k(f.get("data"), KEY)
	if not (a is Dictionary):
		return {"ok": false, "err": "holds no progress"}
	if MP.ver(a) > float(MP.META_V):
		return {"ok": false, "err": "made by a newer version"}
	return {"ok": true, "acc": MP.restore(a)}


func _init() -> void:
	var fails: int = 0
	for n: String in ["now", "old-v2"]:
		var ref: String = FileAccess.get_file_as_string(REF + n + ".json")
		var file_r: Dictionary = check(FileAccess.get_file_as_string("res://fix/export-" + n + ".json"))
		var file_ok: bool = file_r["ok"] and SJ.write(file_r["acc"]) == ref
		var code: String = FileAccess.get_file_as_string("res://fix/code-" + n + ".txt")
		var code_r: Dictionary = check(uncode(code))
		var code_ok: bool = code_r["ok"] and SJ.write(code_r["acc"]) == ref
		print(n, ": export file -> account byte-identical to today's JS restore: ", file_ok, "; save code (", code.length(), " chars) -> same: ", code_ok)
		if not file_ok or not code_ok:
			fails += 1
	var fut: String = FileAccess.get_file_as_string(TRIAL + "fixtures/future.json")
	var fr: Dictionary = check("{\"app\":\"wuxia-survivors-save\",\"format\":1,\"data\":{\"" + KEY + "\":" + fut + "}}")
	print("future save in a file: refused = ", not fr["ok"], " (", fr.get("err", ""), ")")
	if fr["ok"]:
		fails += 1
	print("IMPORT CHECKS " + ("PASSED" if fails == 0 else "FAILED"))
	quit()
