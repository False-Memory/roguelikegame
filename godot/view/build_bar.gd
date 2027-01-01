class_name BuildBar
extends PanelContainer
## The fight HUD's build bar along the bottom (hud.js hudBuild, hudSlotGroup, hudSlot; hud.css .hud-build, .hud-slot):
## one group per kind (weapons 武, passives 心, inscriptions 符), split by a thin line; each slot an art's glyph in its
## ring with its level as pips under it, a gold ring when awakened, a union's double ring and no pips, and an empty
## slot as the kind's mark in a dashed ring. Rebuilt only when the arts held, their levels or the slot counts change.
## Reads the fight; never writes to it.

## The glyph's size and the pips' (hud.css: 36 px slots and 4 px pips, a little larger here, 7 px between slots, 11 px between groups).
const SLOT: float = 40.0
const PIP: float = 6.0
const GAP: int = 8
const GROUP_GAP: int = 12
## Each kind: the armory's bag, its slot kind and the mark of an empty slot (hud.js hudSlotKinds).
const KINDS: Array = [["weapon", "武"], ["passive", "心"], ["inscription", "符"]]

## What the bar shows, slot by slot (read by the tests): {kind, id ("" for an empty slot), level, max, look}.
var slots: Array[Dictionary] = []
## Filled slots only. GameMain resolves both real mouse clicks and finger presses here.
var equipped: Dictionary = {}
var _sig: String = ""
var _row: HBoxContainer


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var sb: StyleBoxFlat = StyleBoxFlat.new()
	sb.bg_color = Color.html("#0b1719c9")
	sb.border_color = GameTheme.color("line")
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(6)
	sb.content_margin_left = 14.0
	sb.content_margin_right = 14.0
	sb.content_margin_top = 9.0
	sb.content_margin_bottom = 8.0
	sb.shadow_color = Color(0.0, 0.0, 0.0, 0.45)
	sb.shadow_size = 12
	sb.shadow_offset = Vector2(0.0, 6.0)
	add_theme_stylebox_override("panel", sb)
	_row = HBoxContainer.new()
	_row.add_theme_constant_override("separation", GROUP_GAP)
	_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_row)


## Brings the bar up to date with hero 0's arts; does nothing when they have not changed.
func refresh(f: Fight) -> void:
	var ar: Armory = f.mine().armory
	var sig: String = _signature(ar)
	if sig == _sig:
		return
	_sig = sig
	slots.clear()
	equipped.clear()
	for c: Node in _row.get_children():
		_row.remove_child(c)
		c.queue_free()
	var first: bool = true
	for k: Array in KINDS:
		if not first:
			var line: ColorRect = ColorRect.new()
			line.color = GameTheme.color("line")
			line.custom_minimum_size = Vector2(1.0, SLOT)
			line.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
			line.mouse_filter = Control.MOUSE_FILTER_IGNORE
			_row.add_child(line)
		first = false
		var group: HBoxContainer = HBoxContainer.new()
		group.add_theme_constant_override("separation", GAP)
		group.mouse_filter = Control.MOUSE_FILTER_IGNORE
		_row.add_child(group)
		var kind: String = str(k[0])
		var entries: Array[Dictionary] = _entries(f, ar, kind)
		var n: int = maxi(ar.slot_cap(kind), entries.size())
		for i: int in n:
			var e: Dictionary = entries[i] if i < entries.size() else {"kind": kind, "id": "", "level": 0, "max": 0,
					"look": "locked", "glyph": str(k[1]), "color": "#bda572"}
			slots.append(e)
			var box: Control = slot_of(e)
			group.add_child(box)
			if e["id"] != "":
				equipped[e["id"]] = box
				box.mouse_filter = Control.MOUSE_FILTER_STOP
				box.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND


func equipped_at(point: Vector2) -> String:
	for id: String in equipped:
		var slot: Control = equipped[id]
		if slot.get_global_rect().has_point(point):
			return id
	return ""


## The arts of one bag in the order they were taken, unions with the weapons (hud.js artSummary).
func _entries(f: Fight, ar: Armory, kind: String) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	var bag: Dictionary = ar.weapons if kind == "weapon" else (ar.passives if kind == "passive" else ar.inscriptions)
	for id: Variant in bag:
		var sid: String = str(id)
		var def: Dictionary = f.data.arts.get(sid, {})
		var lv: int = bag[id]
		out.append({"kind": kind, "id": sid, "level": lv, "max": int(FightData.num(def, "max")),
				"look": "awake" if ar.awake.has(sid) else "", "glyph": str(def.get("glyph", "")), "color": def.get("color", null)})
	if kind == "weapon":
		# In the data's order of unions, as arts.js artSummary lists them.
		for u: Dictionary in f.data.all_unions():
			var sid: String = str(u.get("id"))
			if not ar.fused.has(sid):
				continue
			out.append({"kind": "union", "id": sid, "level": 0, "max": 0, "look": "fused", "glyph": str(u.get("glyph", "")),
					"color": u.get("color", null)})
	return out


## One slot as the bar draws it (the results' final build shows the same).
static func slot_of(e: Dictionary) -> Control:
	var box: VBoxContainer = VBoxContainer.new()
	box.add_theme_constant_override("separation", 5)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var icon: GlyphIcon = GlyphIcon.make(e, SLOT, str(e["look"]))
	icon.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(icon)
	var pips: Pips = Pips.new()
	var on: int = e["level"]
	var of: int = e["max"]
	pips.on = on
	pips.of = of
	pips.pip = PIP
	pips.custom_minimum_size = Vector2(SLOT, PIP)
	pips.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	box.add_child(pips)
	return box


static func _signature(ar: Armory) -> String:
	var parts: PackedStringArray = PackedStringArray()
	for bag: Dictionary in [ar.weapons, ar.passives, ar.inscriptions, ar.awake, ar.fused]:
		var one: PackedStringArray = PackedStringArray()
		for id: Variant in bag:
			one.append("%s=%s" % [str(id), str(bag[id])])
		parts.append(",".join(one))
	parts.append("%d/%d/%d" % [ar.slot_cap("weapon"), ar.slot_cap("passive"), ar.slot_cap("inscription")])
	return "|".join(parts)


## A row of level pips (style.css .pips): gold for each level reached, faint for the rest, centred.
class Pips:
	extends Control
	var on: int = 0
	var of: int = 0
	var pip: float = 5.0

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		if of <= 0:
			return
		var gap: float = 2.0
		var w: float = float(of) * pip + float(of - 1) * gap
		var x: float = (size.x - w) * 0.5 + pip * 0.5
		var y: float = size.y * 0.5
		var s: UiShapes = UiShapes.new()
		for i: int in of:
			var lit: bool = i < on
			if lit:
				s.disc(Vector2(x, y), pip * 0.5 + 1.5, Color(GameTheme.color("gold"), 0.3))
			s.disc(Vector2(x, y), pip * 0.5, GameTheme.color("gold") if lit else Color(1.0, 1.0, 1.0, 0.15))
			x += pip + gap
		s.flush(self)
