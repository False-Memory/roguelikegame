class_name CloudSync
extends RefCounted
## Sign-in and cloud saves in the web build: src/account/cloud.js for the Sect Hall, on the same server
## (/api/config, GET and PUT /api/save with a revision) and the same storage keys, so that one Clerk account reaches
## one cloud save from both builds. What it decides is in CloudRules (account/); the page's half is CloudLink. It
## writes the save only through GameMain (load_save, cloud_write, cloud_fresh) and never touches the browser game's
## account key. Guest play never waits for it: it starts after the save is read, and every answer comes later.
##
## Where it differs from cloud.js, on purpose (docs/godot/cloud.md lists each review finding):
##   - The browser keeps a working copy of the save at all times, also with "Use the cloud save from now on"
##     (cloud-only mode): C1, C5, C6.
##   - It remembers what the cloud last confirmed (MARK_KEY: player number, save lineage and counter), so a page
##     load carries on syncing without asking when nothing can be lost (C4), and another account signed in on the
##     same browser is not offered this browser's progress as the main button (C3).
##   - Another tab's write is caught before this tab writes the save (WebSaveStore.write), and before any upload
##     (C8): nothing is written or sent over it, and sync stops until the page is reloaded. A refusal (409) also
##     drops the mark, so a reload asks.
##   - The old site's save is imported only after a comparison and a yes, and the load keeps an Undo copy (C2).
##   - A cloud save this version cannot read can be replaced after a confirmation (C7).
##   - Its cloud-only choice is its own key (ONLY_KEY): it never writes or removes the browser game's
##     mistbound.cloud.only.v1, so a choice made here does not change how the browser game loads.

const TAB_KEY: String = "sworntotheend.cloud.tab.v1"
const JUST_LOADED_KEY: String = "sworntotheend.cloud.justLoaded.v1"
const GUEST_KEY: String = "sworntotheend.cloud.guest.v1"
## This build's own cloud-only choice ("1"); the browser game's is mistbound.cloud.only.v1, never touched here.
const ONLY_KEY: String = "sworntotheend.cloud.only.v1"
## This build's own key: {number, id, n, sum} of the save the cloud last confirmed for this browser.
const MARK_KEY: String = "sworntotheend.cloud.v1"

const MSG_READY: String = "Sign in to save across devices, or play as guest locally."
const MSG_CHECKING: String = "Checking cloud save…"
const MSG_OFF: String = "Sync is off. Choose which progress to keep."
const MSG_CONFLICT: String = "Another device updated your cloud save. Compare saves to continue."
const MSG_PAUSED: String = "Cloud sync paused. Your local progress stays here. Compare saves to try again."
const MSG_PAUSED_ONLY: String = "Could not reach cloud save. Your progress is still saved in this browser. Compare saves to try again."
const MSG_TAB: String = "Sync paused. Check the local save before continuing."
const MSG_STORAGE: String = "Sync paused: this browser's storage could not be read. Reload the page to go on."
const MSG_SIGNED_OUT: String = "Signed out. Local saves are active for guest play."
const MSG_UNAVAILABLE: String = "Sign-in unavailable. You can still play locally. Reload to retry."
const MSG_LOADED: String = "Sync paused: a save was loaded on this device. Compare saves to choose which progress to keep."
const MSG_DEV_SIGN_IN: String = "Sign in with a developer account to play this test version."
const MSG_DEV_REFUSED: String = "This test version is open to the developers' accounts only. Nothing was changed: your progress is as it was. Sign out to use another account."
const OLDER_GAME: String = "Note: once this game saves to the cloud, the browser game (the older version) can no longer open your cloud save: it says the save was made by a newer version. Its own save in this browser is not changed, but if you chose \"Use the cloud save from now on\" there, it keeps no save of its own and cannot be played with this progress until it is updated."

var main: GameMain
var link: CloudLink
var local: WebStorage
var tab: WebStorage
## Sign-in is configured here (/api/config named a key).
var on: bool = false
var ready: bool = false
## There is no sign-in here, or it could not be loaded: play is local.
var off: bool = false
## The signed-in session's id ("" when signed out).
var session: String = ""
## The player's number from the server (-1 until read).
var number: float = -1.0
## The cloud save's revision this tab follows; -1 while sync is off (cloud.js revision null).
var revision: float = -1.0
var syncing: bool = false
## The cloud or the old site answered with a save that holds progress (or one that cannot be read): this player is not new.
var elsewhere: bool = false
var dirty: bool = false
var message: String = ""
var cloud_only: bool = false
var legacy_on: bool = false
var welcome_pending: bool = false
var welcome_open: bool = false
## A read waiting to be asked about at the lobby (cloud.js cloud.pending): the context of _ask.
var pending: Dictionary = {}

var _req: int = 0
## Open requests: req -> {kind, session, ...}.
var _waits: Dictionary = {}
## The read in progress: {session, compare, reply (Reply or null), legacy (Dictionary or null), legacy_done}.
var _read: Dictionary = {}
var _first_session: bool = true
var _self_load: bool = false
var _stale: bool = false
## A read asked for while an upload was on its way (-1: none, 0: a read, 1: Compare saves), made after its answer.
var _queued: int = -1


