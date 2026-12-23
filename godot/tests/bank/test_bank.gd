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
			return AccountActions.enhance_slot(acc, ctx, str(arg))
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
		"bulk_salvage":
			return AccountActions.bulk_salvage(acc, ctx, _num(arg))
		"tree_buy":
			return AccountActions.tree_buy(acc, ctx, str(arg))
		"tree_respec":
			return AccountActions.tree_respec(acc, ctx)
		"prestige_buy":
			return AccountActions.prestige_buy(acc, ctx, str(arg), str(s[2]))
		"daily":
			return AccountActions.daily_rollover(acc, ctx)
		"claim_bounty":
			return AccountActions.claim_bounty(acc, ctx, _num(arg))
		"claim_bonus":
			return AccountActions.claim_bonus(acc, ctx)
		"refund_ack":
			return AccountActions.refund_ack(acc, ctx)
		"slot_ack":
			return AccountActions.slot_notice_ack(acc, ctx)
		"level_buy":
			return AccountActions.level_buy(acc, ctx, _num(arg))
		"start_pick":
			return AccountActions.start_pick(acc, ctx, _num(arg), str(s[2]))
		"port_ack":
			return AccountActions.port_notice_ack(acc, ctx)
		"hero_ack":
			return AccountActions.hero_notice_ack(acc, ctx)
		"shard_ack":
			return AccountActions.shard_notice_ack(acc, ctx)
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
			RunBank.fill(run, RunBank.start(acc, hero, _num(run["stage"])))
			if run.has("asc"):
				run["ascent"] = run["asc"]
			return RunBank.bank(acc, ctx, run)
		"vow_step":
			return Vows.vow_step(acc, ctx, _num(arg), str(s[2]), AccountNum.f(s[3]))
		"vow_clear":
			return Vows.vow_clear(acc, ctx)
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
	var meta_v: String = JsNum.num_text(AccountContent.shared().meta_v)
	# No save yet: a fresh account, nothing stored, and the first write stamps the save.
	var s: SaveStore = SaveStore.new(dir)
	var acc: Dictionary = s.load_account(ctx)
	eq(s.status, "fresh", "an empty folder: a fresh account")
	ok(not s.stored, "nothing was stored")
	eq((acc["arsenal"] as Dictionary)["keep"], [], "a new player keeps no arts")
	eq(s.notice(), "", "nothing to tell")
	ok(s.write(acc, ctx), "the first write")
	ok(FileAccess.file_exists(path), "account.json written")
	ok(not FileAccess.file_exists(path + ".tmp"), "no temp file left")
	var sav: Dictionary = acc["sav"]
	var id: String = sav["id"]
	eq(id.length(), 10, "a lineage id of ten base-36 digits")
	ok(SaveClean.new()._sav_id_ok(id), "the id is one SaveClean keeps")
	eq(AccountNum.f(sav["n"]), 1.0, "the write counter")
	eq(AccountNum.f(sav["at"]), 1766200000000.0, "the time stamp from the context")
	var text1: String = FileAccess.get_file_as_string(path)
	eq(text1, JsJson.write(acc), "the file is the account's JSON text")
	# Read again: the same account; no old-version copy for a save of this version.
	var s2: SaveStore = SaveStore.new(dir)
	var acc2: Dictionary = s2.load_account(ctx)
	eq(s2.status, "ok", "the save reads back")
	ok(s2.stored, "a save was stored")
	eq(JsJson.write(acc2), text1, "the account reads back unchanged")
	ok(s2.write(acc2, ctx, 2), "a write of two stamps")
	eq(AccountNum.f((acc2["sav"] as Dictionary)["n"]), 3.0, "two more stamps")
	eq((acc2["sav"] as Dictionary)["id"], id, "the lineage id stays")
	eq(DirAccess.get_files_at(dir).size(), 1, "only account.json in the folder")
	# An old save (no version field, so version 0, with the old ranks field): kept once as account.json.v0 at load, written back at once
	# after its upgrade (metaLoad), and the copy is never replaced.
	var old: String = _text("in/old-v1.json")
	ok(old.contains("\"ranks\"") and not old.contains("\"v\""), "the oldest fixture: no version, the old ranks field")
	_put(path, old)
	var s3: SaveStore = SaveStore.new(dir)
	var acc3: Dictionary = s3.load_account(ctx)
	eq(s3.status, "ok", "the old save reads")
	eq(FileAccess.get_file_as_string(path + ".v0"), old, "kept as .v0 before its upgrade")
	ok(FileAccess.get_file_as_string(path) != old, "the upgraded save is written back at once")
	ok(AccountNum.f((acc3["sav"] as Dictionary)["n"]) >= 1.0, "that write is stamped")
	_put(path, old.replace("\"jade\":", "\"jade\": "))
	SaveStore.new(dir).load_account(ctx)
	eq(FileAccess.get_file_as_string(path + ".v0"), old, "the .v0 copy is written once and never replaced")
	# A save from a newer version: played as read, never written, and the menu is told.
	var newer: String = text1.replace("\"v\":%s," % meta_v, "\"v\":999,")
	ok(newer != text1, "a newer save made")
	_put(path, newer)
	var s4: SaveStore = SaveStore.new(dir)
	var acc4: Dictionary = s4.load_account(ctx)
	eq(s4.status, "newer", "read as newer")
	ok(s4.stored, "a newer save is stored")
	eq((acc4["sav"] as Dictionary)["id"], id, "the newer save is played as read")
	ok(not s4.writable, "the store holds every write")
	ok(s4.notice().contains("newer version"), "the menu is told the session is not saved")
	ok(not s4.write(acc4, ctx), "a write is refused")
	eq(FileAccess.get_file_as_string(path), newer, "the newer save is untouched")
	# An unreadable save: set aside as account.json.unreadable, a fresh account played and saved. It counts as stored
	# (artArsKeep sees the damaged text in the key), but a fresh account's arsenal record already holds an empty
	# list of kept arts (metaFresh), so none are kept, in the JavaScript game too.
	_put(path, "{not json")
	var s5: SaveStore = SaveStore.new(dir)
	var acc5: Dictionary = s5.load_account(ctx)
	eq(s5.status, "unreadable", "read as unreadable")
	ok(s5.stored, "a damaged save counts as stored")
	eq((acc5["arsenal"] as Dictionary)["keep"], [], "no arts kept: a fresh account says so itself")
	eq(FileAccess.get_file_as_string(path + ".unreadable"), "{not json", "the unreadable text set aside")
	ok(s5.write(acc5, ctx), "the fresh account is saved once the text is safe")
	# Another unreadable text: the copy aside is not replaced, and nothing is written this session.
	_put(path, "{other")
	var s6: SaveStore = SaveStore.new(dir)
	s6.load_account(ctx)
	ok(not s6.writable and s6.notice() != "", "a second unreadable text is held, and the menu is told")
	eq(FileAccess.get_file_as_string(path + ".unreadable"), "{not json", "the first copy aside stays")
	eq(FileAccess.get_file_as_string(path), "{other", "the second one stays in place")
	# A read-only store writes nothing.
	_put(path, text1)
	var s7: SaveStore = SaveStore.new(dir, true)
	var acc7: Dictionary = s7.load_account(ctx)
	ok(not s7.write(acc7, ctx), "a read-only store does not write")
	eq(FileAccess.get_file_as_string(path), text1, "the file is untouched")
	_clear(dir)
	ok(not DirAccess.dir_exists_absolute(dir), "the test folder is removed")


