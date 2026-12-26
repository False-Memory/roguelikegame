class_name TouchInput
extends RefCounted
## Touch on phones and tablets (the view's side only; GameMain owns one). The JavaScript game's touch is game.js's
## drag stick: a finger pressed anywhere on the fight during a run is the stick's centre, and while it is held the
## hero moves toward where the finger is from there (past a dead zone of 6). This class keeps that stick, says
## whether touch is in use (the HUD then shows its Wind Step and pause buttons), scrolls a list dragged by a finger
## (Godot's own scrolling only starts on the list's empty parts), and holds the taps' grace after a hand or the
## results open (hud.js hudGrace).
##
## Godot hands every touch to the game twice: as InputEventScreenTouch / InputEventScreenDrag, and (the project
## setting input_devices/pointing/emulate_mouse_from_touch, on) as a mouse event of the first finger with device
## InputEvent.DEVICE_ID_EMULATION, sent just before the touch event. Buttons, sliders and the chart's one-finger pan
## work through that mouse event; this class reads only the touch events, so a tap never fires twice.

## game.js runPlayer: a stick moved 6 or less is ignored (the keys count then).
const DEAD_ZONE: float = 6.0
## game.js runDrawStick: the ring's radius, the knob's, and how far the knob travels from the centre.
const STICK_RING: float = 50.0
const STICK_KNOB: float = 19.0
const STICK_TRAVEL: float = 44.0
## A finger moved this far up or down on a list scrolls it (and the button it was pressed on is not pressed).
const SCROLL_START: float = 10.0
## A quick tap on an equipped art opens the build: the finger lets go within this many ms and never moved further than
## this from where it was pressed. Anything longer or further only steers.
const TAP_MS: int = 250
const TAP_MOVE: float = 10.0
## hud.js hudGrace: a tap within this many ms of a hand or the results opening is ignored.
const GRACE_CHOICES_MS: int = 350
const GRACE_RESULTS_MS: int = 500
## Where a scrolled finger's mouse events are sent, so the button under it lets go without a press.
const AWAY: Vector2 = Vector2(-100000.0, -100000.0)

## Whether touch is in use: true after a finger touched the screen (or when the browser says the screen is a touch
## screen at start: game.js's "(pointer: coarse)"), false again after a real mouse click.
var used: bool = false
## The stick: whether a finger holds it, which finger, where it was pressed, and how far it is from there (in the
## view's 1280-wide units, as game.js's stick is in its logical units).
var stick_on: bool = false
var stick_index: int = -1
var stick_from: Vector2 = Vector2.ZERO
var stick_d: Vector2 = Vector2.ZERO
## The art a finger was pressed on ("": none), which finger, where and when (Time.get_ticks_msec).
var tap_id: String = ""
var tap_index: int = -1
var tap_from: Vector2 = Vector2.ZERO
var tap_ms: int = 0
## The list a finger is on (null: none), how far that finger moved, and whether it scrolls the list now.
var scroll: ScrollContainer = null
var scrolling: bool = false
var _scroll_moved: Vector2 = Vector2.ZERO
var _scroll_y: float = 0.0


## game.js's "(pointer: coarse)": in a browser on a phone or a tablet; elsewhere false until a finger touches.
static func coarse_pointer() -> bool:
	if not OS.has_feature("web"):
		return false
	# A string comes back as a String (a JavaScript true does not come back as a bool in every build).
	var v: Variant = JavaScriptBridge.eval("(window.matchMedia&&matchMedia('(pointer: coarse)').matches)?'yes':'no'", true)
	return v is String and (v as String) == "yes"


## The wish to move from the stick (game.js runPlayer: the stick wins over the keys when it is out of the dead
## zone), or keys when the stick is not held or inside the dead zone. The fight normalises it.
func move(keys: Vector2) -> Vector2:
	if stick_on and sqrt(stick_d.x * stick_d.x + stick_d.y * stick_d.y) > DEAD_ZONE:
		return stick_d
	return keys


## Starts the stick at p with finger index (only one finger holds it; game.js ignores a second).
func stick_press(index: int, p: Vector2) -> bool:
	if stick_on:
		return false
	stick_on = true
	stick_index = index
	stick_from = p
	stick_d = Vector2.ZERO
	return true


## A finger moved to p: the stick follows when it is that finger. True when it was.
func stick_drag(index: int, p: Vector2) -> bool:
	if not stick_on or index != stick_index:
		return false
	stick_d = p - stick_from
	return true


## A finger let go: the stick ends when it was that finger.
func stick_release(index: int) -> void:
	if stick_on and index == stick_index:
		end_stick()


