class_name FightHero
extends RefCounted
## One hero in a fight. A fight holds a list of them, even when it holds one.

var stats: StatSheet
## Which of the game's heroes (the order of the JavaScript game's heroes list) and the account's stars for them.
var index: int = 0
## Place in Fight.heroes (deal() and the weapons' shots name their hero by it).
var seat: int = 0
## Each held weapon's state (id -> WeaponState), made when it first fires.
var ws: Dictionary = {}
## Named extras from outside the fight (gear, the Meridian Chart) the weapons ask for: fanReturn, qinStill,
## inkWide, ringCrit, ringRoar, staffHeal. Name -> true.
var flags: Dictionary = {}
var stars: int = 1
## Weapons, passives, inscriptions, awakenings and unions held this run; the card deal.
var armory: Armory
## The cards offered at a level-up, empty when none is.
var hand: Array[Dictionary] = []
## Choices waiting for this hero, oldest first: {kind: "level" | "chest", title, kicker} (Loot.queue_choice).
## The fight does not pause for them; the caller takes one with Fight.next_choice and answers it with pick.
var choices: Array[Dictionary] = []
## Qi gathered toward the next level, the level, and the qi the next level needs (Loot).
var xp: float = 0.0
var level: int = 1
var goal: float = 0.0
var rerolls: int = 0
var banishes: int = 0
## The one-hit ward (ward_cd seconds to come back; 0: none): ready, and seconds until it is.
var ward: bool = false
## The art that raised this ward, separate from the art that sets the next recharge.
## Account and rank wards have no art owner.
var ward_source: String = ""
var ward_recharge_source: String = ""
var ward_t: float = 0.0
var x: float = 0.0
var y: float = 0.0
## Facing (a unit vector); kept while standing still. A Wind Step goes this way.
var dx: float = 1.0
var dy: float = 0.0
var hp: float = 0.0
## Seconds of not being hurt.
var inv: float = 0.0
var lives: int = 0
## What the player asks for this step (any length; only the direction counts). Set through Fight.set_move.
var want_x: float = 0.0
var want_y: float = 0.0
var moving: bool = false
## Wind Step: seconds of dash left, charges ready, seconds until the next charge, when the last safe window began.
var dash: float = 0.0
var charges: int = 0
var cool: float = 0.0
var dash_inv_at: float = -9.0
## When the grace of the last ordinary hit ends (-9 once a storm has hurt: a storm ignores only an ordinary hit's
## grace); where and when the last storm burst caught the hero (a burst there again soon is doubled: Storms).
var hit_inv: float = -9.0
var storm_x: float = 0.0
var storm_y: float = 0.0
var storm_t: float = 0.0
## Su Wanqing's dome caught a shell (ArmsHero2.intercept_mortar, catch_storm): when, and the dome's centre, radius
## and height then; the rest of that volley is caught for a moment after.
var block_t: float = -9.0
var block_x: float = 0.0
var block_y: float = 0.0
var block_r: float = 0.0
var block_h: float = 0.0
## Su Wanqing's movement tracker (ArmsHero2.tick; the JavaScript game's ax2S): whether it has started, where she was
## last step, whether she really moved this step, seconds standing still and seconds moving on end, and when she
## last used Wind Step. Quiet Mind: seconds its stillness still lingers, and the damage multiplier it holds now.
var track_on: bool = false
var track_x: float = 0.0
var track_y: float = 0.0
var walking: bool = false
var still: float = 0.0
var walk_t: float = 0.0
var dash_at: float = -9.0
var calm: float = 0.0
var calm_mul: float = 1.0
## Lu Mo (ArmsHero3): whether the last circle his cinnabar path closed ended on a point laid by Wind Step (the
## JavaScript game's ax3Dashed).
var loop_dashed: bool = false
## Yan Zhaoxue (ArmsHero4; the JavaScript game's artRun.roared and artRun.ax4): when a nine-ring roar last sounded
## (Escort Banner reads it), the move speed Road-Opening Charge, Escort Banner and Nine Rings Open the Road have each
## added (spd, in that order; taken off exactly when it ends) and the damage multiplier Escort Banner holds now.
var roared: float = -9.0
var spd: PackedFloat64Array = PackedFloat64Array([0.0, 0.0, 0.0])
var banner_mul: float = 1.0
## Dancer's Rhythm (Arms._rhythm; the JavaScript game's artRun.flow and flowHaste): how built up the flow is (0 to
## 1) and the haste it adds now (taken off exactly when it fades).
var flow: float = 0.0
var flow_haste: float = 0.0
## Regeneration not yet paid out (whole points are healed; the JavaScript game's p.regenAcc).
var regen_acc: float = 0.0
## The wider arsenal (ArmsWide): a union's parts' damage factor by weapon id (empty: none, as before), Wolf Hunger's
## stacks, seconds left and the haste they add now, Pine Root's seconds standing still, Tortoise Breath's healing
## not yet paid out.
var part_mul: Dictionary = {}
var wolf_n: int = 0
var wolf_t: float = 0.0
var wolf_haste: float = 0.0
var root_t: float = 0.0
var breath_acc: float = 0.0
## The most attack speed counts for in a run (data/fight/rules.json haste_cap, set by Fight; 0: no limit, as in the
## JavaScript game and with Fight.use_js_pace). The haste stat itself keeps every change, so a bonus that fades
## (Dancer's Rhythm) is taken off what it added; only what the weapons read (haste()) stops at the cap.
var haste_cap: float = 0.0


## This hero's share of a party's run (co-op's results): damage dealt, foes felled, times fallen, friends raised.
var dealt: float = 0.0
var felled: int = 0
var falls: int = 0
var rescues: int = 0
## Counts the hands dealt, so a card chosen from an earlier hand is never taken from a later one (CoopRun).
var hand_n: int = 0


func alive() -> bool:
	return hp > 0.0


## The attack speed the weapons use: the haste stat, at most haste_cap when there is one (the owner, 22 December
## 2026: "no character should attack like a machine gun in later stages").
func haste() -> float:
	var v: float = stats.get_stat("haste")
	return v if haste_cap <= 0.0 or v < haste_cap else haste_cap
