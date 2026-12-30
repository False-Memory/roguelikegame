class_name CloudLink
extends RefCounted
## CloudSync's way to the page (web build only): it starts the page's half (data/web/cloud_page.js, evaluated once),
## sends it requests, and takes its events once a frame. Every event is a Dictionary read with JsJson:
##   {t: "off"}                       no sign-in here (no key in /api/config, no config, or another address)
##   {t: "config", legacy: bool}      sign-in is configured; legacy: the old site's save bridge is named
##   {t: "fail"}                      the sign-in scripts could not be loaded
##   {t: "ready"}                     sign-in is ready
##   {t: "session", id: String}       the signed-in session ("" when signed out); told first right after "ready"
##   {t: "reply", req, status, body}  the answer to request(req, ...): HTTP status (0 no answer, -1 session changed)
##   {t: "legacy", req, host, data, ok}  the old site's answer to legacy(req, ...) (data "" when none came)
##   {t: "token", req, token}         the answer to token(req) ("" when there is none)
##   {t: "signout_failed"}
## Outside a web build nothing is started and no event ever comes (the desktop build has no cloud). Tests give
## CloudSync a subclass that answers by itself.

const DATA: String = "res://data/web/cloud.json"
const PAGE: String = "res://data/web/cloud_page.js"

var _started: bool = false


## Starts the page's half: it reads /api/config and loads sign-in when a key is there.
func start() -> void:
	if not OS.has_feature("web") or _started:
		return
	_started = true
	var code: String = FileAccess.get_file_as_string(PAGE)
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(DATA))
	if code == "" or not p.ok or not (p.value is Dictionary):
		return
	var d: Dictionary = p.value
	JavaScriptBridge.eval(code, true)
	var args: PackedStringArray = PackedStringArray([JsJson.write(str(d.get("ui_script", ""))), JsJson.write(str(d.get("clerk_script", ""))),
		JsNum.num_text(AccountNum.f(d.get("request_ms", 15000.0))), JsNum.num_text(AccountNum.f(d.get("bridge_ms", 2500.0))),
		"true" if GameMain.dev_build() else "false"])
	JavaScriptBridge.eval("window.swornCloud&&window.swornCloud.start(%s)" % ",".join(args), true)


## data/web/cloud.json as read ({} when it cannot be).
static func data() -> Dictionary:
	var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(DATA))
	return p.value as Dictionary if p.ok and p.value is Dictionary else {}


## The events the page queued since the last call, oldest first.
func take() -> Array:
	if not _started:
		return []
	var got: Variant = JavaScriptBridge.eval("window.swornCloud?window.swornCloud.take():'[]'", true)
	if not (got is String) or (got as String) == "[]":
		return []
	var p: JsJson.Parsed = JsJson.parse(got as String)
	return p.value as Array if p.ok and p.value is Array else []


## GET (body "") or PUT (body: the request's JSON text) /api/save for the session sid; answered by a "reply" event.
func request(req: int, method: String, body: String, sid: String) -> void:
	if not _started:
		return
	JavaScriptBridge.eval("window.swornCloud.request(%d,%s,%s,%s)" % [req, JsJson.write(method), JsJson.write(body), JsJson.write(sid)], true)


## A token for the online server; answered by a "token" event.
func token(req: int) -> void:
	if not _started:
		return
	JavaScriptBridge.eval("window.swornCloud.token(%d)" % req, true)


## Clerk's own screens and sign-out: "signIn", "signUp", "account", "signOut".
func clerk(what: String) -> void:
	if not _started:
		return
	JavaScriptBridge.eval("window.swornCloud.clerk(%s)" % JsJson.write(what), true)


## The old site's save bridge: "sworn-save-read" or "sworn-save-delete"; answered by a "legacy" event.
func legacy(req: int, type: String) -> void:
	if not _started:
		return
	JavaScriptBridge.eval("window.swornCloud.legacy(%d,%s)" % [req, JsJson.write(type)], true)


## The page's localStorage and sessionStorage (tests give storages in memory).
func local() -> WebStorage:
	return WebStorage.browser("localStorage")


func session_store() -> WebStorage:
	return WebStorage.browser("sessionStorage")
