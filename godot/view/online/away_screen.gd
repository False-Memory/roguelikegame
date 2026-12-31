class_name AwayScreen
extends CanvasLayer
## Covers the whole game once the account was signed in elsewhere (OnlineLink.why "elsewhere"): the newest sign-in has
## the account, and this window plays no further (GameMain.sent_away) until the player chooses to play here again, which
## sends the other one away in the same way.

var main: GameMain
var play: Button
## Larger on a phone held upright, where the game is drawn small.
var _big: float = 1.0


func _init(m: GameMain) -> void:
	main = m
	name = "Away"
	layer = 10
	if main.is_inside_tree():
		var shape: Vector2 = main.get_viewport().get_visible_rect().size
		_big = 2.0 if shape.y > shape.x else 1.0
	var bg: ColorRect = ColorRect.new()
	bg.color = GameTheme.color("ink")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(bg)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	bg.add_child(center)
	var col: VBoxContainer = VBoxContainer.new()
	col.custom_minimum_size = Vector2(560.0 * _big, 0)
	col.add_theme_constant_override("separation", roundi(18.0 * _big))
	center.add_child(col)
	var title: Label = _label(col, "title")
	title.theme_type_variation = "TitleLabel"
	title.add_theme_font_size_override("font_size", roundi(28.0 * _big))
	_label(col, "what")
	if main.run_open:
		_label(col, "run")
	_label(col, "not_you")
	var row: HBoxContainer = HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	col.add_child(row)
	play = _button(row, "play", func() -> void: main.play_here())
	play.theme_type_variation = "PrimaryButton"
	if main.cloud != null and main.cloud.session != "":
		_button(row, "account", func() -> void: main.cloud.link.clerk("account"))


# The game behind hears no key or pad while this is up; Enter does nothing here, so that a key pressed in a fight
# cannot send the other window away by mistake.
func _input(event: InputEvent) -> void:
	if event is InputEventKey or event is InputEventJoypadButton or event is InputEventJoypadMotion:
		get_viewport().set_input_as_handled()


func text() -> String:
	var out: PackedStringArray = PackedStringArray()
	for l: Node in find_children("*", "Label", true, false):
		out.append((l as Label).text)
	return "\n".join(out)


func _label(col: VBoxContainer, id: String) -> Label:
	var l: Label = Label.new()
	l.text = Online.word("away", id)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", roundi(17.0 * _big))
	col.add_child(l)
	return l


func _button(row: HBoxContainer, id: String, fn: Callable) -> Button:
	var b: Button = Button.new()
	b.text = Online.word("away", id)
	b.add_theme_font_size_override("font_size", roundi(17.0 * _big))
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(fn)
	row.add_child(b)
	return b
