class_name FoeRules
extends RefCounted
## Spawning, contact and separation rules for foes (literals from game.js, see data/foes.json "_about").

var foe_cap: int = 220
var spawn_cap: int = 160
var spawn_every_max: float = 0.85
var spawn_every_min: float = 0.16
var spawn_every_drop: float = 0.0045
var second_spawn_from: float = 45.0
var second_spawn_full: float = 105.0
## runPickKind thresholds: [guard share, archer share, scout share].
var mix: PackedFloat64Array = PackedFloat64Array([0.16, 0.11, 0.26])
var scout_after: float = 15.0
var guard_after: float = 40.0
var archer_after: float = 65.0
var spawn_margin: float = 45.0
var near_share: float = 0.75
var opening_angles: PackedFloat64Array = PackedFloat64Array([-0.48, 0.0, 0.48])
var hp_growth_time: float = 170.0
var growth_clock_max: float = 180.0
var ramp_start: float = 0.5
var ramp_time: float = 90.0
var hero_touch: float = 14.0
var despawn_share: float = 0.8
var despawn_extra: float = 160.0
var sep_cell: float = 48.0
var sep_margin: float = 12.0
var sep_push: float = 0.3
var hurt_inv: float = 0.62
var view_w: float = 1250.0
var view_h: float = 703.0


static func from_dict(d: Dictionary) -> FoeRules:
	var r: FoeRules = FoeRules.new()
	r.foe_cap = int(FightData.num(d, "foe_cap", 220.0))
	r.spawn_cap = int(FightData.num(d, "spawn_cap", 160.0))
	r.spawn_every_max = FightData.num(d, "spawn_every_max", r.spawn_every_max)
	r.spawn_every_min = FightData.num(d, "spawn_every_min", r.spawn_every_min)
	r.spawn_every_drop = FightData.num(d, "spawn_every_drop", r.spawn_every_drop)
	r.second_spawn_from = FightData.num(d, "second_spawn_from", r.second_spawn_from)
	r.second_spawn_full = FightData.num(d, "second_spawn_full", r.second_spawn_full)
	var mix_list: Array = d.get("mix", [0.16, 0.11, 0.26])
	r.mix = PackedFloat64Array(mix_list)
	r.scout_after = FightData.num(d, "scout_after", r.scout_after)
	r.guard_after = FightData.num(d, "guard_after", r.guard_after)
	r.archer_after = FightData.num(d, "archer_after", r.archer_after)
	r.spawn_margin = FightData.num(d, "spawn_margin", r.spawn_margin)
	r.near_share = FightData.num(d, "near_share", r.near_share)
	var angles: Array = d.get("opening_angles", [-0.48, 0.0, 0.48])
	r.opening_angles = PackedFloat64Array(angles)
	r.hp_growth_time = FightData.num(d, "hp_growth_time", r.hp_growth_time)
	r.growth_clock_max = FightData.num(d, "growth_clock_max", r.growth_clock_max)
	r.ramp_start = FightData.num(d, "ramp_start", r.ramp_start)
	r.ramp_time = FightData.num(d, "ramp_time", r.ramp_time)
	r.hero_touch = FightData.num(d, "hero_touch", r.hero_touch)
	r.despawn_share = FightData.num(d, "despawn_share", r.despawn_share)
	r.despawn_extra = FightData.num(d, "despawn_extra", r.despawn_extra)
	r.sep_cell = FightData.num(d, "sep_cell", r.sep_cell)
	r.sep_margin = FightData.num(d, "sep_margin", r.sep_margin)
	r.sep_push = FightData.num(d, "sep_push", r.sep_push)
	r.hurt_inv = FightData.num(d, "hurt_inv", r.hurt_inv)
	r.view_w = FightData.num(d, "view_w", r.view_w)
	r.view_h = FightData.num(d, "view_h", r.view_h)
	return r
