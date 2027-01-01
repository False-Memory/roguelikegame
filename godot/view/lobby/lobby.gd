class_name Lobby
extends CanvasLayer
## The Sect Hall (the JavaScript game's hall.js and the page halves of ranks.js and saves.js) with plain Controls:
## a top bar (Jade, Spirit Stones, the chosen hero's shards, the rank, the nav with its badges), ten pages and one
## dialog. Every button that changes the account calls a named action (AccountActions) through GameMain.account_action,
## which writes the save through the store as the JavaScript game writes it; the lobby itself only reads the
## account. Pages are built again after every change (hall.js hallRefresh does the same).
##
## Keys: 1 to 9 and 0 open the pages, Q and E (or Page Up and Page Down) the previous and next page, Esc closes the dialog
## or the open item. The Courtyard keeps the start menu's keys: Left/Right hero, Up/Down stage, - and + (or [ and ])
## Tribulation, Enter or Space Begin. On the other pages Tab and the arrows move between buttons and Enter or Space
## presses one (Godot's own focus). The mouse works everywhere.

signal start_pressed
## The Ascent dialog's "Begin the climb" (LobbyAscent): the Ascent mode in look asc_look from checkpoint asc_from.
signal ascent_pressed
## A sound for what the player just did in the lobby (hall.js gameEmit('ui', kind)): click, open, close, page, buy,
## equip, upgrade, error, star, claim. One per press: the plain click, or the first kind the action named (say).
signal ui(kind: String)
## The tutorial's bar (coach): its Next (or Finish) and its Skip button.
signal coach_next
signal coach_skipped

const MAX_PERIL: int = 10
## The Tribulation selector's arrows: square, big enough for a finger.
const PERIL_ARROW: float = 44.0
## The Tribulation selector's width (its arrows and the widest title, "Tribulation 10 · LOCKED").
const PERIL_W: float = 290.0
## The stage selector's width: the Courtyard's trial column as wide as the three-tile stage grid it replaced made it
## (the seven heroes in one row, the page in a 1280x720 window without scrolling).
const STAGE_ROW_W: float = 724.0
const PAGES: Array[String] = ["court", "heroes", "armory", "tree", "library", "bounties", "records", "ranks", "saves",
	"party"]
const PAGE_NAMES: Array[String] = ["Courtyard", "Wanderers", "Armory", "Meridians", "Scriptures", "Bounties", "Chronicles",
	"Renown", "Save", "Fellowship"]
const FLASH_S: float = 2.6
const FLASH_TOP: float = 68.0
## The lobby's margin at the left and right of the screen.
const FRAME_PAD: float = 18.0
## Keep portraits close to the edges of the tiles, leaving room for seven names on one line.
const PICK_W: float = 92.0
const PICK_H: float = 76.0
const PICK_TILE_W: float = 96.0
const PICK_FONT: int = 13
## The side rail's width and its glyphs' (style.css #hallNav.many: 34 px rings).
const RAIL_W: float = 84.0
const RAIL_ICON: float = 26.0
## The Courtyard's stage glyphs.
const STAGE_ICON: float = 32.0
## The dialog's text width, and the most its text and extras take before they scroll (the rest of the 720 high view
## holds the dialog's frame, title and buttons).
const DIALOG_W: float = 600.0
const DIALOG_TEXT_MAX_H: float = 450.0
## Constrain the page on ultrawide screens. Before the first layout use the reference canvas.
const FRAME_MAX_W: float = 1500.0
const TOP_W: float = 1244.0
## The narrowest the title gets when the purse and the rank need the room.
const BRAND_MIN_W: float = 120.0
## The palette's gold, mute, danger and jade (data/view/theme.json; GameTheme), as constants for the pages' code.
const GOLD: Color = Color(0.87058824, 0.7254902, 0.47058824)
const DIM: Color = Color(0.6627451, 0.7411765, 0.70980394)
const BAD: Color = Color(0.8745098, 0.4392157, 0.3529412)
const GOOD: Color = Color(0.5254902, 0.8745098, 0.7411765)
## label() and para() with this colour use the theme's text colour.
const TEXT: Color = Color(0.0, 0.0, 0.0, 0.0)

## The game that holds the account and the store (account_action, load_save, account_ctx). Null in a lobby made on
## its own: then the buttons change nothing.
var main: GameMain = null
var _ui_pressing: bool = false
var _ui_kind: String = ""
var account: Dictionary = {}
var page: String = "court"

# ---- the Courtyard's choice (hall.js chosen, stage, peril) and its controls ----
var hero: int = 0
var stage: int = 0
var peril: int = 0
## The Ascent mode's choice (LobbyAscent): the look (0 to 5) and the checkpoint (the floors behind the start).
var asc_look: int = 0
var asc_from: int = 0
var hero_buttons: Array[Button] = []
## The chosen stage's tile (one: the endless stages are stepped through), and the selector's arrows and jump.
var stage_buttons: Array[Button] = []
var stage_prev: Button
var stage_next: Button
var stage_top: Button
## The Tribulation selector: the level shown (peril, which may be above the stage's highest open one) between its
## two arrows.
var peril_prev: Button
var peril_next: Button
var peril_view: Label
var hero_info: Label
var stage_info: Label
var go_button: Button
## The Courtyard's two lines of keys (or taps, with touch in use: set_touch), and whether touch is in use.
var _fight_hint: Label
var _hall_hint: Label
var touch_on: bool = false
## The "turn your phone sideways" screen is over the hall (GameMain.set_portrait): the chart takes no drags.
var covered: bool = false
var hero_open: Array[bool] = []
var stage_open: Array[bool] = []
var peril_max: PackedInt32Array = PackedInt32Array()

# ---- the shell ----
var root: Control
var frame: VBoxContainer
var flash_box: PanelContainer
var flash_at: CenterContainer
var jade_label: Label
var stones_label: Label
var shards_label: Label
var rank_button: Button
var top_bar: HBoxContainer
var brand_label: Label
var help_button: Button
var settings_button: Button
## page id -> its nav button
var nav_buttons: Dictionary = {}
## The rail's parts by page id: the glyph (GlyphIcon), the key's number and the badge's text (its box is the parent).
var nav_icons: Dictionary = {}
var nav_keys: Dictionary = {}
var nav_badges: Dictionary = {}
var flash_label: Label
var notice_label: Label
var notice_text: String = ""
## The tutorial's bar under the top bar (Tutorial's tour): a title and words, Next and Skip, and the ring drawn round
## what it speaks of.
var coach_box: PanelContainer
var coach_title: Label
var coach_text: Label
var coach_button: Button
var coach_off: Button
var coach_ring: CoachRing
var scroll: ScrollContainer
## The page on screen (built again by refresh()).
var body: VBoxContainer

# ---- the dialog (hall.js hallDialog) ----
var dialog: Control
var dialog_kicker: Label
var dialog_title: Label
var dialog_body: Label
var dialog_row: HBoxContainer
var dialog_buttons: Array[Button] = []
var dialog_extra: VBoxContainer
var dialog_scroll: ScrollContainer
## Whether the dialog's height is to be fitted again at the next frame (a page adds to dialog_extra after opening).
var _fit_dialog: bool = false
## The dialog button given the focus last (dialog_focus(), or the pressed button found again after a redraw).
var dialog_focused: Button = null
## The button pressed last (any of the lobby's): a dialog drawn again finds it again by its text and tooltip.
var _pressed: Button = null
## A dialog drawn again while open (hall.js "again"): [text, tooltip, nth] of the button in its extras that was
## pressed, found and focused at the next frame once the page has added the extras; [] for none.
var _again_key: Array = []
## The scroll position a dialog drawn again keeps; -1 for none.
var _again_scroll: int = -1

# ---- what the pages remember between builds (hall.js hallUi) ----
## The item open in the Armory (its id), 0 for none.
var item_id: float = 0.0
var gear_details: VBoxContainer
var gear_bag: ScrollContainer
var gear_buttons: Dictionary = {}
var gear_seen: Button
var bag_slot: String = "all"
var bag_sort: String = "rarity"
## The Meridian Chart's chosen point.
var node_id: String = ""
## The chart's view (LobbyChart): centre x, y in chart pixels and zoom z (0: not set, the whole chart).
var chart_view: Vector3 = Vector3.ZERO
## The chart's layer shown (LobbyChart): "" the base chart (the Meridians page's chart tab), else a branch id: the
## Prestige tab (LobbyPrestige) showing that branch's layer under way.
var chart_layer: String = ""
## The branch the Prestige tab showed last ("" none yet): the tab opens on it again.
var prestige_pick: String = ""
## The chart's window on the page now, or null.
var chart_stage: Control
## The point last clicked on the chart and when (milliseconds): a second click on it soon after buys it.
var chart_tap_id: String = ""
var chart_tap_ms: int = -1
var lib_tab: String = "weapon"
## The Library card open to its levels (an art id), "" for none.
var lib_open: String = ""
## Arts shown New on the Wanderers page this session (hall.js hallArsNow).
var ars_now: PackedStringArray = PackedStringArray()
## The Save page's fields.
var export_path: String = ""
var import_path: String = ""
var code_in: String = ""
var code_out: String = ""

var _flash_t: float = 0.0
## Nodes taken off the screen; freed at the next frame (a button may still be inside its own signal) or with the lobby.
var _trash: Array[Node] = []
## The sect hall picture behind the Courtyard (LobbyScenery) and the plain backdrop behind every other page.
var scenery: LobbyScenery
var backdrop: TextureRect
## The chosen hero's turning figure (HeroShowcase): drawn under the menu on the Courtyard (beside it, on the ledge)
## and over it on the Wanderers page (in its box); its drag is taken in over, laid on the page's area.
var showcase: HeroShowcase
var models: HeroModels
## Set by the game while its warm-up runs: the hidden lobby's models may be read then (no fight is running).
var loads_while_hidden: bool = false
var under: Control
var over: Control
## Where the figure stands: the Courtyard's figure column, or the Wanderers page's box (null on other pages).
var court_slot: Control = null
var hero_slot: Control = null
## The Courtyard's Begin and its line, under the page beside the figure, so that it is in sight however far the
## page is scrolled: court_gap stands for the figure's column (the keys' two hint lines, under the figure's feet),
## court_go holds the button, court_end the scroll bar.
var compact: bool = false
var court_heading: Label
var court_note: Label
var court_panels: Array[VBoxContainer] = []
var court_pictures: Array[HeroPortrait] = []
var court_bar: HBoxContainer
var court_gap: VBoxContainer
var court_go: VBoxContainer
var court_end: Control


