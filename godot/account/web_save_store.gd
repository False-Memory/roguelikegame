class_name WebSaveStore
extends SaveStore
## The save in a web build: the browser's localStorage (WebStorage), behind the same calls as the desktop store.
## The rule until the owner says otherwise (blueprint, convention 22):
##   - The browser game's account key, mistbound.survival.v1, is only ever READ, never written. On a start with no
##     preview save yet, the browser game's save is read (and cleaned by SaveClean) and played; from the first write
##     on, this build keeps its own progress under KEY (mistbound.godot.preview.v1), a key of its own.
##   - If mistbound.cloud.only.v1 is "1" (the browser game keeps its progress only in the cloud on this browser),
##     nothing is written: the menu says the progress is in the cloud and to export a save file from the main game.
##   - Like the desktop store: a save read as "newer" is played and never written; an unreadable preview save is set
##     aside under KEY.unreadable (never overwritten with other text, else nothing is written); an older-version
##     preview save is kept once under KEY.v<n> before it is written; a load keeps the save it replaces under
##     KEY.before-load-<time>. An unreadable or old browser-game save needs no copy: its key is never touched.
##   - localStorage writes a key whole or not at all, so there is no temporary key; each write is read back.

const KEY: String = "mistbound.godot.preview.v1"
const BROWSER_KEY: String = "mistbound.survival.v1"
const CLOUD_ONLY_KEY: String = "mistbound.cloud.only.v1"

var storage: WebStorage
## Which key the save was read from: KEY, BROWSER_KEY, or "" (none: a fresh account).
var source: String = ""


func _init(store_in: WebStorage = null, read_only: bool = false) -> void:
	super("", read_only)
	storage = store_in if store_in != null else WebStorage.browser()
	writable = not read_only


func path() -> String:
	return KEY


func where() -> String:
	return "this browser's storage for this address (key %s)" % KEY


func reopened() -> SaveStore:
	return WebSaveStore.new(storage)


func _text_at(key: String) -> String:
	var v: Variant = storage.get_item(key)
	return v as String if v is String else ""


func load_account(ctx: AccountCtx) -> Dictionary:
	if _text_at(CLOUD_ONLY_KEY) == "1":
		_hold("cloud")
		notes.append("the browser game keeps its progress in the cloud on this browser: nothing is written")
	var cloud: bool = held == "cloud"
	var text: String = _text_at(KEY)
	if storage.read_failed:
		_hold("storage")
		notes.append("the browser's storage could not be read: nothing is written this session")
	source = KEY if text != "" else ""
	if text == "":
		text = _text_at(BROWSER_KEY)
		source = BROWSER_KEY if text != "" else ""
	stored = text != ""
	var r: SaveClean.Read = SaveClean.new().read(text)
	status = r.status
	var acc: Dictionary = r.account
	var migrated: bool = false
	match status:
		"unreadable":
			if source == BROWSER_KEY:
				notes.append("the browser game's save could not be read: a fresh account is played (that save is left as it is)")
			else:
				aside_path = KEY + ".unreadable"
				if cloud:
					notes.append("the preview save could not be read; it is left as it is while the progress is in the cloud")
				elif not _set_aside_text(text, aside_path):
					_hold("unreadable")
					notes.append("the unreadable save could not be set aside as %s: nothing is written this session" % aside_path)
				else:
					notes.append("the unreadable save was set aside as %s; a fresh account is played" % aside_path)
		"newer":
			_hold("newer")
			notes.append("the save is from a newer version (%s): it is played and never written" % JsNum.num_text(r.version))
		"ok":
			if source == BROWSER_KEY:
				notes.append("the browser game's save was read; this build keeps its own progress under " + KEY)
			elif r.version < AccountContent.shared().meta_v:
				var old_key: String = "%s.v%s" % [KEY, JsNum.num_text(r.version)]
				if not cloud and _text_at(old_key) == "" and not _set_aside_text(text, old_key):
					_hold("keep-old")
					notes.append("the version %s save could not be kept as %s: nothing is written this session"
							% [JsNum.num_text(r.version), old_key])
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


func notice() -> String:
	if held == "cloud":
		return "Your progress is in the cloud: export a save file from the main game. Nothing is saved in this preview while the main game keeps its progress in the cloud on this browser."
	if held == "unreadable":
		return "The save could not be read and could not be set aside (%s already holds another one): progress in this session is not saved." % aside_path
	return super()


func replace_with(text: String, ctx: AccountCtx) -> bool:
	if not writable:
		notes.append("this session's progress is not saved: nothing was loaded")
		return false
	var now: String = _text_at(KEY)
	if now != "":
		var keep: String = "%s.before-load-%s" % [KEY, JsNum.num_text(ctx.now_ms)]
		if not _set_aside_text(now, keep):
			notes.append("the save could not be kept as %s: nothing was loaded" % keep)
			return false
		backup_path = keep
	return _write_text(text)


## Only this build's own key is kept: a browser-game save read in its place is never copied (nor touched).
func keeps_copy() -> bool:
	return _text_at(KEY) != ""


func kept_text(at: String) -> String:
	return _text_at(at) if at.begins_with(KEY + ".before-load-") else ""


func stored_text() -> String:
	return _text_at(source) if source != "" else ""


## The Undo record on the web: the same text as saves.js writes, under this build's own key (KEY.saves.undo), not
## the browser game's mistbound.saves.undo. The two share this address's storage, and the browser game would offer
## (and carry out) an Undo of this build's load over its own save (convention 22: never write the browser game's
## keys). At CL1, when this build takes over the browser game's keys, this becomes UNDO_KEY.
func undo_where() -> String:
	return KEY + ".saves.undo"


func undo_read() -> String:
	return _text_at(undo_where())


func undo_write(text: String) -> String:
	if not writable:
		return "this session's progress is not saved"
	return storage.set_item(undo_where(), text)


func undo_remove() -> void:
	storage.remove_item(undo_where())


func unreadable_text() -> Variant:
	var t: String = _text_at(KEY + ".unreadable")
	return t if t != "" else null


func _write_text(text: String) -> bool:
	# Never the browser game's key: this store writes only its own.
	var err: String = storage.set_item(KEY, text)
	if err != "":
		notes.append("the save could not be stored in the browser (%s): not saved" % err)
		return false
	return true


## Like the desktop's _set_aside: an existing copy with the same text counts as done, one with other text is never
## overwritten.
func _set_aside_text(text: String, key: String) -> bool:
	var there: String = _text_at(key)
	if there != "":
		return there == text
	return storage.set_item(key, text) == ""
