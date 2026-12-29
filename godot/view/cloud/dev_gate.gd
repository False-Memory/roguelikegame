class_name DevGate
extends Control
## The front page of the developers' test build (GameMain.dev_locked): the lobby stays hidden and nothing is
## played, saved or sent until an account with a developer's player number (CloudRules.is_dev) has signed in. It
## shows the cloud sync's message and a button to sign in, or to sign out of an account that may not play here.

const TITLE: String = "Sworn to the End: developers' test version"
const INTRO: String = "This version is for testing by the developers. Sign in with a developer account to play."

var main: GameMain
var body: Label
var row: HBoxContainer


func _init(m: GameMain) -> void:
	main = m
	name = "DevGate"
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var bg: ColorRect = ColorRect.new()
	bg.color = GameTheme.color("ink")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var col: VBoxContainer = VBoxContainer.new()
	col.custom_minimum_size = Vector2(560, 0)
	col.add_theme_constant_override("separation", 18)
	center.add_child(col)
	var title: Label = Label.new()
	title.text = TITLE
	title.theme_type_variation = "TitleLabel"
	title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(title)
	body = Label.new()
	body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	col.add_child(body)
	row = HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	col.add_child(row)
	refresh()


## Draws the message and the buttons for the cloud sync's state now.
func refresh() -> void:
	var c: CloudSync = main.cloud
	var msg: String = c.message if c != null else ""
	body.text = INTRO + ("\n\n" + msg if msg != "" else "")
	for n: Node in row.get_children():
		row.remove_child(n)
		n.queue_free()
	if c == null:
		return
	if c.session != "":
		_button("Sign out", func() -> void: c.sign_out())
	elif c.ready:
		var b: Button = _button("Sign in", func() -> void: c.sign_in())
		b.theme_type_variation = "PrimaryButton"


## The gate's button whose text begins with prefix (the web check presses it), or null.
func find_button(prefix: String) -> Button:
	for n: Node in row.get_children():
		if n is Button and (n as Button).text.begins_with(prefix):
			return n as Button
	return null


func _button(text: String, fn: Callable) -> Button:
	var b: Button = Button.new()
	b.text = text
	b.pressed.connect(fn)
	row.add_child(b)
	return b
