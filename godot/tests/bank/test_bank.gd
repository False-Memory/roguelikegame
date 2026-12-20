extends PortTest
## The account's named actions and the banking of a run against the JavaScript game. tests/godot/expect/bank.cjs
## plays lists of actions (and run summaries to bank) on save fixtures with the JavaScript game's own functions, its
## Math.random replaced by the port's stream; this file plays the same lists with AccountActions and RunBank on the
## same seeds and days, and writes per step (done or refused, writes, draws, a few numbers) and the account's text
## at the end to gen/got/ for Node to compare.

const GEN: String = "res://tests/bank/gen/"


func _text(p: String) -> String:
	return FileAccess.get_file_as_string(GEN + p)


func _store(p: String, text: String) -> void:
	var f: FileAccess = FileAccess.open(GEN + p, FileAccess.WRITE)
	f.store_string(text)
	f.close()


func _num(v: Variant) -> int:
	return int(AccountNum.f(v))


## One step on the account. Returns the result (the harness's "day" and "track" steps make one of their own).
func _step(acc: Dictionary, ctx: AccountCtx, s: Array) -> AccountActions.Result:
	var kind: String = s[0]
	var arg: Variant = s[1] if s.size() > 1 else null
	match kind:
		"ascend":
			return AccountActions.ascend(acc, ctx, _num(arg))
		"recruit":
			return AccountActions.recruit(acc, ctx, _num(arg))
		"enhance":
			return AccountActions.enhance(acc, ctx, AccountNum.f(arg))
		"salvage":
			return AccountActions.salvage(acc, ctx, AccountNum.f(arg))
		"equip":
			return AccountActions.equip(acc, ctx, AccountNum.f(arg))
		"lock":
			return AccountActions.lock(acc, ctx, AccountNum.f(arg))
		"open_item":
			return AccountActions.open_item(acc, ctx, AccountNum.f(arg))
		"seen_all":
			return AccountActions.seen_all(acc, ctx)
		"tree_buy":
			return AccountActions.tree_buy(acc, ctx, str(arg))
		"tree_respec":
			return AccountActions.tree_respec(acc, ctx)
		"daily":
			return AccountActions.daily_rollover(acc, ctx)
		"claim_bounty":
			return AccountActions.claim_bounty(acc, ctx, _num(arg))
		"claim_bonus":
			return AccountActions.claim_bonus(acc, ctx)
		"refund_ack":
			return AccountActions.refund_ack(acc, ctx)
		"arsenal_seen":
			return AccountActions.arsenal_seen(acc, ctx, _num(arg))
		"rank_settle":
			return AccountActions.rank_settle(acc, ctx, _num(arg))
		"mark_seen":
			return AccountActions.mark_seen(acc, ctx, str(arg))
		"track":
			var copy: Dictionary = acc.duplicate(true)
			Bounties.track(copy, ctx.day, str(arg), AccountNum.f(s[2]))
			return AccountActions._done(copy, null, 0)
		"day":
			ctx.day = str(arg)
			return AccountActions._done(acc, null, 0)
		"bank":
			var run: Dictionary = (arg as Dictionary).duplicate(true)
			var hero: int = _num(run["hero"])
			RunBank.fill(run, RunBank.start(acc, hero))
			return RunBank.bank(acc, ctx, run)
	ok(false, "unknown step " + kind)
	return AccountActions._no(acc, "unknown")


