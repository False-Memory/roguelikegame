class_name SaveStore
extends RefCounted
## The desktop save: the account as the JavaScript game's JSON text (JsJson, never Godot's JSON) in one file,
## account.json, in a folder (user:// by default, which project.godot names SwornToTheEnd; never rename it).
## This is the only account code that touches files; the account's rules never do.
##
## How a save is kept safe (meta.js metaLoad and metaWrite, with a file in place of localStorage):
##   - A save read as "newer" (from a later version) is played as read and never written: the store is not
##     writable for the session (meta.js hold "newer"), and notice() says so for the menu.
##   - A save that is not a JSON object ("unreadable") is set aside as account.json.unreadable (read back and
##     compared) before a fresh account is played and saved. The JavaScript game overwrites its set-aside copy; here
##     an existing account.json.unreadable with other bytes is never overwritten: the session is then not saved
##     (notice() says so) until the player moves that file.
##   - A save of an older version is kept once per version as account.json.v<n> (meta.js metaKeepOld) before
##     anything is written; if that copy fails, nothing is written this session.
##   - A save that still has the old "ranks" field, or points of the old Meridian Chart (save step 1->2), is written
##     back at once after its upgrade (metaLoad), so the refund is banked exactly once.
##   - Each write goes to account.json.tmp first and is then renamed over account.json, so a crash mid-write
##     leaves the old file or the new one, never half of one.
##   - Each write stamps the save as saves.js savOnWrite does: a lineage id when it has none (ten base-36 digits of
##     a draw from ctx.rng), the write counter n, and the time at (ctx.now_ms).
## The web build uses WebSaveStore (browser storage) instead; this file store writes nothing there.

const FILE: String = "account.json"

## The folder the save lives in.
var folder: String = "user://"
## Whether writes are allowed at all (false on the web, under a hold, or when the caller asked for a read-only
## store).
var writable: bool = true
## What load() found: "fresh", "ok", "newer", "unreadable" (SaveClean.Read.status).
var status: String = ""
## Whether a save was in the folder when it was loaded (arts.js artArsKeep reads it).
var stored: bool = false
## Where an unreadable save was set aside.
var aside_path: String = ""
## Why nothing is written this session: "" (writes allowed, or read-only on purpose), "newer", "unreadable",
## "unopened", "keep-old".
var held: String = ""
## What the store said while loading or writing (printed by the test build).
var notes: PackedStringArray = PackedStringArray()
## Where replace_with kept the save it replaced ("" when there was none).
var backup_path: String = ""
## The rank gifts load_account paid (Ranks.settle notes), for the lobby's notice; the lobby empties it once shown.
var rank_notes: Array = []
## The text of this store's own save as it was last read or written here ("" when it holds none): the cloud's
## upload sends it, and compares it with what is stored now to see a write from another tab (review finding C8).
var last_text: String = ""
## Told after each write of the account (write, not replace_with), with the text written: the web build's cloud
## sync (CloudSync.saved). Empty: nobody is told.
var on_write: Callable = Callable()


func _init(dir: String = "user://", read_only: bool = false) -> void:
	folder = dir
	writable = not read_only and not OS.has_feature("web")


func path() -> String:
	return folder.path_join(FILE)


## Where the save is kept, in words for the player and the log.
func where() -> String:
	return ProjectSettings.globalize_path(path())


## A new store over the same place, to load the save again (after a load replaced it).
func reopened() -> SaveStore:
	return SaveStore.new(folder)


