extends PortTest


func test_covers_base_and_wide_catalogs() -> void:
	var data: FightData = FightData.shared()
	var seen: Dictionary = {}
	for id: String in data.arts:
		_record(ItemIcons.catalog(id), id, seen)
	for union: Dictionary in data.all_unions():
		var id: String = str(union["id"])
		_record(ItemIcons.catalog(id), id, seen)
	for boon: Dictionary in data.boons:
		var id: String = str(boon["id"])
		_record(ItemIcons.catalog(id), id, seen)
	eq(seen.size(), data.arts.size() + data.all_unions().size() + data.boons.size(),
		"catalog entries resolve to distinct illustrated textures")
	_no_extra_files(ItemIcons.CATALOG_DIR, seen)


func test_covers_gear_slots_and_uniques() -> void:
	var data: AccountContent = AccountContent.shared()
	var seen: Dictionary = {}
	var expected_count: int = data.slot_ids.size()
	for slot: String in data.slot_ids:
		var base: Texture2D = ItemIcons.gear({"slot": slot})
		_record(base, slot, seen)
		var uniques: Array = data.uniques[slot]
		expected_count += uniques.size()
		for unique: Dictionary in uniques:
			var id: String = str(unique["id"])
			_record(ItemIcons.gear({"slot": slot, "unique": id}), id, seen)
		ok(ItemIcons.gear({"slot": slot, "unique": null}) == base, "null unique uses the slot illustration")
		ok(ItemIcons.gear({"slot": slot, "unique": "unknown_item"}) == base, "unknown unique uses the slot illustration")
	eq(seen.size(), expected_count, "all slots and uniques resolve to distinct illustrated textures")
	_no_extra_files(ItemIcons.GEAR_DIR, seen)


func test_missing_items_can_fall_back_to_glyphs() -> void:
	ok(ItemIcons.catalog("") == null, "empty catalog ID has no texture")
	ok(ItemIcons.catalog("unknown_item") == null, "unknown catalog ID has no texture")
	ok(ItemIcons.catalog("../gear/robe") == null, "catalog ID must be an identifier")
	ok(ItemIcons.gear({}) == null, "missing gear slot has no texture")
	ok(ItemIcons.gear({"slot": "robe__phoenix"}) == null, "a unique key is not a slot")
	ok(ItemIcons.gear({"slot": "unknown_slot", "unique": "phoenix"}) == null, "unique gear depends on its slot")


func _record(texture: Texture2D, id: String, seen: Dictionary) -> void:
	ok(texture != null, id + " loads as a Texture2D")
	if texture == null:
		return
	eq(texture.get_size(), Vector2(96.0, 96.0), id + " has the expected icon dimensions")
	ok(not seen.has(texture.resource_path), id + " has its own illustration")
	seen[texture.resource_path] = true


func _no_extra_files(directory: String, seen: Dictionary) -> void:
	for file: String in ResourceLoader.list_directory(directory):
		if file.ends_with(".webp"):
			ok(seen.has(directory + file), file + " belongs to the catalog")
