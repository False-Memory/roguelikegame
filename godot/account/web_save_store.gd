class_name WebSaveStore
extends SaveStore
## The save in a web build: the browser's localStorage (WebStorage), behind the same calls as the desktop store.
## The rule until the owner says otherwise (blueprint, convention 22):
##   - This build's keys carry the game's name, sworntotheend (the owner, 22 December 2026: "use the new name and not
##     mistbound"). The browser game's account key, mistbound.survival.v1, is only ever READ, never written. On a
##     start with no save of this build yet, the save of the test builds before the rename (PREVIEW_KEY), else the
##     browser game's save, is read (and cleaned by SaveClean) and played; neither is ever written. From the first
##     write on, this build keeps its own progress under KEY (sworntotheend.account.v1).
##   - If sworntotheend.cloud.only.v1 is "1" (the player chose to keep the progress in the cloud, in this build),
##     this build still keeps its working copy under KEY: the cloud sync (CloudSync) loads and sends it. Keeping no
##     copy in the browser is what lost progress in the browser game (review finding C1), so it is not copied. The
##     browser game's own choice (mistbound.cloud.only.v1) is that game's: this build never reads or writes it.
##   - Two tabs share KEY. A write first checks that KEY still holds what this tab last read or wrote; when another
##     tab wrote it since, nothing is written over it: this tab's progress is set aside under
##     KEY.other-tab-<time>, and the store is held for the session (the player reloads to go on with the newer save;
##     the Save page lists those copies, and loading one goes through the usual load, so Undo works). Only the
##     newest COPIES_KEPT copies of each kind are kept. A read that fails before a write holds the store as well.
##   - Like the desktop store: a save read as "newer" is played and never written; an unreadable save of this
##     build is set aside under KEY.unreadable (never overwritten with other text, else nothing is written); an
##     older-version save of this build is kept once under KEY.v<n> before it is written; a load keeps the save it
##     replaces under KEY.before-load-<time>. An unreadable or old browser-game save needs no copy: its key is
##     never touched.
##   - localStorage writes a key whole or not at all, so there is no temporary key; each write is read back.

const KEY: String = "sworntotheend.account.v1"
const BROWSER_KEY: String = "mistbound.survival.v1"
## The test builds' own key before the rename: read once like the browser game's, never written.
const PREVIEW_KEY: String = "mistbound.godot.preview.v1"
## The keys read, in order, when KEY holds nothing; none of them is ever written.
const OLD_KEYS: PackedStringArray = [PREVIEW_KEY, BROWSER_KEY]
## The cloud-only choice of this build (CloudSync.ONLY_KEY), read only for a note here.
const CLOUD_ONLY_KEY: String = "sworntotheend.cloud.only.v1"

var storage: WebStorage
## Which key the save was read from: KEY, one of OLD_KEYS, or "" (none: a fresh account).
var source: String = ""
## Where this tab's progress was set aside when another tab had written the save ("" when it was not).
var tab_copy: String = ""
## How many copies of each kind (KEY.before-load-<time>, KEY.other-tab-<time>) are kept: the newest ones.
const COPIES_KEPT: int = 3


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
		notes.append("the progress is kept in the cloud: this browser keeps a working copy under " + KEY)
	var text: String = _text_at(KEY)
	if storage.read_failed:
		_hold("storage")
		notes.append("the browser's storage could not be read: nothing is written this session")
	source = KEY if text != "" else ""
	last_text = text
	for old: String in OLD_KEYS:
		if text != "":
			break
		text = _text_at(old)
		source = old if text != "" else ""
	stored = text != ""
	var r: SaveClean.Read = SaveClean.new().read(text)
	status = r.status
	var acc: Dictionary = r.account
	var migrated: bool = false
	match status:
		"unreadable":
			if OLD_KEYS.has(source):
				notes.append("the browser game's save could not be read: a fresh account is played (that save is left as it is)")
			else:
				aside_path = KEY + ".unreadable"
				if not _set_aside_text(text, aside_path):
					_hold("unreadable")
					notes.append("the unreadable save could not be set aside as %s: nothing is written this session" % aside_path)
				else:
					notes.append("the unreadable save was set aside as %s; a fresh account is played" % aside_path)
		"newer":
			_hold("newer")
			notes.append("the save is from a newer version (%s): it is played and never written" % JsNum.num_text(r.version))
		"ok":
			if OLD_KEYS.has(source):
				notes.append("the browser game's save was read; this build keeps its own progress under " + KEY)
			elif r.version < AccountContent.shared().meta_v:
				var old_key: String = "%s.v%s" % [KEY, JsNum.num_text(r.version)]
				if _text_at(old_key) == "" and not _set_aside_text(text, old_key):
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


