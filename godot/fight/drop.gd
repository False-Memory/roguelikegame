class_name Drop
extends RefCounted
## Something lying on the ground in a fight (Fight.drops): qi, a gear piece, a hero shard, a manual page, a Jade
## pouch, a spirit stone, a bun, a qi vortex, a thunder talisman or a chest. Loot makes, moves and picks them up.

## "qi", "gear", "shard", "page", "jade", "stone", "bun", "vortex", "talisman" or "chest".
var type: String = ""
var x: float = 0.0
var y: float = 0.0
## Qi in an orb, Jade in a pouch; 1 for the rest.
var value: float = 1.0
## Pulled toward a hero from anywhere (a vortex, the awakened Jade Bell, Heavenly Tribulation).
var pull: bool = false
## For gear and shards: the run-loot entry it turns into when picked up ({type: "gear", tier, luck, min} or
## {type: "shard", n, own}); empty for the rest.
var item: Dictionary = {}
## Terrain has checked it once for lying inside a solid (and pushed it out).
var ter_ok: bool = false