## game.js clears the stick at a pause, a choice and when the window loses focus.
func end_stick() -> void:
	stick_on = false
	stick_index = -1
	stick_d = Vector2.ZERO


## Finger index was pressed at p on the art id: a tap, if it lets go soon and in place.
func tap_press(index: int, p: Vector2, id: String) -> void:
	tap_id = id
	tap_index = index
	tap_from = p
	tap_ms = Time.get_ticks_msec()


## A finger moved to p: too far, and it is no tap any more (even if it comes back).
func tap_drag(index: int, p: Vector2) -> void:
	if index == tap_index and p.distance_to(tap_from) > TAP_MOVE:
		tap_id = ""


## A finger let go at p: the art it tapped, or "".
func tap_release(index: int, p: Vector2) -> String:
	if index != tap_index:
		return ""
	tap_drag(index, p)
	var id: String = tap_id if Time.get_ticks_msec() - tap_ms <= TAP_MS else ""
	tap_id = ""
	tap_index = -1
	return id


## Where the knob is drawn: the stick's centre plus its offset, kept within STICK_TRAVEL (game.js runDrawStick).
func knob() -> Vector2:
	var f: float = maxf(1.0, stick_d.length() / STICK_TRAVEL)
	return stick_from + stick_d / f


## The first finger pressed at p over the list sc (null: not over a list). Nothing scrolls until it moves.
func scroll_press(sc: ScrollContainer) -> void:
	scroll = sc
	scrolling = false
	_scroll_moved = Vector2.ZERO
	_scroll_y = float(sc.scroll_vertical) if sc != null else 0.0


## The first finger moved by rel: once it went SCROLL_START up or down (more than sideways) the list scrolls with it.
## True when the list scrolled.
func scroll_drag(rel: Vector2) -> bool:
	if scroll == null or not is_instance_valid(scroll) or (scroll.is_inside_tree() and not scroll.is_visible_in_tree()):
		scroll = null
		scrolling = false
		return false
	if not scrolling:
		_scroll_moved += rel
		if absf(_scroll_moved.y) < SCROLL_START or absf(_scroll_moved.y) < absf(_scroll_moved.x):
			return false
		scrolling = true
		rel = _scroll_moved
	var bar: VScrollBar = scroll.get_v_scroll_bar()
	var top: float = maxf(0.0, bar.max_value - bar.page)
	_scroll_y = clampf(_scroll_y - rel.y, 0.0, top)
	scroll.scroll_vertical = roundi(_scroll_y)
	return true


func scroll_release() -> void:
	scroll = null
	scrolling = false


## A mouse event Godot made from the first finger, before the GUI sees it: while that finger is on a list its moves
## do not reach Godot's own drag scrolling (which would scroll the list a second time), and once the list scrolls
## they are sent far away, so the button under the finger lets go without being pressed.
func steer_emulated(event: InputEventMouse) -> void:
	if scroll == null:
		return
	var mm: InputEventMouseMotion = event as InputEventMouseMotion
	if mm != null:
		mm.relative = Vector2.ZERO
		mm.screen_relative = Vector2.ZERO
		mm.velocity = Vector2.ZERO
		mm.screen_velocity = Vector2.ZERO
	if scrolling:
		event.position = AWAY
		event.global_position = AWAY


## The list under p that a finger may scroll: the last visible ScrollContainer under p in the tree from n (drawn on
## top), unless p is on something a finger drags itself (a slider, a text box, or a control in the group
## "touch_drags", such as the Meridian Chart). null when none.
static func list_under(n: Node, p: Vector2) -> ScrollContainer:
	var found: Array[ScrollContainer] = []
	_lists(n, p, found)
	if found.is_empty():
		return null
	var sc: ScrollContainer = found[found.size() - 1]
	# Also what is laid over the list rather than inside it (the lobby's turning hero figure).
	if _drags_itself(n, p):
		return null
	return sc


static func _lists(n: Node, p: Vector2, out: Array[ScrollContainer]) -> void:
	var c: CanvasItem = n as CanvasItem
	if c != null and not c.visible:
		return
	var layer: CanvasLayer = n as CanvasLayer
	if layer != null and not layer.visible:
		return
	var sc: ScrollContainer = n as ScrollContainer
	if sc != null and sc.get_global_rect().has_point(p):
		out.append(sc)
	for k: Node in n.get_children():
		_lists(k, p, out)


static func _drags_itself(n: Node, p: Vector2) -> bool:
	var c: Control = n as Control
	if c != null:
		if not c.visible:
			return false
		if (c is Range or c is TextEdit or c is LineEdit or c.is_in_group("touch_drags")) and c.get_global_rect().has_point(p):
			return true
	for k: Node in n.get_children():
		if _drags_itself(k, p):
			return true
	return false
