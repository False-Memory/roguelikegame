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