func _init(m: GameMain, l: CloudLink) -> void:
	main = m
	link = l
	local = l.local()
	tab = l.session_store()


func start() -> void:
	link.start()


## Whether this browser's progress is known: nothing of the cloud's is still being read or waits to be asked about.
## (Before sign-in is up it is not known either; when sign-in is not configured or failed, only the browser counts.)
func settled() -> bool:
	if off:
		return true
	return ready and not syncing and not _first_session and not welcome_pending and not welcome_open and pending.is_empty() \
			and _read.is_empty() and (session == "" or number >= 0.0)


# ---------------------------------------------------------------- events

## Once a frame: the page's events, then a question waiting for the lobby.
func poll() -> void:
	for e: Variant in link.take():
		if e is Dictionary:
			_event(e as Dictionary)
	if welcome_open and not _lobby_dialog():
		welcome_open = false
	if _stale and not _lobby_dialog():
		_stale = false
		_refresh()
	if _queued >= 0:
		_run_queued()
	_prompt()


func _event(e: Dictionary) -> void:
	match str(e.get("t", "")):
		"config":
			on = true
			legacy_on = AccountNum.truthy(e.get("legacy", null))
		"off":
			off = true
		"fail":
			off = true
			_status(MSG_UNAVAILABLE)
		"ready":
			ready = true
			_status(MSG_DEV_SIGN_IN if main.dev_locked and session == "" else MSG_READY)
		"session":
			_session(str(e.get("id", "")))
		"reply":
			_reply(int(AccountNum.f(e.get("req", 0.0))), int(AccountNum.f(e.get("status", 0.0))), str(e.get("body", "")))
		"legacy":
			_legacy(int(AccountNum.f(e.get("req", 0.0))), e)
		"token":
			if main.online != null:
				main.online.token_came(int(AccountNum.f(e.get("req", 0.0))), str(e.get("token", "")))
		"signout_failed":
			_status("Sign-out failed. Please retry.")


## cloud.js Clerk.addListener and the start-up check after it.
func _session(id: String) -> void:
	var first: bool = _first_session
	_first_session = false
	if not first and id == session:
		return
	if session != "":
		_pause()
	var was: String = session
	var was_number: float = number
	session = id
	number = -1.0 if was != id else number
	# The developers' test copy: a switch from one account straight to another closes the gate again first, so the
	# new account is checked too (a sign-out closes it in _signed_out).
	if main.dev_only and id != "" and was != "" and was != id:
		main.dev_lock()
	if id != "":
		welcome_pending = false
		tab.remove_item(GUEST_KEY)
		if welcome_open:
			welcome_open = false
			if _lobby_dialog():
				main.menu.close_dialog()
		_status(MSG_CHECKING)
		read(false)
		return
	if first and main.dev_locked:
		_status(MSG_DEV_SIGN_IN if ready else MSG_CHECKING)
		return
	if first:
		# Signed out at start: as cloud.js, the cloud-only choice is forgotten, and the welcome is offered once a tab.
		if _only_stored():
			_disable_only()
		if tab.get_item(GUEST_KEY) != "1":
			welcome_pending = true
		return
	_signed_out(was_number)


## cloud.js on sign-out. In cloud-only mode the browser game empties the account; here the working copy is only
## dropped when it is the very save the cloud confirmed for the player who signed out (was_number), no write is
## waiting to be sent, and no other tab wrote since: nothing is lost. The drop is a load (GameMain.cloud_fresh), so
## Undo on the Save page puts the progress back. Else the copy stays for guest play and the player is told.
func _signed_out(was_number: float) -> void:
	var kept: bool = false
	var why: String = ""
	if cloud_only or _only_stored():
		_disable_only()
		var mark: Dictionary = CloudRules.mark_read(_text(local.get_item(MARK_KEY)))
		var stored: String = main.store.stored_text() if main.store != null else ""
		if not dirty and not syncing and main.store != null and not main.store.other_tab_wrote() \
				and CloudRules.confirmed(main.account, stored, mark, was_number):
			why = main.cloud_fresh()
			kept = why != ""
		else:
			kept = true
	number = -1.0
	dirty = false
	if main.dev_only:
		main.dev_lock()
	if why != "":
		_status("Signed out. The progress in this browser could not be cleared (%s): it stays here for guest play." % why)
		return
	_status(MSG_DEV_SIGN_IN if main.dev_only else MSG_SIGNED_OUT if not kept
			else "Signed out. This browser still holds progress the cloud has not received: it stays here for guest play.")


# ---------------------------------------------------------------- requests

func _send(kind: String, method: String, body: String, more: Dictionary = {}) -> int:
	_req += 1
	var w: Dictionary = more.duplicate()
	w["kind"] = kind
	w["session"] = session
	_waits[_req] = w
	link.request(_req, method, body, session)
	return _req