func _init() -> void:
	name = "Menu"
	layer = 2
	GameTheme.install()
	root = Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(root)
	scenery = LobbyScenery.new()
	scenery.visible = false
	root.add_child(scenery)
	var back: TextureRect = TextureRect.new()
	back.texture = GameTheme.backdrop_texture()
	back.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	back.stretch_mode = TextureRect.STRETCH_SCALE
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(back)
	backdrop = back
	under = Control.new()
	under.name = "Under"
	under.mouse_filter = Control.MOUSE_FILTER_IGNORE
	under.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(under)
	# The models' loader stays on the lobby: the figure moves between the pages, and a download moved with it out of
	# the tree would be cut off.
	models = HeroModels.new()
	root.add_child(models)
	showcase = HeroShowcase.new(models)
	under.add_child(showcase)
	frame = VBoxContainer.new()
	frame.set_anchors_preset(Control.PRESET_FULL_RECT)
	frame.offset_left = FRAME_PAD
	frame.offset_right = -FRAME_PAD
	frame.offset_top = 10.0
	frame.offset_bottom = -8.0
	frame.add_theme_constant_override("separation", 6)
	root.add_child(frame)
	_build_top()
	notice_label = label(frame, "", 16, BAD)
	notice_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	notice_label.visible = false
	_build_coach()
	var mid: HBoxContainer = row(frame, 12)
	mid.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_build_rail(mid)
	scroll = ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.follow_focus = true
	var page_col: VBoxContainer = VBoxContainer.new()
	page_col.size_flags_vertical = Control.SIZE_EXPAND_FILL
	page_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	page_col.add_theme_constant_override("separation", 8)
	mid.add_child(page_col)
	page_col.add_child(scroll)
	court_bar = row(page_col, 14)
	court_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	court_bar.visible = false
	court_gap = VBoxContainer.new()
	court_gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	court_gap.alignment = BoxContainer.ALIGNMENT_END
	court_gap.add_theme_constant_override("separation", 2)
	court_bar.add_child(court_gap)
	court_go = VBoxContainer.new()
	court_go.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	court_go.add_theme_constant_override("separation", 4)
	court_bar.add_child(court_go)
	court_end = Control.new()
	court_end.mouse_filter = Control.MOUSE_FILTER_IGNORE
	court_bar.add_child(court_end)
	over = Control.new()
	over.name = "Over"
	over.mouse_filter = Control.MOUSE_FILTER_IGNORE
	over.clip_contents = true
	root.add_child(over)
	over.add_child(showcase.grip)
	showcase.grip.scroll = scroll
	coach_ring = CoachRing.new()
	root.add_child(coach_ring)
	_build_flash()
	_build_dialog()
	set_account({})
	root.resized.connect(_fit_frame)


## In the tree the bar's boxes take their theme variations (pill, chip): fit the title to those widths.
func _ready() -> void:
	_fit_frame()


func _fit_frame() -> void:
	var inset: float = maxf(FRAME_PAD, floorf((root.size.x - FRAME_MAX_W) * 0.5))
	frame.offset_left = inset
	frame.offset_right = -inset
	var short: bool = root.size.y > 0.0 and root.size.y < 700.0
	if short != compact:
		compact = short
		var side: float = 16.0 if compact else RAIL_ICON
		for id: String in PAGES:
			_resize_art(nav_buttons[id] as Button, nav_icons[id] as Control, Vector2(side, side))
		_fit_choices()
	_fit_top()
	if dialog.visible:
		_fit_dialog = true


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		_free_trash()


## The blank icon reserves space for the artwork drawn over it by with_art.
func _resize_art(b: Button, art: Control, dims: Vector2) -> void:
	if art.custom_minimum_size == dims:
		return
	art.custom_minimum_size = dims
	art.offset_left = -dims.x * 0.5
	art.offset_right = dims.x * 0.5
	art.offset_bottom = art.offset_top + dims.y
	b.icon = blank(int(dims.x), int(dims.y))


## Keep the action and its note in the same place for both recruited and locked heroes.
## Short screens trade some portrait height and the kicker for that room.
func _fit_choices() -> void:
	if court_slot == null:
		return
	court_heading.visible = not compact
	for box: VBoxContainer in court_panels:
		box.add_theme_constant_override("separation", 3 if compact else 6)
		var pc: PanelContainer = box.get_parent() as PanelContainer
		pc.add_theme_stylebox_override("panel", GameTheme.box("court_short" if compact else "sheet"))
	for i: int in court_pictures.size():
		_resize_art(hero_buttons[i], court_pictures[i], Vector2(PICK_W, 54.0 if compact else PICK_H))


## Frees what the builds took off the screen. Only between frames (or when the lobby goes): a button whose press
## built the page again is still inside its own signal until then.
func _free_trash() -> void:
	for n: Node in _trash:
		if is_instance_valid(n):
			n.free()
	_trash.clear()


func _process(delta: float) -> void:
	_free_trash()
	# Hidden (a fight runs): no model is read or made on the main thread.
	models.paused = not visible and not loads_while_hidden
	place_showcase()
	LobbyOnline.poll(self)
	if _fit_dialog:
		_fit_dialog = false
		fit_dialog()
		_dialog_again()
	if _flash_t > 0.0:
		_flash_t -= delta
		if _flash_t <= 0.0:
			flash_label.text = ""
			flash_box.visible = false


func _build_top() -> void:
	var bar: PanelContainer = PanelContainer.new()
	bar.add_theme_stylebox_override("panel", GameTheme.box("hall_bar"))
	frame.add_child(bar)
	var top: HBoxContainer = row(bar, 8)
	top_bar = top
	var crest: TextureRect = TextureRect.new()
	crest.texture = preload("res://art/lobby/icon.png")
	crest.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	crest.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	crest.custom_minimum_size = Vector2(40.0, 40.0)
	top.add_child(crest)
	var brand: Label = label(top, "Sworn to the End 生死与共 · Sect Hall", 22)
	brand.theme_type_variation = "TitleLabel"
	# The title gives way (ends in "…") when a long rank and a large purse need the room (_fit_top).
	brand.clip_text = true
	brand.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	brand_label = brand
	brand.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	jade_label = label(pill(top), "", 16, GameTheme.color("jade"))
	stones_label = label(pill(top), "", 16, GameTheme.color("stone"))
	shards_label = label(pill(top), "", 16)
	rank_button = button(top, "", func() -> void: open_page("ranks"), false)
	rank_button.theme_type_variation = "ChipButton"
	var q: Button = button(top, "?", help, false)
	q.theme_type_variation = "ChipButton"
	q.custom_minimum_size = Vector2(34.0, 0.0)
	q.tooltip_text = "How to play"
	help_button = q
	var gear: Button = button(top, "Settings", settings_dialog, false)
	gear.theme_type_variation = "ChipButton"
	gear.tooltip_text = "Sound and gameplay settings"
	settings_button = gear


## hall-flash floats above the page so messages have room even with a full purse and a long rank.
func _build_flash() -> void:
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_TOP_WIDE)
	center.offset_top = FLASH_TOP
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(center)
	flash_at = center
	flash_box = PanelContainer.new()
	flash_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	flash_box.add_theme_stylebox_override("panel", GameTheme.box("hall_flash"))
	flash_box.visible = false
	center.add_child(flash_box)
	flash_label = label(flash_box, "", 16, GameTheme.color("gold2"))
	flash_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	flash_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER


## The side rail (hall.js hallNav, style.css #hallNav): a button per page, top to bottom, with the page's glyph in a
## ring (data/view/icons.json "pages"), its name under it, its badge in the corner and, while keys are shown, its key.
## The page open now has the gold bar and the glowing glyph.
func _build_rail(parent: Control) -> void:
	var backing: PanelContainer = PanelContainer.new()
	backing.add_theme_stylebox_override("panel", GameTheme.box("hall_rail"))
	parent.add_child(backing)
	# On a short screen or with a save notice, the last page must still be reachable.
	var strip: ScrollContainer = ScrollContainer.new()
	strip.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	strip.custom_minimum_size.x = RAIL_W + 12.0
	backing.add_child(strip)
	var rail: VBoxContainer = VBoxContainer.new()
	rail.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	rail.size_flags_vertical = Control.SIZE_EXPAND_FILL
	rail.alignment = BoxContainer.ALIGNMENT_CENTER
	rail.add_theme_constant_override("separation", 0)
	rail.custom_minimum_size = Vector2(RAIL_W, 0.0)
	strip.add_child(rail)
	var glyphs: Dictionary = GlyphIcon.icons().get("pages", {})
	for k: int in PAGES.size():
		var id: String = PAGES[k]
		var b: Button = button(rail, PAGE_NAMES[k].to_upper(), func() -> void: open_page(id), false)
		b.toggle_mode = true
		b.theme_type_variation = "NavButton"
		b.add_theme_font_size_override("font_size", 10)
		b.custom_minimum_size = Vector2(RAIL_W, 0.0)
		b.tooltip_text = PAGE_NAMES[k]
		nav_buttons[id] = b
		nav_icons[id] = with_art(b, GlyphIcon.make({"glyph": str(glyphs.get(id, ""))}, RAIL_ICON), true)
		var kl: Label = label(b, str((k + 1) % 10), 10, DIM)
		kl.position = Vector2(5.0, 2.0)
		kl.mouse_filter = Control.MOUSE_FILTER_IGNORE
		nav_keys[id] = kl
		var badge: PanelContainer = PanelContainer.new()
		badge.mouse_filter = Control.MOUSE_FILTER_IGNORE
		badge.set_anchors_preset(Control.PRESET_TOP_RIGHT)
		badge.grow_horizontal = Control.GROW_DIRECTION_BEGIN
		badge.offset_top = 3.0
		badge.offset_right = -6.0
		badge.visible = false
		b.add_child(badge)
		var bl: Label = label(badge, "", 11, Color.WHITE)
		bl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		bl.add_theme_constant_override("line_spacing", 0)
		nav_badges[id] = bl


## A pulsing gold ring round target (the tutorial's), drawn over the pages; it takes no clicks.
class CoachRing:
	extends Control
	var target: Control = null

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_preset(Control.PRESET_FULL_RECT)

	func _process(_delta: float) -> void:
		if visible:
			queue_redraw()

	## Where the ring goes: round the target, or nowhere when it is gone or scrolled out of its list.
	func place() -> Rect2:
		if target == null or not is_instance_valid(target) or not target.is_visible_in_tree():
			return Rect2()
		var r: Rect2 = target.get_global_rect()
		var n: Node = target.get_parent()
		while n != null and n != get_parent():
			if n is ScrollContainer or (n is Control and (n as Control).clip_contents):
				if not (n as Control).get_global_rect().grow(4.0).has_point(r.get_center()):
					return Rect2()
			n = n.get_parent()
		return r

	func _draw() -> void:
		var r: Rect2 = place()
		if not r.has_area():
			return
		var beat: float = 0.5 + 0.5 * sin(float(Time.get_ticks_msec()) * 0.005)
		var box: StyleBoxFlat = StyleBoxFlat.new()
		box.draw_center = false
		box.border_color = Color(Lobby.GOLD, 1.0 - 0.4 * beat)
		box.set_border_width_all(3)
		box.set_corner_radius_all(8)
		draw_style_box(box, Rect2(r.position - global_position, r.size).grow(4.0 + 4.0 * beat))


func _build_coach() -> void:
	coach_box = PanelContainer.new()
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = Color(GameTheme.color("ink"), 0.94)
	sb.border_color = GOLD
	sb.set_border_width_all(1)
	sb.border_width_left = 3
	sb.set_corner_radius_all(4)
	sb.set_content_margin_all(8.0)
	sb.content_margin_left = 14.0
	coach_box.add_theme_stylebox_override("panel", sb)
	coach_box.visible = false
	frame.add_child(coach_box)
	var line: HBoxContainer = row(coach_box, 12)
	var words: VBoxContainer = VBoxContainer.new()
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	words.add_theme_constant_override("separation", 0)
	line.add_child(words)
	coach_title = label(words, "", 17, GOLD)
	coach_text = para(words, "", 15)
	coach_button = role(button(line, Tutorial.word("next"), func() -> void: coach_next.emit(), false), "primary")
	coach_button.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	coach_off = role(button(line, Tutorial.word("skip"), func() -> void: coach_skipped.emit(), false), "ghost")
	coach_off.size_flags_vertical = Control.SIZE_SHRINK_CENTER


