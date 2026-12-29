class_name AscentMode
extends RefCounted
## The Ascent as its own endless mode (the owner, 21 December 2026: "we split ascent to its own separate endless
## mode with check points at certain levels", "Check points every 5 floors, keep tribulations to just the stages").
## It is started from the lobby, never after a stage's master any more: floors only, no Tribulation, in the look of
## one of the six original stages. A look is open for it when the Renown ranks open the Ascent there, as they opened
## it per trial before (Ranks.ascent_open: the rank perk ascentMaps, or what the old table gave at the account's
## legacyRank; the owner, 21 December 2026: "The renown ranks can stick to unlocking the 6 different stages for the
## ascent mode instead, we want the check points to always be available as long as the player clears those
## floors"). Checkpoints are never gated by rank. A climb may start at any checkpoint reached: every checkpoint_every floors
## (account.json rules.ascent), floor k cleared in that look (ascent.best, the record the climbs after a master kept
## before) opens the checkpoint k, and a climb from it begins on floor k + 1. Reads a clean account; changes nothing.


static func _c() -> AccountContent:
	return AccountContent.shared()


static func _a(key: String) -> float:
	return AccountContent.num(_c().ascent_rules, key)


## Floors between two checkpoints.
static func every() -> int:
	return maxi(1, int(_a("checkpoint_every")))


## How many looks the mode has: the six original stages.
static func looks() -> int:
	return _c().stages.size()


## Whether the climb in look s (0 .. looks - 1) is open.
static func look_open(acc: Dictionary, s: int) -> bool:
	if s < 0 or s >= looks():
		return false
	return Ranks.ascent_open(acc, s)


## Whether any look is open (the mode itself).
static func any_open(acc: Dictionary) -> bool:
	for s: int in looks():
		if look_open(acc, s):
			return true
	return false


## The highest floor cleared in look s (ascent.best).
static func best(acc: Dictionary, s: int) -> float:
	var rec: Variant = acc.get("ascent", null)
	return AccountNum.or0(AccountNum.item(AccountNum.at(rec, "best") as Array, s)) if AccountNum.at(rec, "best") is Array else 0.0


## The highest checkpoint reached in look s: the floors behind it (0: the start, 5, 10, ...).
static func top_checkpoint(acc: Dictionary, s: int) -> int:
	var b: int = int(JsNum.math_floor(best(acc, s)))
	@warning_ignore("integer_division")
	return b / every() * every()


## Whether a climb may begin in look s after `from` floors (a checkpoint reached: 0 or a multiple of every()).
static func can_start(acc: Dictionary, s: int, from: int) -> bool:
	return look_open(acc, s) and from >= 0 and from % every() == 0 and from <= top_checkpoint(acc, s)


## The nominal trial a climb's purse pays its shares of (the climb no longer follows a trial): {kills, elites, time,
## jade}, paid as a won trial would be (RunBank).
static func trial() -> Dictionary:
	return AccountNum.meta_obj(_c().ascent_rules.get("mode_trial", null))