func _reply(req: int, status: int, body: String) -> void:
	if not _waits.has(req):
		return
	var w: Dictionary = _waits[req]
	_waits.erase(req)
	var kind: String = str(w["kind"])
	if kind == "get":
		_got(req, w, status, body)
		return
	syncing = false
	if str(w["session"]) != session:
		_run_queued()
		return
	var rev: float = CloudRules.read_put(body) if status == 200 else -1.0
	match kind:
		"sync":
			if AccountNum.f(w["revision"]) == revision:
				if rev >= 0.0:
					_remember(rev, str(w["text"]))
					_status(_synced())
				else:
					_error(status)
			elif status == 409:
				_forget_mark()
		"upload":
			if rev >= 0.0:
				_remember(rev, str(w["text"]))
				_status(_synced())
				if AccountNum.truthy(w.get("ask", null)):
					# Its question (keep the local save, or use the cloud's) settles what a Compare asked meanwhile.
					_queued = -1
					_keep_or_delete(null)
			else:
				dirty = false
				_error(status)
				if AccountNum.truthy(w.get("ask", null)):
					_refuse(MSG_CONFLICT if status == 409 else "Could not upload your local save to the cloud. Nothing was changed.")
		"import":
			if rev >= 0.0:
				_queued = -1
				_imported(rev, w)
			else:
				dirty = false
				_error(status)
				_refuse("Another device updated your cloud save. Compare saves to try again." if status == 409
						else "Could not upload the imported save to the cloud. Nothing was changed.")
	if _run_queued():
		return
	if dirty:
		flush()


## A read asked for while an upload was on its way, made now (true when one was made). It waits while another
## upload is on its way or a dialog is open (an answer's own question, a refusal), and is then made from poll.
func _run_queued() -> bool:
	if _queued < 0 or syncing or _lobby_dialog():
		return false
	var compare: bool = _queued == 1
	_queued = -1
	read(compare)
	return true


## cloud.js cloudError.
func _error(status: int) -> void:
	_pause()
	if status == 409:
		_forget_mark()
		_status(MSG_CONFLICT)
		return
	_status(MSG_PAUSED_ONLY if cloud_only else MSG_PAUSED)


# ---------------------------------------------------------------- reading the cloud save

## cloud.js cloudRead: the cloud's save (and the old site's, when its bridge is named), then sync carries on, the
## cloud save is taken, or the player is asked. compare: the player pressed Compare saves (asked at once).
func read(compare: bool) -> void:
	if session == "":
		return
	if syncing:
		# Made once the upload's answer is in (cloud.js would drop it).
		_queued = maxi(_queued, 1 if compare else 0)
		if compare and main.menu != null:
			main.menu.flash("Saves are compared once the upload on its way is done")
		return
	if compare:
		_pause()
	_read = {"session": session, "compare": compare, "reply": null, "legacy": null, "legacy_done": not legacy_on, "got": false}
	var req: int = _send("get", "GET", "")
	_read["req"] = req
	if legacy_on:
		_req += 1
		_read["legacy_req"] = _req
		_waits[_req] = {"kind": "legacy_read", "session": session}
		link.legacy(_req, "sworn-save-read")


func _got(req: int, w: Dictionary, status: int, body: String) -> void:
	if _read.is_empty() or _read.get("req", -1) != req or str(w["session"]) != session or str(_read["session"]) != session:
		return
	var r: CloudRules.Reply = CloudRules.read_get(body) if status == 200 else null
	if r == null or not r.ok:
		_read = {}
		_error(status if status != 200 else 0)
		return
	_read["reply"] = r
	_read["got"] = true
	if AccountNum.truthy(_read["legacy_done"]):
		_read_done()


func _legacy(req: int, e: Dictionary) -> void:
	if not _waits.has(req):
		return
	var w: Dictionary = _waits[req]
	_waits.erase(req)
	if str(w["kind"]) == "legacy_delete":
		if AccountNum.truthy(e.get("ok", null)) and main.menu != null:
			main.menu.flash("The old browser save was removed")
		return
	if _read.is_empty() or _read.get("legacy_req", -1) != req or str(w["session"]) != session:
		return
	_read["legacy"] = _legacy_save(str(e.get("data", "")), str(e.get("host", "")))
	_read["legacy_done"] = true
	if AccountNum.truthy(_read["got"]):
		_read_done()


## cloud.js cloudDetectLegacy: the old site's storage as a save file through SaveImport.check; null when it holds
## no progress.
static func _legacy_save(data: String, host: String) -> Variant:
	if data == "":
		return null
	var p: JsJson.Parsed = JsJson.parse(data)
	if not p.ok or not (p.value is Dictionary) or not AccountNum.truthy((p.value as Dictionary).get(SaveImport.KEY_ACC, null)):
		return null
	var file: String = JsJson.write({"app": SaveImport.APP, "format": SaveImport.FORMAT, "data": p.value})
	var r: SaveImport.Checked = SaveImport.check(file)
	if not r.ok or SaveImport.is_empty(r.account):
		return null
	return {"res": r, "host": host if host != "" else "previous site"}


