class_name WebStorage
extends RefCounted
## The browser's localStorage as plain strings, for WebSaveStore. Made with WebStorage.new() it keeps its items in
## memory (the tests use that, and can make writes fail); WebStorage.browser() reaches the page's own localStorage
## through JavaScriptBridge. Values are only ever text: the save's text is made and read by JsJson, never by
## Godot's JSON, and a value crosses into the page as a JSON string literal written by JsJson.

## The items of an in-memory storage (key -> text).
var items: Dictionary = {}
## In memory: when true, every write fails as a full browser storage would.
var fail_writes: bool = false
var _browser: bool = false
## Which of the page's storages: "localStorage" (kept) or "sessionStorage" (this tab only; the cloud's tab keys).
var _area: String = "localStorage"


## The page's localStorage (only in a web build; elsewhere every read finds nothing and every write fails).
## Set when a read threw (or, in tests, when fail_reads is on): unlike a missing key, the store must not write.
var read_failed: bool = false
## Tests: every read fails as if the browser's storage threw.
var fail_reads: bool = false


static func browser(area: String = "localStorage") -> WebStorage:
	var s: WebStorage = WebStorage.new()
	s._browser = true
	s._area = "sessionStorage" if area == "sessionStorage" else "localStorage"
	return s


## The text under key, or null when there is none (or the storage cannot be read).
func get_item(key: String) -> Variant:
	if not _browser:
		if fail_reads:
			read_failed = true
			return null
		return items.get(key, null)
	if not OS.has_feature("web"):
		return null
	var code: String = "(function(){try{var v=%s.getItem(%s);return v===null?'n':'v'+v}catch(e){return 'e'+e}})()" \
			% [_area, JsJson.write(key)]
	var got: Variant = JavaScriptBridge.eval(code, true)
	if not (got is String) or (got as String).begins_with("e"):
		read_failed = true
		return null
	if not (got as String).begins_with("v"):
		return null
	return (got as String).substr(1)


## Stores text under key and reads it back. "" when done, else why not.
func set_item(key: String, text: String) -> String:
	if not _browser:
		if fail_writes:
			return "the browser storage is full"
		items[key] = text
		return ""
	if not OS.has_feature("web"):
		return "there is no browser storage outside a web build"
	var k: String = JsJson.write(key)
	var t: String = JsJson.write(text)
	if k == "" or t == "":
		return "the text cannot be stored"
	var code: String = "(function(){try{%s.setItem(%s,%s);return %s.getItem(%s)===%s?'ok':'it did not read back as written'}catch(e){return ''+e}})()" \
			% [_area, k, t, _area, k, t]
	var got: Variant = JavaScriptBridge.eval(code, true)
	if got is String and (got as String) == "ok":
		return ""
	return str(got) if got is String else "the browser storage did not answer"


## The keys that begin with prefix, in no set order (none when the storage cannot be read; read_failed is then set).
func keys(prefix: String) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	if not _browser:
		if fail_reads:
			read_failed = true
			return out
		for k: Variant in items.keys():
			if str(k).begins_with(prefix):
				out.append(str(k))
		return out
	if not OS.has_feature("web"):
		return out
	var p: String = JsJson.write(prefix)
	var code: String = "(function(){try{var o=[];for(var i=0;i<%s.length;i++){var k=%s.key(i);if(k!==null&&k.indexOf(%s)===0)o.push(k)}return 'v'+JSON.stringify(o)}catch(e){return 'e'+e}})()" \
			% [_area, _area, p]
	var got: Variant = JavaScriptBridge.eval(code, true)
	if not (got is String) or not (got as String).begins_with("v"):
		read_failed = true
		return out
	var parsed: JsJson.Parsed = JsJson.parse((got as String).substr(1))
	if parsed.ok and parsed.value is Array:
		for k: Variant in parsed.value as Array:
			if k is String:
				out.append(k as String)
	return out


## Removes key (nothing when there is none or the storage cannot be reached).
func remove_item(key: String) -> void:
	if not _browser:
		items.erase(key)
		return
	if not OS.has_feature("web"):
		return
	var k: String = JsJson.write(key)
	if k != "":
		JavaScriptBridge.eval("(function(){try{%s.removeItem(%s)}catch(e){}})()" % [_area, k], true)
