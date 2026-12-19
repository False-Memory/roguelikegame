## web_main.gd - the web build of the save trial. In the page it:
##  1. reads user://probe.txt (left by an earlier build at this address, if any) and writes a new one;
##  2. reads today's game's save from the page's localStorage key "mistbound.survival.v1" (JavaScriptBridge),
##     runs it through the ported reader (meta_port.gd) exactly as meta.js metaLoad does, prints the result,
##  3. and writes it back through the store (stamped, like meta.js save()) unless a hold forbids it.
## Every result is a console line; the last one is "SAVE WEB DONE".
extends Node

const SJ := preload("res://save/save_json.gd")
const Store := preload("res://save/save_store.gd")
const BUILD: String = "A"


func _ready() -> void:
	print("SAVE WEB START build=", BUILD, " web=", OS.has_feature("web"), " user_dir=", OS.get_user_data_dir())
	var probe: String = "user://probe.txt"
	if FileAccess.file_exists(probe):
		print("USERFS_FOUND ", FileAccess.get_file_as_string(probe))
	else:
		print("USERFS_FOUND none")
	var f: FileAccess = FileAccess.open(probe, FileAccess.WRITE)
	f.store_string("written by build " + BUILD + " at " + Time.get_datetime_string_from_system())
	f.close()
	if not OS.has_feature("web"):
		print("not a web build: localStorage part skipped")
		print("SAVE WEB DONE")
		return
	var t0: int = Time.get_ticks_usec()
	var st: Store = Store.new(Store.Web.new())
	var raw: Variant = st.backend.read(Store.SAVE_KEY)
	print("LS_RAW_LEN ", String(raw).length() if raw is String else -1)
	var acc: Dictionary = st.load_account()
	var restored: String = SJ.write(acc)
	print("GODOT_HOLD ", st.hold if not st.hold.is_empty() else "none", " version=", st.hold_v)
	print("GODOT_SUMMARY v=", acc.get("v"), " jade=", acc.get("jade"), " fame=", acc.get("fame"), " heroes=",
		(acc.get("heroes") as Array).size(), " bag=", (acc.get("bag") as Array).size(), " keep=",
		SJ.write(acc["arsenal"]["keep"]).length(), " writes_at_load=", st.backend.writes)
	print("GODOT_RESTORED ", restored)
	var ok: bool = st.save()
	print("GODOT_SAVE ", ok, " hold=", st.hold, " ms=", (Time.get_ticks_usec() - t0) / 1000)
	if ok:
		print("GODOT_WROTE ", st.backend.read(Store.SAVE_KEY))
	print("SAVE WEB DONE")