func _read_done() -> void:
	var rd: Dictionary = _read
	_read = {}
	var r: CloudRules.Reply = rd["reply"]
	var compare: bool = rd["compare"]
	number = r.number
	# The developers' test build: only a developer's account gets past the gate; any other is told and nothing is
	# written, loaded or sent.
	if main.dev_locked:
		if not CloudRules.is_dev(number, CloudLink.data().get("dev_numbers", null)):
			_status(MSG_DEV_REFUSED)
			return
		main.dev_unlock()
	# The cloud-only choice made on an earlier visit stays for this signed-in player (cloud.js reads it at start).
	if _only_stored():
		cloud_only = true
	var res: SaveImport.Checked = r.checked
	var ctx: Dictionary = {"session": session, "revision": r.revision, "res": res, "version": r.version, "text": r.text, "legacy": rd["legacy"]}
	if res != null and not res.ok:
		elsewhere = true
		_status(res.err)
		if compare:
			_ask_unreadable(ctx)
		_refresh()
		return
	var has_cloud: bool = res != null
	if rd["legacy"] != null or (has_cloud and not SaveImport.is_empty(res.account)):
		elsewhere = true
	var has_local: bool = not SaveImport.is_empty(main.account)
	var held: bool = _held()
	var legacy: Variant = rd["legacy"]
	var older: bool = has_cloud and r.version < AccountContent.shared().meta_v
	if not compare and not held and legacy == null:
		# Cloud-only mode: the cloud's save is the progress (taken quietly unless it is the browser game's older
		# version, which is a choice the player must see).
		if _only_stored() and not has_local:
			if not has_cloud:
				_enable_only()
				_remember(r.revision, "")
				_status(_synced())
				return
			if not older:
				_enable_only()
				_load_cloud(ctx, true)
				return
		if not has_cloud and not has_local:
			_remember(r.revision, "")
			_status(_synced())
			return
		_consume_just_loaded()
		if has_cloud and not older:
			var mark: Dictionary = CloudRules.mark_read(_text(local.get_item(MARK_KEY)))
			match CloudRules.resume(main.account, res.account, mark, number):
				"same":
					_remember(r.revision, main.store.last_text)
					_status(_synced())
					return
				"send":
					_remember_revision(r.revision)
					dirty = true
					flush()
					_status(_synced())
					return
				"take":
					_load_cloud(ctx, true)
					return
	_status(MSG_OFF)
	if compare and not _lobby_dialog():
		_ask(ctx, true)
		return
	# Asked once no other dialog is up (a question is never dropped).
	ctx["compare"] = compare
	pending = ctx
	_prompt()


## cloud.js cloudSchedulePrompt and cloudScheduleWelcome: shown at the lobby, when no other dialog is up.
func _prompt() -> void:
	if main.menu == null or main.state != GameMain.State.MENU or main.warming() or _lobby_dialog():
		return
	if not pending.is_empty():
		var ctx: Dictionary = pending
		pending = {}
		if str(ctx["session"]) == session and not _held():
			_ask(ctx, AccountNum.truthy(ctx.get("compare", false)))
		return
	if welcome_pending and ready and session == "" and not _held():
		welcome_pending = false
		_welcome()


# ---------------------------------------------------------------- the questions