## The tutorial's bar: title and text ("": it goes), the word on its button, and what the ring goes round.
func coach(title: String, text: String, go: String, at: Control = null) -> void:
	coach_ring.target = at
	coach_ring.visible = title != ""
	coach_box.visible = title != ""
	if title == "" or (coach_title.text == title and coach_text.text == text and coach_button.text == go):
		return
	coach_title.text = title
	coach_text.text = text
	coach_button.text = go
	coach_off.visible = go == Tutorial.word("next")


func _build_dialog() -> void:
	dialog = Control.new()
	dialog.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.visible = false
	root.add_child(dialog)
	var scrim: ColorRect = ColorRect.new()
	scrim.color = GameTheme.color("backdrop")
	scrim.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.add_child(scrim)
	var center: CenterContainer = CenterContainer.new()
	center.set_anchors_preset(Control.PRESET_FULL_RECT)
	dialog.add_child(center)
	var pc: PanelContainer = PanelContainer.new()
	pc.theme_type_variation = "DialogPanel"
	pc.custom_minimum_size = Vector2(640.0, 0.0)
	center.add_child(pc)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 10)
	pc.add_child(col)
	dialog_kicker = kicker(col, "")
	dialog_kicker.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	dialog_title = label(col, "", 28)
	dialog_title.theme_type_variation = "TitleLabel"
	dialog_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	rule(col, true)
	# The text and what a page adds under it scroll when they are taller than the screen leaves room for.
	dialog_scroll = ScrollContainer.new()
	dialog_scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	dialog_scroll.follow_focus = true
	col.add_child(dialog_scroll)
	var inner: VBoxContainer = VBoxContainer.new()
	inner.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	inner.add_theme_constant_override("separation", 10)
	dialog_scroll.add_child(inner)
	dialog_body = label(inner, "", 16)
	dialog_body.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	dialog_body.custom_minimum_size = Vector2(DIALOG_W, 0.0)
	dialog_extra = VBoxContainer.new()
	inner.add_child(dialog_extra)
	dialog_row = row(col, 10)
	dialog_row.alignment = BoxContainer.ALIGNMENT_CENTER


# ---------------------------------------------------------------- building blocks

## A line of text. Gold text at 17 points or more is a heading (the theme's heading font); TEXT: the theme's colour.
func label(parent: Control, text: String, size: int = 16, color: Color = TEXT) -> Label:
	var l: Label = Label.new()
	l.text = GameFont.shown(text)
	l.add_theme_font_size_override("font_size", size)
	if color.a > 0.0:
		l.add_theme_color_override("font_color", color)
	if color == GOLD and size >= 17:
		l.theme_type_variation = "HeadingLabel"
	parent.add_child(l)
	return l


## A small gold line in capitals over a title (only drawn in capitals: the text keeps its case).
func kicker(parent: Control, text: String) -> Label:
	var l: Label = Label.new()
	l.text = GameFont.shown(text)
	l.theme_type_variation = "KickerLabel"
	l.uppercase = true
	parent.add_child(l)
	return l


## Keep the page heading on one line so the contents have room on shorter screens.
func page_head(parent: Control, kick: String, title: String) -> void:
	var line: HBoxContainer = row(parent, 18)
	var t: Label = label(line, title, 29)
	t.theme_type_variation = "TitleLabel"
	var divider: TextureRect = rule(line, false)
	divider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	divider.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	kicker(line, kick).size_flags_vertical = Control.SIZE_SHRINK_CENTER


## The gold rule: a line fading out at both ends (short: a short one, centred, under a centred title).
func rule(parent: Control, short: bool) -> TextureRect:
	var r: TextureRect = TextureRect.new()
	r.texture = GameTheme.rule_texture()
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_SCALE
	r.custom_minimum_size = Vector2(240.0 if short else 0.0, GameTheme.rule_height())
	r.size_flags_horizontal = Control.SIZE_SHRINK_CENTER if short else Control.SIZE_FILL
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(r)
	return r


## A rounded pill box (the top bar's purse); returns it for its one child.
func pill(parent: Control) -> PanelContainer:
	var pc: PanelContainer = PanelContainer.new()
	pc.theme_type_variation = "PillPanel"
	pc.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	parent.add_child(pc)
	return pc


## A button's text in a colour (a hero's, a rarity's) in every state, in place of the theme's.
func tint(b: Button, color: Color) -> void:
	for item: String in ["font_color", "font_hover_color", "font_pressed_color", "font_hover_pressed_color", "font_focus_color"]:
		b.add_theme_color_override(item, color)
	b.add_theme_color_override("font_disabled_color", Color(color, 0.45))


## A paragraph that wraps.
func para(parent: Control, text: String, size: int = 15, color: Color = TEXT) -> Label:
	var l: Label = label(parent, text, size, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.custom_minimum_size = Vector2(200.0, 0.0)
	return l


func row(parent: Control, gap: int = 6) -> HBoxContainer:
	var r: HBoxContainer = HBoxContainer.new()
	r.add_theme_constant_override("separation", gap)
	parent.add_child(r)
	return r


## A row that wraps onto more lines when it is full.
func flow(parent: Control, gap: int = 6) -> HFlowContainer:
	var r: HFlowContainer = HFlowContainer.new()
	r.add_theme_constant_override("h_separation", gap)
	r.add_theme_constant_override("v_separation", gap)
	parent.add_child(r)
	return r


## A framed box with a heading (empty: none); returns the column inside.
func panel(parent: Control, heading: String = "") -> VBoxContainer:
	var pc: PanelContainer = PanelContainer.new()
	pc.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	parent.add_child(pc)
	var col: VBoxContainer = VBoxContainer.new()
	col.add_theme_constant_override("separation", 6)
	pc.add_child(col)
	if heading != "":
		label(col, heading, 19, GOLD)
		rule(col, false)
	return col


## A button; focus: whether Tab, the arrows and Enter reach it (the Courtyard's and the nav's buttons leave the arrows
## to the lobby's own keys).
func button(parent: Control, text: String, on_press: Callable, focus: bool = true, disabled: bool = false) -> Button:
	var b: Button = Button.new()
	b.text = GameFont.shown(text)
	b.focus_mode = Control.FOCUS_ALL if focus else Control.FOCUS_NONE
	b.add_theme_font_size_override("font_size", 16)
	b.disabled = disabled
	b.button_down.connect(func() -> void:
		var list: ScrollContainer = _containing_list(b)
		if list != null:
			b.set_meta("press_scroll", list.scroll_vertical))
	b.pressed.connect(func() -> void:
		# The list moves with a finger, so a release can still land on the original tile.
		var list: ScrollContainer = _containing_list(b)
		var start: int = b.get_meta("press_scroll", -1)
		if (main != null and main.touch.scrolling) or (list != null and start >= 0 and absi(start - list.scroll_vertical) >= 7):
			if b.toggle_mode:
				b.set_pressed_no_signal(not b.button_pressed)
			return
		_pressed = b
		press(on_press))
	parent.add_child(b)
	return b


func _containing_list(b: Button) -> ScrollContainer:
	var n: Node = b.get_parent()
	while n != null and not n is ScrollContainer:
		n = n.get_parent()
	return n as ScrollContainer


## Gives b the look of the JavaScript game's button class: "primary", "danger", "ghost", or "" for a plain button.
## Returns b.
func role(b: Button, kind: String) -> Button:
	match kind:
		"primary":
			b.theme_type_variation = &"PrimaryButton"
		"danger":
			b.theme_type_variation = &"DangerButton"
		"ghost":
			b.theme_type_variation = &"GhostButton"
		_:
			b.theme_type_variation = &""
	return b


## Puts a drawn picture (a HeroPortrait, a GlyphIcon) on a button, above its text (above) or left of it: the button
## keeps its text, and an empty icon of the picture's size makes the room the picture is drawn in. Returns art.
func with_art(b: Button, art: Control, above: bool) -> Control:
	var s: Vector2 = art.custom_minimum_size
	b.icon = blank(int(s.x), int(s.y))
	b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP if above else VERTICAL_ALIGNMENT_CENTER
	b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER if above else HORIZONTAL_ALIGNMENT_LEFT
	art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb: StyleBox = b.get_theme_stylebox(&"normal")
	if above:
		art.set_anchors_preset(Control.PRESET_CENTER_TOP)
		art.offset_left = -s.x * 0.5
		art.offset_right = s.x * 0.5
		art.offset_top = sb.get_margin(SIDE_TOP) if sb != null else 0.0
		art.offset_bottom = art.offset_top + s.y
	else:
		art.set_anchors_preset(Control.PRESET_CENTER_LEFT)
		art.offset_left = sb.get_margin(SIDE_LEFT) if sb != null else 0.0
		art.offset_right = art.offset_left + s.x
		art.offset_top = -s.y * 0.5
		art.offset_bottom = s.y * 0.5
	b.add_child(art)
	return art


## A row with a glyph icon of def (glyph, colour) at its left; returns the column beside it, for the row's lines.
func glyph_row(parent: Control, def: Dictionary, px: float, look: String = "") -> VBoxContainer:
	var r: HBoxContainer = row(parent, 12)
	var g: GlyphIcon = GlyphIcon.make(def, px, look)
	g.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	r.add_child(g)
	var col: VBoxContainer = VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 4)
	r.add_child(col)
	return col


static var _blanks: Dictionary = {}


## An empty, see-through picture of w x h, made once per size.
static func blank(w: int, h: int) -> Texture2D:
	var k: Vector2i = Vector2i(maxi(1, w), maxi(1, h))
	if not _blanks.has(k):
		_blanks[k] = ImageTexture.create_from_image(Image.create_empty(k.x, k.y, false, Image.FORMAT_RGBA8))
	return _blanks[k]


## A bar of width w filled to frac (0 to 1).
func bar(parent: Control, frac: float, w: float = 240.0, color: Color = GOLD) -> void:
	var back: Panel = Panel.new()
	back.add_theme_stylebox_override("panel", GameTheme.box("bar_back"))
	back.custom_minimum_size = Vector2(w, 10.0)
	back.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	parent.add_child(back)
	var fill: ColorRect = ColorRect.new()
	fill.color = color
	fill.position = Vector2(1.0, 1.0)
	fill.size = Vector2(maxf(0.0, (w - 2.0) * clampf(frac, 0.0, 1.0)), 8.0)
	back.add_child(fill)


func flash(text: String) -> void:
	flash_label.text = text
	# Under the tutorial's bar while it is open: a message must not cover the instruction.
	flash_at.offset_top = frame.position.y + coach_box.position.y + coach_box.size.y + 6.0 if coach_box.visible else FLASH_TOP
	flash_box.visible = text != ""
	_flash_t = FLASH_S


# ---------------------------------------------------------------- the dialog

