extends SceneTree
## Measures how long the Ascent mode takes to fill and max every slot, with the stand-in player of
## tests/levels/support_bot.gd (kept alive; headless):
## Godot --headless --path godot --script res://tools/ascent_probe.gd -- <stages> <heroes> <seeds> <secs> [from] [full] [nostorm]
## full: every slot open (5 weapons, 5 passives, 3 inscriptions) and level 3 at the start, as a grown account, and health no hit takes in one step (the bot keeps climbing).
## One line per run: the level each minute, when 3, 2, 1 and 0 upgrades were left (Loot.last_left), when every slot was full and maxed (time and level), floors cleared.

const Bot: GDScript = preload("res://tests/levels/support_bot.gd")


func _init() -> void:
	# Through call(): a script error ends the probe, and quit() still runs (else headless Godot never exits).
	call("_go")
	quit(0)


func _go() -> void:
	var args: PackedStringArray = OS.get_cmdline_user_args()
	var secs: float = args[3].to_float()
	var from: int = args[4].to_int() if args.size() > 4 else 0
	var mods: Array = []
	var world: Array = []
	if args.size() > 6 and args[6] == "nostorm":
		# Storms off: the bot never dodges one.
		world = [["storm", "*", 1.0e-6]]
	if args.size() > 5 and args[5] == "full":
		mods = [["weapon_slots", "=", 5.0], ["passive_slots", "=", 5.0], ["inscription_slots", "=", 3.0], ["start_level", "=", 2.0], ["max", "=", 1.0e9]]
	for s: String in args[0].split(","):
		for hv: String in args[1].split(","):
			for sd: String in args[2].split(","):
				var t0: int = Time.get_ticks_msec()
				var f: Fight = Fight.new(sd.to_int(), s.to_int(), 0, mods, world, hv.to_int())
				f.account_arts(0, 10, PackedStringArray(), PackedStringArray())
				f.ascent_rules(true, 3.0, 0.0, false, false)
				f.ascent_mode(from)
				var h: FightHero = f.heroes[0]
				var per_min: PackedStringArray = PackedStringArray()
				var full: String = "-"
				var maxed: String = "-"
				var tally: Dictionary = {}
				var left_at: PackedStringArray = PackedStringArray()
				var last_left: int = 99
				var max_tally: String = "-"
				for i: int in int(secs * 60.0):
					Bot.call("steer", f)
					f.step()
					Bot.call("answer", f, tally)
					h.hp = h.stats.get_stat("max")
					var lf: int = Loot.last_left(f, h)
					if lf >= 0 and lf < last_left:
						last_left = lf
						left_at.append("%d:L%d@%d" % [lf, h.level, int(f.time())])
					if f.steps % 3600 == 0:
						per_min.append(str(h.level))
					if full == "-" and Bot.call("all_full", h.armory):
						full = "L%d@%d" % [h.level, int(f.time())]
					if maxed == "-" and Bot.call("all_maxed", h.armory):
						maxed = "L%d@%d" % [h.level, int(f.time())]
						max_tally = str(tally).replace(" ", "")
					if f.result != "":
						break
				print("ASC stage=%s hero=%s seed=%s full=%s maxed=%s picks_at_max=%s left=%s result=%s phase=%s level=%d floors=%d per_min=%s ms=%d" % [s, hv, sd,
					full, maxed, max_tally, ",".join(left_at), f.result, str(f.asc.phase), h.level, f.asc.cleared, ",".join(per_min), Time.get_ticks_msec() - t0])