## cloud.js cloudShowDialog, without the browser's linked file (this build has none). The manual dialog's "Import
## save file" and "Paste save code" are the Save page's own loads here; after one, Compare saves sends it.
func _ask(ctx: Dictionary, manual: bool) -> void:
	if str(ctx["session"]) != session:
		return
	var res: SaveImport.Checked = ctx["res"]
	var has_cloud: bool = res != null and res.ok
	var has_local: bool = not SaveImport.is_empty(main.account)
	var legacy: Variant = ctx["legacy"]
	var held: bool = _held()
	var rev: float = ctx["revision"]
	var mark: Dictionary = CloudRules.mark_read(_text(local.get_item(MARK_KEY)))
	var other: bool = has_local and not mark.is_empty() and AccountNum.f(mark["number"]) != number
	var note: String = ""
	# Whatever is chosen here, this build then writes its own version to the cloud: the browser game is told so
	# whenever the cloud does not hold this version yet (it holds none, or the browser game's).
	if not has_cloud or AccountNum.f(ctx["version"]) < AccountContent.shared().meta_v:
		note += "\n\n" + OLDER_GAME
	if other:
		note += "\n\nThe progress in this browser was last synced with another cloud account (%s)." % CloudRules.title(AccountNum.f(mark["number"]))
	# The old site's save is offered for removal only after it was itself imported (_imported), never here.
	var upload: Callable = func() -> void: _upload(rev, has_local)
	var load_it: Callable = func() -> void: _load_cloud(ctx, false)
	var import_old: Callable = func() -> void: _confirm_import(ctx)
	var title: String = ""
	var body: String = ""
	var acts: Array = []
	if not has_cloud and not has_local and legacy != null:
		var lg: Dictionary = legacy
		var lr: SaveImport.Checked = lg["res"]
		title = "Existing save detected"
		body = _summary(lr.account, lr.saved, "%s save" % lg["host"]) + "\n\nFound your existing browser save from %s. Import it to your cloud account?" % lg["host"]
		acts.append(["Import save from " + str(lg["host"]), import_old, "primary", held])
		acts.append(["Not now", null, "ghost"])
	elif has_cloud and not has_local and legacy != null:
		var lg2: Dictionary = legacy
		var lr2: SaveImport.Checked = lg2["res"]
		title = "Existing save detected"
		body = _compare(lr2.account, lr2.saved, "%s save" % lg2["host"], res.account, res.saved, "Cloud save") \
				+ "\n\nChoose which save to use. After importing, you can choose whether to keep or remove the old browser save."
		if SaveImport.compare(res.account, lr2.account) < 0:
			acts.append(["Import save from " + str(lg2["host"]), import_old, "primary", held])
			acts.append(["Load cloud save", load_it, "", held])
		else:
			acts.append(["Load cloud save", load_it, "primary", held])
			acts.append(["Import save from " + str(lg2["host"]), import_old, "danger", held])
		acts.append(["Not now", null, "ghost"])
	elif not has_cloud and has_local:
		title = "Existing local save detected"
		body = _summary(main.account, _saved_at(main.account), "Your local save") \
				+ ("\n\nAn earlier browser save from %s was also detected." % (legacy as Dictionary)["host"] if legacy != null else "") \
				+ "\n\nYour cloud account does not have a save yet. Import your existing browser save to the cloud?"
		acts.append(["Import local save to cloud", upload, "" if other else "primary", held])
		if legacy != null:
			acts.append(["Import save from " + str((legacy as Dictionary)["host"]), import_old, "", held])
		acts.append(["Not now", null, "ghost"])
	elif not has_cloud and not has_local:
		title = "Sync this tab?"
		body = "No cloud save yet. Cloud sync will save your progress automatically as you play. To bring an exported save file or save code, load it on the Save page first, then compare saves again."
		acts.append(["Start sync", func() -> void: _upload(rev, false), "primary", held])
		acts.append(["Cancel", null, "ghost"])
	elif has_cloud and has_local:
		title = "Sync this tab?" if manual else "Existing local save detected"
		body = _compare(res.account, res.saved, "Cloud save", main.account, _saved_at(main.account), "Your progress now") \
				+ ("\n\nAn earlier browser save from %s was also detected." % (legacy as Dictionary)["host"] if legacy != null else "") \
				+ "\n\nChoose which progress to keep and sync. Loading the cloud save keeps your progress now in this browser, and Undo on the Save page puts it back."
		if SaveImport.compare(res.account, main.account) < 0 and not other:
			acts.append(["Import local save to cloud", upload, "primary", held])
			acts.append(["Load cloud save", load_it, "", held])
		else:
			acts.append(["Load cloud save", load_it, "primary", held])
			acts.append(["Import local save to cloud", upload, "danger", held])
		if legacy != null:
			acts.append(["Import save from " + str((legacy as Dictionary)["host"]), import_old, "", held])
		acts.append(["Not now", null, "ghost"])
	else:
		title = "Cloud save found"
		body = _summary(res.account, res.saved, "Cloud save") + "\n\nLoad your cloud save onto this device and turn on automatic sync?"
		acts.append(["Load cloud save", load_it, "primary", held])
		acts.append(["Not now", null, "ghost"])
	if held:
		note += "\n\n" + LobbySaves.load_blocked(main.menu)
	main.menu.open_dialog(CloudRules.title(number), title, body + note, acts)


## C7: the cloud's save cannot be read here (a newer version, or damaged): it can be replaced, after this question.
func _ask_unreadable(ctx: Dictionary) -> void:
	var res: SaveImport.Checked = ctx["res"]
	var rev: float = ctx["revision"]
	main.menu.open_dialog(CloudRules.title(number), "The cloud save cannot be opened here",
			res.err + "\n\nYou can replace the cloud save with this device's progress. What the cloud holds now is then gone"
			+ " (if it comes from a newer version of the game, open it there instead).",
			[["Replace the cloud save", func() -> void: _upload(rev, false), "danger", _held()], ["Cancel", null, "ghost"]])


## The welcome for a player who has not signed in (cloud.js cloudShowWelcome), once a tab.
func _welcome() -> void:
	var has_local: bool = not SaveImport.is_empty(main.account)
	var body: String = ("Sign in with Google or email to back up your progress to the cloud and play across devices.\n\n"
			+ "You already have local progress in this browser — you can import it right after signing in, or keep playing as a guest locally.") if has_local \
			else ("Sign in with Google or email to save your progress to the cloud and play across devices.\n\n"
			+ "Or play as a guest — your progress will be saved locally in this browser, and you can sign in to sync anytime.")
	_mark_guest()
	welcome_open = true
	main.menu.open_dialog("Sworn to the End", "Sign in or play as guest", body,
			[["Sign in", func() -> void: link.clerk("signIn"), "primary"], ["Create account", func() -> void: link.clerk("signUp"), ""],
			["Play as guest (save locally)", null, "ghost"]])


## cloud.js cloudAskKeepOrDelete, with C1 and C5 cured: "Use the cloud save from now on" keeps the browser's working
## copy and every backup; it stops the questions on later visits and lets sign-out clear the copy once the cloud has
## it. With the old site's save, that one is removed (it is a copy the cloud now holds).
func _keep_or_delete(legacy: Variant) -> void:
	if main.menu == null or session == "":
		return
	var host: String = str((legacy as Dictionary)["host"]) if legacy != null else ""
	var use: String = "Use the cloud save from now on" + (" & delete old save (%s)" % host if host != "" else "")
	main.menu.open_dialog(CloudRules.title(number), "Save imported to cloud",
			"Your progress is now stored in your cloud account, and automatic cloud sync is on.\n\n"
			+ "Use the cloud save from now on? This browser keeps a working copy, so nothing is lost if the cloud cannot be reached;"
			+ " later visits load the cloud save without asking when this browser holds nothing newer, and signing out clears the copy here once the cloud has it."
			+ (" The old browser save on %s is removed." % host if host != "" else ""),
			[[use, func() -> void: _use_cloud(host != ""), "primary"],
			["Keep local save", func() -> void: _keep_local(), "ghost"]])


