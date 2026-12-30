class_name CoopLoadout
extends RefCounted
## What a player brings to a co-op fight, made from the account: the built hero as numbers, and nothing else of the
## save. It goes to the other players through the server as text (JsJson), and CoopRun reads it.


## keep: the arts kept unlocked for good; learned: the manuals learned (GameMain passes the same to a fight alone).
## st: RunBank.start(acc, hero, stage, -1, false), which the run's bank reads again at the end. Vows are not sworn in
## co-op.
static func make(acc: Dictionary, hero: int, st: Dictionary, keep: PackedStringArray, learned: PackedStringArray) -> Dictionary:
	var p: Dictionary = st["p"]
	var tune: Dictionary = st["tune"]
	return {"hero": float(hero), "stars": AccountNum.f(p["stars"]), "level": AccountNum.f(p["heroLevel"]),
		"weapon": AccountActions.start_weapon(acc, hero, AccountNum.f(p["stars"])), "ward": st["ward"] == true,
		"loot": AccountNum.f(tune["loot"]), "qi": AccountNum.f(tune["qi"]), "heal": AccountNum.f(tune["heal"]),
		"mods": HeroBuild.fight_mods(p), "keep": Array(keep), "learned": Array(learned)}