## hall.js hallDialog: actions is a list of [label, Callable or null, style, disabled?], style being "primary",
## "danger", "ghost" or "" as the JavaScript game's button classes (the older [label, Callable or null, disabled?]
## is still read). Each button closes the dialog and then runs its action. As in hall.js, the first enabled ghost
## button gets the focus, else the first enabled one, so Enter never confirms something destructive. Called again
## while open (a page drawing its own dialog again after a press inside it, as the Vows' - and +), the dialog keeps
## its height, its scroll and the focus on the pressed button.
func open_dialog(kicker: String, title: String, text: String, actions: Array) -> void:
	var again: bool = dialog.visible
	if not again:
		say("open")
	var old_h: float = dialog_scroll.custom_minimum_size.y
	_again_key = _button_key(_pressed) if again else []
	_again_scroll = dialog_scroll.scroll_vertical if again else -1
	for b: Button in dialog_buttons:
		dialog_row.remove_child(b)
		_trash.append(b)
	dialog_buttons.clear()
	for n: Node in dialog_extra.get_children():
		dialog_extra.remove_child(n)
		_trash.append(n)
	dialog_kicker.text = kicker
	dialog_title.text = title
	dialog_body.text = GameFont.shown(text)
	for a: Variant in actions:
		var spec: Array = a
		var fn: Variant = spec[1] if spec.size() > 1 else null
		var kind: String = ""
		var off: bool = false
		if spec.size() > 2 and spec[2] is String:
			kind = spec[2]
			off = spec.size() > 3 and spec[3] == true
		else:
			off = spec.size() > 2 and spec[2] == true
		var b: Button = button(dialog_row, str(spec[0]), func() -> void: _dialog_press(fn), true, off)
		role(b, kind)
		dialog_buttons.append(b)
	dialog.visible = true
	fit_dialog()
	_fit_dialog = true
	if again:
		# The page adds its extras after this: keep the old height until the next frame fits it, so the dialog does
		# not shrink for one frame and grow back.
		dialog_scroll.custom_minimum_size.y = maxf(dialog_scroll.custom_minimum_size.y, old_h)
		dialog_scroll.scroll_vertical = _again_scroll
	else:
		dialog_scroll.scroll_vertical = 0
	if _again_key.is_empty():
		_focus_dialog(dialog_focus())


## The next frame of a dialog drawn again: the scroll it had, and the focus on the pressed button found again (or,
## when it is gone or turned off, where a new dialog puts it).
func _dialog_again() -> void:
	if _again_scroll >= 0:
		dialog_scroll.scroll_vertical = _again_scroll
		_again_scroll = -1
	if _again_key.is_empty():
		return
	var key: Array = _again_key
	_again_key = []
	var found: Button = null
	var nth: int = 0
	for n: Node in dialog_extra.find_children("*", "Button", true, false):
		var b: Button = n
		if b.text == key[0] and b.tooltip_text == key[1]:
			if nth == key[2]:
				found = b
				break
			nth += 1
	_focus_dialog(found if found != null and not found.disabled else dialog_focus())


## [text, tooltip, nth] of a button in the dialog's extras (nth among those with the same text and tooltip), or [].
func _button_key(b: Button) -> Array:
	if b == null or not is_instance_valid(b) or not dialog_extra.is_ancestor_of(b):
		return []
	var nth: int = 0
	for n: Node in dialog_extra.find_children("*", "Button", true, false):
		if n == b:
			return [b.text, b.tooltip_text, nth]
		var o: Button = n
		if o.text == b.text and o.tooltip_text == b.tooltip_text:
			nth += 1
	return []


func _focus_dialog(b: Button) -> void:
	dialog_focused = b
	if b != null and b.is_inside_tree():
		b.grab_focus()


## The dialog button that takes the focus: the first enabled ghost button, else the first enabled one, or null.
func dialog_focus() -> Button:
	for b: Button in dialog_buttons:
		if not b.disabled and b.theme_type_variation == &"GhostButton":
			return b
	for b: Button in dialog_buttons:
		if not b.disabled:
			return b
	return null


## Sizes the dialog's scrolling part to its text and extras, at most DIALOG_TEXT_MAX_H.
func fit_dialog() -> void:
	var h: float = 0.0
	if dialog_body.text != "":
		var f: Font = dialog_body.get_theme_font("font")
		var fs: int = dialog_body.get_theme_font_size("font_size")
		var sz: Vector2 = f.get_multiline_string_size(dialog_body.text, HORIZONTAL_ALIGNMENT_LEFT, DIALOG_W, fs)
		var lines: float = ceilf(sz.y / maxf(1.0, f.get_height(fs)))
		h += sz.y + lines * float(dialog_body.get_theme_constant("line_spacing")) + 4.0
	# An empty extras box would still take the box's separation and make one line of text scroll.
	dialog_extra.visible = dialog_extra.get_child_count() > 0
	if dialog_extra.visible:
		h += 10.0 + dialog_extra.get_combined_minimum_size().y
	# Once laid out, the scrolled box knows its own height; the estimate above covers the frame before that.
	h = maxf(h, (dialog_body.get_parent() as Control).get_combined_minimum_size().y)
	var limit: float = maxf(120.0, root.size.y - 270.0) if root.size.y > 0.0 else DIALOG_TEXT_MAX_H
	dialog_scroll.custom_minimum_size = Vector2(DIALOG_W + 12.0, minf(h, limit))


func _dialog_press(fn: Variant) -> void:
	close_dialog()
	if fn is Callable:
		(fn as Callable).call()


## hall.js hallPress: runs a pressed button's action and then gives the one sound for the press.
func press(fn: Callable) -> void:
	var outer: bool = not _ui_pressing
	if outer:
		_ui_pressing = true
		_ui_kind = "click"
	fn.call()
	if not outer:
		return
	_ui_pressing = false
	var kind: String = _ui_kind
	_ui_kind = ""
	if kind != "":
		ui.emit(kind)


## hall.js hallSay: the sound for what just happened. Inside a press the first kind named replaces the click;
## elsewhere it is given at once.
func say(kind: String) -> void:
	if not _ui_pressing:
		if kind != "":
			ui.emit(kind)
	elif _ui_kind == "click":
		_ui_kind = kind


func close_dialog() -> void:
	dialog.visible = false


func dialog_open() -> bool:
	return dialog.visible


## The dialog's button whose text begins with prefix (tests press it), or null.
func dialog_button(prefix: String) -> Button:
	for b: Button in dialog_buttons:
		if b.text.begins_with(prefix):
			return b
	return null


# ---------------------------------------------------------------- the account

## Reads what the account opens and builds the page again. An empty account opens everything.
func set_account(acc: Dictionary) -> void:
	account = acc
	hero_open.clear()
	stage_open.clear()
	peril_max.clear()
	var n_heroes: int = TestAccount.heroes().size()
	var perils: Array = acc.get("peril", [])
	for i: int in n_heroes:
		hero_open.append(acc.is_empty() or AccountProgress.is_unlocked(acc, i))
	# The endless stages: the six, or every stage up to the one after the last cleared (AccountProgress.stage_count).
	var n_stages: int = TestAccount.stages().size() if acc.is_empty() else AccountProgress.stage_count(acc)
	for i: int in n_stages:
		stage_open.append(acc.is_empty() or AccountProgress.stage_unlocked(acc, i))
		var top: int = MAX_PERIL if acc.is_empty() else clampi(int(AccountNum.f(AccountNum.item(perils, i))), 0, MAX_PERIL)
		peril_max.append(top)
	hero = clampi(hero, 0, n_heroes - 1)
	if stage >= stage_open.size() or not stage_open[stage]:
		stage = 0
	peril = mini(peril, peril_max[stage])
	if item_id != 0.0 and AccountGear.item_by_id(account, item_id).is_empty():
		item_id = 0.0
	refresh()


## Once, when the account came from the browser game (portNotice, written by SaveClean.old_chart for any save of
## the JavaScript game): a welcome saying the game was rebuilt and the progress came along. Marked told through
## port_notice_ack. Its one button leads to the notices of what changed (refund_notice, then the gear's and the
## heroes'), which follow as before; with nothing to welcome they show at once. The words are data/view/notices.json
## "port_change".
func welcome_notice() -> void:
	if not AccountNum.truthy(account.get("portNotice", null)):
		refund_notice()
		return
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.port_notice_ack(a, c))
	if not r.ok:
		refund_notice()
		return
	var w: Dictionary = notices()["port_change"]
	open_dialog(str(w["eyebrow"]), str(w["title"]), "\n\n".join(PackedStringArray([str(w["intro"]), str(w["carried"]), str(w["next"])])),
			[[str(w["close"]), func() -> void: refund_notice(), "primary"]])


## hall.js hallRefundNotice, grown into "The Meridian Chart has changed": once, when the lobby opens with Jade
## refunded (the old cultivation paths of a version 0 save, the old Meridian Chart: SaveClean.old_chart keeps its
## part in chartRefund) or with the Renown ranks' stat bonuses moved into the chart (rankNotice, written by save step
## 1->2 for a rank that had them). It is marked told through refund_ack (saved, as the JavaScript game saves) and
## shown: what was refunded, the bonuses this rank gave, what the old table had opened that stays (legacyRank), a
## button to the chart and Close. The words are data/view/notices.json "chart_change". The gear notice (gear_notice)
## follows when the chart's is closed, or shows alone.
func refund_notice() -> void:
	if not (AccountNum.f(account.get("refund", null)) > 0.0) and not AccountNum.truthy(account.get("rankNotice", null)):
		gear_notice()
		return
	var before: Dictionary = account
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.refund_ack(a, c))
	if not r.ok:
		gear_notice()
		return
	var parts: Array = chart_notice_text(before, AccountNum.f(r.value))
	var w: Dictionary = notices()["chart_change"]
	open_dialog(str(w["eyebrow"]), str(parts[0]), str(parts[1]),
			[[str(w["open"]), func() -> void: open_page("tree"), "primary"], [str(w["close"]), func() -> void: gear_notice(), "ghost"]])


## Once, when the account's gear upgrades were moved to the slots (slotNotice, written by SaveClean.old_gear): what
## changed, each slot's level and what was paid back, a button to the Armory and Close. Marked told through
## slot_notice_ack. The words are data/view/notices.json "gear_change".
func gear_notice() -> void:
	if not AccountNum.truthy(account.get("slotNotice", null)):
		hero_notice()
		return
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.slot_notice_ack(a, c))
	if not r.ok:
		hero_notice()
		return
	var parts: Array = gear_notice_text(account, r.value as Dictionary)
	var w: Dictionary = notices()["gear_change"]
	open_dialog(str(w["eyebrow"]), str(parts[0]), str(parts[1]),
			[[str(w["open"]), func() -> void: open_page("armory"), "primary"], [str(w["close"]), func() -> void: hero_notice(), "ghost"]])


## Once, when the heroes were reset to level 1 and their starting stars (heroNotice, written by save step 5->6):
## the new way heroes grow, what was paid back (heroRefund) and the starting weapon. Marked told through
## hero_notice_ack. The words are data/view/notices.json "hero_change".
func hero_notice() -> void:
	if not AccountNum.truthy(account.get("heroNotice", null)):
		shard_notice()
		return
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.hero_notice_ack(a, c))
	if not r.ok:
		shard_notice()
		return
	var parts: Array = hero_notice_text(r.value as Dictionary)
	var w: Dictionary = notices()["hero_change"]
	var to_heroes: Callable = func() -> void:
		open_page("heroes")
		shard_notice()
	open_dialog(str(w["eyebrow"]), str(parts[0]), str(parts[1]),
			[[str(w["open"]), to_heroes, "primary"], [str(w["close"]), func() -> void: shard_notice(), "ghost"]])