func _use_cloud(delete_legacy: bool) -> void:
	if session == "":
		return
	_enable_only()
	_status(_synced())
	main.menu.flash("The cloud save is used from now on")
	if delete_legacy:
		_req += 1
		_waits[_req] = {"kind": "legacy_delete", "session": session}
		link.legacy(_req, "sworn-save-delete")


func _keep_local() -> void:
	if session == "":
		return
	_disable_only()
	_status(_synced())
	main.menu.flash("Cloud sync is on · local save kept" if revision >= 0.0 else "Local save kept")


## C2 cured: the old site's save goes through the same comparison as a save file, against this device's progress
## (and the cloud's), and only a yes imports it.
func _confirm_import(ctx: Dictionary) -> void:
	var lg: Dictionary = ctx["legacy"]
	var lr: SaveImport.Checked = lg["res"]
	var res: SaveImport.Checked = ctx["res"]
	var label: String = "%s save" % lg["host"]
	var body: String = _compare(lr.account, lr.saved, label, main.account, _saved_at(main.account), "Your progress now")
	if res != null and res.ok:
		body += "\n\n" + _compare(lr.account, lr.saved, label, res.account, res.saved, "Cloud save") \
				+ "\n\nImporting loads this save onto this device and replaces your cloud save."
	else:
		body += "\n\nImport this save onto this device and sync it to your cloud account?"
	body += " Your progress now is kept in this browser, and Undo on the Save page puts it back."
	main.menu.open_dialog(CloudRules.title(number), "Import save to cloud?", body,
			[["Import & replace cloud save" if res != null and res.ok else "Import & sync to cloud", func() -> void: _import(ctx),
			"danger" if res != null and res.ok else "primary", _held()], ["Cancel", null, "ghost"]])


# ---------------------------------------------------------------- uploads and loads

## cloud.js cloudUploadLocal: this device's save to the cloud at the revision read. ask: then offer the
## keep-or-delete choice.
func _upload(rev: float, ask: bool) -> void:
	if session == "" or syncing or _held():
		return
	if main.store.other_tab_wrote():
		_refuse("Another tab changed the save in this browser. Reload the page, then compare saves.")
		return
	if CloudRules.stamp_of(main.account).is_empty() or main.store.last_text == "":
		# A save with no lineage yet, or one read from the browser game's key: stored here first (stamped).
		if not main.cloud_write():
			_refuse("The save could not be stored in this browser. Nothing was sent.")
			return
	var text: String = main.store.last_text
	var why: String = CloudRules.refused(text)
	var body: String = CloudRules.put_body(rev, text) if why == "" else ""
	if body == "":
		_refuse("The save cannot be sent to the cloud (%s). Nothing was changed." % (why if why != "" else "no revision"))
		return
	syncing = true
	_status("Importing local save to cloud…")
	_send("upload", "PUT", body, {"text": text, "ask": ask})


## cloud.js cloudCommitImport for the old site's save: stamped as cloudStampAcc does, sent, then loaded here.
func _import(ctx: Dictionary) -> void:
	if session == "" or syncing or _held() or str(ctx["session"]) != session:
		return
	var lg: Dictionary = ctx["legacy"]
	var acc: Dictionary = (lg["res"] as SaveImport.Checked).account.duplicate(true)
	var c: AccountCtx = main.account_ctx()
	if not (acc.get("sav", null) is Dictionary):
		acc["sav"] = {"id": "", "n": 0.0, "at": 0.0, "play": 0.0}
	SaveStore.stamp(acc, c)
	var text: String = JsJson.write(acc)
	var why: String = CloudRules.refused(text) if text != "" else "it could not be written"
	var body: String = CloudRules.put_body(AccountNum.f(ctx["revision"]), text) if why == "" else ""
	if body == "":
		_refuse("The old save cannot be sent to the cloud (%s). Nothing was changed." % why)
		return
	syncing = true
	_status("Importing save to cloud…")
	_send("import", "PUT", body, {"text": text, "acc": acc, "legacy": lg})


func _imported(rev: float, w: Dictionary) -> void:
	_self_load = true
	var err: String = main.load_save(w["acc"] as Dictionary, str(w["text"]))
	_self_load = false
	_after_load()
	if err != "":
		# The cloud has it; this device kept its own. Sync stays off until the player compares again.
		_pause()
		_status("The old save is in the cloud, but it could not be loaded here: " + err)
		return
	_remember(rev, str(w["text"]))
	_status(_synced())
	_keep_or_delete(w["legacy"])


