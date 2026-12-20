class_name SaveImport
extends RefCounted
## Reading a save file or a save code that a player brings in, as the JavaScript game's saves.js does: savCheck (the
## file, format 1: {app: "wuxia-survivors-save", format: 1, saved, summary, data: {"mistbound.survival.v1": account,
## "mistbound.gfx.v1", "mistbound.audio.v1", "mistbound.survival.v1.unreadable"}}), savSafe (no prototype keys, no
## markup, bounded depth and size), savGfxClean, and savUncode (the codes W0: base64url of the file's text; W1: the
## same, gzipped). A file is untrusted: anything odd is refused with the JavaScript game's own words, and the account
## goes through SaveClean, the game's own cleaning and upgrade. Nothing here reads or writes a file, and nothing
## loads the result: the caller decides (the menus come later).

const APP: String = "wuxia-survivors-save"
const FORMAT: float = 1.0
const MAX_BYTES: int = 2000000
const KEY_ACC: String = "mistbound.survival.v1"
const KEY_BAD: String = "mistbound.survival.v1.unreadable"
const KEY_GFX: String = "mistbound.gfx.v1"
const KEY_SND: String = "mistbound.audio.v1"
const BAD_KEYS: Array[String] = ["__proto__", "constructor", "prototype"]
const NEWER: String = "This save file was made by a newer version of the game. Update the game, then load it."
const DAMAGED: String = "This save file is damaged."
## What uncode() says of a code it cannot read (the JavaScript game throws, and its page says the code is wrong).
const BAD_CODE: String = "code"

const _B64: String = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_"


## What check() made of a file: ok with the clean account, the texts to store (data: storage key -> text, as the
## JavaScript game would store them) and the time it was saved (ms); or not ok, with the reason (err).
class Checked:
	extends RefCounted
	var ok: bool = false
	var err: String = ""
	var account: Dictionary = {}
	var data: Dictionary = {}
	var saved: float = 0.0

	## The JavaScript result as JSON.stringify writes it without its account: {ok, err} or {ok, data, saved}.
	func text() -> String:
		if not ok:
			return JsJson.write({"ok": false, "err": err})
		return JsJson.write({"ok": true, "data": data, "saved": saved})


static func _no(err: String) -> Checked:
	var r: Checked = Checked.new()
	r.err = err
	return r


## saves.js savCheck.
static func check(text: String, content: AccountContent = null) -> Checked:
	var c: AccountContent = content if content != null else AccountContent.shared()
	if _blank(text):
		return _no("The file is empty.")
	if text.length() > (MAX_BYTES >> 1) and _u16_len(text) > MAX_BYTES:
		return _no("The file is too large to be a save file.")
	var parsed: JsJson.Parsed = JsJson.parse(text)
	if not parsed.ok:
		return _no("This is not a save file (it could not be read).")
	if not (parsed.value is Dictionary) or not AccountNum.same(AccountNum.at(parsed.value, "app"), APP):
		return _no("This is not a save file from this game.")
	var f: Dictionary = parsed.value
	var fmt: Variant = f.get("format", null)
	if not (fmt is float) or JsNum.math_floor(fmt as float) != (fmt as float) or (fmt as float) < 1.0:
		return _no(DAMAGED)
	if (fmt as float) > FORMAT:
		return _no(NEWER)
	if not safe(f):
		return _no("This save file holds something it should not. It was not loaded.")
	if not (f.get("data", null) is Dictionary):
		return _no(DAMAGED)
	var d: Dictionary = f["data"]
	if not (d.get(KEY_ACC, null) is Dictionary):
		return _no("This save file holds no progress.")
	var a: Dictionary = d[KEY_ACC]
	# Before the type checks: a newer version may have changed a field's type, which is not damage.
	if SaveClean.version_of(a) > c.meta_v:
		return _no(NEWER)
	for k: String in ["jade", "best", "fame", "wins", "stones"]:
		if a.has(k) and not (a[k] is float):
			return _no(DAMAGED)
	for k: String in ["heroes", "bag", "tree", "peril"]:
		if a.has(k) and not (a[k] is Array):
			return _no(DAMAGED)
	for k: String in ["totals", "equip", "pages", "seen"]:
		if a.has(k) and not (a[k] is Dictionary):
			return _no(DAMAGED)
	for k: String in [KEY_GFX, KEY_SND]:
		if d.has(k) and not (d[k] is Dictionary):
			return _no(DAMAGED)
	if d.has(KEY_BAD) and not (d[KEY_BAD] is String):
		return _no(DAMAGED)
	var r: Checked = Checked.new()
	r.ok = true
	r.account = SaveClean.new(c).restore(a)
	r.data[KEY_ACC] = JsJson.write(r.account)
	if AccountNum.truthy(d.get(KEY_GFX, null)):
		r.data[KEY_GFX] = JsJson.write(gfx_clean(d[KEY_GFX] as Dictionary))
	if AccountNum.truthy(d.get(KEY_SND, null)):
		r.data[KEY_SND] = JsJson.write(d[KEY_SND])
	if d.get(KEY_BAD, null) is String:
		r.data[KEY_BAD] = d[KEY_BAD]
	var at: float = AccountNum.f(AccountNum.at(r.account.get("sav", null), "at"))
	if AccountNum.truthy(at):
		r.saved = at
	else:
		var t: float = iso_ms(f["saved"] as String) if f.get("saved", null) is String else 0.0
		r.saved = t if t > 0.0 else 0.0
	return r