## Once, when the shards the heroes held were converted (shardNotice, written by save step 6->7): how many there
## were, how many the heroes kept and the pills they became. Marked told through shard_notice_ack. The words are
## data/view/notices.json "shard_change".
func shard_notice() -> void:
	if not AccountNum.truthy(account.get("shardNotice", null)):
		return
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.shard_notice_ack(a, c))
	if not r.ok:
		return
	var parts: Array = shard_notice_text(r.value as Dictionary)
	var w: Dictionary = notices()["shard_change"]
	open_dialog(str(w["eyebrow"]), str(parts[0]), str(parts[1]), [[str(w["close"]), null, "ghost"]])


## The shard notice's title and text for paid (shardRefund: {from, shards, pills}).
static func shard_notice_text(paid: Dictionary) -> Array:
	var w: Dictionary = notices()["shard_change"]
	var out: PackedStringArray = PackedStringArray([str(w["intro"]),
		str(w["converted"]) % [LobbyText.num(AccountNum.or0(paid.get("from", null))), LobbyText.num(AccountNum.or0(paid.get("shards", null))),
			LobbyText.num(AccountNum.or0(paid.get("pills", null)))], str(w["why"])])
	return [str(w["title"]), "\n\n".join(out)]


## The hero notice's title and text for paid (heroRefund: {jade, pills, shards}).
static func hero_notice_text(paid: Dictionary) -> Array:
	var w: Dictionary = notices()["hero_change"]
	var jade: float = AccountNum.or0(paid.get("jade", null))
	var pills: float = AccountNum.or0(paid.get("pills", null))
	var shards: float = AccountNum.or0(paid.get("shards", null))
	var out: PackedStringArray = PackedStringArray([str(w["intro"]), str(w["reset"])])
	if jade > 0.0 or pills > 0.0 or shards > 0.0:
		out.append(str(w["refund"]) % [LobbyText.num(jade), LobbyText.num(pills), LobbyText.num(shards)])
	else:
		out.append(str(w["none"]))
	out.append(str(w["start"]))
	return [str(w["title"]), "\n\n".join(out)]


## The gear notice's title and text for account acc (its slot levels) and paid ({stones, jade}, what was refunded).
static func gear_notice_text(acc: Dictionary, paid: Dictionary) -> Array:
	var w: Dictionary = notices()["gear_change"]
	var out: PackedStringArray = PackedStringArray([str(w["intro"])])
	var lines: PackedStringArray = PackedStringArray([str(w["levels"])])
	for sv: Variant in AccountContent.shared().slots:
		var s: Dictionary = sv
		lines.append(str(w["slot"]) % [str(s["name"]), LobbyText.num(AccountGear.slot_level(acc, str(s["id"])))])
	out.append("\n".join(lines))
	var stones: float = AccountNum.or0(paid.get("stones", null))
	var jade: float = AccountNum.or0(paid.get("jade", null))
	out.append(str(w["refund"]) % [LobbyText.num(stones), LobbyText.num(jade)] if stones > 0.0 or jade > 0.0 else str(w["none"]))
	out.append(str(w["rules"]))
	return [str(w["title"]), "\n\n".join(out)]


static var _notices: Dictionary = {}


## data/view/notices.json.
static func notices() -> Dictionary:
	if _notices.is_empty():
		var file: Dictionary = {}
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string("res://data/view/notices.json"))
		if p != null and p.ok and p.value is Dictionary:
			file = p.value
		else:
			push_error("Lobby: data/view/notices.json could not be read")
		_notices = notice_texts(file)
	return _notices


## The notices' texts from file (notices.json as read, or {}): every text the notice reads is there, and one the
## file lacks, or whose %s count is wrong, falls back to NOTICE_FALLBACK's plain one.
static func notice_texts(file: Dictionary) -> Dictionary:
	var out: Dictionary = {}
	var fallback: Dictionary = {"chart_change": NOTICE_FALLBACK, "gear_change": GEAR_FALLBACK, "hero_change": HERO_FALLBACK,
		"port_change": PORT_FALLBACK, "shard_change": SHARD_FALLBACK}
	for id: String in fallback:
		var texts: Dictionary = (fallback[id] as Dictionary).duplicate()
		var got: Variant = file.get(id, null)
		if got is Dictionary:
			for k: Variant in texts:
				var t: Variant = (got as Dictionary).get(k, null)
				if t is String and (t as String).count("%s") == (texts[k] as String).count("%s"):
					texts[k] = t
		out[id] = texts
	return out


## The notice's texts when data/view/notices.json cannot give them (see notices()).
const NOTICE_FALLBACK: Dictionary = {"eyebrow": "The Meridian Chart", "title": "The Meridian Chart has changed",
	"intro": "The Meridian Chart has been rebuilt.", "chart": "The Jade you spent on your old chart was returned: %s.",
	"paths": "The Jade you spent on the cultivation paths was returned: %s.",
	"ranks": "Renown ranks now open features, and their stat bonuses are chart points. Your rank gave you:",
	"keeps": "You keep:", "keep_maps": "The Ascent on every trial", "keep_vows": "The vows %s",
	"keep_cap": "A vow limit of %s points", "item": "- %s", "total": "%s Jade refunded",
	"open": "Open the Meridian Chart", "close": "Close"}


## The gear notice's texts when data/view/notices.json cannot give them.
const GEAR_FALLBACK: Dictionary = {"eyebrow": "The Armory", "title": "Gear has new rules",
	"intro": "Enhancing now upgrades an equipment slot, not an item.", "levels": "Your slots:", "slot": "- %s +%s",
	"refund": "Paid back: %s Spirit Stones and %s Jade.", "none": "Nothing needed paying back.",
	"rules": "Upgrades raise the main stat only; items now come from merit at the end of a run.",
	"open": "Open the Armory", "close": "Close"}
const PORT_FALLBACK: Dictionary = {"eyebrow": "Welcome back", "title": "The game has been rebuilt",
	"intro": "Sworn to the End has been rebuilt on a new engine.", "carried": "Your progress came with you.",
	"next": "The notices after this one say what changed for your account.", "close": "Close"}
const HERO_FALLBACK: Dictionary = {"eyebrow": "The heroes", "title": "Heroes grow in a new way",
	"intro": "Hero levels are now bought with Jade and Bone-Tempering Pills.", "reset": "Every hero is back at level 1 and one star.",
	"refund": "Paid back: %s Jade, %s pills and %s star shards.", "none": "Nothing needed paying back.",
	"start": "Each hero now picks a starting weapon before a stage.", "open": "Open the heroes", "close": "Close"}
const SHARD_FALLBACK: Dictionary = {"eyebrow": "The heroes", "title": "Star shards were converted",
	"intro": "Star shards are rarer now.", "converted": "Your heroes held %s shards: they keep %s, and %s became pills.",
	"why": "The rest is gone.", "close": "Close"}


## The notice's title and text for account acc as it was before the notice (refund, chartRefund, rankNotice,
## legacyRank), with total Jade refunded, of which chartRefund (at most total) came from the old chart.
static func chart_notice_text(acc: Dictionary, total: float) -> Array:
	var w: Dictionary = notices()["chart_change"]
	var chart: float = clampf(AccountNum.or0(acc.get("chartRefund", null)), 0.0, total)
	var paths: float = total - chart
	var out: PackedStringArray = PackedStringArray([str(w["intro"])])
	if chart > 0.0:
		out[0] += " " + str(w["chart"]) % LobbyText.num(chart)
	if paths > 0.0:
		out[0] += " " + str(w["paths"]) % LobbyText.num(paths)
	if AccountNum.truthy(acc.get("rankNotice", null)):
		var had: PackedStringArray = PackedStringArray([str(w["ranks"])])
		for b: Variant in AccountContent.shared().ranks.get("old_bonus", []):
			if AccountContent.num(b as Dictionary, "k") <= Ranks.legacy_rank(acc):
				had.append(str(w["item"]) % str((b as Dictionary)["text"]))
		out.append("\n".join(had))
	var keeps: Dictionary = Ranks.legacy_keeps(acc)
	var kept: PackedStringArray = PackedStringArray()
	if keeps["maps"]:
		kept.append(str(w["item"]) % str(w["keep_maps"]))
	var vows: PackedStringArray = keeps["vows"]
	if not vows.is_empty():
		var names: PackedStringArray = PackedStringArray()
		for id: String in vows:
			names.append(str((AccountContent.shared().vow_by_id[id] as Dictionary)["name"]))
		kept.append(str(w["item"]) % (str(w["keep_vows"]) % ", ".join(names)))
	if AccountNum.f(keeps["cap"]) > 0.0:
		kept.append(str(w["item"]) % (str(w["keep_cap"]) % LobbyText.num(AccountNum.f(keeps["cap"]))))
	if not kept.is_empty():
		kept.insert(0, str(w["keeps"]))
		out.append("\n".join(kept))
	if total > 0.0:
		out.append(str(w["total"]) % LobbyText.num(total))
	return [str(w["title"]), "\n\n".join(out)]


## hud.js hudHelp: the topics of How to play (glyph, colour, title, text).
const HELP_TOPICS: Array = [
	["行", "#86dfbd", "Move", "WASD or the arrow keys, or drag anywhere on the courtyard. Your weapons strike on their own."],
	["风", "#f4d48f", "Wind Step", "Space or the Wind Step button dashes straight through foes unharmed, then recharges."],
	["气", "#58dfb3", "Qi and arts", "Gather green qi to level up and choose an art. Weapons fight for you, passives strengthen you, and inscriptions add an effect to every weapon."],
	["醒", "#ffd27a", "Awakening", "Raise a weapon to its highest level while holding its catalyst passive and it awakens. Two awakened weapons can merge into a union."],
	["劫", "#df705a", "Trials", "Ambushes, stampedes, shrines and thieves arrive at set moments, and golden elites drop treasure chests. Outlast the waves, then defeat the master."],
	["宝", "#8fc8ff", "Spoils", "Jade, Spirit Stones, shards, manual pages and gear are banked win or lose. Spend them in the Sect Hall on meridians, equipment and your wanderers."]]


## hud.js hudHelp, from the lobby's ? button: what the run asks and how to play it.
## hall.js's Settings dialog (the gear): the settings rows (SettingsRows), kept on this device at once.
func settings_dialog() -> void:
	open_dialog("Sect Hall", "Settings", "Kept on this device. A save file made with Save carries the sound settings too.", [["Done", null, "primary"]])
	if main != null and main.settings != null:
		SettingsRows.build(dialog_extra, main.settings, main.settings_changed, false, main.dodge_allowed())


func help() -> void:
	if dialog_open():
		return
	var parts: PackedStringArray = PackedStringArray()
	for t: Variant in HELP_TOPICS:
		var a: Array = t
		parts.append("%s  %s\n%s" % [a[0], a[2], a[3]])
	open_dialog("SURVIVE %s · DEFEAT THE MASTER" % FightHud.clock_text(FightData.shared().stage_seconds()), "How to play",
			"\n\n".join(parts), [[Tutorial.word("replay"), func() -> void: main.tutor.start(), ""], ["Close", null, "primary"]] \
			if main != null and main.tutor != null else [["Close", null, "primary"]])