## cloud.js loadCloud: the cloud's save replaces this device's (GameMain.load_save keeps the Undo copy and the
## replaced save), then sync follows the cloud's revision. A save this version upgrades on reading is sent back
## at once, so the cloud holds what this device plays.
func _load_cloud(ctx: Dictionary, quiet: bool) -> void:
	if str(ctx["session"]) != session or _held():
		return
	var res: SaveImport.Checked = ctx["res"]
	_self_load = true
	var err: String = main.load_save(res.account, str(res.data[SaveImport.KEY_ACC]))
	_self_load = false
	_after_load()
	if err != "":
		_status("The cloud save could not be loaded: " + err)
		if not quiet:
			_refuse(err)
		return
	_remember(AccountNum.f(ctx["revision"]), str(res.data[SaveImport.KEY_ACC]))
	if main.menu != null and quiet:
		main.menu.flash("Your cloud save was loaded")
	_status(_synced())
	# The cloud holds an older version, or the load upgraded it: this device's save is sent at once, so the cloud
	# holds what this device plays.
	if main.store.last_text != str(ctx.get("text", "")):
		dirty = true
		flush()


func _after_load() -> void:
	if main.menu == null:
		return
	main.menu.set_account(main.account)
	main.menu.set_notice(main.store.notice() if main.store != null else "")
	_refresh()


## GameMain tells this after it read a save it loaded (_reopen). A load the player made (file, code, Undo) pauses
## sync, as the browser game's reload after a load does: the player then compares and chooses.
func store_replaced() -> void:
	if _self_load or revision < 0.0:
		return
	_pause()
	_status(MSG_LOADED)


## GameMain tells this when the store was held by a write (another tab wrote the save): sync stops.
func store_held() -> void:
	if session == "":
		return
	_pause()
	_status(MSG_STORAGE if main.store != null and main.store.held == "storage" else MSG_TAB)


## cloud.js cloudSaved: the store wrote the account; when this tab follows the cloud, it is sent.
func saved(_text_written: String) -> void:
	if session == "" or (revision < 0.0 and not syncing):
		# While an upload is on its way the write is sent after its answer (when sync is then on).
		return
	dirty = true
	flush()


## cloud.js cloudFlush, with the check against another tab's write.
func flush() -> void:
	if session == "" or syncing or not dirty or revision < 0.0:
		return
	if _held() or main.store.other_tab_wrote():
		_pause()
		_status(MSG_TAB)
		return
	var text: String = main.store.last_text
	var body: String = CloudRules.put_body(revision, text) if CloudRules.refused(text) == "" else ""
	if body == "":
		_pause()
		_status("Sync paused: this save cannot be sent to the cloud. Save to a file to keep it.")
		return
	syncing = true
	dirty = false
	_send("sync", "PUT", body, {"revision": revision, "text": text})


# ---------------------------------------------------------------- the Save page and the Courtyard

## cloud.js cloudPanel, on the Save page.
func panel(l: Lobby, body: VBoxContainer) -> void:
	if not ready and message == "":
		return
	var p: VBoxContainer = l.panel(body, CloudRules.title(number))
	l.para(p, message, 14)
	var r: HBoxContainer = l.row(p, 8)
	if session != "":
		l.role(l.button(r, "Compare saves", func() -> void: read(true)), "primary")
		l.button(r, "Account", func() -> void: link.clerk("account"))
		l.button(r, "Sign out", func() -> void: sign_out())
	elif ready:
		l.role(l.button(r, "Sign in", func() -> void: sign_in()), "primary")
		l.button(r, "Sign up", func() -> void: sign_up())


## cloud.js hallExt.court: a chip to sign in, or to choose a save while sync is off.
func court(l: Lobby, col: Container) -> void:
	if _held():
		return
	var text: String = ""
	var act: Callable
	if session != "" and revision < 0.0:
		text = "Cloud: sync / import save"
		act = func() -> void: read(true)
	elif session == "" and ready:
		text = "Cloud: sign in"
		act = func() -> void: sign_in()
	else:
		return
	var r: HFlowContainer = l.flow(col)
	var b: Button = l.button(r, text, act, false)
	b.theme_type_variation = "ChipButton"


func sign_in() -> void:
	_mark_guest()
	link.clerk("signIn")


func sign_up() -> void:
	_mark_guest()
	link.clerk("signUp")


func sign_out() -> void:
	_pause()
	_mark_guest()
	link.clerk("signOut")


# ---------------------------------------------------------------- state

## The message for sync on; MSG_OFF when this tab does not follow the cloud (revision < 0), so it never says on when
## it is off.
func _synced() -> String:
	if revision < 0.0:
		return MSG_OFF
	return "Cloud sync is on. The cloud save is used from now on; this browser keeps a working copy." if cloud_only \
			else "Cloud sync is on for this tab. Signing out keeps local progress."


## cloud.js cloudPause: sync off until the player chooses again.
func _pause() -> void:
	revision = -1.0
	dirty = false
	pending = {}
	tab.remove_item(TAB_KEY)


func _remember_revision(rev: float) -> void:
	revision = rev
	pending = {}
	var t: String = JsJson.write({"id": session, "revision": rev})
	if t != "":
		tab.set_item(TAB_KEY, t)


