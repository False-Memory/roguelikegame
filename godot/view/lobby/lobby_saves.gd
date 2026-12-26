class_name LobbySaves
extends RefCounted
## The Save page (saves.js savPage and its export and import): a summary of the progress, why it is not being saved
## when the store holds it (a newer or unreadable save), saving it to a file (format 1, the JavaScript game's
## format) at a path the player types, its save code, and loading a file or a pasted code through SaveImport.check
## with the JavaScript game's comparison and question. A load replaces the save through GameMain.load_save, which
## keeps the save it replaces beside it (account.json.before-load-<time>); the Undo line and button (saves.js
## savUndo) put back the progress from before the load, from the Undo record the store keeps as saves.js does
## (sworntotheend.saves.undo beside the save on the desktop, this build's own KEY.saves.undo on the web), so the Undo
## is still offered after the program is closed and opened again, for a week and until a run is played.
## The page writes nothing but the exported file the player asked for. In the web build the cloud's panel
## (CloudSync.panel: sign in, compare saves, account, sign out) stands under the progress, as in the JavaScript
## page; the browser's linked file has no counterpart here.


static func build(l: Lobby, body: VBoxContainer) -> void:
	l.page_head(body, "Keep your progress", "Save")
	var store: SaveStore = l.main.store if l.main != null else null
	if store != null and store.held != "":
		var warn: VBoxContainer = l.panel(body, "Your progress is not being saved")
		l.para(warn, store.notice(), 15, Lobby.BAD)
		l.para(warn, "Save to a file below to keep what you play this session. Loading a file or code is not possible "
				+ "while the save is held like this: the game will not write over a save it has not copied safely.", 14)
	elif l.main != null and l.main.read_only:
		l.para(body, "This account was opened from a file named on the command line: it is played and never written.", 14, Lobby.DIM)
	# Keep file and code controls in place as the cloud status and recovery list change.
	var columns: HBoxContainer = l.row(body, 14)
	var status: VBoxContainer = _column(columns, 0.9)
	var transfer: VBoxContainer = _column(columns, 1.1)
	_progress(l, status, store)
	if l.main != null and l.main.cloud != null:
		l.main.cloud.panel(l, status)
	_file_panel(l, transfer)
	_code_panel(l, transfer)
	if store is WebSaveStore:
		_copy_rows(l, body, store as WebSaveStore)


static func _column(parent: Control, ratio: float) -> VBoxContainer:
	var col: VBoxContainer = VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.size_flags_stretch_ratio = ratio
	col.add_theme_constant_override("separation", 12)
	parent.add_child(col)
	return col


static func _progress(l: Lobby, body: VBoxContainer, store: SaveStore) -> void:
	var shown: Dictionary = shown_account(l)
	var s: Dictionary = SaveImport.summary(shown)
	var now: VBoxContainer = l.panel(body, "Your progress now" if is_same(shown, l.account) else "Your saved progress")
	var rows: Array = [["Rank", s["rank"]], ["Renown", LobbyText.num(AccountNum.f(s["renown"]))], ["Jade", LobbyText.num(AccountNum.f(s["jade"]))],
		["Heroes", LobbyText.num(AccountNum.f(s["heroes"]))], ["Runs", LobbyText.num(AccountNum.f(s["runs"]))]]
	if AccountNum.f(s["play"]) > 0.0:
		rows.append(["Play time", play(AccountNum.f(s["play"])) + " (since saves were added)"])
	var at: float = AccountNum.f(AccountNum.at(shown.get("sav", null), "at"))
	rows.append(["Last saved", when(at) if at > 0.0 else "not since this update"])
	_grid(l, now, rows)
	if store != null:
		l.para(now, "The save is kept in " + store.where(), 15, Lobby.DIM)
	if l.main != null and l.main.undo_shown():
		var ur: HBoxContainer = l.row(now, 8)
		l.para(ur, "You loaded a save on %s." % when(l.main.undo_at()), 15).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.button(ur, "Undo", func() -> void: undo_dialog(l))


static func _file_panel(l: Lobby, body: VBoxContainer) -> void:
	var file: VBoxContainer = l.panel(body, "Save file")
	l.para(file, "Save a backup before updating or switching computers. Load the file in the new copy to continue.", 16)
	if WebFiles.available():
		# In the browser: a download, and the browser's file picker (WebFiles).
		var wr: HBoxContainer = l.row(file, 8)
		l.role(l.button(wr, "Download a save file", func() -> void: download_file(l)), "primary")
		l.button(wr, "Load a save file…", func() -> void: WebFiles.pick(l))
	else:
		_path_rows(l, file)


