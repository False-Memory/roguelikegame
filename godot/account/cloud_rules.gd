class_name CloudRules
extends RefCounted
## The rules of cloud saves that need no page, no network and no clock (cloud.js, with the review's findings C3,
## C4 and C8 cured; docs/godot/cloud.md): the player's title, the text of a save upload, the server's checks made
## before sending, reading the server's answer through the project's own save path (JsJson, SaveImport.check), and
## when a page load may carry on syncing without asking. CloudSync (view/cloud/) does the asking and the network.

## The server's limit on a request body (cloud/server.js: 2,000,000 bytes).
const MAX_BODY: int = 2000000
## Number.MAX_SAFE_INTEGER (from an int: a long decimal literal can be read a bit off).
const SAFE_INT: float = float((1 << 53) - 1)


## Whether player number n (the server's, -1 when not known) may play the developers' test build: a whole number
## in dev_numbers [from, to] (data/web/cloud.json), as src/fight/autododge.js autoDodgeAllowed opens the auto-dodge
## to numbers 0 to 10. The owner, 22 December 2026: "only allowing the dev's accounts to access a test/beta
## version, player Id from 0 to 10". A range that is not two numbers lets nobody in.
static func is_dev(n: float, dev_numbers: Variant) -> bool:
	if not (dev_numbers is Array) or (dev_numbers as Array).size() != 2:
		return false
	var lo: Variant = (dev_numbers as Array)[0]
	var hi: Variant = (dev_numbers as Array)[1]
	if not AccountNum.is_num(lo) or not AccountNum.is_num(hi) or not AccountNum.is_num(n):
		return false
	return JsNum.math_floor(n) == n and n >= AccountNum.f(lo) and n <= AccountNum.f(hi)


## cloud.js cloudTitle: "Player #000011" once the server has given the player's number, else "Cloud save".
static func title(number: float) -> String:
	if number >= 0.0 and JsNum.math_floor(number) == number and number <= SAFE_INT:
		var digits: String = JsNum.num_text(number)
		while digits.length() < 6:
			digits = "0" + digits
		return "Player #" + digits
	return "Cloud save"


## The body of PUT /api/save: {"revision":r,"progress":<the account's save text>}. The save text is put in as it is
## (written by JsJson, as the store keeps it), so the cloud holds exactly the bytes JSON.stringify would write.
## "" when the revision is not a whole number.
static func put_body(revision: float, save_text: String) -> String:
	if not (revision >= 0.0) or JsNum.math_floor(revision) != revision or revision > SAFE_INT:
		return ""
	return "{\"revision\":" + JsNum.num_text(revision) + ",\"progress\":" + save_text + "}"


## Why the server would refuse this save text (cloud/server.js: a safe whole v of at least 0, a finite fame and
## jade, a heroes list; and the size), "" when it would take it.
static func refused(save_text: String) -> String:
	if save_text.to_utf8_buffer().size() + 64 > MAX_BODY:
		return "the save is too large for the cloud"
	var p: JsJson.Parsed = JsJson.parse(save_text)
	if not p.ok or not (p.value is Dictionary):
		return "the save could not be read back"
	var a: Dictionary = p.value
	var v: Variant = a.get("v", null)
	if not (v is float) or JsNum.math_floor(v as float) != (v as float) or (v as float) < 0.0 or (v as float) > SAFE_INT:
		return "the save has no version number"
	for k: String in ["fame", "jade"]:
		var x: Variant = a.get(k, null)
		if not (x is float) or is_nan(x as float) or is_inf(x as float):
			return "the save's %s is not a number" % k
	if not (a.get("heroes", null) is Array):
		return "the save has no heroes list"
	return ""


## What GET /api/save answered, read through the project's own save path.
class Reply:
	extends RefCounted
	## Whether the answer was the server's JSON with a number and a revision.
	var ok: bool = false
	var number: float = -1.0
	var revision: float = -1.0
	## null when the cloud holds no save yet; else the save checked as a save file (SaveImport.check), which may
	## be not ok (a newer or damaged save).
	var checked: SaveImport.Checked = null
	## The cloud save's version (v), -1 when there is none.
	var version: float = -1.0
	## The cloud save's text as the server holds it (JsJson's text of it), "" when there is none. The checked save
	## may differ from it (an older version is upgraded as it is cleaned).
	var text: String = ""


## Reads GET /api/save's text: {"number":n,"revision":r,"progress":null or the account}. The account goes through
## SaveImport.check as the content of a save file (cloud.js does the same with savCheck), so it is cleaned exactly as
## a file or a stored save is.
static func read_get(text: String) -> Reply:
	var r: Reply = Reply.new()
	var p: JsJson.Parsed = JsJson.parse(text)
	if not p.ok or not (p.value is Dictionary):
		return r
	var d: Dictionary = p.value
	var n: Variant = d.get("number", null)
	var rev: Variant = d.get("revision", null)
	if not (n is float) or not (rev is float) or JsNum.math_floor(rev as float) != (rev as float) or (rev as float) < 0.0:
		return r
	r.ok = true
	r.number = n
	r.revision = rev
	var prog: Variant = d.get("progress", null)
	if prog == null:
		return r
	if prog is Dictionary:
		r.version = SaveClean.version_of(prog as Dictionary)
	r.text = JsJson.write(prog)
	var file: String = JsJson.write({"app": SaveImport.APP, "format": SaveImport.FORMAT, "data": {SaveImport.KEY_ACC: prog}})
	r.checked = SaveImport.check(file) if file != "" else SaveImport.check("")
	return r