## ranks.js at the lobby: the ranks and gifts the Renown earned that were paid when the save was read ("Rewards of
## your Renown"), unless another notice is up (then it waits for the next lobby). True when shown.
func rank_notice(notes: Array) -> bool:
	if dialog_open() or notes.is_empty():
		return false
	var lines: PackedStringArray = PackedStringArray()
	for n: Variant in notes:
		if n is Dictionary:
			lines.append("• " + FightText.rank_note(n as Dictionary))
	open_dialog("Path of cultivation", "Rewards of your Renown", "Your Renown has earned these ranks and gifts:\n" + "\n".join(lines),
			[["View ranks", func() -> void: open_page("ranks"), "primary"], ["Close", null, "ghost"]])
	return true


func set_notice(text: String) -> void:
	notice_text = text
	notice_label.text = text
	notice_label.visible = text != ""


## Runs a named action (f(account, ctx) -> AccountActions.Result) through the game, which keeps the new account and
## writes the save; then the lobby is built again. Without a game nothing changes.
func act(f: Callable) -> AccountActions.Result:
	if main == null:
		var none: AccountActions.Result = AccountActions.Result.new()
		none.account = account
		none.reason = "no game"
		return none
	var r: AccountActions.Result = main.account_action(f)
	set_account(main.account)
	if main.online != null and main.online.is_ready():
		main.online.unready()
	return r


## Whether a save was stored when the game opened (arts.js artArsKeep: what the arsenal keeps for good).
func stored() -> bool:
	return main != null and main.store != null and main.store.stored


func is_hero_open(i: int) -> bool:
	return i >= 0 and i < hero_open.size() and hero_open[i]


func open_page(id: String) -> void:
	if not PAGES.has(id):
		return
	if page != id:
		say("page")
	page = id
	# hall.js hallOpen: a page opens at its top.
	scroll.scroll_vertical = 0
	if id == "bounties" and main != null and not account.is_empty():
		# hall.js hallBounties calls daily(): a new day deals new contracts (written with the next save).
		act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result: return AccountActions.daily_rollover(a, c))
		return
	if id == "heroes":
		_heroes_seen()
		return
	if id == "party" and main != null and main.online != null:
		main.online.wake()
	refresh()


## hall.js hallHeroArts: the chosen hero's New unlocks are shown this session and cleared from the save.
func _heroes_seen() -> void:
	if main == null or account.is_empty():
		refresh()
		return
	var i: int = hero
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.arsenal_seen(a, c, i))
	if r.ok and r.value is PackedStringArray:
		var got: PackedStringArray = r.value
		if not got.is_empty():
			ars_now.append_array(got)
			refresh()


func select_hero(i: int) -> void:
	hero = posmod(i, maxi(1, hero_open.size()))
	if main != null and main.online != null:
		main.online.unready()
	if page == "heroes":
		_heroes_seen()
	else:
		refresh()


# ---------------------------------------------------------------- building the page

## Builds the top bar, the badges and the page again from the account.
func refresh() -> void:
	gear_buttons.clear()
	gear_bag = null
	gear_seen = null
	gear_details = null
	if body != null:
		scroll.remove_child(body)
		_trash.append(body)
	body = VBoxContainer.new()
	if page in ["armory", "library", "heroes"]:
		body.size_flags_vertical = Control.SIZE_EXPAND_FILL
	body.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	body.add_theme_constant_override("separation", 10)
	scroll.add_child(body)
	hero_buttons.clear()
	court_pictures.clear()
	court_panels.clear()
	court_note = null
	stage_buttons.clear()
	court_slot = null
	hero_slot = null
	court_bar.visible = false
	for box: Control in [court_go, court_gap]:
		for c: Node in box.get_children():
			box.remove_child(c)
			_trash.append(c)
	_top_bar()
	match page:
		"court":
			_court()
		"heroes":
			LobbyHeroes.build(self, body)
		"armory":
			LobbyArmory.build(self, body)
		"tree":
			LobbyChart.build(self, body)
		"library":
			LobbyBooks.library(self, body)
		"bounties":
			LobbyBooks.bounties(self, body)
		"records":
			LobbyBooks.records(self, body)
		"ranks":
			LobbyBooks.ranks(self, body)
		"saves":
			LobbySaves.build(self, body)
		"party":
			LobbyOnline.build(self, body)
	if touch_on:
		_keys_shown(body, false)
		_keys_shown(court_go, false)
	_show_scene()


## The Courtyard's landscape and the figure for the page shown (r3lobby.js r3lMount: "court" or "hero"; other pages
## show neither).
func _show_scene() -> void:
	var court: bool = page == "court"
	scenery.visible = court
	backdrop.visible = not court
	var k: String = "court" if court_slot != null else "hero" if hero_slot != null else ""
	if not visible:
		k = ""
	# Under the menu on the Courtyard, over the page on the Wanderers page; a hidden figure stays where it is.
	var to: Control = under if k == "court" else over
	if k != "" and showcase.get_parent() != to:
		showcase.reparent(to, false)
		if to == over:
			over.move_child(showcase, 0)
	showcase.show_hero(hero, k, not is_hero_open(hero))
	place_showcase()


## Lays the figure over its place on the page, each frame (the page scrolls, the window changes size). The
## Courtyard's figure stands on the terrace (lobby_scene.json scenery.ground) in the figure column, drawn past
## it on each side (court_box.reach) and under the menu; the Wanderers page's fills its box and scrolls with it.
func place_showcase() -> void:
	if not visible:
		if showcase.kind != "":
			showcase.show_hero(hero, "", false)
		return
	if showcase.kind == "" and (court_slot != null or hero_slot != null):
		_show_scene()
		return
	var view: Rect2 = scroll.get_global_rect()
	over.position = view.position
	over.size = view.size
	var density: float = root.get_viewport().get_final_transform().get_scale().x if root.is_inside_tree() else 1.0
	if showcase.kind == "court" and court_slot != null and court_slot.is_inside_tree():
		var sd: Dictionary = LobbyScene.part("showcase")
		_fit_court(LobbyScene.num(LobbyScene.part("court_box", sd), "width", 440.0))
		var cfg: Dictionary = LobbyScene.part("court", LobbyScene.part("kinds", sd))
		var col: Rect2 = court_slot.get_global_rect()
		var feet_y: float = root.size.y * LobbyScene.num(LobbyScene.part("scenery"), "ground", 0.81)
		var feet: float = LobbyScene.num(cfg, "feet", 0.114)
		var reach: Vector2 = LobbyScene.vec2(LobbyScene.part("court_box", sd), "reach", Vector2(0.2, 0.16))
		var top: float = view.position.y
		var h: float = maxf(60.0, (feet_y - top) / (1.0 - feet))
		var w: float = minf(col.size.x, h) * (1.0 + 2.0 * reach.x)
		var draw: Rect2 = Rect2(col.position.x + col.size.x / 2.0 - w / 2.0, top, w, h)
		var pw: float = minf(col.size.x * 0.55, 240.0)
		var stand: Rect2 = Rect2(col.position.x + (col.size.x - pw) / 2.0, feet_y - pw * 1.2, pw, pw * 1.2)
		showcase.place(draw, Rect2(), stand, density)
		# The drag is taken only where the figure (or its portrait) is drawn, within its column: a finger elsewhere in
		# the column scrolls the page as anywhere on it.
		var fb: Rect2 = showcase.figure_box()
		var on: Rect2 = Rect2(draw.position + fb.position, fb.size) if fb.has_area() else stand
		var hit: Rect2 = on.intersection(Rect2(col.position.x, view.position.y, col.size.x, view.size.y)).intersection(view)
		showcase.grip.position = hit.position - view.position
		showcase.grip.size = hit.size
	elif showcase.kind == "hero" and hero_slot != null and hero_slot.is_inside_tree():
		var desired: Vector2 = LobbyHeroes.figure_size(root.size)
		if hero_slot.custom_minimum_size != desired:
			hero_slot.custom_minimum_size = desired
		var box: Rect2 = hero_slot.get_global_rect()
		var local: Rect2 = Rect2(box.position - view.position, box.size)
		var hit: Rect2 = box.intersection(view)
		showcase.place(local, Rect2(hit.position - view.position, hit.size), local, density)


## The figure's column can grow past its reference width on a wide screen. The page
## scrolls only up and down, so a column wider than that would widen the whole lobby past the screen's edge.
func _fit_court(most: float) -> void:
	var cols: Control = court_slot.get_parent() as Control
	var menu_col: Control = cols.get_child(cols.get_child_count() - 1) as Control
	var bar: VScrollBar = scroll.get_v_scroll_bar()
	# Keep the trial and its Begin button aligned. On large screens use the extra room for the vista.
	var page_w: float = root.get_global_rect().end.x - frame.offset_left - scroll.get_global_rect().position.x
	var room: float = page_w - (bar.size.x if bar.visible else 0.0) - menu_col.get_combined_minimum_size().x \
			- float(cols.get_theme_constant("separation"))
	var want: float = clampf(floorf(room), 0.0, maxf(most, floorf(page_w * 0.44)))
	if absf(court_slot.custom_minimum_size.x - want) >= 1.0:
		court_slot.custom_minimum_size.x = want
	# Begin under the menu: past the figure's column, short of the scroll bar.
	court_gap.custom_minimum_size.x = court_slot.custom_minimum_size.x
	court_end.custom_minimum_size.x = bar.size.x if bar.visible else 0.0


## Gives the title the width the rest of the top bar leaves in the frame (its whole text when it fits), so a long
## rank and a large purse never push the help button off the screen.
func _fit_top() -> void:
	# Keep help and settings reachable even with a very long rank and a large purse.
	rank_button.tooltip_text = rank_button.text
	var rank_font: Font = rank_button.get_theme_font("font")
	var rank_w: float = rank_font.get_string_size(rank_button.text, HORIZONTAL_ALIGNMENT_LEFT, -1.0,
			rank_button.get_theme_font_size("font_size")).x
	var full_rank: float = ceilf(rank_w) + GameTheme.box("chip").get_minimum_size().x + 4.0
	rank_button.clip_text = true
	rank_button.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	var others: float = 0.0
	var n: int = 0
	for c: Node in top_bar.get_children():
		var ctl: Control = c as Control
		if ctl == null or not ctl.visible:
			continue
		n += 1
		if ctl != brand_label and ctl != rank_button:
			others += min_width(ctl)
	others += float(maxi(0, n - 1) * top_bar.get_theme_constant("separation"))
	var f: Font = brand_label.get_theme_font("font")
	var whole: float = ceilf(f.get_string_size(brand_label.text, HORIZONTAL_ALIGNMENT_LEFT, -1.0,
			brand_label.get_theme_font_size("font_size")).x) + 2.0
	var available: float = minf(FRAME_MAX_W, root.size.x - 2.0 * FRAME_PAD) if root.size.x > 0.0 else TOP_W
	var margins: float = GameTheme.box("hall_bar").get_minimum_size().x
	var room: float = available - margins - others
	rank_button.custom_minimum_size.x = minf(full_rank, maxf(0.0, room - BRAND_MIN_W))
	brand_label.custom_minimum_size.x = clampf(room - rank_button.custom_minimum_size.x, BRAND_MIN_W, whole)


## The least width c needs for its text now. Measured afresh: a Control's own cached least size is only brought up
## to date inside the tree, and the bar is first filled before the lobby is added to it.
static func min_width(c: Control) -> float:
	var w: float = c.get_minimum_size().x
	if c is PanelContainer:
		var inner: float = 0.0
		for k: Node in c.get_children():
			if k is Control and (k as Control).visible:
				inner = maxf(inner, min_width(k as Control))
		w = c.get_theme_stylebox("panel").get_minimum_size().x + inner
	return maxf(w, c.custom_minimum_size.x)


