extends RefCounted
## A fight steered by the auto-dodge, or not, counting what hits the hero (test_auto_dodge.gd, tools/dodge_probe.gd).

const Bot: GDScript = preload("res://tests/levels/support_bot.gd")
const STEP_US: int = 16667


## A run of secs seconds: [hits taken, damage, microseconds a step for the steering]. mode: 0 off, 1 on, 2 paths only.
static func run(seed32: int, stage: int, secs: int, mode: int, walk: bool = false,
		every: int = 2) -> Array[float]:
	var f: Fight = Fight.new(seed32, stage)
	var drv: FightDriver = FightDriver.new(f)
	if mode > 0:
		drv.dodge = AutoDodge.new()
		drv.dodge.every = every
		drv.dodge_on = mode == 1
	var hits: int = 0
	var lost: float = 0.0
	var h: FightHero = f.mine()
	var spent: int = 0
	var worst: int = 0
	var late: int = 0
	var late_step: int = 0
	while f.steps < secs * 60:
		Bot.call("answer", f)
		var a: float = f.steps / 90.0
		var t0: int = Time.get_ticks_usec()
		var in_step: int = drv.step_us
		drv.advance(STEP_US, DetMathV8.cos_v8(a) if walk else 0.0, DetMathV8.sin_v8(a) if walk else 0.0)
		var took: int = Time.get_ticks_usec() - t0 - (drv.step_us - in_step)
		spent += took
		if f.steps > (secs - 60) * 60:
			late += took
			late_step += drv.step_us - in_step
		worst = maxi(worst, took)
		for ev: Dictionary in drv.frame_events:
			if ev["type"] == "hurt":
				hits += 1
		lost += maxf(0.0, h.stats.get_stat("max") - h.hp)
		h.hp = h.stats.get_stat("max")  # the test keeps the hero alive, to count
		if f.result != "":
			break
	return [float(hits), lost, float(spent) / maxf(1.0, f.steps), h.x, h.y, float(f.steps), float(worst), late / 3600.0, late_step / 3600.0]