func test_a_actions_and_bank_match_the_javascript_game() -> void:
	var parsed: JsJson.Parsed = JsJson.parse(_text("cases.json"))
	ok(parsed.ok and parsed.value is Array, "gen/cases.json reads")
	var cases: Array = parsed.value if parsed.value is Array else []
	var cleaner: SaveClean = SaveClean.new()
	var steps_run: int = 0
	for cv: Variant in cases:
		var c: Dictionary = cv
		var name: String = c["name"]
		var acc: Dictionary = cleaner.read(_text("in/" + name + ".json")).account
		var ctx: AccountCtx = AccountCtx.new(RngStream.new(_num(c["seed"])), str(c["day"]), 0.0, false)
		AccountArsenal.keep(acc, ctx.stored)
		var rows: Array = []
		for sv: Variant in c["steps"]:
			var r: AccountActions.Result = _step(acc, ctx, sv as Array)
			if r.ok:
				acc = r.account
			else:
				ok(is_same(r.account, acc), name + ": a refusal keeps the account it was given")
			rows.append({"ok": r.ok, "writes": float(r.writes), "draws": float(ctx.rng.draws),
				"n": {"jade": acc["jade"], "stones": acc["stones"], "fame": acc["fame"], "nextId": acc["nextId"],
					"bag": float((acc["bag"] as Array).size())}})
			steps_run += 1
		var text: String = JsJson.write(acc)
		ok(text != "", name + ": the account can be written")
		var out: String = JsJson.write({"rows": rows, "account": text})
		_store("got/" + name + ".json", out)
		var want: JsJson.Parsed = JsJson.parse(_text("want/" + name + ".json"))
		var wd: Dictionary = want.value if want.value is Dictionary else {}
		eq(text, str(wd.get("account", "")), name + ": the account after every step")
	check("cases", str(cases.size()))
	check("steps", str(steps_run))


## The daily bounties dealt from the date, for a few days (the inventory's three among them).
func test_b_daily_bounties() -> void:
	var parsed: JsJson.Parsed = JsJson.parse(_text("daily.json"))
	var want: Dictionary = parsed.value
	for day: Variant in want:
		eq(JsJson.write(Bounties.deal(str(day))), JsJson.write(want[day]), "bounties of " + str(day))
		var list: Array = Bounties.deal(str(day))
		if day in ["2026-12-17", "2026-1-5", "2027-2-28"]:
			var parts: PackedStringArray = PackedStringArray()
			for b: Variant in list:
				parts.append("%s:%s" % [AccountNum.at(b, "type"), JsNum.num_text(AccountNum.f(AccountNum.at(b, "goal")))])
			check("daily_" + str(day), ",".join(parts))
	eq(Bounties.day_text(2026, 1, 5), "2026-1-5", "the day's text has no zero padding")