static func _code_panel(l: Lobby, body: VBoxContainer) -> void:
	var code: VBoxContainer = l.panel(body, "Save code")
	var cr: HBoxContainer = l.row(code, 8)
	var out: TextEdit = _code_field(code, l.code_out, false)
	out.placeholder_text = "Show your code to copy your progress as text."
	var copy: Button = l.button(cr, "Copy save code", func() -> void: copy_code(l), true, l.code_out == "")
	var show: Button = l.button(cr, "Show save code", func() -> void:
		show_code(l)
		out.text = l.code_out
		copy.disabled = l.code_out == "")
	cr.move_child(show, 0)
	l.label(code, "Paste a save code", 17, Lobby.GOLD)
	var inp: TextEdit = _code_field(code, l.code_in, true)
	inp.placeholder_text = "Paste here to compare with your current progress."
	inp.text_changed.connect(func() -> void: l.code_in = inp.text)
	var actions: HBoxContainer = l.row(code)
	l.button(actions, "Load this code", func() -> void: import_code(l))


## Both fields keep their size. Showing a code never rebuilds the page, moves the
## paste field or resets a player's selection while transferring progress.
static func _code_field(parent: Control, text: String, editable: bool) -> TextEdit:
	var field: TextEdit = TextEdit.new()
	field.text = text
	field.editable = editable
	field.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	field.custom_minimum_size.y = 68.0
	parent.add_child(field)
	return field


## The copies this browser keeps beside the save (WebSaveStore: the newest few of each kind), each with a Load
## button that goes through the usual load (checked, compared, asked, and undoable).
static func _copy_rows(l: Lobby, body: VBoxContainer, store: WebSaveStore) -> void:
	var rows: Array[Array] = []
	for kind: String in ["other-tab", "before-load"]:
		for c: Dictionary in store.copies(kind):
			var what: String = "Progress from a tab that stopped saving" if kind == "other-tab" else "Progress before a load"
			rows.append([what + ", " + when(AccountNum.f(c["at"])), str(c["key"])])
	if rows.is_empty():
		return
	var box: VBoxContainer = l.panel(body, "Copies kept in this browser")
	l.para(box, "When another tab saved over this one, or a save was loaded, the progress it replaced is kept here (the newest %d of each)." % WebSaveStore.COPIES_KEPT, 14)
	for r: Array in rows:
		var key: String = str(r[1])
		var row: HBoxContainer = l.row(box, 8)
		l.para(row, str(r[0]), 16).size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.button(row, "Load this copy", func() -> void: load_copy(l, key))


## Loads a kept copy as a save file would be loaded: the copy's text is the account, wrapped as a file unchanged.
static func load_copy(l: Lobby, key: String) -> void:
	var store: SaveStore = l.main.store if l.main != null else null
	var text: String = store.kept_text(key) if store != null else ""
	if text == "":
		refuse(l, "That copy is no longer in this browser.")
		return
	var ms: float = SaveStore.now_ms()
	var file: String = SaveImport.file_text({}, SaveImport.iso_text(ms), text)
	if file == "" or file.find(text) < 0:
		refuse(l, "That copy could not be read.")
		return
	import_text(l, file, "This copy")


## saves.js hallExt.court: while the store holds the save (nothing is written this session) the Courtyard has a chip
## that opens the Save page, where the page says why (the linked file's chips and the first-run card are the
## browser's linked file and saves.v1 setting, which this build does not have).
static func court(l: Lobby, col: Container) -> void:
	if l.main != null and l.main.cloud != null:
		l.main.cloud.court(l, col)
	if l.main == null or l.main.store == null or l.main.store.held == "":
		return
	var r: HFlowContainer = l.flow(col)
	var b: Button = l.button(r, "存 Not saving", func() -> void: l.open_page("saves"), false)
	b.theme_type_variation = "ChipButton"
	b.tooltip_text = "Your progress is not being saved: open Save to see why"


## The desktop's rows: a typed path to save to, and one to load from.
static func _path_rows(l: Lobby, file: VBoxContainer) -> void:
	if l.export_path == "":
		l.export_path = default_path(l)
	var er: HBoxContainer = l.row(file, 8)
	var ep: LineEdit = _field(er, l.export_path, "Where to save the file")
	ep.text_changed.connect(func(t: String) -> void: l.export_path = t)
	l.role(l.button(er, "Save to a file", func() -> void: export_file(l)), "primary")
	var ir: HBoxContainer = l.row(file, 8)
	var ip: LineEdit = _field(ir, l.import_path, "The save file to load")
	ip.text_changed.connect(func(t: String) -> void: l.import_path = t)
	l.button(ir, "Load from a file", func() -> void: import_file(l))