## Reads the save into a clean account (SaveClean), and does what the JavaScript game does once at load: the arts
## kept for good (artArsKeep, from whether a save was stored), then the rank gifts still owed (ranks.js rankSettle
## at load; written when it paid). ctx gives the random draws and the clock for that write.
func load_account(ctx: AccountCtx) -> Dictionary:
	var text: String = ""
	if FileAccess.file_exists(path()):
		text = FileAccess.get_file_as_string(path())
		if text == "" and FileAccess.get_open_error() != OK:
			# A file that is there but cannot be read: never written over.
			notes.append("the save could not be opened: nothing is written this session")
			held = "unopened"
			writable = false
	# arts.js artArsKeep: a save is stored when the key holds any text, a damaged one included.
	stored = text != ""
	last_text = text
	var r: SaveClean.Read = SaveClean.new().read(text)
	status = r.status
	var acc: Dictionary = r.account
	var migrated: bool = false
	match status:
		"unreadable":
			aside_path = path() + ".unreadable"
			if not _set_aside(FileAccess.get_file_as_bytes(path()), aside_path):
				_hold("unreadable")
				notes.append("the unreadable save could not be set aside as %s: nothing is written this session"
						% aside_path)
			else:
				notes.append("the unreadable save was set aside as %s; a fresh account is played" % aside_path)
		"newer":
			_hold("newer")
			notes.append("the save is from a newer version (%s): it is played and never written" %
					JsNum.num_text(r.version))
		"ok":
			var c: AccountContent = AccountContent.shared()
			if r.version < c.meta_v:
				var old_path: String = "%s.v%s" % [path(), JsNum.num_text(r.version)]
				if not FileAccess.file_exists(old_path) and not _set_aside(FileAccess.get_file_as_bytes(path()), old_path):
					_hold("keep-old")
					notes.append("the version %s save could not be kept as %s: nothing is written this session"
							% [JsNum.num_text(r.version), old_path])
			var parsed: JsJson.Parsed = JsJson.parse(text)
			migrated = parsed.ok and ((parsed.value as Dictionary).has("ranks") or SaveClean.refunds_chart(parsed.value as Dictionary)
					or SaveClean.moves_gear(parsed.value as Dictionary))
	if migrated:
		write(acc, ctx)
	ctx.stored = stored
	AccountArsenal.keep(acc, stored)
	var settled: AccountActions.Result = AccountActions.rank_settle(acc, ctx, 0)
	acc = settled.account
	rank_notes = settled.value as Array if settled.value is Array else []
	if settled.writes > 0:
		write(acc, ctx, settled.writes)
	return acc


## Why the session is not saved, for the menu ("" when it is, or when the store was made read-only on purpose).
func notice() -> String:
	match held:
		"newer":
			return "This save is from a newer version of the game: it is played as it is, and progress in this session is not saved."
		"unreadable":
			return "The save could not be read and could not be set aside (%s is already there): progress in this session is not saved. Move that file away to save again." % aside_path.get_file()
		"unopened":
			return "The save could not be opened: progress in this session is not saved."
		"keep-old":
			return "The old save could not be copied before its upgrade: progress in this session is not saved."
		"storage":
			return "The browser's storage could not be read: progress in this session is not saved."
	return ""


## Holds the store for the session. The first reason stays (the menu shows why the store was held first).
func _hold(why: String) -> void:
	if held == "":
		held = why
	writable = false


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
	if not _write_text(text):
		return false
	last_text = text
	if on_write.is_valid():
		on_write.call(text)
	return true


## saves.js savApply on the desktop: a checked save's account text (SaveImport.Checked.data) replaces the save,
## as it is (not stamped: the JavaScript game stores it directly and reloads). The save it replaces is kept first as
## account.json.before-load-<time> (one copy per load, never overwritten), so a load can always be undone by hand.
## Refused (false, with a note) when the store may not write or the copy fails. The caller loads the account again
## (load_account on a new store), as the JavaScript game reloads the page.
func replace_with(text: String, ctx: AccountCtx) -> bool:
	if not writable:
		notes.append("this session's progress is not saved: nothing was loaded")
		return false
	if FileAccess.file_exists(path()):
		var keep: String = "%s.before-load-%s" % [path(), JsNum.num_text(ctx.now_ms)]
		if not _set_aside(FileAccess.get_file_as_bytes(path()), keep):
			notes.append("the save could not be kept as %s: nothing was loaded" % keep)
			return false
		backup_path = keep
	if not _write_text(text):
		return false
	last_text = text
	return true


## Whether the stored save is no longer what this store last read or wrote (another tab or window wrote it).
func other_tab_wrote() -> bool:
	return stored_text() != last_text


func _write_text(text: String) -> bool:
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