## The save store in a folder of its own under gen/ (never the real user folder), removed at the end.
func test_c_save_store() -> void:
	var dir: String = GEN + "store"
	_clear(dir)
	DirAccess.make_dir_recursive_absolute(dir)
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(77), "2026-12-20", 1766200000000.0)
	var path: String = dir.path_join(SaveStore.FILE)
	# No save yet: a fresh account; the first write keeps no .v0 (nothing was there) and stamps the save.
	var s: SaveStore = SaveStore.new(dir)
	var acc: Dictionary = s.load_account(ctx)
	eq(s.status, "fresh", "an empty folder: a fresh account")
	ok(not s.stored, "nothing was stored")
	ok(s.write(acc, ctx), "the first write")
	ok(FileAccess.file_exists(path), "account.json written")
	ok(not FileAccess.file_exists(path + ".v0"), "no .v0 when there was no save")
	ok(not FileAccess.file_exists(path + ".tmp"), "no temp file left")
	var sav: Dictionary = acc["sav"]
	var id: String = sav["id"]
	eq(id.length(), 10, "a lineage id of ten base-36 digits")
	ok(SaveClean.new()._sav_id_ok(id), "the id is one SaveClean keeps")
	eq(AccountNum.f(sav["n"]), 1.0, "the write counter")
	eq(AccountNum.f(sav["at"]), 1766200000000.0, "the time stamp from the context")
	var text1: String = FileAccess.get_file_as_string(path)
	eq(text1, JsJson.write(acc), "the file is the account's JSON text")
	# Read again: the same account; a second session keeps the file as it was once, as .v0, before its first write.
	var s2: SaveStore = SaveStore.new(dir)
	var acc2: Dictionary = s2.load_account(ctx)
	eq(s2.status, "ok", "the save reads back")
	ok(s2.stored, "a save was stored")
	eq(JsJson.write(acc2), text1, "the account reads back unchanged")
	acc2["jade"] = AccountNum.f(acc2["jade"]) + 5.0
	ok(s2.write(acc2, ctx, 2), "a write of two stamps")
	eq(FileAccess.get_file_as_string(path + ".v0"), text1, "the save before the first write kept as .v0")
	eq(AccountNum.f((acc2["sav"] as Dictionary)["n"]), 3.0, "two more stamps")
	eq((acc2["sav"] as Dictionary)["id"], id, "the lineage id stays")
	acc2["jade"] = AccountNum.f(acc2["jade"]) + 5.0
	ok(s2.write(acc2, ctx), "a later write")
	eq(FileAccess.get_file_as_string(path + ".v0"), text1, ".v0 is kept once and never replaced")
	# A save from a newer version: copied aside byte for byte before anything; a fresh account is played.
	var newer: String = text1.replace("\"v\":%s," % JsNum.num_text(AccountContent.shared().meta_v), "\"v\":999,")
	ok(newer != text1, "a newer save made")
	_put(path, newer)
	var s3: SaveStore = SaveStore.new(dir)
	var acc3: Dictionary = s3.load_account(ctx)
	eq(s3.status, "newer", "read as newer")
	eq(s3.aside_path, path + ".newer-1", "copied aside")
	eq(FileAccess.get_file_as_string(s3.aside_path), newer, "the copy holds the newer save")
	eq(AccountNum.f(acc3["jade"]), AccountNum.f(SaveClean.new().fresh()["jade"]), "a fresh account is played")
	ok(s3.write(acc3, ctx), "the fresh account is written once the copy is safe")
	eq(FileAccess.get_file_as_string(s3.aside_path), newer, "the copy stays")
	# An unreadable save: the same, under .unreadable-1.
	_put(path, "{not json")
	var s4: SaveStore = SaveStore.new(dir)
	s4.load_account(ctx)
	eq(s4.status, "unreadable", "read as unreadable")
	eq(FileAccess.get_file_as_string(path + ".unreadable-1"), "{not json", "the unreadable text kept")
	# A read-only store writes nothing.
	var before: String = FileAccess.get_file_as_string(path)
	var s5: SaveStore = SaveStore.new(dir, true)
	var acc5: Dictionary = s5.load_account(ctx)
	ok(not s5.write(acc5, ctx), "a read-only store does not write")
	eq(FileAccess.get_file_as_string(path), before, "the file is untouched")
	_clear(dir)
	ok(not DirAccess.dir_exists_absolute(dir), "the test folder is removed")


func _put(path: String, text: String) -> void:
	var f: FileAccess = FileAccess.open(path, FileAccess.WRITE)
	f.store_string(text)
	f.close()


func _clear(dir: String) -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	for name: String in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir.path_join(name))
	DirAccess.remove_absolute(dir)


## Save files and codes as saves.js's savCheck and savUncode read them (gen/import.json, made by the JavaScript game).
func test_d_save_import() -> void:
	var parsed: JsJson.Parsed = JsJson.parse(_text("import.json"))
	ok(parsed.ok, "import.json reads")
	var cases: Array = parsed.value
	var same: int = 0
	for v: Variant in cases:
		var c: Dictionary = v
		var input: String = c["input"]
		var got: String = ""
		if str(c["kind"]) == "code":
			var u: SaveImport.Uncoded = SaveImport.uncode(input)
			got = SaveImport.check(u.text).text() if u.ok else JsJson.write({"ok": false, "err": SaveImport.BAD_CODE})
		else:
			got = SaveImport.check(input).text()
		var want: String = JsJson.write(c["want"])
		eq(got, want, "import: " + str(c["name"]))
		if got == want:
			same += 1
	print("CHECK bank import_cases %d" % same)
	eq(SaveImport.iso_ms("1970-01-02"), 86400000.0, "a day after 1970")
	eq(SaveImport.iso_ms("2026-12-20T08:30:15.250+01:00"), 1797751815250.0, "an offset")
	eq(SaveImport.iso_ms("2026-13-01"), 0.0, "no month 13")