static func _field(parent: Control, text: String, hint: String) -> LineEdit:
	var e: LineEdit = LineEdit.new()
	e.text = text
	e.placeholder_text = hint
	e.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	e.custom_minimum_size = Vector2(220.0, 0.0)
	parent.add_child(e)
	return e


static func _grid(l: Lobby, parent: Control, rows: Array) -> void:
	var g: GridContainer = GridContainer.new()
	g.columns = 2
	g.add_theme_constant_override("h_separation", 20)
	g.add_theme_constant_override("v_separation", 8)
	parent.add_child(g)
	for r: Variant in rows:
		l.label(g, str((r as Array)[0]), 16, Lobby.DIM)
		l.para(g, str((r as Array)[1]), 16).size_flags_horizontal = Control.SIZE_EXPAND_FILL


## saves.js savShownAcc: a save held because it is from a newer version is what the page describes and exports
## (byte for byte); otherwise the account played.
static func shown_account(l: Lobby) -> Dictionary:
	var raw: String = held_raw(l)
	if raw != "":
		var p: JsJson.Parsed = JsJson.parse(raw)
		if p.ok and p.value is Dictionary:
			return p.value
	return l.account


## saves.js savHeldRaw: the stored text of a save the store holds because it is newer, "" otherwise.
static func held_raw(l: Lobby) -> String:
	if l.main == null or l.main.store == null or l.main.store.held != "newer":
		return ""
	return l.main.store.stored_text()


## saves.js savWhen: the local date and time of a save stamp.
static func when(ms: float) -> String:
	if not (ms > 0.0):
		return "unknown"
	var zone: Dictionary = Time.get_time_zone_from_system()
	var bias: int = zone["bias"] if zone.get("bias", null) is int else 0
	var d: Dictionary = Time.get_datetime_dict_from_unix_time(int(floorf(ms / 1000.0)) + bias * 60)
	return "%04d-%02d-%02d %02d:%02d" % [d["year"], d["month"], d["day"], d["hour"], d["minute"]]


## saves.js savPlay.
static func play(s: float) -> String:
	if not (s > 0.0):
		return "—"
	var h: float = JsNum.math_floor(s / 3600.0)
	var m: float = JsNum.math_floor(fmod(s, 3600.0) / 60.0)
	return "%s h %s min" % [LobbyText.num(h), LobbyText.num(m)] if h > 0.0 else "%s min" % LobbyText.num(m)


## saves.js savFileName, in the save's own folder (the user folder without a store).
static func default_path(l: Lobby) -> String:
	var dir: String = l.main.store.folder if l.main != null and l.main.store != null else "user://"
	return ProjectSettings.globalize_path(dir).path_join("wuxia-save-%s.json" % Time.get_date_string_from_system(true))


## The exported file's text (saves.js savText), stamped with the time now.
static func file_text(l: Lobby) -> String:
	var ms: float = l.main.account_ctx().now_ms if l.main != null else SaveStore.now_ms()
	var more: Dictionary = {}
	if l.main != null and l.main.settings != null:
		more[SaveImport.KEY_SND] = l.main.settings.stored_audio()
	return SaveImport.file_text(l.account, SaveImport.iso_text(ms), held_raw(l), null, more)


static func export_file(l: Lobby) -> void:
	var to: String = l.export_path.strip_edges()
	if to == "":
		l.open_dialog("Save", "Not saved", "Type where the file should go.", [["OK", null, "primary"]])
		return
	if to.is_relative_path():
		to = default_path(l).get_base_dir().path_join(to)
	if is_save_file(l, to):
		l.open_dialog("Save", "Not saved", "%s is the game's own save or one of its copies: choose another name.\nNothing was written." % to.get_file(),
				[["OK", null, "primary"]])
		return
	if FileAccess.file_exists(to):
		l.open_dialog("Save", "Replace that file?", to + "\n\nA file with this name is already there. Saving replaces it.",
				[["Replace it", func() -> void: write_export(l, to), "danger"], ["Cancel", null, "ghost"]])
		return
	write_export(l, to)


## Whether a path is the store's save (account.json in its folder; the user folder's when there is no store) or one
## of its copies (account.json.<anything>: .tmp, .v<n>, .unreadable, .before-load-<time>). Paths are compared
## whole and resolved, and without case on Windows, whose file names ignore it.
static func is_save_file(l: Lobby, to: String) -> bool:
	var save: String = l.main.store.path() if l.main != null and l.main.store != null else "user://".path_join(SaveStore.FILE)
	var a: String = _resolved(to)
	var b: String = _resolved(save)
	return a == b or a.begins_with(b + ".")