func _top_bar() -> void:
	var empty: bool = account.is_empty()
	jade_label.text = "◆ %s Jade" % LobbyText.num(AccountNum.f(account.get("jade", 0.0)))
	stones_label.text = "◇ %s stones" % LobbyText.num(AccountNum.f(account.get("stones", 0.0)))
	var ah: Variant = AccountNum.item(account.get("heroes", []) as Array, hero)
	shards_label.text = "%s %s shards" % [LobbyText.num(AccountNum.f(AccountNum.at(ah, "shards"))), TestAccount.hero_name(hero)]
	var rank: int = AccountProgress.rank_index(account) if not empty else 0
	rank_button.text = "★ " + LobbyText.realm_name(rank)
	_fit_top()
	var badges: Dictionary = {} if empty else badges()
	for k: int in PAGES.size():
		var id: String = PAGES[k]
		var b: Button = nav_buttons[id]
		var on: bool = id == page
		b.set_pressed_no_signal(on)
		var g: GlyphIcon = nav_icons[id]
		g.color = GameTheme.color("gold2") if on else GameTheme.color("mute")
		g.look = "awake" if on else ""
		# hall.js hallNav's em: a count in a red pill, a jade dot for "something to do", "!" for the Save page.
		var bl: Label = nav_badges[id]
		var box: PanelContainer = bl.get_parent() as PanelContainer
		var v: Variant = badges.get(id, null)
		var mark: String = ""
		if v is int and (v as int) > 0:
			mark = str(v as int)
		elif v is String:
			mark = str(v)
		box.visible = mark != ""
		var dot: bool = mark == "•"
		bl.text = "" if dot else mark
		box.add_theme_stylebox_override("panel", GameTheme.box("badge_dot" if dot else "badge"))
		box.custom_minimum_size = Vector2(11.0, 11.0) if dot else Vector2(18.0, 18.0)
		bl.visible = not dot
		b.tooltip_text = PAGE_NAMES[k] + ("" if mark == "" else "  (" + ("new" if dot else mark) + ")")


## hall.js hallBadges (and the Save page's): Wanderers = heroes ready to recruit or ascend; Armory = new items;
## Meridians = a dot when an open point is affordable; Bounties = claimable contracts (+1 for the bonus); Save = "!"
## while the session is not saved. Reads the day's list without dealing it (the JavaScript game deals it here; the
## Bounties page does).
func badges() -> Dictionary:
	var out: Dictionary = {}
	var ready: int = 0
	for i: int in TestAccount.heroes().size():
		if LobbyText.hero_action(account, i)["ready"] == true:
			ready += 1
	out["heroes"] = ready
	var fresh: int = 0
	for v: Variant in account.get("bag", []):
		if AccountNum.truthy(AccountNum.at(v, "fresh")):
			fresh += 1
	out["armory"] = fresh
	# Meridians: a point of the base chart or of a prestige layer can be bought (its tabs say which).
	if LobbyChart.any_buyable(account) or LobbyChart.any_prestige_buyable(account):
		out["tree"] = "•"
	var day: String = main.account_ctx().day if main != null else ""
	var d: Variant = account.get("daily", null)
	if d is Dictionary and AccountNum.same(AccountNum.at(d, "day"), day):
		var dd: Dictionary = d
		var n: int = 0
		var all: bool = true
		for b: Variant in dd.get("list", []):
			var bd: Dictionary = b
			var claimed: bool = AccountNum.truthy(bd.get("claimed", null))
			all = all and claimed
			if not claimed and _progress(dd, bd) >= AccountNum.f(bd.get("goal", null)):
				n += 1
		if all and not AccountNum.truthy(dd.get("bonus", null)):
			n += 1
		out["bounties"] = n
	if main != null and main.store != null and main.store.held != "":
		out["saves"] = "!"
	out["party"] = LobbyOnline.waiting(self)
	return out


## Bounties.progress without dealing the list (the badge only reads).
static func _progress(d: Dictionary, b: Dictionary) -> float:
	var stats: Dictionary = AccountNum.meta_obj(d.get("stats", null))
	return JsNum.math_min(AccountNum.f(b.get("goal", null)), JsNum.math_floor(AccountNum.or0(stats.get(str(b.get("type", "")), null))))


# ---------------------------------------------------------------- the Courtyard

func _court() -> void:
	var col: VBoxContainer = body
	if notice_text == "" and main != null and main.store == null and main.read_only:
		para(col, "This account was opened from a file named on the command line: it is played and never written.", 14, DIM)
	# hall.js hallCourt: the hero's figure on the ledge at the left (HeroShowcase, laid over court_slot), the menu at
	# the right.
	col.size_flags_vertical = Control.SIZE_EXPAND_FILL
	# Leave extra sky above the roster on large displays without tying the roster
	# position to the length of the current trial description.
	col.alignment = BoxContainer.ALIGNMENT_BEGIN
	var sky: Control = Control.new()
	sky.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(sky)
	var fit_sky: Callable = func() -> void:
		var gap: float = float(col.get_theme_constant("separation"))
		var extra: float = (root.size.y - 720.0) * 0.5
		sky.visible = extra > gap
		sky.custom_minimum_size.y = maxf(0.0, extra - gap)
	col.resized.connect(fit_sky)
	fit_sky.call()
	var cols: HBoxContainer = row(col, 14)
	court_slot = Control.new()
	court_slot.name = "FigureColumn"
	court_slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	court_slot.custom_minimum_size = Vector2(LobbyScene.num(LobbyScene.part("court_box", LobbyScene.part("showcase")), "width", 440.0), 0.0)
	cols.add_child(court_slot)
	var menu_col: VBoxContainer = VBoxContainer.new()
	menu_col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	menu_col.add_theme_constant_override("separation", 8)
	cols.add_child(menu_col)
	col = menu_col
	var left: VBoxContainer = panel(menu_col)
	court_heading = kicker(left, "Choose a wanderer  (Left / Right)")
	court_heading.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	# The Trial's heading carries the Vows and Ascent chips (and "Not saving") at its right, so that the page needs no
	# scrolling at 1280x720.
	var right: VBoxContainer = panel(menu_col)
	court_panels.assign([left, right])
	var trial_head: HBoxContainer = row(right, 10)
	label(trial_head, "Trial  (Up / Down)", 20, GOLD)
	var hr: HFlowContainer = flow(left)
	hr.alignment = FlowContainer.ALIGNMENT_CENTER
	for i: int in hero_open.size():
		var ah: Variant = AccountNum.item(account.get("heroes", []) as Array, i)
		var txt: String = TestAccount.hero_name(i)
		if not hero_open[i]:
			txt += "\n(locked)"
		elif not account.is_empty():
			txt += "\n★%d Lv%d" % [int(AccountNum.f(AccountNum.at(ah, "stars"))), int(AccountNum.f(AccountNum.at(ah, "level")))]
		if not account.is_empty() and LobbyText.hero_action(account, i)["ready"] == true:
			txt = "• " + txt
		var b: Button = button(hr, txt, select_hero.bind(i), false)
		b.theme_type_variation = "PortraitButton"
		b.tooltip_text = txt
		b.toggle_mode = true
		b.set_pressed_no_signal(i == hero)
		# hall.js court-pick: the hero's portrait over the name, grey while locked.
		var pic: HeroPortrait = HeroPortrait.make(i, PICK_W, PICK_H)
		pic.locked = not hero_open[i]
		with_art(b, pic, true)
		b.custom_minimum_size = Vector2(PICK_TILE_W, 0.0)
		# For long names move the ready mark to the level line instead of truncating the name.
		b.add_theme_font_size_override("font_size", PICK_FONT)
		if txt.begins_with("• ") and b.get_theme_font("font").get_string_size(txt.get_slice("\n", 0),
				HORIZONTAL_ALIGNMENT_LEFT, -1.0, PICK_FONT).x > PICK_TILE_W - GameTheme.box("portrait").get_minimum_size().x:
			b.text = GameFont.shown(txt.trim_prefix("• ").replace("\n", "\n• "))
		b.clip_text = true
		b.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
		if i == hero:
			tint(b, TestAccount.hero_color(i))
			pic.border = TestAccount.hero_color(i)
		hero_buttons.append(b)
		court_pictures.append(pic)
	# Give the title and the standing separate lines so the weapon never wraps around the level cost.
	var lines: PackedStringArray = LobbyText.hero_card(account, hero).split("\n")
	var hero_title: Label = label(left, lines[0], 25, TestAccount.hero_color(hero))
	hero_title.theme_type_variation = "TitleLabel"
	hero_title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hero_title.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	if lines.size() > 2:
		para(left, lines[2], 15, GOLD).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hero_info = para(left, lines[1], 16)
	hero_info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	# Two lines fit the longest trait. Shorter traits should not move the trial arrows.
	hero_info.custom_minimum_size.y = 2.0 * hero_info.get_line_height() + hero_info.get_theme_constant("line_spacing")
	hero_info.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	# The stage selector (the endless stages; the owner, 21 December 2026: "the same navigation as the Tribulation
	# selector"): the chosen stage's tile between two arrows that step through the open stages (each cleared stage
	# opens the next), and a jump to the highest open one.
	var st_row: HBoxContainer = row(right, 6)
	st_row.custom_minimum_size = Vector2(STAGE_ROW_W, 0.0)
	var prev_open: int = _open_stage(stage, -1)
	var next_open: int = _open_stage(stage, 1)
	var top_open: int = _open_stage(stage_open.size(), -1)
	stage_prev = button(st_row, "◀", _set_stage.bind(prev_open), false, prev_open < 0)
	var sub: String = LobbyText.stage_line(account, stage) if not account.is_empty() else ""
	var st_tile: Button = button(st_row, "%d  %s%s" % [stage + 1, TestAccount.stage_name(stage), "   ·   " + sub if sub != "" else ""],
			_noop, false, false)
	st_tile.theme_type_variation = "TileButton"
	st_tile.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	st_tile.alignment = HORIZONTAL_ALIGNMENT_LEFT
	st_tile.clip_text = true
	st_tile.text_overrun_behavior = TextServer.OVERRUN_TRIM_ELLIPSIS
	# hall.js court-stage: the stage's glyph in its colour (icons.json "stages", by look).
	with_art(st_tile, GlyphIcon.make(stage_look(stage), STAGE_ICON, ""), false)
	# Only the adjacent arrows change stages. The summary shouldn't toggle when clicked.
	st_tile.mouse_filter = Control.MOUSE_FILTER_IGNORE
	st_tile.tooltip_text = TestAccount.stage_info(stage)
	stage_buttons.append(st_tile)
	stage_next = button(st_row, "▶", _set_stage.bind(next_open), false, next_open < 0)
	if next_open < 0 and not account.is_empty():
		stage_next.tooltip_text = LobbyText.stage_lock(account, stage + 1, true)
	for a: Button in [stage_prev, stage_next]:
		a.theme_type_variation = "TileButton"
		a.custom_minimum_size = Vector2(PERIL_ARROW, PERIL_ARROW)
	stage_top = button(st_row, "Highest", _set_stage.bind(top_open), false, top_open <= stage)
	role(stage_top, "ghost")
	stage_top.tooltip_text = "Stage %d · %s" % [top_open + 1, TestAccount.stage_name(top_open)]
	# The stage's line at the left, the Tribulation selector at the right: one level at a time between two arrows; a
	# level above the stage's highest open one can be looked at, shown locked, with what opens it.
	# Under the stage's line, the sworn vows' tags (and "Not saving").
	var trial_row: HBoxContainer = row(right, 14)
	var trial_left: VBoxContainer = VBoxContainer.new()
	trial_left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	trial_left.add_theme_constant_override("separation", 4)
	trial_row.add_child(trial_left)
	stage_info = para(trial_left, "", 15)
	var tri: VBoxContainer = VBoxContainer.new()
	tri.add_theme_constant_override("separation", 2)
	tri.custom_minimum_size = Vector2(PERIL_W, 0.0)
	trial_row.add_child(tri)
	label(tri, "Tribulation  (- / +)", 14, GOLD).horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	var pr: HBoxContainer = row(tri, 6)
	peril_prev = button(pr, "◀", _set_peril.bind(peril - 1), false, peril <= 0)
	var open: bool = peril_open()
	peril_view = label(pr, LobbyText.peril_title(peril, open), 16, GOLD if open else BAD)
	peril_view.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	peril_view.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	peril_view.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	peril_next = button(pr, "▶", _set_peril.bind(peril + 1), false, peril >= MAX_PERIL)
	for b: Button in [peril_prev, peril_next]:
		b.theme_type_variation = "TileButton"
		b.custom_minimum_size = Vector2(PERIL_ARROW, PERIL_ARROW)
	# The selected difficulty is already visible between the arrows.
	if open:
		stage_info.text = LobbyText.peril_line(account, stage, peril).trim_prefix(LobbyText.peril_title(peril, true) + " · ")
	else:
		stage_info.text = LobbyText.peril_lock(stage, peril, peril_max[stage]).get_slice("\n", 1)
	LobbyVows.court(self, trial_head, trial_left)
	LobbySaves.court(self, trial_left)
	var act_info: Dictionary = LobbyText.hero_action(account, hero) if not account.is_empty() else {}
	var go_text: String = "Enter the courtyard  (Enter)"
	var note: String = "Survive %s, then defeat the master." % FightHud.clock_text(FightData.shared().stage_seconds())
	var off: bool = false
	if not is_hero_open(hero):
		go_text = str(act_info.get("label", "Locked"))
		note = str(act_info.get("note", ""))
		off = act_info.get("ready", false) != true
	elif not peril_open():
		# The button says why it is off; what opens the level is in the line beside the selector.
		go_text = "%s is locked" % LobbyText.peril_title(peril, true)
		note = "Select an open Tribulation to enter this trial."
		off = true
	court_bar.visible = true
	court_gap.custom_minimum_size.x = court_slot.custom_minimum_size.x
	go_button = button(court_go, go_text, start, false, off)
	go_button.theme_type_variation = "PrimaryButton"
	go_button.add_theme_font_size_override("font_size", 24)
	go_button.custom_minimum_size = Vector2(0.0, 54.0)
	if note != "":
		var detail: Label = para(court_go, note, 14)
		court_note = detail
		detail.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		detail.add_theme_color_override("font_outline_color", GameTheme.color("ink"))
		detail.add_theme_constant_override("outline_size", 5)
	# The keys' hints under the figure, beside Begin: outlined, as they lie over the picture.
	_fight_hint = para(court_gap, "", 14)
	_hall_hint = para(court_gap, "", 14)
	for h: Label in [_fight_hint, _hall_hint]:
		h.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		h.add_theme_color_override("font_outline_color", Color(0.02, 0.05, 0.06, 0.9))
		h.add_theme_constant_override("outline_size", 4)
	_fit_choices()
	_hints()


