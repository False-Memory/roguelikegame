## save_store.gd - meta.js metaLoad / metaWrite / metaKeepOld / holds, ported (Godot 4.8, typed GDScript).
## The account key lives in a Backend: Mem (tests), Files (user:// - Windows build, or the web build's IndexedDB),
## or Web (the browser's localStorage through JavaScriptBridge: the SAME storage today's JavaScript game uses).
extends RefCounted

const SJ := preload("res://save/save_json.gd")
const MP := preload("res://save/meta_port.gd")
const SAVE_KEY: String = "mistbound.survival.v1"


class Backend:
	extends RefCounted
	var writes: PackedStringArray = PackedStringArray()

	## The stored text, or null when there is none.
	func read(_key: String) -> Variant:
		return null

	func write(_key: String, _text: String) -> bool:
		return false


class Mem:
	extends Backend
	var data: Dictionary = {}

	func read(key: String) -> Variant:
		return data.get(key, null)

	func write(key: String, text: String) -> bool:
		writes.append(key)
		data[key] = text
		return true


## One file per key in a folder under user:// (the key is safe as a file name).
class Files:
	extends Backend
	var dir: String

	func _init(folder: String) -> void:
		dir = folder
		DirAccess.make_dir_recursive_absolute(dir)

	func read(key: String) -> Variant:
		var p: String = dir.path_join(key + ".json")
		if not FileAccess.file_exists(p):
			return null
		return FileAccess.get_file_as_string(p)

	func write(key: String, text: String) -> bool:
		writes.append(key)
		var p: String = dir.path_join(key + ".json")
		var tmp: String = p + ".tmp"
		var f: FileAccess = FileAccess.open(tmp, FileAccess.WRITE)
		if f == null:
			return false
		f.store_string(text)
		f.close()
		# write then rename, so a crash mid-write never leaves half a save
		return DirAccess.rename_absolute(tmp, p) == OK


## localStorage of the page the web build runs in (only in a web export).
class Web:
	extends Backend

	func read(key: String) -> Variant:
		var ls: JavaScriptObject = JavaScriptBridge.get_interface("localStorage")
		if ls == null:
			return null
		var v: Variant = ls.call("getItem", key)
		return v if v is String else null

	func write(key: String, text: String) -> bool:
		writes.append(key)
		var ls: JavaScriptObject = JavaScriptBridge.get_interface("localStorage")
		if ls == null:
			return false
		ls.call("setItem", key, text)
		return read(key) == text


var backend: Backend
var account: Dictionary = {}
var hold: String = ""          # '' | 'newer' | 'broken' | 'stale'
var hold_v: float = 0.0
var last: Variant = null       # metaLast: the exact text last read from or written to the key
var persistent: bool = true
var now_ms: Callable = func() -> float: return floorf(Time.get_unix_time_from_system() * 1000.0)


func _init(b: Backend) -> void:
	backend = b


func set_hold(h: String) -> void:
	if hold.is_empty():
		hold = h
		print("Progress is not being saved: hold ", h, " (save version ", hold_v, ", this code reads ", MP.META_V, ")")


## metaLoad. Returns the account (also kept in `account`).
func load_account() -> Dictionary:
	var raw: Variant = backend.read(SAVE_KEY)
	last = raw
	if raw == null or String(raw).is_empty():
		account = MP.fresh()
		return account
	var text: String = raw
	var r: Dictionary = SJ.parse(text)
	if not r["ok"] or not (r["value"] is Dictionary):
		backend.write(SAVE_KEY + ".unreadable", text)
		account = MP.fresh()
		return account
	var old: Dictionary = r["value"]
	var n: float = MP.ver(old)
	hold_v = n
	if n > float(MP.META_V):
		set_hold("newer")
	elif n < float(MP.META_V):
		var k: String = SAVE_KEY + ".v" + str(int(n))
		if backend.read(k) == null:
			backend.write(k, text)
	# GDScript has no try/catch: a cleaner cannot "throw" the way meta.js expects, so 'broken' is not raised here.
	account = MP.restore(old)
	if old.has("ranks") and hold.is_empty():
		save()
	return account


## saves.js savOnWrite: lineage id, counter, time.
func stamp(a: Dictionary) -> void:
	var s: Variant = a.get("sav")
	if not (s is Dictionary):
		return
	var sd: Dictionary = s
	if String(sd["id"]).is_empty():
		var id: String = ""
		var chars: String = "abcdefghijklmnopqrstuvwxyz0123456789"
		for i: int in 10:
			id += chars[randi() % chars.length()]
		sd["id"] = id
	sd["n"] = float(sd["n"]) + 1.0
	sd["at"] = now_ms.call()


## metaWrite(account): false while held, when the stored text changed behind us, or when storage refused it.
func save() -> bool:
	if not hold.is_empty():
		return false
	var cur: Variant = backend.read(SAVE_KEY)
	if persistent and cur != last:
		set_hold("stale")
		return false
	stamp(account)
	var text: String = SJ.write(account)
	if backend.write(SAVE_KEY, text):
		last = text
		return true
	persistent = false
	return false