static func _resolved(path: String) -> String:
	var p: String = ProjectSettings.globalize_path(path).replace("\\", "/").simplify_path()
	return p.to_lower() if OS.get_name() == "Windows" else p


static func write_export(l: Lobby, to: String) -> void:
	var text: String = file_text(l)
	var err: String = "The progress could not be written as a file." if text == "" else SaveStore.write_file(to, text)
	if err != "":
		l.open_dialog("Save", "Not saved", err + "\nNothing was written.", [["OK", null, "primary"]])
		return
	l.flash("Saved to " + to.get_file())
	l.open_dialog("Save", "Progress saved to a file", to + "\n\nLoad this file in another copy of the game to carry on there.", [["OK", null, "primary"]])


## In the browser: the save file (the same text as the desktop's) offered as a download.
static func download_file(l: Lobby) -> void:
	var text: String = file_text(l)
	if text == "":
		l.open_dialog("Save", "Not saved", "The progress could not be written as a file.\nNothing was written.", [["OK", null, "primary"]])
		return
	var name: String = "wuxia-save-%s.json" % Time.get_date_string_from_system(true)
	WebFiles.download(text, name)
	l.flash("Save file offered as a download: " + name)


static func show_code(l: Lobby) -> void:
	var text: String = file_text(l)
	l.code_out = SaveImport.code(text) if text != "" else ""


static func copy_code(l: Lobby) -> void:
	if DisplayServer.get_name() != "headless":
		DisplayServer.clipboard_set(l.code_out)
		l.flash("Save code copied")


static func import_file(l: Lobby) -> void:
	var from: String = l.import_path.strip_edges()
	if from == "":
		refuse(l, "Type the path of the save file to load.")
		return
	if from.is_relative_path():
		from = default_path(l).get_base_dir().path_join(from)
	var got: Dictionary = SaveStore.read_file(from)
	if str(got["err"]) != "":
		refuse(l, str(got["err"]))
		return
	import_text(l, str(got["text"]), "This file")


static func import_code(l: Lobby) -> void:
	var u: SaveImport.Uncoded = SaveImport.uncode(l.code_in)
	if not u.ok:
		refuse(l, "That is not a save code from this game.")
		return
	import_text(l, u.text, "This code")


## Why a load cannot be written now ("" when it can): the store holds the save (newer, unreadable and not set
## aside, could not be opened, or its old version could not be copied), so it writes nothing this session. The
## browser game loads over a held save; this one refuses, because the held file has not been copied aside and
## checked, and a load would write over it.
static func load_blocked(l: Lobby) -> String:
	if l.main == null or l.main.store == null:
		return ""
	if l.main.store.held != "":
		return "Loading is not possible while the save is held. " + l.main.store.notice()
	if not l.main.store.writable:
		return "Loading is not possible: this session's progress is not saved."
	return ""


## saves.js savRefuse.
static func refuse(l: Lobby, err: String) -> void:
	l.open_dialog("Save", "Not loaded", err + "\nNothing was changed.", [["OK", null, "primary"]])


## saves.js savImportText: checked, then compared with the progress now and asked.
static func import_text(l: Lobby, text: String, label: String) -> void:
	if l.main != null and l.main.state != GameMain.State.MENU:
		refuse(l, "Finish the run first: progress can only be loaded in the Sect Hall.")
		return
	var why: String = load_blocked(l)
	if why != "":
		refuse(l, why)
		return
	var r: SaveImport.Checked = SaveImport.check(text)
	if not r.ok:
		refuse(l, r.err)
		return
	var keep: String = ""
	if l.main != null and l.main.store != null:
		var copy: bool = l.main.store.keeps_copy()
		# saves.js savImportApply: the Undo record is kept with the store, so an Undo is promised whenever the
		# store writes.
		if l.main.undo_keeps():
			keep = " Undo will go back to the progress you had before your last load, not to what you have now."
		elif l.main.store.writable:
			keep = " You can undo it afterwards."
		if copy and l.main.store is WebSaveStore:
			keep += "\nYour progress now is kept in this browser under %s.before-load-<time>." % WebSaveStore.KEY
		elif copy:
			keep += "\nYour progress now is kept beside the save as account.json.before-load-<time>, so it can be put back by hand."
	l.open_dialog("Save", "Load this progress?", compare_text(l, r, label) + "\n\nLoading replaces your progress now." + keep,
			[["Load it", func() -> void: apply(l, r), "primary"], ["Cancel", null, "ghost"]])


