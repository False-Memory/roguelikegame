class_name ArmorMath
extends RefCounted
## Armor's share of a hit, one formula for both directions (the owner, 21 December 2026): a foe's hit on a hero's
## Armor (the chart's prestige layers) and a hero's hit on a foe's Armor (data/fight/foes.json, Fight.foe_armor_at).
## The attacker's penetration pen (a share, held between 0 and pen_cap) first takes that share of the armor away, so
## penetration only lowers armor and never below 0; the armor left then takes armor / (armor + k x hit) off the hit,
## never more than cap. A larger hit is cut less, so armor keeps meaning something as hits grow, and at least
## 1 - cap of every hit always lands. The numbers are in data/fight/rules.json: armor_flat_k, armor_flat_cap and
## pen_cap for hits on heroes; foe_armor_k, foe_armor_cap and hero_pen_cap for hits on foes.


## The share of a hit of size hit that armor takes off (0 to cap). ignore: the attacker skips armor altogether.
static func share(hit: float, armor: float, pen: float, pen_cap: float, k: float, cap: float, ignore: bool = false) -> float:
	if ignore:
		return 0.0
	var a: float = armor * (1.0 - clampf(pen, 0.0, pen_cap))
	if not (a > 0.0) or not (hit > 0.0):
		return 0.0
	return minf(cap, a / (a + k * hit))
