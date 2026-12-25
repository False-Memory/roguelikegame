extends SceneTree
## Measures how far the tutorial's advice gets in the first stage, with a stand-in player who takes every card it
## points at (headless): Godot --headless --path godot --script res://tools/tutorial_probe.gd -- <heroes> <seeds>
## [secs]. For each hero: the runs with a first awakening and a first union, and when, with and without the wanted
## card always in the hand (Armory.guided).

const Bot: GDScript = preload("res://tests/levels/support_bot.gd")


func _init() -> void:
	call("_go")
	quit(0)


func _go() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var seeds: int = args[1].to_int()
	var secs: float = args[2].to_float() if args.size() > 2 else 300.0
	for hv: String in args[0].split(","):
		for guided: bool in [false, true]:
			var awk: Array[int] = []
			var uni: Array[int] = []
			var falls: int = 0
			for sd: int in seeds:
				var r: Vector3i = _run(sd + 1, hv.to_int(), secs, guided)
				if r.x >= 0:
					awk.append(r.x)
				if r.y >= 0:
					uni.append(r.y)
				falls += r.z
			awk.sort()
			uni.sort()
			print("TUTORIAL hero=%s guided=%s runs=%d awakened=%d at=%s union=%d at=%s falls=%d" % [hv, guided, seeds,
				awk.size(), str(awk), uni.size(), str(uni), falls])


func _run(sd: int, hero: int, secs: float, guided: bool) -> Vector3i:
	var f: Fight = Fight.new(sd, 0, 0, [], [], hero)
	f.account_arts(0, 1, PackedStringArray(), PackedStringArray())
	var h: FightHero = f.heroes[0]
	h.armory.guided = guided
	var out: Vector3i = Vector3i(-1, -1, 0)
	for i: int in int(secs * 60.0):
		Bot.call("steer", f)
		f.step()
		for k: int in 60:
			if h.hand.is_empty():
				if h.choices.is_empty():
					break
				f.next_choice(0)
			var tip: Dictionary = TutorialPlan.advise(h.armory, h.hand)
			var at: int = tip.get("i", 0)
			if not f.pick(0, at):
				h.hand = []
		if h.hp <= 0.0:
			out.z += 1
		h.hp = h.stats.get_stat("max")
		if out.x < 0 and not h.armory.awake.is_empty():
			out.x = int(f.time())
		if not h.armory.fused.is_empty():
			out.y = int(f.time())
			break
		if f.result != "":
			break
	return out