## saves.js savCompareHtml as lines: each row with the file's value and the value now, then the verdict.
static func compare_text(l: Lobby, r: SaveImport.Checked, label: String) -> String:
	var f: Dictionary = SaveImport.summary(r.account)
	var n: Dictionary = SaveImport.summary(l.account)
	var rows: Array = [["Saved", when(r.saved), when(AccountNum.f(AccountNum.at(l.account.get("sav", null), "at")))],
		["Rank", f["rank"], n["rank"]],
		["Renown", LobbyText.num(AccountNum.f(f["renown"])), LobbyText.num(AccountNum.f(n["renown"]))],
		["Jade", LobbyText.num(AccountNum.f(f["jade"])), LobbyText.num(AccountNum.f(n["jade"]))],
		["Heroes", LobbyText.num(AccountNum.f(f["heroes"])), LobbyText.num(AccountNum.f(n["heroes"]))],
		["Runs", LobbyText.num(AccountNum.f(f["runs"])), LobbyText.num(AccountNum.f(n["runs"]))],
		["Play time", play(AccountNum.f(f["play"])), play(AccountNum.f(n["play"]))]]
	var lines: PackedStringArray = PackedStringArray(["%-12s %-28s %s" % ["", label, "Your progress now"]])
	for row: Variant in rows:
		var a: Array = row
		lines.append("%-12s %-28s %s" % [a[0], a[1], a[2]])
	var ahead: int = SaveImport.compare(r.account, l.account)
	var verdict: String = "They are close: check the rows above."
	if ahead > 0:
		verdict = "The file is ahead of your progress now."
	elif ahead < 0:
		verdict = "Your progress now is ahead of the file. Loading it goes back."
	elif JsJson.write(f) == JsJson.write(n):
		verdict = "They hold the same progress."
	return "\n".join(lines) + "\n\n" + verdict


## saves.js savApply on the desktop: the checked account replaces the save (GameMain.load_save) and the lobby shows it.
static func apply(l: Lobby, r: SaveImport.Checked) -> void:
	if l.main == null:
		return
	var err: String = l.main.load_save(r.account, str(r.data[SaveImport.KEY_ACC]))
	if err != "":
		refuse(l, err)
		return
	# savApply also stores the file's sound setting; here it is used at once instead of after a page reload.
	if r.data.has(SaveImport.KEY_SND) and l.main.settings != null:
		l.main.settings.apply_loaded_audio(str(r.data[SaveImport.KEY_SND]))
		l.main.settings_changed()
	l.code_out = ""
	l.code_in = ""
	l.set_account(l.main.account)
	l.set_notice(l.main.store.notice() if l.main.store != null else "")
	l.flash("Progress loaded")
	if l.main.undo_shown():
		# The rank gifts the loaded save paid are told when this notice is closed with OK.
		l.open_dialog("Save", "Progress loaded", "Your progress was loaded from the save.",
				[["OK", func() -> void: _rank_notice(l), "primary"], ["Undo", func() -> void: undo_dialog(l)]])
	else:
		_rank_notice(l)


## The rank gifts paid when the loaded save was read (as show_menu tells them at the lobby): shown now unless
## another notice is up, then at the next lobby.
static func _rank_notice(l: Lobby) -> void:
	var st: SaveStore = l.main.store
	if st != null and not st.rank_notes.is_empty() and l.rank_notice(st.rank_notes):
		st.rank_notes = []


## saves.js savUndo: the progress from before the load against the progress now, then asked.
static func undo_dialog(l: Lobby) -> void:
	if l.main == null:
		return
	var text: String = l.main.undo_text()
	if text == "" or l.main.state != GameMain.State.MENU:
		l.flash("Could not undo: " + ("finish the run first" if text != "" else "the progress from before the load is no longer there"))
		return
	var r: SaveImport.Checked = SaveImport.Checked.new()
	r.ok = true
	r.account = SaveClean.new().read(text).account
	r.saved = AccountNum.f(AccountNum.at(r.account.get("sav", null), "at"))
	l.open_dialog("Save", "Undo the last load?", compare_text(l, r, "Before the load") + "\n\nThis puts back the progress you had before you loaded a save.",
			[["Undo", func() -> void: undo(l), "primary"], ["Cancel", null, "ghost"]])


static func undo(l: Lobby) -> void:
	var err: String = l.main.undo_load()
	if err != "":
		l.flash("Could not undo: " + err)
		return
	l.code_out = ""
	l.code_in = ""
	l.set_account(l.main.account)
	l.set_notice(l.main.store.notice() if l.main.store != null else "")
	l.flash("Progress put back")
	_rank_notice(l)