## Touch in use or not (GameMain.set_touch): the Courtyard's lines say taps in place of keys. The page is not drawn
## again (the tap that turned touch on is still on its way to a button).
func set_touch(on: bool) -> void:
	if touch_on == on:
		return
	touch_on = on
	_hints()
	# The rail's key numbers, as the other keys' hints: left out on a touch screen.
	for id: Variant in nav_keys:
		(nav_keys[id] as Label).visible = not on
	if body != null:
		_keys_shown(body, not on)
		_keys_shown(court_go, not on)


## The keys named in the page's headings and buttons ("Choose a wanderer  (Left / Right)", "Begin  (Enter)"): left
## out while touch is in use (hud.css hides the keyboard's hints on a touch screen), put back after.
const KEY_HINTS: Array[String] = ["  (Left / Right)", "  (Up / Down)", "  (- / +)", "  (Esc)", "  (Enter)"]


func _keys_shown(n: Node, shown: bool) -> void:
	var l: Label = n as Label
	var b: Button = n as Button
	if l != null or b != null:
		var text: String = l.text if l != null else b.text
		if shown and n.has_meta("keys"):
			text = str(n.get_meta("keys"))
			n.remove_meta("keys")
		elif not shown and not n.has_meta("keys"):
			for k: String in KEY_HINTS:
				if text.contains(k):
					n.set_meta("keys", text)
					text = text.replace(k, "")
		if l != null:
			l.text = text
		else:
			b.text = text
	for c: Node in n.get_children():
		_keys_shown(c, shown)


func _hints() -> void:
	if not is_instance_valid(_fight_hint) or not is_instance_valid(_hall_hint):
		return
	if touch_on:
		_fight_hint.text = "In battle, drag anywhere to move  ·  Tap Wind Step"
		_hall_hint.text = "Swipe lists  ·  Pinch the chart to zoom"
	else:
		_fight_hint.text = "Move with WASD or arrows  ·  Space to dash"
		_hall_hint.text = "1–9, 0 or Q / E for pages  ·  Esc to close"


## Begin (hall.js hallBegin): a run with an unlocked hero; a locked hero that can be recruited is recruited.
func start() -> void:
	if is_hero_open(hero) and not peril_open():
		say("error")
		flash(LobbyText.peril_title(peril, false))
		return
	if is_hero_open(hero):
		start_pressed.emit()
	elif not account.is_empty() and AccountActions.can_recruit(account, hero):
		recruit(hero)


## hall.js hallRecruit.
func recruit(i: int) -> void:
	var r: AccountActions.Result = act(func(a: Dictionary, c: AccountCtx) -> AccountActions.Result:
			return AccountActions.recruit(a, c, i))
	say("buy" if r.ok else "error")
	if not r.ok:
		flash("Not enough shards to recruit " + TestAccount.hero_name(i))
		return
	open_dialog("New wanderer recruited", TestAccount.hero_name(i) + " joins the sect", str(TestAccount.hero(i).get("trait", "")),
			[["Wonderful", null, "primary"]])
	# hall.js hd-portrait: the new wanderer's portrait in the dialog.
	var cc: CenterContainer = CenterContainer.new()
	dialog_extra.add_child(cc)
	var pic: HeroPortrait = HeroPortrait.make(i, 140.0, 140.0)
	pic.border = TestAccount.hero_color(i)
	cc.add_child(pic)


## Stage i's glyph and colour (hall.js hallStageLook, kept in icons.json), the lock glyph while it is closed.
func stage_look(i: int) -> Dictionary:
	var ic: Dictionary = GlyphIcon.icons()
	var all: Array = ic.get("stages", [])
	# The endless stages wear their look's glyph (stage 7: stage 1's).
	var k: int = posmod(i, all.size()) if i >= 0 and not all.is_empty() else i
	var d: Dictionary = (all[k] as Dictionary).duplicate() if k >= 0 and k < all.size() and all[k] is Dictionary \
			else (ic.get("stage_default", {}) as Dictionary).duplicate()
	if i >= 0 and i < stage_open.size() and not stage_open[i]:
		d["glyph"] = str(ic.get("lock", "锁"))
	return d


func _set_stage(i: int) -> void:
	if i < 0 or i >= stage_open.size() or not stage_open[i] or i == stage:
		return
	stage = i
	peril = mini(peril, peril_max[stage])
	refresh()


## The nearest open stage from `from` in direction dir (-1, 1), not counting from itself; -1 when none.
func _open_stage(from: int, dir: int) -> int:
	var i: int = from + dir
	while i >= 0 and i < stage_open.size():
		if stage_open[i]:
			return i
		i += dir
	return -1


func _noop() -> void:
	pass


## Shows Tribulation i (0 to MAX_PERIL): a level the stage has not opened can be looked at, not entered.
func _set_peril(i: int) -> void:
	var to: int = clampi(i, 0, MAX_PERIL)
	if to == peril:
		return
	peril = to
	refresh()


## Whether the Tribulation shown is open on the chosen stage (the account's peril for it: a win at the highest
## opens the next).
func peril_open() -> bool:
	return stage >= 0 and stage < peril_max.size() and peril <= peril_max[stage]


# ---------------------------------------------------------------- keys

## The lobby's keys. Returns true when the key was used.
func key(code: Key) -> bool:
	if dialog_open():
		if code == KEY_ESCAPE:
			close_dialog()
			return true
		return false
	if code >= KEY_1 and code <= KEY_9:
		open_page(PAGES[code - KEY_1])
		return true
	if code == KEY_0:
		open_page(PAGES[9])
		return true
	var at: int = PAGES.find(page)
	match code:
		KEY_Q, KEY_PAGEUP:
			open_page(PAGES[posmod(at - 1, PAGES.size())])
			return true
		KEY_E, KEY_PAGEDOWN:
			open_page(PAGES[posmod(at + 1, PAGES.size())])
			return true
	if code == KEY_ESCAPE:
		if page == "armory" and item_id != 0.0:
			LobbyArmory.close_item(self)
			return true
		if page == "tree" and node_id != "":
			node_id = ""
			refresh()
			return true
		return false
	if page == "tree":
		return LobbyChart.key(self, code)
	if page != "court":
		return false
	match code:
		KEY_LEFT, KEY_A:
			select_hero(hero - 1)
		KEY_RIGHT, KEY_D:
			select_hero(hero + 1)
		KEY_UP, KEY_W:
			_set_stage(_open_stage(stage, -1))
		KEY_DOWN, KEY_S:
			_set_stage(_open_stage(stage, 1))
		KEY_MINUS, KEY_KP_SUBTRACT, KEY_BRACKETLEFT:
			_set_peril(peril - 1)
		KEY_EQUAL, KEY_PLUS, KEY_KP_ADD, KEY_BRACKETRIGHT:
			_set_peril(peril + 1)
		KEY_ENTER, KEY_KP_ENTER, KEY_SPACE:
			start()
		_:
			return false
	return true


## The button on the page whose text begins with prefix (tests press buttons by their words), or null.
func find_button(prefix: String) -> Button:
	return _find(body, prefix)


func _find(n: Node, prefix: String) -> Button:
	if n is Button and (n as Button).text.begins_with(prefix):
		return n as Button
	for c: Node in n.get_children():
		var b: Button = _find(c, prefix)
		if b != null:
			return b
	return null


## Every text on the page, one per line (tests read what the page says).
func page_text() -> String:
	var out: PackedStringArray = PackedStringArray()
	_texts(body, out)
	return "\n".join(out)


func _texts(n: Node, out: PackedStringArray) -> void:
	if n is Label:
		out.append((n as Label).text)
	elif n is Button:
		out.append((n as Button).text)
	elif n is TextEdit:
		out.append((n as TextEdit).text)
	for c: Node in n.get_children():
		_texts(c, out)