## The run summary of a real fight, field by field, and the Golden Carp's Jade read at the run's end.
func test_e_run_summary() -> void:
	var acc: Dictionary = SaveClean.new().fresh()
	AccountArsenal.keep(acc, false)
	var st: Dictionary = RunBank.start(acc, 0, 0)
	var f: Fight = Fight.new(5, 0, 0, HeroBuild.fight_mods(st["p"] as Dictionary), [], 0, 1)
	for i: int in 600:
		f.step()
		while not f.heroes[0].choices.is_empty() or not f.heroes[0].hand.is_empty():
			if f.heroes[0].hand.is_empty():
				f.next_choice(0)
			if not f.heroes[0].hand.is_empty():
				f.pick(0, 0)
	var h: FightHero = f.heroes[0]
	var run: Dictionary = RunBank.summary(f, 0, st)
	eq(run["hero"], 0, "hero")
	eq(run["stage"], f.stage_index, "stage")
	eq(run["peril"], f.peril, "peril")
	eq(run["won"], f.result == "won", "won")
	eq(run["time"], f.time(), "time")
	eq(run["kills"], float(f.kills), "kills")
	ok(f.kills > 0, "the hero killed something in 10 s")
	eq(run["elites"], float(f.elites), "elites")
	eq(run["rivals"], float(f.rivals), "rivals")
	eq(run["events"], float(f.events_run), "events")
	eq(run["jade"], f.jade, "jade")
	eq(run["stones"], float(f.stones), "stones")
	eq(run["loot"], f.loot, "loot")
	eq(run["level"], float(h.level), "level")
	eq(run["awakens"], float(h.armory.awake.size()), "awakens")
	eq(run["unions"], float(h.armory.fused.size()), "unions")
	eq(run["seen"], Array(f.seen), "seen")
	eq(run["jade_find"], 0.0, "no Jade find on a fresh account")
	eq(run["hero_xp_mul"], 1.0, "hero XP factor")
	eq(run["toad"], false, "no Golden Toad")
	eq(run["rank_start"], 0, "rank at the start")
	eq(run["tune"], st["tune"], "tunes")
	# The Golden Carp taken during the run: +30% Jade. 500 Jade on the first stage at Tribulation 0 banks 650.
	ok(StageEvents.bless(f, h, "carp"), "the carp blessing")
	var carp: Dictionary = RunBank.summary(f, 0, st)
	eq(carp["jade_find"], 0.3, "the carp's Jade find is read at the end")
	carp["jade"] = 500.0
	carp["stage"] = 0
	carp["peril"] = 0
	carp["won"] = false
	var r: AccountActions.Result = RunBank.bank(acc, AccountCtx.new(RngStream.new(3), "2026-12-20"), carp)
	eq((r.value as Dictionary)["jade"], 650.0, "500 Jade with the carp banks 650")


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
