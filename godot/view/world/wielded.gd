class_name Wielded
extends RefCounted
## What a hero has in hand, for the drawing: a weapon held as itself, or as a part of a union of the wider arsenal
## (ArmsWide), which keeps both its weapons firing, awake and at their top level, though the armory no longer lists
## them. Without this the parts of such a union would strike unseen: Spirit Kites Ascending without its swords.

static var _parts: Dictionary[String, Array] = {}


## Whether id is wielded as itself or in a union of the wider arsenal.
static func has(arm: Armory, id: String) -> bool:
	return arm.weapons.has(id) or in_union(arm, id)


static func awake(arm: Armory, id: String) -> bool:
	return (arm.awake.has(id) and arm.weapons.has(id)) or in_union(arm, id)


static func level(arm: Armory, id: String) -> int:
	if in_union(arm, id):
		var a: Dictionary = arm.data.arts.get(id, {})
		var top: int = a.get("max", 5)
		return top
	return arm.level(id)


static func in_union(arm: Armory, id: String) -> bool:
	if arm.fused.is_empty():
		return false
	if _parts.is_empty():
		for u: Dictionary in arm.data.wide_unions:
			_parts[str(u["id"])] = u["needs"]
	for u: String in arm.fused:
		if _parts.has(u) and _parts[u].has(id):
			return true
	return false