## The new revision in PUT /api/save's answer ({"revision":r}), -1 when it is not there.
static func read_put(text: String) -> float:
	var p: JsJson.Parsed = JsJson.parse(text)
	if not p.ok or not (p.value is Dictionary):
		return -1.0
	var rev: Variant = (p.value as Dictionary).get("revision", null)
	if not (rev is float) or JsNum.math_floor(rev as float) != (rev as float) or (rev as float) < 0.0:
		return -1.0
	return rev


## A save's lineage stamp {id, n} (saves.js savOnWrite), or {} when it has none.
static func stamp_of(acc: Dictionary) -> Dictionary:
	var sav: Variant = acc.get("sav", null)
	if not (sav is Dictionary):
		return {}
	var id: Variant = (sav as Dictionary).get("id", null)
	if not (id is String) or (id as String) == "":
		return {}
	return {"id": id, "n": AccountNum.f((sav as Dictionary).get("n", 0.0))}


## cloud.js cloudSameSave: one lineage, the same write counter, and the same progress.
static func same_save(a: Dictionary, b: Dictionary) -> bool:
	var sa: Dictionary = stamp_of(a)
	var sb: Dictionary = stamp_of(b)
	return not sa.is_empty() and not sb.is_empty() and sa["id"] == sb["id"] and sa["n"] == sb["n"] and SaveImport.compare(a, b) == 0


## The mark this browser keeps of what the cloud last confirmed (key CloudSync.MARK_KEY): the player's number, the
## save's stamp, and a digest of the save text the cloud confirmed (sum: its MD5, to tell that text apart from any
## other, not a protection). Its text, written by JsJson.
static func mark_text(number: float, acc: Dictionary, text: String) -> String:
	var s: Dictionary = stamp_of(acc)
	if s.is_empty() or text == "":
		return ""
	return JsJson.write({"number": number, "id": s["id"], "n": s["n"], "sum": text.md5_text()})


## The mark read back: {number, id, n, sum}, or {} when there is none or it cannot be read.
static func mark_read(text: String) -> Dictionary:
	var p: JsJson.Parsed = JsJson.parse(text)
	if text == "" or not p.ok or not (p.value is Dictionary):
		return {}
	var d: Dictionary = p.value
	if not (d.get("number", null) is float) or not (d.get("id", null) is String) or not (d.get("n", null) is float) \
			or not (d.get("sum", null) is String):
		return {}
	return d


## How a page load may go on when this browser and the cloud both hold progress (the review's cure for C4, with
## the mark of C3):
##   "same": they are the same save (cloud.js cloudSameSave): sync carries on.
##   "take": this browser holds nothing the cloud has not confirmed (its save is the one marked), and the cloud went
##           on in the same lineage: the cloud's save is loaded.
##   "send": the cloud holds exactly what this browser last sent (the marked save), and this browser went on in the
##           same lineage: sync carries on and sends the rest.
##   "ask":  anything else is a real choice.
## The mark only counts for the same player number (another account signed in on this browser is always asked).
static func resume(local: Dictionary, cloud: Dictionary, mark: Dictionary, number: float) -> String:
	if same_save(local, cloud):
		return "same"
	if mark.is_empty() or AccountNum.f(mark["number"]) != number:
		return "ask"
	var ls: Dictionary = stamp_of(local)
	var cs: Dictionary = stamp_of(cloud)
	if ls.is_empty() or cs.is_empty() or ls["id"] != mark["id"] or cs["id"] != mark["id"]:
		return "ask"
	var m: float = AccountNum.f(mark["n"])
	var ln: float = AccountNum.f(ls["n"])
	var cn: float = AccountNum.f(cs["n"])
	if ln == m and cn > m:
		return "take"
	if cn == m and ln > m:
		return "send"
	return "ask"


## Whether the browser's save (text: the save text stored in this browser, local: that save read) is the very save
## the cloud last confirmed for this player: the same lineage, the same write counter and the same text. Only then
## would nothing be lost by dropping the browser's copy. number < 0 (not known) is never confirmed.
static func confirmed(local: Dictionary, text: String, mark: Dictionary, number: float) -> bool:
	var ls: Dictionary = stamp_of(local)
	return number >= 0.0 and text != "" and not mark.is_empty() and not ls.is_empty() and AccountNum.f(mark["number"]) == number \
			and ls["id"] == mark["id"] and AccountNum.f(ls["n"]) == AccountNum.f(mark["n"]) and str(mark["sum"]) == text.md5_text()
