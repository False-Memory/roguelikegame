class_name ItemIcons
extends RefCounted
## Illustrated catalog textures for inventory tiles, cards, and manuals.

const CATALOG_DIR: String = "res://art/items/catalog/"
const GEAR_DIR: String = "res://art/items/gear/"


## An art, union, or boon ID. Unknown IDs return null for the caller's glyph fallback.
static func catalog(item_id: String) -> Texture2D:
	return _texture(CATALOG_DIR, item_id)


## A saved gear dictionary with "slot" and an optional "unique" ID.
## If the unique illustration is unavailable, use the slot illustration.
static func gear(item: Dictionary) -> Texture2D:
	var slot: String = str(item.get("slot", ""))
	if not slot.is_valid_ascii_identifier() or slot.contains("__"):
		return null
	var unique_id: String = str(item.get("unique", ""))
	if unique_id.is_valid_ascii_identifier() and not unique_id.contains("__"):
		var unique_texture: Texture2D = _texture(GEAR_DIR, slot + "__" + unique_id)
		if unique_texture != null:
			return unique_texture
	return _texture(GEAR_DIR, slot)


static func _texture(directory: String, item_id: String) -> Texture2D:
	if not item_id.is_valid_ascii_identifier():
		return null
	var path: String = directory + item_id + ".webp"
	if not ResourceLoader.exists(path, "Texture2D"):
		return null
	return ResourceLoader.load(path, "Texture2D") as Texture2D
