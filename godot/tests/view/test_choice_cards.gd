extends PortTest
## Cards reuse their buttons on every hand and when toggling banish.

func test_card_progress_and_hints_reset_on_reroll() -> void:
	var f: Fight = Fight.new(9, 0, 0)
	var h: FightHud = FightHud.new()
	var hero: FightHero = f.heroes[0]
	var sword: Dictionary = f.data.arts["sword"]
	var union: Dictionary = f.data.unions[0]
	hero.hand.assign([{"id": "sword", "kind": "weapon", "level": 1}, {"id": union["id"], "kind": "union"}])
	h.show_cards(f, {}, false)
	eq(h.card_descs[0].text, sword["desc"], "a new weapon shows the browser summary once")
	ok(h.card_icons[0].picture != null and h.card_icons[0].picture == ItemIcons.catalog("sword"), "the sword painting is shown")
	eq(h.card_levels[0].level, 1, "the next pip marks level one")
	eq(h.card_levels[0].cap, int(FightData.num(sword, "max")), "the dots use the art's cap")
	ok(h.card_hints[0].text.contains("Awakens"), "the weapon shows its awakening condition")
	eq(h.card_kinds[1].text, "Union", "the ingredients stay out of the narrow heading")
	ok(h.card_frames[1].gilded and h.card_hints[1].text.contains(" + "), "union has a gold frame and both parts")
	eq(h.card_frames[0].keycap, "1", "the pick key sits apart from the tag")
	h.set_touch(true)
	eq(h.card_frames[0].keycap, "", "touch hides the pick key")
	h.show_cards(f, {}, true)
	ok(h.card_buttons[1].disabled and not h.card_buttons[0].disabled, "only eligible choices accept banish")
	hero.hand.assign([{"kind": "boon", "id": f.data.boons[0]["id"]}, {"id": "sword", "kind": "weapon", "level": 2}])
	h.show_cards(f, {}, false)
	ok(not h.card_buttons[1].disabled and not h.card_frames[1].gilded, "an ordinary card restores the plain frame and input")
	eq(h.card_descs[1].text, sword["levels"][1], "a level up shows its change")
	eq(h.card_levels[0].cap, 0, "no level pips left on a boon")
	ok(h.card_icons[0].picture == ItemIcons.catalog(str(f.data.boons[0]["id"])), "reroll replaces the illustration")
	ok(not h.card_hints[0].visible, "no awakening hint left on a boon")
	h.free()


func test_spirits_never_borrow_an_arts_painting() -> void:
	var f: Fight = Fight.new(9, 0, 0)
	var h: FightHud = FightHud.new()
	var hero: FightHero = f.heroes[0]
	var spirits: Array = f.data.events["boons"]
	ok(not spirits.is_empty(), "there are spirits to check")
	for v: Variant in spirits:
		var s: Dictionary = v
		var id: String = str(s["id"])
		# The painting before it, on the reused card, has to go too.
		hero.hand.assign([{"id": "crane", "kind": "weapon", "level": 1}, {"id": "tortoise", "kind": "passive", "level": 1}])
		h.show_cards(f, {}, false)
		ok(h.card_icons[0].picture == ItemIcons.catalog("crane") and h.card_icons[0].picture != null, "the volley keeps its painting")
		ok(h.card_icons[1].picture == ItemIcons.catalog("tortoise") and h.card_icons[1].picture != null, "the breath keeps its painting")
		hero.hand.assign([{"id": "bless-" + id, "kind": "blessing", "boon": id},
				{"id": "asc-peak", "kind": "gift", "gift": "peak", "boon": id}])
		h.show_cards(f, {}, false)
		ok(h.card_icons[0].picture == null, "%s blessing shows no art's painting" % id)
		eq(h.card_icons[0].glyph, str(s["glyph"]), "%s blessing shows its own glyph" % id)
		ok(h.card_icons[1].picture == null, "a peak gift of %s shows no art's painting" % id)
	h.free()


func test_compact_four_card_hand_fits() -> void:
	var h: FightHud = FightHud.new()
	var f: Fight = Fight.new(9, 0, 0)
	h.root.set_anchors_preset(Control.PRESET_TOP_LEFT)
	h.root.size = Vector2(1280, 600)
	var hero: FightHero = f.heroes[0]
	hero.hand.clear()
	for i: int in 4:
		hero.hand.append({"kind": "weapon", "id": "sword", "level": 1})
	h.show_cards(f, {}, false)
	var width: float = 3.0 * float(h.cards_row.get_theme_constant("separation"))
	for b: Button in h.card_buttons:
		width += b.custom_minimum_size.x
		ok(b.custom_minimum_size.y <= 394.0, "the heading, actions and hint still have room")
	ok(width <= h.root.size.x, "four cards fit the narrowest logical width")
	for id: String in f.data.arts.keys():
		var art: Dictionary = f.data.arts[id]
		hero.hand.assign([{"id": id, "kind": art["kind"], "level": 1}])
		h.show_cards(f, {}, false)
		eq(h.card_descs[0].max_lines_visible, -1, "%s keeps its entire summary on a compact screen" % id)
	h.free()
