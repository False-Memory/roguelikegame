class_name Bounties
extends RefCounted
## The daily bounties (meta.js today, daily, track, bountyProgress): three bounties dealt from the date by their own
## generator (the day's text folded into a seed, then Park and Miller's 16807), so they are the same all day and on
## every machine. The day is given (AccountCtx.day, the JavaScript game's local 'Y-M-D' without zero padding such
## as "2026-1-5"); nothing here reads a clock.


static func _d(key: String) -> float:
	return AccountContent.num(AccountContent.shared().daily, key)


## The local date as the JavaScript game writes it: year-month-day, no zero padding ("2026-1-5").
static func day_text(year: int, month: int, day: int) -> String:
	return "%d-%d-%d" % [year, month, day]


## The day's three bounties [{type, goal, claimed: false}] (the LCG of meta.js daily; int arithmetic is exact
## here: the products stay below 2^46).
static func deal(day: String) -> Array:
	var mod1: int = int(_d("seed_mod"))
	var mul: int = int(_d("seed_mul"))
	var seed: int = int(_d("seed_start"))
	# [...day] walks code points; charCodeAt(0) of each is its first UTF-16 unit.
	for i: int in day.length():
		var code: int = day.unicode_at(i)
		if code > 0xFFFF:
			code = 0xD800 + ((code - 0x10000) >> 10)
		seed = (seed * mul + code) % mod1
	seed += 1
	var lcg_mul: int = int(_d("lcg_mul"))
	var lcg_mod: int = int(_d("lcg_mod"))
	var state: Array[int] = [seed]
	var rnd: Callable = func() -> float:
		state[0] = state[0] * lcg_mul % lcg_mod
		return float(state[0]) / float(lcg_mod)
	var pool: Array = AccountContent.shared().bounty_types.values()
	var list: Array = []
	while float(list.size()) < _d("count"):
		var r1: float = rnd.call()
		var b: Dictionary = pool.pop_at(int(floorf(r1 * float(pool.size()))))
		var goals: Array = b["goals"]
		var r2: float = rnd.call()
		list.append({"type": b["id"], "goal": goals[int(floorf(r2 * float(goals.size())))], "claimed": false})
	return list


## meta.js daily(): the account's bounties for this day, dealt anew (claims and counts reset) when the day changed.
static func daily(acc: Dictionary, day: String) -> Dictionary:
	var d: Variant = acc.get("daily", null)
	if not (d is Dictionary) or not AccountNum.same(AccountNum.at(d, "day"), day):
		acc["daily"] = {"day": day, "list": deal(day), "stats": {}, "bonus": false}
	var out: Dictionary = acc["daily"]
	return out


## meta.js track(stat, n): adds n to the day's count of stat, or keeps the highest for a "max" type (level).
static func track(acc: Dictionary, day: String, stat: String, n_in: float) -> void:
	var d: Dictionary = daily(acc, day)
	var types: Dictionary = AccountContent.shared().bounty_types
	var n: float = n_in if not is_nan(n_in) and not is_inf(n_in) else 0.0
	var stats: Dictionary = d["stats"]
	var cur: float = AccountNum.or0(stats.get(stat, null))
	var t: Dictionary = types.get(stat, {})
	if AccountNum.truthy(t.get("max", null)):
		stats[stat] = JsNum.math_max(cur, n)
	else:
		stats[stat] = cur + n


## meta.js bountyProgress(b): min(goal, floor(count)).
static func progress(acc: Dictionary, day: String, b: Dictionary) -> float:
	var stats: Dictionary = daily(acc, day)["stats"]
	return JsNum.math_min(AccountNum.f(b.get("goal", null)), JsNum.math_floor(AccountNum.or0(stats.get(str(b["type"]), null))))