## cloud.js cloudRemember, and this build's mark of the save the cloud now holds (text: its save text; "" when the
## cloud holds none yet).
func _remember(rev: float, text: String) -> void:
	_remember_revision(rev)
	if text == "":
		return
	var p: JsJson.Parsed = JsJson.parse(text)
	if p.ok and p.value is Dictionary:
		var m: String = CloudRules.mark_text(number, p.value as Dictionary, text)
		if m != "":
			local.set_item(MARK_KEY, m)


## After a refusal (409): what the cloud holds is no longer the marked save, so a page load asks instead of
## carrying on (it may never "send" over the other write).
func _forget_mark() -> void:
	local.remove_item(MARK_KEY)



func _consume_just_loaded() -> void:
	if _text(tab.get_item(JUST_LOADED_KEY)) == session:
		tab.remove_item(JUST_LOADED_KEY)


func _mark_guest() -> void:
	welcome_pending = false
	# Behind the developers' gate nothing is written, not even in the tab's own storage.
	if main.dev_locked:
		return
	tab.set_item(GUEST_KEY, "1")


func _only_stored() -> bool:
	return _text(local.get_item(ONLY_KEY)) == "1"


func _enable_only() -> void:
	cloud_only = true
	local.set_item(ONLY_KEY, "1")


func _disable_only() -> void:
	cloud_only = false
	# Behind the developers' gate nothing is written or removed (the choice is a developer's, kept for them).
	if main.dev_locked:
		return
	local.remove_item(ONLY_KEY)


## Whether this device's save is held (newer, unreadable, not writable): nothing may be loaded over it or sent.
func _held() -> bool:
	return main.store == null or main.store.held != "" or not main.store.writable


func _lobby_dialog() -> bool:
	return main.menu != null and main.menu.dialog_open()


func _status(text: String) -> void:
	message = text
	if main.gate != null and main.gate.visible:
		main.gate.refresh()
	_refresh()


## cloud.js cloudRefreshUi: the Save page and the Courtyard show the new state (after the dialog, when one is up).
func _refresh() -> void:
	var l: Lobby = main.menu
	if l == null or main.state != GameMain.State.MENU or not (l.page == "saves" or l.page == "court"):
		return
	if l.dialog_open():
		_stale = true
		return
	l.refresh()


func _refuse(why: String) -> void:
	if main.menu != null:
		LobbySaves.refuse(main.menu, why)


static func _text(v: Variant) -> String:
	return v as String if v is String else ""


static func _saved_at(acc: Dictionary) -> float:
	return AccountNum.f(AccountNum.at(acc.get("sav", null), "at"))


## cloud.js cloudSummaryTable as lines.
static func _summary(acc: Dictionary, saved: float, heading: String) -> String:
	var s: Dictionary = SaveImport.summary(acc)
	var rows: Array = [["Saved", LobbySaves.when(saved)], ["Rank", s["rank"]], ["Renown", LobbyText.num(AccountNum.f(s["renown"]))],
		["Jade", LobbyText.num(AccountNum.f(s["jade"]))], ["Heroes", LobbyText.num(AccountNum.f(s["heroes"]))],
		["Runs", LobbyText.num(AccountNum.f(s["runs"]))], ["Play time", LobbySaves.play(AccountNum.f(s["play"]))]]
	var lines: PackedStringArray = PackedStringArray([heading])
	for row: Variant in rows:
		var a: Array = row
		lines.append("%-12s %s" % [a[0], a[1]])
	return "\n".join(lines)


## cloud.js cloudCompareTable as lines, with its verdict.
static func _compare(a: Dictionary, a_saved: float, a_label: String, b: Dictionary, b_saved: float, b_label: String) -> String:
	var x: Dictionary = SaveImport.summary(a)
	var y: Dictionary = SaveImport.summary(b)
	var rows: Array = [["Saved", LobbySaves.when(a_saved), LobbySaves.when(b_saved)], ["Rank", x["rank"], y["rank"]],
		["Renown", LobbyText.num(AccountNum.f(x["renown"])), LobbyText.num(AccountNum.f(y["renown"]))],
		["Jade", LobbyText.num(AccountNum.f(x["jade"])), LobbyText.num(AccountNum.f(y["jade"]))],
		["Heroes", LobbyText.num(AccountNum.f(x["heroes"])), LobbyText.num(AccountNum.f(y["heroes"]))],
		["Runs", LobbyText.num(AccountNum.f(x["runs"])), LobbyText.num(AccountNum.f(y["runs"]))],
		["Play time", LobbySaves.play(AccountNum.f(x["play"])), LobbySaves.play(AccountNum.f(y["play"]))]]
	var lines: PackedStringArray = PackedStringArray(["%-12s %-28s %s" % ["", a_label, b_label]])
	for row: Variant in rows:
		var r: Array = row
		lines.append("%-12s %-28s %s" % [r[0], r[1], r[2]])
	var ahead: int = SaveImport.compare(a, b)
	var verdict: String = "They are close: check the rows above."
	if ahead > 0:
		verdict = "%s is ahead of %s." % [a_label, b_label]
	elif ahead < 0:
		verdict = "%s is ahead of %s. Importing goes back." % [b_label, a_label]
	elif JsJson.write(x) == JsJson.write(y):
		verdict = "They hold the same progress."
	return "\n".join(lines) + "\n\n" + verdict
