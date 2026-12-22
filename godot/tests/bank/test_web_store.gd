extends PortTest
## The web build's save store (WebSaveStore) on an in-memory storage (WebStorage.new()): the browser game's key is
## read and never written, progress goes to the preview key (a working copy too in cloud-only mode), and the desktop
## store's holds (newer, unreadable, old version, a failed write) behave the same way. The real browser storage is
## checked by tests/godot/web-check.cjs in a headless browser.

const GEN: String = "res://tests/bank/gen/"
const K: String = WebSaveStore.KEY
const JS: String = WebSaveStore.BROWSER_KEY


func _ctx() -> AccountCtx:
	return AccountCtx.new(RngStream.new(91), "2026-12-20", 1766200000000.0)


func test_a_fresh_and_browser_game() -> void:
	var ctx: AccountCtx = _ctx()
	# Nothing in the browser: a fresh account; the first write goes to the preview key only.
	var mem: WebStorage = WebStorage.new()
	var s: WebSaveStore = WebSaveStore.new(mem)
	var acc: Dictionary = s.load_account(ctx)
	eq(s.status, "fresh", "nothing stored: a fresh account")
	ok(not s.stored, "nothing stored")
	eq(s.source, "", "read from no key")
	eq(s.notice(), "", "nothing to tell")
	ok(s.write(acc, ctx), "the first write")
	eq(mem.items.keys(), [K], "only the preview key is written")
	eq(str(mem.items[K]), JsJson.write(acc), "the preview key holds the account's JSON text")
	# The browser game's save is read and cleaned, then left exactly as it was.
	var js_text: String = FileAccess.get_file_as_string(GEN + "in/old-v1.json")
	ok(js_text != "", "the oldest fixture is there")
	var mem2: WebStorage = WebStorage.new()
	mem2.items[JS] = js_text
	var s2: WebSaveStore = WebSaveStore.new(mem2)
	var acc2: Dictionary = s2.load_account(ctx)
	eq(s2.status, "ok", "the browser game's save reads")
	eq(s2.source, JS, "read from the browser game's key")
	ok(s2.stored, "a save was stored")
	ok(acc2.has("sav"), "a cleaned account")
	eq(str(mem2.items[JS]), js_text, "the browser game's key is untouched")
	ok(mem2.items.has(K), "its upgrade (old ranks field) is written at once, to the preview key")
	ok(not mem2.items.has(K + ".v0"), "no old-version copy: the browser game's key itself is never touched")
	s2.write(acc2, ctx)
	eq(str(mem2.items[JS]), js_text, "still untouched after another write")
	# Next start: the preview key wins over the browser game's key.
	var s3: WebSaveStore = WebSaveStore.new(mem2)
	var acc3: Dictionary = s3.load_account(ctx)
	eq(s3.source, K, "the preview key is read once it exists")
	eq(JsJson.write(acc3), str(mem2.items[K]), "and played as stored")
	eq(s3.stored_text(), str(mem2.items[K]), "stored_text is the preview save")
	# A save of the test builds from before the rename (PREVIEW_KEY) is read before the browser game's, and left as it was.
	var mem8: WebStorage = WebStorage.new()
	var pre: Dictionary = SaveClean.new().fresh()
	pre["jade"] = 321.0
	var pre_text: String = JsJson.write(pre)
	mem8.items[WebSaveStore.PREVIEW_KEY] = pre_text
	mem8.items[JS] = js_text
	var s8: WebSaveStore = WebSaveStore.new(mem8)
	var acc8: Dictionary = s8.load_account(ctx)
	eq(s8.source, WebSaveStore.PREVIEW_KEY, "the earlier test builds' save is read first")
	eq(AccountNum.f(acc8["jade"]), 321.0, "with its progress")
	ok(s8.write(acc8, ctx), "written")
	eq(str(mem8.items[WebSaveStore.PREVIEW_KEY]), pre_text, "the old key is left as it was")
	eq(str(mem8.items[JS]), js_text, "and the browser game's too")
	ok(mem8.items.has(K) and not K.begins_with("mistbound"), "the progress goes under this build's own name")
	var s9: WebSaveStore = WebSaveStore.new(mem8)
	s9.load_account(ctx)
	eq(s9.source, K, "next start: this build's own key")
	# An unreadable browser-game save: a fresh account, the key left alone, progress kept in the preview key.
	var mem4: WebStorage = WebStorage.new()
	mem4.items[JS] = "{damaged"
	var s4: WebSaveStore = WebSaveStore.new(mem4)
	var acc4: Dictionary = s4.load_account(ctx)
	eq(s4.status, "unreadable", "a damaged browser-game save reads as unreadable")
	ok(s4.writable and s4.held == "", "nothing to hold: that key is never written")
	ok(s4.write(acc4, ctx), "the fresh account is saved to the preview key")
	eq(str(mem4.items[JS]), "{damaged", "the damaged save is left as it was")


