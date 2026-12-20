class_name SaveStore
extends RefCounted
## The desktop save: the account as the JavaScript game's JSON text (JsJson, never Godot's JSON) in one file,
## account.json, in a folder (user:// by default, which project.godot names SwornToTheEnd; never rename it).
## This is the only account code that touches files; the account's rules never do.
##
## How a save is kept safe:
##   - A save read as "newer" (from a later version) or "unreadable" is never written over in place: its text is
##     first copied aside (account.json.newer-1, account.json.unreadable-1, ...), the copy is read back and compared,
##     and only then is a fresh account played. If the copy cannot be made, nothing is written this session.
##   - Before the first write ever, the file as it was is copied once to account.json.v0 (kept for good).
##   - Each write goes to account.json.tmp first and is then renamed over account.json, so a crash mid-write
##     leaves the old file or the new one, never half of one.
##   - Each write stamps the save as saves.js savOnWrite does: a lineage id when it has none (ten base-36 digits of
##     a draw from ctx.rng), the write counter n, and the time at (ctx.now_ms).
## The web build writes nothing (OS.has_feature("web")): its saves come with a later slice.

const FILE: String = "account.json"

## The folder the save lives in.
var folder: String = "user://"
## Whether writes are allowed at all (false on the web, when a bad save could not be copied aside, or when the
## caller asked for a read-only store).
var writable: bool = true
## What load() found: "fresh", "ok", "newer", "unreadable" (SaveClean.Read.status).
var status: String = ""
## Whether a save was in the folder when it was loaded (arts.js artArsKeep reads it).
var stored: bool = false
## Where a newer or unreadable save was copied, when it was.
var aside_path: String = ""
## What the store said while loading or writing (printed by the test build).
var notes: PackedStringArray = PackedStringArray()


func _init(dir: String = "user://", read_only: bool = false) -> void:
	folder = dir
	writable = not read_only and not OS.has_feature("web")


func path() -> String:
	return folder.path_join(FILE)


## Reads the save into a clean account (SaveClean), and does what the JavaScript game does once at load: the arts
## kept for good (artArsKeep, from whether a save was stored), then the rank gifts still owed (ranks.js rankSettle
## at load; written when it paid). ctx gives the random draws and the clock for that write.
func load_account(ctx: AccountCtx) -> Dictionary:
	var text: String = ""
	if FileAccess.file_exists(path()):
		text = FileAccess.get_file_as_string(path())
		if text == "" and FileAccess.get_open_error() != OK:
			# A file that is there but cannot be read is treated as unreadable: it is never written over.
			notes.append("the save could not be opened: nothing is written this session")
			writable = false
	stored = text != ""
	var r: SaveClean.Read = SaveClean.new().read(text)
	status = r.status
	var acc: Dictionary = r.account
	if status == "newer" or status == "unreadable":
		aside_path = _copy_aside(FileAccess.get_file_as_bytes(path()), status)
		if aside_path == "":
			writable = false
			notes.append("the %s save could not be copied aside: it is kept and nothing is written" % status)
			if status == "unreadable":
				acc = SaveClean.new().fresh()
		else:
			notes.append("the %s save was copied to %s; a fresh account is played" % [status, aside_path])
			acc = SaveClean.new().fresh()
		stored = false
	ctx.stored = stored
	AccountArsenal.keep(acc, stored)
	var settled: AccountActions.Result = AccountActions.rank_settle(acc, ctx, 0)
	acc = settled.account
	if settled.writes > 0:
		write(acc, ctx, settled.writes)
	return acc


## Writes the account (stamped `times` times, as the JavaScript game saves that many times in a row; the stamps go
## into acc itself, as savOnWrite's do). Returns whether the file was written.
func write(acc: Dictionary, ctx: AccountCtx, times: int = 1) -> bool:
	if not writable or times <= 0:
		return false
	for k: int in times:
		stamp(acc, ctx)
	var text: String = JsJson.write(acc)
	if text == "":
		notes.append("the account could not be written as JSON: not saved")
		return false
	if not _keep_v0():
		notes.append("the first save could not be kept as %s.v0: not saved" % FILE)
		return false
	var tmp: String = path() + ".tmp"
	var f: FileAccess = FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		notes.append("could not open %s: not saved" % tmp)
		return false
	f.store_string(text)
	f.close()
	if FileAccess.get_file_as_string(tmp) != text:
		notes.append("%s did not read back as written: not saved" % tmp)
		return false
	var d: DirAccess = DirAccess.open(folder)
	if d == null or d.rename(tmp, path()) != OK:
		notes.append("could not move %s over %s: not saved" % [tmp, path()])
		return false
	return true


## saves.js savOnWrite: a lineage id when there is none, then the counter and the time.
static func stamp(acc: Dictionary, ctx: AccountCtx) -> void:
	if not (acc.get("sav", null) is Dictionary):
		return
	var sav: Dictionary = acc["sav"]
	var id: Variant = sav.get("id", "")
	if not (id is String) or (id as String) == "":
		sav["id"] = JsNum.to_radix36(ctx.rng.next()).substr(2, 10)
	sav["n"] = AccountNum.f(sav.get("n", 0.0)) + 1.0
	sav["at"] = ctx.now_ms


## The file as it was before this code first wrote it, kept once as account.json.v0.
func _keep_v0() -> bool:
	var v0: String = path() + ".v0"
	if FileAccess.file_exists(v0) or not FileAccess.file_exists(path()):
		return true
	return _copy_bytes(FileAccess.get_file_as_bytes(path()), v0)


## Copies the file's bytes to the first free account.json.<what>-<n>, and checks the copy. Returns its path, or ""
## on failure.
func _copy_aside(bytes: PackedByteArray, what: String) -> String:
	var n: int = 1
	while FileAccess.file_exists("%s.%s-%d" % [path(), what, n]):
		n += 1
	var to: String = "%s.%s-%d" % [path(), what, n]
	return to if _copy_bytes(bytes, to) else ""


func _copy_bytes(bytes: PackedByteArray, to: String) -> bool:
	var f: FileAccess = FileAccess.open(to, FileAccess.WRITE)
	if f == null:
		return false
	f.store_buffer(bytes)
	f.close()
	return FileAccess.get_file_as_bytes(to) == bytes


## Today as the JavaScript game writes it (local date, no zero padding), and the time in milliseconds: what the
## test build hands the account's actions. The rules never call these.
static func today() -> String:
	var d: Dictionary = Time.get_date_dict_from_system()
	return Bounties.day_text(d["year"] as int, d["month"] as int, d["day"] as int)


static func now_ms() -> float:
	return floorf(Time.get_unix_time_from_system() * 1000.0)
