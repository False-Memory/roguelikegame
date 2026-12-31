class_name OnlineLink
extends RefCounted
## The game's connection to the online server: one WebSocket at /api/online for friends, guilds, rankings and co-op
## (the messages are listed in cloud/online.js). poll() is called every frame. Requests are answered through the
## Callable given with them; everything else the server says goes to heard. A connection that breaks is made again
## by itself, sooner at first and then more seldom.

enum Is { OFF, ASKING, OPENING, GREETING, ON }

const HELLO: String = "hello"
## Waits before trying again (ms), the last one from then on.
const AGAIN_MS: Array[int] = [500, 1500, 3000, 6000, 15000, 30000, 60000]
## How long an answer, a sign-in token or a connection may take.
const ANSWER_MS: int = 15000
## A connection that held this long was a good one: the waits begin at the shortest again. One that is dropped at once,
## each time, is asked more and more seldom.
const HELD_MS: int = 10000
## Room for the turns of a whole fight, sent at once to a player who comes back.
const INBOX: int = 4 << 20
const INBOX_PACKETS: int = 65536
## The words a request fails with when the server never answered it.
const LOST: String = "lost"

var state: int = Is.OFF
## Why there is no connection, for the player ("" while one is being made for the first time): "elsewhere", "sign-in",
## "unreachable", "too much".
var why: String = ""
## Where the server is, and what gets a sign-in token: ask_token.call(done: Callable) with done.call(token: String).
var url: String = ""
var ask_token: Callable
## Called with every message that is no answer (a Dictionary), and when the connection is lost.
var heard: Callable
var lost: Callable
var tries: int = 0
## Whether the server was ever reached since start().
var reached: bool = false

var _ws: WebSocketPeer = null
var _since: int = 0
var _again_at: int = 0
var _id: int = 0
## id -> [Callable, ms asked].
var _asked: Dictionary = {}
var _round: int = 0
## Names this window to the server, and whether it had the account before: a window that comes back by itself (its line
## broke, the phone slept) must not send a newer sign-in away.
var _page: String = "%08x%08x" % [randi(), randi()]
var _had: bool = false
var _on_at: int = 0


func on() -> bool:
	return state == Is.ON


## Begins (or begins again at once). anew: as a new sign-in, which takes the account from any other window.
func start(anew: bool = false) -> void:
	why = ""
	if anew:
		_had = false
	tries = 0
	if state == Is.OFF:
		_again_at = 0
		_open()


func stop() -> void:
	why = ""
	_drop(false)


func _open() -> void:
	state = Is.ASKING
	_since = _ms()
	_round += 1
	var now: int = _round
	ask_token.call(func(token: String) -> void:
		if now != _round or state != Is.ASKING:
			return
		if token == "":
			_fail("sign-in")
			return
		_dial(token))


func _dial(token: String) -> void:
	_ws = WebSocketPeer.new()
	_ws.inbound_buffer_size = INBOX
	_ws.max_queued_packets = INBOX_PACKETS
	if OS.has_feature("web") == false and origin() != "":
		_ws.handshake_headers = PackedStringArray(["Origin: " + origin()])
	_token = token
	if _ws.connect_to_url(url) != OK:
		_fail("unreachable")
		return
	state = Is.OPENING
	_since = _ms()


var _token: String = ""


## The site the server belongs to (a browser says it by itself).
func origin() -> String:
	var at: int = url.find("/", 8)
	return url.substr(0, at).replace("wss://", "https://").replace("ws://", "http://") if at > 0 else ""


func poll() -> void:
	if state == Is.OFF:
		if _again_at > 0 and _ms() >= _again_at:
			_again_at = 0
			_open()
		return
	if state != Is.ON and _ms() - _since > ANSWER_MS:
		_fail("unreachable")
		return
	if state == Is.ON and tries > 0 and _ms() - _on_at > HELD_MS:
		tries = 0
	if _ws == null:
		return
	_ws.poll()
	var s: int = _ws.get_ready_state()
	if s == WebSocketPeer.STATE_OPEN and state == Is.OPENING:
		state = Is.GREETING
		_ws.send_text(JsJson.write({"t": HELLO, "token": _token, "page": _page, "again": _had}))
		_token = ""
	var peer: WebSocketPeer = _ws
	while peer == _ws and _ws != null and _ws.get_available_packet_count() > 0:
		_take(_ws.get_packet().get_string_from_utf8())
	if _ws == null or peer != _ws:
		return
	if s == WebSocketPeer.STATE_CLOSED:
		var code: int = _ws.get_close_code()
		_fail("elsewhere" if code == 4002 else "sign-in" if code == 4001 else "too much" if code == 1008 else "unreachable")
		return
	for id: int in _asked.keys():
		if _ms() - ((_asked[id] as Array)[1] as int) > ANSWER_MS:
			_answer(id, {"error": LOST})


func _take(text: String) -> void:
	var p: JsJson.Parsed = JsJson.parse(text)
	if not p.ok or not p.value is Dictionary:
		return
	var m: Dictionary = p.value
	if m.get("id") is float:
		_answer(int(m["id"] as float), m)
		return
	if str(m.get("t", "")) == "welcome":
		state = Is.ON
		_had = true
		reached = true
		_on_at = _ms()
		why = ""
	heard.call(m)


func _answer(id: int, m: Dictionary) -> void:
	if not _asked.has(id):
		return
	var done: Callable = (_asked[id] as Array)[0]
	_asked.erase(id)
	if done.is_valid():
		done.call(m)


## Asks the server for something. done.call(answer: Dictionary): {ok: true, ...} or {error: word} (LOST: no answer).
func ask(what: String, args: Dictionary = {}, done: Callable = Callable()) -> void:
	if state != Is.ON:
		if done.is_valid():
			done.call({"error": LOST})
		return
	_id += 1
	_asked[_id] = [done, _ms()]
	_ws.send_text(JsJson.write({"id": float(_id), "do": what, "a": args}))


## A message of a running fight: no answer comes.
func say(m: Dictionary) -> void:
	if state == Is.ON:
		_ws.send_text(JsJson.write(m))


func _fail(reason: String) -> void:
	why = reason
	_drop(true)
	# Another window took this place: it stays there until the player asks for it back.
	if reason != "elsewhere":
		_again_at = _ms() + AGAIN_MS[mini(tries, AGAIN_MS.size() - 1)]
		tries += 1


func _drop(tell: bool) -> void:
	var was_on: bool = state == Is.ON
	state = Is.OFF
	_again_at = 0
	_round += 1
	if _ws != null:
		_ws.close()
		_ws = null
	for id: int in _asked.keys():
		_answer(id, {"error": LOST})
	if tell and was_on and lost.is_valid():
		lost.call()


static func _ms() -> int:
	return Time.get_ticks_msec()
