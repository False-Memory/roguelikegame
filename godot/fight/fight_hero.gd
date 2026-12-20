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
var rerolls: int = 0
var banishes: int = 0
## The one-hit ward (ward_cd seconds to come back; 0: none): ready, and seconds until it is.
var ward: bool = false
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


func alive() -> bool:
	return hp > 0.0
