class_name ItemIcons
extends RefCounted
## Illustrated catalog textures for inventory tiles, cards, and manuals.

const CATALOG_DIR: String = "res://art/items/catalog/"
const GEAR_DIR: String = "res://art/items/gear/"
const BASE_GEAR_ICONS: Dictionary[String, String] = {
	"charm/Red Tassel": "charm__base__red_tassel",
	"charm/Bronze Charm": "charm__base__bronze_charm",
	"charm/Tiger Talisman": "charm__base__tiger_talisman",
	"charm/Lotus Token": "charm__base__lotus_token",
	"robe/Hemp Robe": "robe__base__hemp_robe",
	"robe/Silk Robe": "robe__base__silk_robe",
	"robe/Scale Vest": "robe__base__scale_vest",
	"robe/Monk’s Habit": "robe__base__monks_habit",
	"boots/Straw Sandals": "boots__base__straw_sandals",
	"boots/Cloth Boots": "boots__base__cloth_boots",
	"boots/Wind Boots": "boots__base__wind_boots",
	"boots/Deer-hide Boots": "boots__base__deer_hide_boots",
	"pendant/Jade Pendant": "pendant__base__jade_pendant",
	"pendant/Bone Amulet": "pendant__base__bone_amulet",
	"pendant/Prayer Beads": "pendant__base__prayer_beads",
	"pendant/Moon Locket": "pendant__base__moon_locket",
}


## An art, union, or boon ID. Unknown IDs return null for the caller's glyph fallback.
static func catalog(item_id: String) -> Texture2D:
	return _texture(CATALOG_DIR, item_id)


## A gear painting by its file name (a view's mark such as the dash's Wind Boots), or null.
static func gear_named(file: String) -> Texture2D:
	return _texture(GEAR_DIR, file)


## A saved gear dictionary. Try the unique ID, then the base name within its slot.
static func gear(item: Dictionary) -> Texture2D:
	var slot: String = str(item.get("slot", ""))
	if not slot.is_valid_ascii_identifier() or slot.contains("__"):
		return null
	var unique_id: String = str(item.get("unique", ""))
	if unique_id.is_valid_ascii_identifier() and not unique_id.contains("__"):
		var unique_texture: Texture2D = _texture(GEAR_DIR, slot + "__" + unique_id)
		if unique_texture != null:
			return unique_texture
	var base_key: String = slot + "/" + str(item.get("name", ""))
	var base_texture: Texture2D = _texture(GEAR_DIR, str(BASE_GEAR_ICONS.get(base_key, "")))
	if base_texture != null:
		return base_texture
	return _texture(GEAR_DIR, slot)


static func _texture(directory: String, item_id: String) -> Texture2D:
	if not item_id.is_valid_ascii_identifier():
		return null
	var path: String = directory + item_id + ".webp"
	if not ResourceLoader.exists(path, "Texture2D"):
		return null
	return ResourceLoader.load(path, "Texture2D") as Texture2D