## SaveStore.write, after the check against another tab's write (C8): when KEY no longer holds what this tab last
## read or wrote, this tab's account is set aside under KEY.other-tab-<time> (unstamped, as it is), the store is held
## and nothing else is written. Returns whether the save was written.
func write(acc: Dictionary, ctx: AccountCtx, times: int = 1) -> bool:
	if writable and times > 0:
		storage.read_failed = false
		var there: String = _text_at(KEY)
		if storage.read_failed:
			# A read that fails is not another tab's write: the storage itself is the problem, and nothing is written.
			_hold("storage")
			notes.append("the browser's storage could not be read: nothing was written")
			return false
		if there != last_text:
			var keep: String = "%s.other-tab-%s" % [KEY, JsNum.num_text(ctx.now_ms)]
			var text: String = JsJson.write(acc)
			tab_copy = keep if text != "" and _set_aside_copy(text, keep) else ""
			_hold("other-tab")
			notes.append("another tab changed the save in this browser: nothing was written over it"
					+ (" (this tab's progress was kept as %s)" % keep if tab_copy != "" else ""))
			return false
	var done: bool = super(acc, ctx, times)
	if done:
		prune_copies()
	return done


func notice() -> String:
	if held == "other-tab":
		return "Another tab changed the save in this browser, so this tab stopped saving over it: progress in this session is not saved. Reload the page to go on with the newer save" \
				+ (" (this tab's progress is kept beside it as %s)." % tab_copy if tab_copy != "" else ".")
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
		if not _set_aside_copy(now, keep):
			notes.append("the save could not be kept as %s: nothing was loaded" % keep)
			return false
		backup_path = keep
	if not _write_text(text):
		return false
	last_text = text
	prune_copies()
	return true


## The copies of one kind ("before-load" or "other-tab"), newest first: [{key, at}] with at the time in ms.
func copies(kind: String) -> Array[Dictionary]:
	var prefix: String = "%s.%s-" % [KEY, kind]
	var out: Array[Dictionary] = []
	for k: String in storage.keys(prefix):
		var tail: String = k.substr(prefix.length())
		if tail.is_valid_float():
			out.append({"key": k, "at": tail.to_float()})
	out.sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
		return AccountNum.f(a["at"]) > AccountNum.f(b["at"]) or (AccountNum.f(a["at"]) == AccountNum.f(b["at"]) and str(a["key"]) > str(b["key"])))
	return out


## Removes all but the newest COPIES_KEPT copies of each kind (and the newest `room` fewer, to make space for one
## more). Only KEY's own copies: never the browser game's keys, KEY itself, KEY.v<n>, KEY.unreadable or the Undo.
func prune_copies(room: int = 0) -> void:
	for kind: String in ["before-load", "other-tab"]:
		var list: Array[Dictionary] = copies(kind)
		for i: int in range(maxi(COPIES_KEPT - room, 0), list.size()):
			var k: String = str(list[i]["key"])
			if k != tab_copy or room > 0:
				storage.remove_item(k)


## Only this build's own key is kept: a browser-game save read in its place is never copied (nor touched).
func keeps_copy() -> bool:
	return _text_at(KEY) != ""


func kept_text(at: String) -> String:
	if at.begins_with(KEY + ".before-load-") or at.begins_with(KEY + ".other-tab-"):
		return _text_at(at)
	return ""


func stored_text() -> String:
	return _text_at(source) if source != "" else ""


## Another tab wrote this build's save (C8): its key no longer holds what this store last read or wrote.
func other_tab_wrote() -> bool:
	return _text_at(KEY) != last_text


## The Undo record on the web: the same text as saves.js writes, under this build's own key (KEY.saves.undo), never
## the browser game's mistbound.saves.undo: the two share this address's storage, and the browser game would offer
## (and carry out) an Undo of this build's load over its own save.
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
## A timed copy (before-load, other-tab): when the storage is full, the older copies are pruned to make room and
## the copy is tried once more.
func _set_aside_copy(text: String, key: String) -> bool:
	if _set_aside_text(text, key):
		return true
	if _text_at(key) != "":
		return false
	prune_copies(1)
	return _set_aside_text(text, key)


func _set_aside_text(text: String, key: String) -> bool:
	# A read-only store (the developers' gate) writes nothing, not even a copy beside the save.
	if not writable:
		return true
	var there: String = _text_at(key)
	if there != "":
		return there == text
	return storage.set_item(key, text) == ""