func test_b_cloud_only_and_holds() -> void:
	var ctx: AccountCtx = _ctx()
	var fresh: Dictionary = SaveClean.new().fresh()
	var text: String = JsJson.write(fresh)
	# Cloud only: the progress is kept in the cloud and this browser keeps a working copy (review C1, C5 and C6
	# cured): read, played and written to the preview key, never to the browser game's key.
	var mem: WebStorage = WebStorage.new()
	mem.items[WebSaveStore.CLOUD_ONLY_KEY] = "1"
	mem.items[JS] = text
	var s: WebSaveStore = WebSaveStore.new(mem)
	var acc: Dictionary = s.load_account(ctx)
	eq(s.held, "", "the cloud-only flag holds nothing")
	ok(s.notes.size() > 0 and s.notes[0].begins_with("the progress is kept in the cloud"), "the log says so")
	ok(s.write(acc, ctx), "a write goes to the working copy")
	eq(str(mem.items[JS]), text, "the browser game's key is left as it was")
	ok(mem.items.has(K) and s.last_text == str(mem.items[K]), "the working copy is the text last written")
	ok(not s.other_tab_wrote(), "no other tab wrote")
	eq(WebSaveStore.CLOUD_ONLY_KEY, "sworntotheend.cloud.only.v1", "this build's own cloud-only key, not the browser game's")
	var theirs: String = str(mem.items[K]) + " "
	mem.items[K] = theirs
	ok(s.other_tab_wrote(), "another tab's write is seen")
	# Writing now would lose the other tab's progress (C8): nothing is written over it, this tab's progress is set
	# aside, and the store is held with a notice.
	acc["jade"] = 77.0
	ok(not s.write(acc, ctx), "a write over another tab's save is refused")
	eq(str(mem.items[K]), theirs, "the other tab's save stays")
	eq(s.held, "other-tab", "the store is held")
	ok(s.tab_copy.begins_with(K + ".other-tab-") and JsJson.parse(str(mem.items[s.tab_copy])).ok
			and AccountNum.f((JsJson.parse(str(mem.items[s.tab_copy])).value as Dictionary)["jade"]) == 77.0, "this tab's progress is set aside")
	ok(s.notice().begins_with("Another tab changed the save"), "the menu is told")
	ok(not s.write(acc, ctx), "and nothing is written later")
	# A newer save in the preview key: played, never written.
	var newer: String = text.replace("\"v\":%s," % JsNum.num_text(AccountContent.shared().meta_v), "\"v\":999,")
	ok(newer != text, "a newer save made")
	var mem2: WebStorage = WebStorage.new()
	mem2.items[K] = newer
	var s2: WebSaveStore = WebSaveStore.new(mem2)
	var acc2: Dictionary = s2.load_account(ctx)
	eq(s2.status, "newer", "read as newer")
	ok(not s2.write(acc2, ctx), "never written")
	eq(s2.stored_text(), newer, "an export carries the newer save byte for byte")
	ok(s2.notice().contains("newer version"), "the menu is told")
	# An unreadable preview save is set aside once; another unreadable text then holds the store.
	var mem3: WebStorage = WebStorage.new()
	mem3.items[K] = "{bad"
	var s3: WebSaveStore = WebSaveStore.new(mem3)
	var acc3: Dictionary = s3.load_account(ctx)
	eq(str(mem3.items[K + ".unreadable"]), "{bad", "set aside")
	ok(s3.write(acc3, ctx), "then the fresh account is saved")
	mem3.items[K] = "{other"
	var s4: WebSaveStore = WebSaveStore.new(mem3)
	s4.load_account(ctx)
	eq(s4.held, "unreadable", "a second unreadable text is held")
	ok(s4.notice() != "", "and the menu is told")
	eq(str(mem3.items[K + ".unreadable"]), "{bad", "the first copy aside stays")
	# An old preview save is kept once as .v<n> before its upgrade is written.
	var old: String = FileAccess.get_file_as_string(GEN + "in/old-v1.json")
	var mem5: WebStorage = WebStorage.new()
	mem5.items[K] = old
	WebSaveStore.new(mem5).load_account(ctx)
	eq(str(mem5.items[K + ".v0"]), old, "the old preview save kept as .v0")
	ok(str(mem5.items[K]) != old, "the upgrade written back")
	# A load keeps the save it replaces; a full storage refuses the write and says so.
	var mem6: WebStorage = WebStorage.new()
	mem6.items[K] = text
	var s6: WebSaveStore = WebSaveStore.new(mem6)
	s6.load_account(ctx)
	ok(s6.replace_with(text.replace("\"jade\":", "\"jade\": "), ctx), "a load")
	eq(str(mem6.items[s6.backup_path]), text, "the replaced save is kept under before-load-<time>")
	ok(s6.backup_path.begins_with(K + ".before-load-"), "named after the preview key")
	eq(s6.kept_text(s6.backup_path), text, "the Undo reads the kept copy back")
	eq(s6.kept_text(WebSaveStore.BROWSER_KEY), "", "and never any other key")
	var re: SaveStore = s6.reopened()
	ok(re is WebSaveStore and (re as WebSaveStore).storage == mem6, "reopened over the same storage")
	mem6.fail_writes = true
	ok(not s6.write(fresh, ctx), "a full storage: not saved")
	ok(s6.notes[s6.notes.size() - 1].contains("could not be stored"), "and it says why")
	# A read-only web store writes nothing.
	var mem7: WebStorage = WebStorage.new()
	var s7: WebSaveStore = WebSaveStore.new(mem7, true)
	ok(not s7.write(s7.load_account(ctx), ctx), "read-only")
	eq(mem7.items.size(), 0, "nothing written")
	# Read only over an old save (the developers' gate): no copy is set aside either.
	var mem7b: WebStorage = WebStorage.new()
	mem7b.items[K] = old
	WebSaveStore.new(mem7b, true).load_account(ctx)
	eq(mem7b.items.keys(), [K], "an old save read only: no .v0 copy")
	eq(str(mem7b.items[K]), old, "and the save as it was")
	# Outside a web build the browser storage finds nothing and writes nothing.
	var b: WebStorage = WebStorage.browser()
	eq(b.get_item(K), null, "no browser storage here")
	ok(b.set_item(K, "x") != "", "and no write")