## saves.js savUndoKey: the Undo record of the last load, {at, keys, after} as saves.js writes it (GameMain makes
## and reads it with JsJson). On the desktop a file of that name in the save's folder (as GameSettings keeps each key,
## <key>.json); the web store keeps it under a key of its own (WebSaveStore.undo_where).
const UNDO_KEY: String = "sworntotheend.saves.undo"
## saves.js savKeyAcc: the name the record gives the account's text (the browser game's key; only a name inside the
## record, never a key this store writes).
const UNDO_ACC: String = "mistbound.survival.v1"


func undo_where() -> String:
	return folder.path_join(UNDO_KEY + ".json")


## The Undo record's text, "" when there is none.
func undo_read() -> String:
	var p: String = undo_where()
	return FileAccess.get_file_as_string(p) if FileAccess.file_exists(p) else ""


## Stores the Undo record (through a temporary file, read back). "" when done, else why not; nothing is written while the store may not write.
func undo_write(text: String) -> String:
	if not writable:
		return "this session's progress is not saved"
	# As the account is written (_write_text): a temporary file, read back, then renamed over the record, so a crash
	# never leaves half a record.
	var tmp: String = undo_where() + ".tmp"
	var err: String = write_file(tmp, text)
	if err != "":
		return err
	var d: DirAccess = DirAccess.open(folder)
	if d == null or d.rename(tmp, undo_where()) != OK:
		return "could not move %s over %s" % [tmp, undo_where()]
	return ""


## Removes the Undo record (saves.js puts back "no record" when a load fails part-way).
func undo_remove() -> void:
	if FileAccess.file_exists(undo_where()):
		DirAccess.remove_absolute(undo_where())


## The set-aside unreadable save's text (saves.js keeps it in the Undo record as mistbound.survival.v1.unreadable),
## null when there is none.
func unreadable_text() -> Variant:
	var p: String = path() + ".unreadable"
	return FileAccess.get_file_as_string(p) if FileAccess.file_exists(p) else null


## Whether replace_with would keep a copy of the save it replaces (there is a save of this store's own to keep).
func keeps_copy() -> bool:
	return FileAccess.file_exists(path())


## The text of a copy the store kept (a backup_path), "" when it is gone. Reads only.
func kept_text(at: String) -> String:
	return FileAccess.get_file_as_string(at) if at != "" and FileAccess.file_exists(at) else ""


## The stored text of the save (what an export of a held save carries byte for byte), "" when there is none.
func stored_text() -> String:
	return FileAccess.get_file_as_string(path()) if FileAccess.file_exists(path()) else ""


## Writes an exported save file (any path the player chose) and reads it back. "" when done, else why not.
static func write_file(to: String, text: String) -> String:
	var dir: String = to.get_base_dir()
	if dir != "" and not DirAccess.dir_exists_absolute(dir):
		return "The folder %s does not exist." % dir
	var f: FileAccess = FileAccess.open(to, FileAccess.WRITE)
	if f == null:
		return "The file could not be written (%s)." % error_string(FileAccess.get_open_error())
	f.store_string(text)
	f.close()
	if FileAccess.get_file_as_string(to) != text:
		return "The file did not read back as written."
	return ""


## Reads a save file the player named, refusing one too large to be a save (saves.js savImportFile). {text, err}.
static func read_file(from: String) -> Dictionary:
	if not FileAccess.file_exists(from):
		return {"text": "", "err": "There is no file at %s." % from}
	var f: FileAccess = FileAccess.open(from, FileAccess.READ)
	if f == null:
		return {"text": "", "err": "The file could not be read."}
	var size: int = f.get_length()
	f.close()
	if size > SaveImport.MAX_BYTES:
		return {"text": "", "err": "The file is too large to be a save file."}
	return {"text": FileAccess.get_file_as_string(from), "err": ""}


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


## Copies bytes to `to` (an existing file there with the same bytes counts as done; one with other bytes is never
## overwritten), and reads the copy back.
func _set_aside(bytes: PackedByteArray, to: String) -> bool:
	if FileAccess.file_exists(to):
		return FileAccess.get_file_as_bytes(to) == bytes
	return _copy_bytes(bytes, to)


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