## saves.js savSafe: no prototype keys, no < or > in any text or key, texts up to 100000 long, at most 24 levels
## and 300000 values.
static func safe(v: Variant) -> bool:
	var nodes: Array[int] = [0]
	return _walk(v, 0, nodes)


static func _walk(x: Variant, depth: int, nodes: Array[int]) -> bool:
	nodes[0] += 1
	if nodes[0] > 300000 or depth > 24:
		return false
	if x is String:
		var s: String = x
		return (s.length() <= 50000 or _u16_len(s) <= 100000) and not _markup(s)
	if x is Dictionary:
		var d: Dictionary = x
		for k: Variant in d:
			var key: String = k
			if BAD_KEYS.has(key) or _markup(key) or not _walk(d[k], depth + 1, nodes):
				return false
		return true
	if x is Array:
		var a: Array = x
		for item: Variant in a:
			if not _walk(item, depth + 1, nodes):
				return false
	return true


static func _markup(s: String) -> bool:
	return s.contains("<") or s.contains(">")


## saves.js savGfxClean: plain flags, numbers and short words are kept; the known settings must hold a known value.
static func gfx_clean(g: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	for k: Variant in g:
		var v: Variant = g[k]
		if v is bool or v is float or (v is String and _u16_len(v as String) <= 40):
			out[k] = v
	var checks: Dictionary = {
		"mode": func(x: Variant) -> bool: return x is String and ["3d", "2d"].has(x),
		"quality": func(x: Variant) -> bool: return x is String and ["high", "medium", "low"].has(x),
		"shadows": func(x: Variant) -> bool: return x is bool,
		"post": func(x: Variant) -> bool: return x is bool,
		"cine": func(x: Variant) -> bool: return x is bool,
		"camera": func(x: Variant) -> bool: return x is String and ["far", "near", "close"].has(x),
		"zoom": func(x: Variant) -> bool: return x is float and (x as float) >= 0.0 and (x as float) <= 2.0,
	}
	for k: String in checks:
		var fn: Callable = checks[k]
		if out.has(k) and not fn.call(out[k]):
			out.erase(k)
	return out


## What uncode() made of a code: the file's text, or ok false.
class Uncoded:
	extends RefCounted
	var ok: bool = false
	var text: String = ""


## saves.js savUncode: W0 + base64url of the text, or W1 + base64url of the gzipped text. Spaces and line breaks
## anywhere are ignored.
static func uncode(code: String) -> Uncoded:
	var r: Uncoded = Uncoded.new()
	var parts: PackedStringArray = PackedStringArray()
	for j: int in code.length():
		if not _ws(code.unicode_at(j)):
			parts.append(code[j])
	var c: String = "".join(parts)
	if c.length() > MAX_BYTES * 2 or c.length() < 3 or not c.begins_with("W") or (c[1] != "0" and c[1] != "1"):
		return r
	var bytes: PackedByteArray = PackedByteArray()
	if not _unb64(c.substr(2), bytes):
		return r
	if c[1] == "1":
		# Only a gzip stream is handed to the engine (a wrong one makes it print an error).
		if bytes.size() < 18 or bytes[0] != 0x1f or bytes[1] != 0x8b or bytes[2] != 8:
			return r
		bytes = bytes.decompress_dynamic(64 * 1024 * 1024, FileAccess.COMPRESSION_GZIP)
		if bytes.is_empty():
			return r
	# TextDecoder drops a leading byte-order mark.
	if bytes.size() >= 3 and bytes[0] == 0xef and bytes[1] == 0xbb and bytes[2] == 0xbf:
		bytes = bytes.slice(3)
	r.text = bytes.get_string_from_utf8()
	r.ok = true
	return r


## atob after base64url's - and _ are put back: whole groups of four, and a last group of two or three letters
## (one letter alone is refused). Every letter must be in the alphabet.
static func _unb64(s: String, out: PackedByteArray) -> bool:
	if s.length() % 4 == 1:
		return false
	var acc: int = 0
	var bits: int = 0
	for j: int in s.length():
		var v: int = _B64.find(s[j])
		if v < 0:
			return false
		acc = (acc << 6) | v
		bits += 6
		if bits >= 8:
			bits -= 8
			out.append((acc >> bits) & 0xff)
	return true


## ISO dates as Date.parse reads them in UTC: "2026-12-20", "2026-12-20T08:30", "...:15", "...:15.250", with "Z" or
## "+hh:mm"/"-hh:mm" after a time. 0 for anything else (Date.parse reads more forms; see the Known shifts).
static func iso_ms(s: String) -> float:
	var re: RegEx = RegEx.create_from_string("^(\\d{4})-(\\d{2})-(\\d{2})(?:T(\\d{2}):(\\d{2})(?::(\\d{2})(?:\\.(\\d{1,9}))?)?(Z|[+-]\\d{2}:\\d{2}))?$")
	var m: RegExMatch = re.search(s)
	if m == null:
		return 0.0
	var y: int = m.get_string(1).to_int()
	var mo: int = m.get_string(2).to_int()
	var d: int = m.get_string(3).to_int()
	if mo < 1 or mo > 12 or d < 1 or d > 31:
		return 0.0
	var hh: int = 0
	var mi: int = 0
	var ss: int = 0
	var ms: int = 0
	var off: int = 0
	if m.get_string(4) != "":
		hh = m.get_string(4).to_int()
		mi = m.get_string(5).to_int()
		ss = m.get_string(6).to_int()
		var frac: String = m.get_string(7)
		if frac != "":
			ms = (frac + "00").substr(0, 3).to_int()
		if mi > 59 or ss > 59 or hh > 24 or (hh == 24 and (mi > 0 or ss > 0 or ms > 0)):
			return 0.0
		var z: String = m.get_string(8)
		if z != "Z":
			var oh: int = z.substr(1, 2).to_int()
			var om: int = z.substr(4, 2).to_int()
			if oh > 23 or om > 59:
				return 0.0
			off = (oh * 60 + om) * (1 if z[0] == "+" else -1)
	var days: int = _days_from_civil(y, mo, d)
	return float((((days * 24 + hh) * 60 + mi - off) * 60 + ss) * 1000 + ms)


## Days from 1970-01-01 to the date (proleptic Gregorian calendar).
static func _days_from_civil(y0: int, m: int, d: int) -> int:
	var y: int = y0 - (1 if m <= 2 else 0)
	var era: int = floori(float(y) / 400.0)
	var yoe: int = y - era * 400
	var mp: int = (m + 9) % 12
	var doy: int = floori(float(153 * mp + 2) / 5.0) + d - 1
	var doe: int = yoe * 365 + floori(float(yoe) / 4.0) - floori(float(yoe) / 100.0) + doy
	return era * 146097 + doe - 719468


## String.prototype.trim's view: nothing but white space.
static func _blank(s: String) -> bool:
	for j: int in s.length():
		if not _ws(s.unicode_at(j)):
			return false
	return true


## JavaScript's white space and line ends (\s).
static func _ws(ch: int) -> bool:
	return (ch >= 9 and ch <= 13) or ch == 32 or ch == 0xa0 or ch == 0x1680 or (ch >= 0x2000 and ch <= 0x200a) \
			or ch == 0x2028 or ch == 0x2029 or ch == 0x202f or ch == 0x205f or ch == 0x3000 or ch == 0xfeff


## A text's length as JavaScript counts it (UTF-16 units).
static func _u16_len(s: String) -> int:
	var n: int = s.length()
	for j: int in s.length():
		if s.unicode_at(j) > 0xffff:
			n += 1
	return n