## The cloud-only flag changes nothing in how the working copy is read: an unreadable, newer or old copy is held,
## set aside or upgraded as without it; a storage that throws on reading holds the store instead of reading as empty.
func test_c_cloud_only_and_failed_reads() -> void:
	var ctx: AccountCtx = _ctx()
	var text: String = JsJson.write(SaveClean.new().fresh())
	var newer: String = text.replace("\"v\":%s," % JsNum.num_text(AccountContent.shared().meta_v), "\"v\":999,")
	var old: String = FileAccess.get_file_as_string(GEN + "in/old-v1.json")
	for preview: String in ["{bad", newer, old]:
		var mem: WebStorage = WebStorage.new()
		mem.items[WebSaveStore.CLOUD_ONLY_KEY] = "1"
		mem.items[K] = preview
		var s: WebSaveStore = WebSaveStore.new(mem)
		s.load_account(ctx)
		var plain: WebStorage = WebStorage.new()
		plain.items[K] = preview
		var p: WebSaveStore = WebSaveStore.new(plain)
		p.load_account(ctx)
		eq(s.held, p.held, "the same hold as without the flag (%s)" % preview.left(12))
		eq(s.status, p.status, "the same status as without the flag (%s)" % preview.left(12))
		eq(mem.items.size(), plain.items.size() + 1, "the same keys written as without the flag (%s)" % preview.left(12))
	var mem2: WebStorage = WebStorage.new()
	mem2.items[K] = text
	mem2.fail_reads = true
	var s2: WebSaveStore = WebSaveStore.new(mem2)
	var acc2: Dictionary = s2.load_account(ctx)
	eq(s2.held, "storage", "a storage that cannot be read holds the store")
	ok(not s2.write(acc2, ctx), "and nothing is written over the preview save")
	eq(str(mem2.items[K]), text, "which stays as it was")
	ok(s2.notice().contains("could not be read"), "the menu is told")


## Copies beside the save are bounded (the newest COPIES_KEPT of each kind stay, never another key is pruned), a
## full storage prunes to make room for a copy, a read that fails mid-session holds the store as a storage problem
## (not another tab's write), and the copies are listed newest first for the Save page.
func test_d_bounded_copies_and_mid_session_reads() -> void:
	var text: String = JsJson.write(SaveClean.new().fresh())
	var mem: WebStorage = WebStorage.new()
	mem.items[K] = text
	mem.items[JS] = "js"
	mem.items[K + ".v0"] = "old"
	mem.items[K + ".unreadable"] = "{bad"
	mem.items[K + ".saves.undo"] = "{}"
	mem.items["mistbound.survival.v1.before-load-1"] = "js copy"
	var s: WebSaveStore = WebSaveStore.new(mem)
	var acc: Dictionary = s.load_account(_ctx())
	for i: int in range(8):
		var c: AccountCtx = AccountCtx.new(RngStream.new(91), "2026-12-20", 1766200000000.0 + float(i) * 1000.0)
		ok(s.replace_with(text.replace("\"jade\":", "\"jade\":" + " ".repeat(i + 1)), c), "load %d" % i)
	var kept: Array[Dictionary] = s.copies("before-load")
	eq(kept.size(), WebSaveStore.COPIES_KEPT, "only the newest copies stay after many loads")
	eq(str(kept[0]["key"]), K + ".before-load-1766200007000", "newest first")
	eq(str(kept[kept.size() - 1]["key"]), K + ".before-load-1766200005000", "the oldest kept")
	for k: String in [JS, K + ".v0", K + ".unreadable", K + ".saves.undo", "mistbound.survival.v1.before-load-1"]:
		ok(mem.items.has(k), "never pruned: " + k)
	# Other-tab copies: each refused write in a new session adds one; the newest stay.
	for i: int in range(5):
		var t: WebSaveStore = WebSaveStore.new(mem)
		var a: Dictionary = t.load_account(_ctx())
		mem.items[K] = str(mem.items[K]) + " "
		var c: AccountCtx = AccountCtx.new(RngStream.new(91), "2026-12-20", 1766300000000.0 + float(i) * 1000.0)
		a["jade"] = float(i)
		ok(not t.write(a, c), "refused over another tab %d" % i)
		eq(t.tab_copy, K + ".other-tab-%s" % JsNum.num_text(c.now_ms), "its copy is kept %d" % i)
		var w: WebSaveStore = WebSaveStore.new(mem)
		ok(w.write(w.load_account(_ctx()), _ctx()), "a write prunes %d" % i)
	var tabs: Array[Dictionary] = s.copies("other-tab")
	eq(tabs.size(), WebSaveStore.COPIES_KEPT, "only the newest other-tab copies stay")
	eq(AccountNum.f((JsJson.parse(s.kept_text(str(tabs[0]["key"]))).value as Dictionary)["jade"]), 4.0, "the newest is the last tab's progress")
	eq(s.kept_text(K + ".v0"), "", "kept_text reads only the timed copies")
	# A full storage: older copies are pruned to make room for the new one.
	var full: WebStorage = WebStorage.new()
	full.items[K] = text
	for i: int in range(3):
		full.items[K + ".before-load-%d" % (i + 1)] = "copy"
	var f: WebSaveStore = WebSaveStore.new(full)
	f.load_account(_ctx())
	full.fail_writes = true
	ok(not f.replace_with(text + " ", _ctx()), "a full storage that stays full loads nothing")
	ok(not full.items.has(K + ".before-load-1") and full.items.has(K + ".before-load-3"), "the oldest copy was pruned to make room")
	# A read that fails mid-session: a storage problem, not another tab.
	var mid: WebStorage = WebStorage.new()
	mid.items[K] = text
	var m: WebSaveStore = WebSaveStore.new(mid)
	var ma: Dictionary = m.load_account(_ctx())
	mid.fail_reads = true
	ok(not m.write(ma, _ctx()), "a write after a failed read is refused")
	eq(m.held, "storage", "held as a storage problem")
	eq(m.tab_copy, "", "no other-tab copy is made")
	ok(m.notice().contains("could not be read"), "the menu is told the storage could not be read")
	eq(str(mid.items[K]), text, "the save stays as it was")
