class_name WebProbe
extends Node
## Numbers for the headless browser check (tests/godot/web-check.cjs), only in a web build opened with ?probe in
## its address. It prints to the browser console: WEBPROBE once at start (with which characters the default font
## can draw), WEBSTATE at each change of GameMain's state, WEBREADY once when the lobby takes input, WEBWARM once
## when the world's warm-up behind it is done (a fight started before then waits for it), WEBSLOW for a frame over
## 0.25 s, and every 5 s a WEBSTAT line: frame time and the time spent in fight steps over those 5 s, and a WEBSOUND line beside it (voices started, sounds still to make, the
## sound's own time a frame, the recording playing). Its watching reads GameMain and its FightDriver and changes
## nothing. Most commands the checks and the screenshot scripts send (window.swornProbe, _call) act as a player
## would: they press the lobby's buttons and open its pages, and "result" ends the run as the pause menu's End run
## does, which banks the run and writes the save. The look check's commands do what no player can (start a fight on
## any stage, add foes, call a master): they work only in a build exported for the checks or a debug build (see
## _call). WEBSHOW once the lobby's hero figure is first drawn from its model, and on "show":
## the model's file, its read and build times (ms, on the main thread in a web build) and the figure's slowest step.

const EVERY_US: int = 5000000
## A frame longer than this is printed on its own (WEBSLOW).
const SLOW_US: int = 250000
## Characters the menus and the HUD use beyond plain ASCII, and the game's Chinese title.
const CHARS: String = "■□◆…·—生死与共"

var main: GameMain
var _last_us: int = 0
var _win_start: int = 0
var _frames: int = 0
var _frame_us: int = 0
var _frame_max: int = 0
var _driver: FightDriver = null
var _steps0: int = 0
var _step_us0: int = 0
var _state: int = -1
var _ready_told: bool = false
var _show_told: bool = false
var _warm_told: bool = false
## window.swornProbe(command), for the check to reach the Save page's web buttons (see _call).
var _callback: JavaScriptObject = null


## Adds the probe under main when the page's address asks for it (web builds only).
static func attach(m: GameMain) -> void:
	if not OS.has_feature("web"):
		return
	var q: Variant = JavaScriptBridge.eval("new URLSearchParams(location.search).has('probe')?'yes':'no'", true)
	if not (q is String) or (q as String) != "yes":
		return
	var p: WebProbe = WebProbe.new()
	p.main = m
	m.add_child(p)


func _ready() -> void:
	var font: Font = ThemeDB.fallback_font
	var parts: PackedStringArray = PackedStringArray()
	for i: int in CHARS.length():
		parts.append("%s=%s" % [CHARS[i], "yes" if GameFont.missing(CHARS[i]) == "" else "no"])
	_callback = JavaScriptBridge.create_callback(_call)
	(JavaScriptBridge.get_interface("window") as JavaScriptObject).set("swornProbe", _callback)
	print("WEBPROBE ready font=%s glyphs %s" % [font.get_font_name(), " ".join(parts)])


## The check's commands: "save_page" opens the Save page, "download" and "pick" press its two web buttons,
## "dialog" prints the dialog's title, "confirm" presses the dialog's first button, "help" opens How to play,
## "page:<id>" opens a Sect Hall page, "press:<text>" presses the page's button whose text begins so, "result" ends a run and shows the results,
## "salvage_item" opens the first loose Rare or finer (or enhanced) bag item and presses its Salvage, which asks first.
## For the touch check (tests/godot/touch-check.cjs), which taps where things are drawn: "where:<what>" prints a
## WEBWHERE line with the view's size and the rectangle of <what> (the view's units): "button:<text>" (the shown
## button whose text begins so, the last one drawn), "nav:<page id>" (a tab of the Sect Hall), "card:<i>",
## "pad:dash", "pad:pause", "slider" (the first shown slider: the master volume in the settings), "chart",
## "hero:<i>" (the Courtyard's tile of hero i), "figure" (where a drag turns the lobby's hero figure); "show" prints
## a WEBSHOW line (see _show_state);
## "touch" prints a WEBTOUCH line of what touch has done (see _touch_state); "scroll" prints a WEBSCROLL line of the
## page's height and the height it is shown in. For the look check (tests/godot/look-check.cjs), which are not a
## player's: "look:<stage>" starts a fight there, "crowd:<n>" adds n foes, "master" calls the stage's master now,
## "rival:<hero>" sends a rival copying hero <hero>, "masters" prints a WEBMASTER line (the masters' and rivals'
## figures drawn as models, the master's clip, and their loaders: files come, failed, the longest step one took),
## "volley" fires a shot of every look and puts a status on four foes; for the swarm check (tests/godot/swarm-check.cjs)
## "swarm" begins the Swarm event and "mend" puts the heroes' health back to full; for the
## tutorial check (tests/godot/tutorial-check.cjs) "tutor" prints a WEBTUTOR line, "level" gives a level-up, "spoils" Jade, stones and merit seals, and
## "where:ring" and "where:coach" are the tutorial's ring and words. Each prints a WEBCALL line. Those that are
## not a player's (look, crowd, master, rival, volley, lookset, swarm, mend, level, spoils) work only in a build made for the checks (the
## "Web checks" export preset, feature look_probe) or a debug build: in the players' build they do nothing.
func _call(args: Array) -> void:
	var cmd: String = str(args[0]) if args.size() > 0 else ""
	var l: Lobby = main.menu
	if not checks_allowed() and _for_checks(cmd):
		print("WEBCALL %s refused: not a build for the checks" % cmd)
		return
	match cmd:
		"save_page":
			main.handle_key(KEY_9)
		"download":
			LobbySaves.download_file(l)
		"pick":
			WebFiles.pick(l)
		"confirm":
			if l.dialog_open() and not l.dialog_buttons.is_empty():
				l.dialog_buttons[0].pressed.emit()
		"cloud":
			# The cloud sync's state, for tests/godot/cloud-check.cjs.
			var c: CloudSync = main.cloud
			if c == null:
				print("WEBCLOUD none")
			else:
				print("WEBCLOUD on=%s ready=%s session=%s number=%s revision=%s syncing=%s only=%s title=%s msg=%s" % [c.on, c.ready,
						c.session if c.session != "" else "-", JsNum.num_text(c.number), JsNum.num_text(c.revision), c.syncing,
						c.cloud_only, CloudRules.title(c.number), c.message])
		"gate":
			# The developers' test build's gate, for tests/godot/cloud-check.cjs.
			var gt: DevGate = main.gate
			print("WEBGATE locked=%s shown=%s lobby=%s text=%s" % [main.dev_locked, gt != null and gt.visible, l.visible,
					gt.body.text.replace("\n", " | ") if gt != null else "-"])
		"dialog_text":
			var names: PackedStringArray = PackedStringArray()
			for b: Button in l.dialog_buttons:
				names.append(b.text + (" [primary]" if b.theme_type_variation == &"PrimaryButton" else ""))
			print("WEBDIALOG " + l.dialog_body.text.replace("\n", " | ") + " || buttons=" + " / ".join(names))
		"touch_save":
			# For the cloud check: the account written as it is (only its save stamp changes), as any account
			# action writes it (a refused write is told as one is).
			if not main.cloud_write():
				main.save_failed()
		"bench":
			_bench()
		"help":
			l.help()
		"result":
			# For screenshots of the results (tests/godot/style-shots.cjs): ends the run as the pause menu's "End run"
			# does, then shows the results.
			if main.fight != null and main.run_open:
				main.end_run()
				main.hud.hide_pause()
				main.hud.hide_cards()
				main.state = GameMain.State.RESULT
				main.tutor.run_ended()
				main.hud.show_result(main.fight, main.banked, main.account, main.tutor.guided)
		"salvage_item":
			var worn: Array[Dictionary] = AccountGear.equipped(main.account)
			for v: Variant in main.account.get("bag", []):
				if not (v is Dictionary):
					continue
				var it: Dictionary = v
				var asks: bool = AccountNum.f(it.get("rarity", 0.0)) >= 3.0
				if asks and not worn.has(it) and not AccountNum.truthy(it.get("locked", null)):
					var id: float = AccountNum.f(it.get("id", 0.0))
					l.open_page("armory")
					LobbyArmory.open_item(l, id)
					LobbyArmory.salvage(l, id)
					break
		"touch":
			print("WEBTOUCH " + _touch_state())
		"show":
			print("WEBSHOW " + _show_state())
		"figure":
			# The fight's hero: its model (or "-" while the capsule stands in) and the clip it plays.
			var fg: HeroFigure = main.world.figure
			print("WEBFIGURE model=%s clip=%s" % [fg.file if fg.has_model() else "-", fg.active if fg.active != "" else "-"])
		"master":
			# For the look check (tests/godot/look-check.cjs): the stage's master arrives at the next step.
			if main.fight != null:
				main.fight.set_master_at(main.fight.time())
		"swarm":
			# For the swarm check (tests/godot/swarm-check.cjs): the Swarm event begins now (its warning first).
			if main.fight != null and main.fight.ev == null:
				StageEvents.begin(main.fight, "swarm")
		"mend":
			# For the swarm check: the hero's health back to full, so the crowd stays up for the measurement.
			if main.fight != null:
				for h: FightHero in main.fight.heroes:
					h.hp = h.stats.get_stat("max")
		"masters":
			var mv: MasterView = main.world.masters
			var clip: String = "-"
			for r: MasterView.Rig in mv._all_rigs():
				if r.body != null:
					clip = r.body.active
			var bl: HeroModels = mv.bosses
			print("WEBMASTER shown=%d clip=%s came=%d failed=%d loading=%d worst_ms=%.1f rivals_came=%d" % [
					mv.shown_models, clip, bl.arrived_n if bl != null else 0, bl.failed_n if bl != null else 0,
					bl.loading() if bl != null else 0, bl.arrive_worst_ms if bl != null else 0.0,
					mv.heroes.arrived_n if mv.heroes != null else 0])
		"coop":
			print("WEBCOOP " + _coop_state())
		"scroll":
			# Whether the page shown needs scrolling: its content's height against the scroll box's (view units).
			print("WEBSCROLL page=%s content=%d view=%d" % [l.page, roundi(l.body.size.y), roundi(l.scroll.size.y)])
		_:
			if cmd.begins_with("where:"):
				print("WEBWHERE %s view=%s rect=%s" % [cmd.substr(6), _size(), _where(cmd.substr(6))])
			elif cmd.begins_with("page:"):
				l.open_page(cmd.substr(5))
			elif cmd.begins_with("look:"):
				# For the look check: a fight on stage <n> (0 to 5) with the first hero, who cannot fall, on a fixed
				# seed (the check picks the level-up cards).
				main.extra_mods = [["max", "=", float(100000000)]]
				main.start_fight(0, clampi(int(cmd.substr(5)), 0, 5), 0, 7)
				main.extra_mods = []
			elif cmd.begins_with("walk:"):
				# For the co-op check (tests/godot/coop-web.cjs): the hero walks this way by itself and takes first cards.
				var way: PackedStringArray = cmd.substr(5).split(",")
				main.scripted = true
				main.script_move = Vector2(way[0].to_float(), way[1].to_float())
				if main.state == GameMain.State.CHOOSING:
					main.choose(0)
			elif cmd.begins_with("swarm_at:"):
				# For the co-op check (tests/godot/coop-web.cjs --swarm): the Swarm's moment, in fight seconds. Every game
				# of the party is told the same before that moment, so their fights stay the same.
				if main.fight != null:
					main.fight.swarm_at = cmd.substr(9).to_float()
			elif cmd.begins_with("join:"):
				main.online.join(cmd.substr(5))
			elif cmd.begins_with("lookset:"):
				# For tuning the look by eye: lookset:<what>=<number> (post, exposure, glow, zoom: the camera's distance
				# times the number, ink: the foes' outline 0 off, sink: how far
				# the outline is sunk behind them).
				var kv: PackedStringArray = cmd.substr(8).split("=")
				if kv.size() == 2:
					var w: WorldView = main.world
					var v: float = kv[1].to_float()
					match kv[0]:
						"post":
							w.post.rect.visible = v > 0.5
						"exposure":
							for m: ShaderMaterial in w.look_mats:
								m.set_shader_parameter("l_expo", v)
						"glow":
							w.env.glow_enabled = v > 0.5
						"zoom":
							w.zoom = clampf(v, 0.1, 2.0)
						"ink":
							for k: Variant in w.crowd.kinds:
								var kd: FoeCrowd.Kind = w.crowd.kinds[k]
								for i: int in kd.mats.size():
									kd.mats[i].next_pass = kd.inks[i] if v > 0.0 else null
									kd.inks[i].set_shader_parameter("push", 0.144 * v)
						"sink":
							for k: Variant in w.crowd.kinds:
								var kd: FoeCrowd.Kind = w.crowd.kinds[k]
								for m: ShaderMaterial in kd.inks:
									m.set_shader_parameter("sink", v)
			elif cmd.begins_with("rival:"):
				# For the look check: a rival copying hero <n> beside the hero.
				if main.fight != null:
					var h: FightHero = main.fight.mine()
					var rv: Foe = main.fight.spawn("rival", false, NAN, false, h.x + 160.0, h.y + 40.0)
					if rv != null:
						rv.look = clampi(int(cmd.substr(6)), 0, 6)
			elif cmd == "volley":
				# For the look check: a shot of every look in the table fanned out from the hero (and a lobbed
				# gourd), and burn, ice, venom and chill on the four nearest foes.
				if main.fight != null:
					var f: Fight = main.fight
					var h: FightHero = f.mine()
					var looks: Array = ViewData.part(ViewData.read(ShotView.DATA), "shots").keys()
					for i: int in looks.size():
						var id: String = str(looks[i])
						Arms.shoot(f, h, h.x, h.y, float(i) * TAU / float(looks.size()), 160.0, 2.0, 10.0, 0.0, id, 0, id)
					ArmsCommon.lob(f, h, h.x, h.y, h.x + 220.0, h.y + 60.0, 1.5, 20.0, "gourd", "gourd")
					var st: PackedStringArray = PackedStringArray(["burn", "ice", "venom", "chill"])
					var n: int = 0
					for e: Foe in f.foes:
						if n >= st.size():
							break
						if e.dead or e.gone or e.boss or not Afflict.track(f, e):
							continue
						e.statuses.put(st[n], 4.0, 9.0 if st[n] == "venom" else 1.0)
						n += 1
			elif cmd.begins_with("fx:"):
				# For the look check's pictures of the effects: fx:hits and fx:kills show a hit's and a kill's picture
				# on the twelve nearest foes (the view's own events: the fight does not change), fx:bursts a burst of
				# every colour, fx:<look> one art look at the hero and fx:looks:<from> twelve looks of the table from
				# <from> on in a ring, fx:zones the ten zone looks in a ring and fx:auras the hero's three auras; fx:hazards a storm, a quake, a
				# whirlpool and two fissures, fx:cast=<move> the master's wind-up, fx:ev=<id> an event's warning, fx:gust the wind,
				# fx:held and fx:held2 the held weapons;
				# fx:hold and fx:go stop and restart the effects' ageing, fx:age=<s> ages them by s seconds at once.
				if main.fight != null:
					_fx_show(cmd.substr(3))
			elif cmd.begins_with("crowd:"):
				# For the look check: <n> foes of every ordinary kind around the hero, every tenth an elite.
				if main.fight != null:
					var kinds: PackedStringArray = PackedStringArray(["bandit", "scout", "guard", "archer", "rider", "warden"])
					for i: int in clampi(int(cmd.substr(6)), 0, 400):
						main.fight.spawn(kinds[i % kinds.size()], i % 10 == 9)
			elif cmd == "tutor":
				# For the tutorial check: what the tutorial shows now.
				var tt: Tutorial = main.tutor
				print("WEBTUTOR mode=%d state=%d basic=%d tour=%d advised=%d pref=%s page=%s ring=%s coach=%s | hall=%s" % [tt.mode, main.state,
						tt.basic, tt.tour, main.hud._advised, main.settings.tutorial, l.page, l.coach_ring.visible and l.coach_ring.place().has_area(),
						main.hud.coach_title.text, l.coach_title.text if l.coach_box.visible else ""])
			elif cmd == "level":
				# For the tutorial check: a level-up now, and the hero kept from falling.
				if main.fight != null and main.state == GameMain.State.RUNNING:
					main.fight.mine().hp = main.fight.mine().stats.get_stat("max")
					Loot.queue_choice(main.fight, main.fight.mine(), "level")
			elif cmd == "spoils":
				# For the tutorial check: what a decent first run brings, so the tour has something to spend.
				if main.fight != null:
					main.fight.jade += 900.0
					main.fight.stones += 60
					main.fight.loot.append({"type": "merit", "n": 8})
			elif cmd.begins_with("dpress:"):
				# The open dialog's button whose text begins so.
				var db: Button = l.dialog_button(cmd.substr(7)) if l.dialog_open() else null
				if db != null and not db.disabled:
					db.pressed.emit()
			elif cmd.begins_with("gpress:"):
				# The developers' gate's button whose text begins so.
				var gb: Button = main.gate.find_button(cmd.substr(7)) if main.gate != null and main.gate.visible else null
				if gb != null:
					gb.pressed.emit()
			elif cmd.begins_with("press:"):
				var b: Button = l.find_button(cmd.substr(6))
				# As a click: a disabled button does nothing.
				if b != null and not b.disabled:
					b.pressed.emit()
	print("WEBCALL %s dialog=%s title=%s" % [cmd, l.dialog_open(), l.dialog_title.text])


## Whether this build may run the look check's commands: one exported for the checks, or a debug build.
static func checks_allowed() -> bool:
	return OS.has_feature("look_probe") or OS.is_debug_build()


## Whether cmd is one of the look check's commands, which no player could do.
static func _for_checks(cmd: String) -> bool:
	if cmd == "master" or cmd == "volley" or cmd == "touch_save" or cmd == "swarm" or cmd == "mend" or cmd == "level" or cmd == "spoils":
		return true
	for p: String in ["look:", "crowd:", "rival:", "lookset:", "fx:", "walk:", "join:", "swarm_at:"]:
		if cmd.begins_with(p):
			return true
	return false


## For screenshots of the results: the fight as a full run would leave it. The art levels, the damage by source, the loot
## and the graph's samples are made up here, and a build for the checks says so nowhere else.
func _as_if_ran(f: Fight) -> void:
	var ar: Armory = f.mine().armory
	var left: float = 412000.0
	for id: String in ["sword", "palm", "fan", "bell", "guqin", "spirit"]:
		if ar.weapons.size() < 6 and not ar.weapons.has(id):
			ar.weapons[id] = 3 + ar.weapons.size()
	for id: String in ["fang", "swift", "iron"]:
		ar.passives[id] = 3
	for id: Variant in ar.weapons:
		f.damage_by[id] = left
		f.damage_total += left
		left *= 0.55
	ar.awake["sword"] = true
	f.steps = roundi(302.0 / f.dt)
	f.jade += 640.0
	f.stones += 45
	f.kills += 1480
	f.elites += 9
	f.loot.append_array([{"type": "merit", "n": 30}, {"type": "shard", "n": 3, "own": true}, {"type": "page"}])
	var l: RunLog = main.hud.run_log
	l.clear()
	var sum: float = 0.0
	for i: int in 151:
		var at: float = 2.0 * float(i)
		l.t.append(at)
		l.damage.append(sum)
		l.health.append(clampf(0.75 + 0.3 * sin(at * 0.07) - at * 0.0008, 0.05, 1.0))
		sum += f.damage_total / 151.0 * (at / 150.0) * (1.0 + 0.5 * sin(at * 0.21))
	l.mark(64.0, "Bandit raid", {"mark": "events"}, false)
	l.mark(121.0, "Awakened: " + FightHud.art_name(f, "sword"), {"id": "sword"}, true)
	l.mark(188.0, "Swarm", {"mark": "events"}, false)
	l.mark(240.0, "The master came", {"mark": "master"}, true)
	l.mark(274.0, "Rose again (a life spent)", {"mark": "life"}, true)


func _fx_show(what: String) -> void:
	var f: Fight = main.fight
	var fx: FightFx = main.world.fx
	var h: FightHero = f.mine()
	var evs: Array[Dictionary] = []
	match what:
		"level":
			if main.state == GameMain.State.RUNNING:
				Loot.level_up(f, h)
		"ran":
			_as_if_ran(f)
		"pickups":
			# Space the two restored models apart, outside the hero's collection radius.
			for i: int in 3:
				var drop: Drop = Drop.new()
				drop.type = "chest" if i == 0 else "qi"
				drop.value = 10.0 if i == 2 else 1.0
				drop.x = h.x + (-175.0 if i == 0 else 120.0 + i * 45.0)
				drop.y = h.y + 65.0
				f.drops.append(drop)
		"hold":
			# The fight stops too (no level-up comes over the picture), without the pause menu.
			fx.hold = true
			if main.state == GameMain.State.RUNNING:
				main.state = GameMain.State.PAUSED
		"go":
			fx.hold = false
			if main.state == GameMain.State.PAUSED:
				main.state = GameMain.State.RUNNING
		_ when what.begins_with("age="):
			# Held effects aged by the given seconds at once (the picture of a moment in their lives).
			var dt: float = clampf(what.substr(4).to_float(), 0.0, 5.0)
			fx._age_fx(dt)
			fx._age_text(dt)
			fx._age_parts(dt)
			fx._age_decals(dt)
		"hits", "kills":
			var near: Array[Foe] = []
			for e: Foe in f.foes:
				if not e.dead and not e.gone:
					near.append(e)
			near.sort_custom(func(a: Foe, b: Foe) -> bool:
				return (a.x - h.x) * (a.x - h.x) + (a.y - h.y) * (a.y - h.y) < (b.x - h.x) * (b.x - h.x) + (b.y - h.y) * (b.y - h.y))
			for i: int in mini(12, near.size()):
				evs.append({"type": "hit" if what == "hits" else "kill", "foe": near[i], "hero": h, "amount": 20.0,
					"source": "sword", "quiet": true})
		"zones":
			# The ten zone looks in a ring around the hero, long-lived (the fight lays them, as its weapons do).
			var names: PackedStringArray = PackedStringArray(["wine", "dragonfire", "samadhi", "embers", "scorch",
				"petals", "sigil", "ink", "inkheavy", "inkfire"])
			for i: int in names.size():
				var a: float = float(i) * TAU / float(names.size())
				Arms.zone(f, h, h.x + cos(a) * 230.0, h.y + sin(a) * 230.0 * 0.75, 55.0, 30.0, 0.5, 0.0, "brush", names[i])
		"auras":
			# The solar pillar's aura, the Golden Bell and a full Dancer's Rhythm on the hero.
			h.armory.fused["pillar"] = true
			h.armory.passives["goldbell"] = 1
			h.armory.passives["rhythm"] = 1
			h.flow = 1.0
		"hazards":
			# A storm shell on its way, a quake ring, a whirlpool, a frost fissure waiting and one struck.
			var st: Attack = Attack.new()
			st.shape = Attack.Shape.STORM
			st.x = h.x - 260.0
			st.y = h.y - 120.0
			st.r = 80.0
			st.life = 0.6
			st.max_life = 1.35
			st.peak = 420.0
			st.look = "fire"
			f.attacks.append(st)
			var q: Attack = Attack.new()
			q.shape = Attack.Shape.RING
			q.x = h.x
			q.y = h.y
			q.r = 170.0
			q.max_r = 560.0
			q.band = 18.0
			f.attacks.append(q)
			var wh: Attack = Attack.new()
			wh.shape = Attack.Shape.AREA
			wh.x = h.x + 280.0
			wh.y = h.y - 60.0
			wh.r = 150.0
			wh.core = 46.0
			wh.life = 2.0
			f.attacks.append(wh)
			for k: int in 2:
				var c: Attack = Attack.new()
				c.shape = Attack.Shape.SPOKES
				c.x = h.x - 40.0
				c.y = h.y + 200.0
				c.n = 4
				c.angle = 0.3 + k * PI / 4.0
				c.length = 620.0
				c.width = 30.0
				c.life = 0.2
				c.delay = 0.5 * k
				f.attacks.append(c)
		"shells":
			# A falling storm shell of every look, eight tenths of the way down, in a row before the hero.
			var looks: PackedStringArray = PackedStringArray(["fire", "spout", "ice", "arrows"])
			for i: int in looks.size():
				var sh: Attack = Attack.new()
				sh.shape = Attack.Shape.STORM
				sh.x = h.x - 300.0 + 200.0 * i
				sh.y = h.y + 120.0
				sh.ox = 120.0
				sh.oy = -60.0
				sh.r = 70.0
				sh.life = 0.27
				sh.max_life = 1.35
				sh.peak = 300.0
				sh.look = looks[i]
				f.attacks.append(sh)
		"held", "held2":
			# The held weapons: swords, hammers, clones, the awakened knives' ring, Iron Tempest and the bird; held2
			# awakens the swords, hammers and clones and adds Myriad Swords and Eclipse.
			for id: String in ["spirit", "hammer", "shade", "knives"]:
				h.armory.weapons[id] = 5
			h.armory.awake["knives"] = true
			h.armory.fused["tempest"] = true
			h.armory.fused["vermilion"] = true
			if what == "held2":
				for id: String in ["spirit", "hammer", "shade"]:
					h.armory.awake[id] = true
				h.armory.fused["myriad"] = true
				h.armory.fused["eclipse"] = true
		"gust":
			f.gust_on = true
			f.gust_t = 3.0
			f.gust_dx = 0.8
			f.gust_dy = 0.6
		_ when what.begins_with("cast="):
			# The master (called with "master" first) winding up the given move, six tenths through.
			for e: Foe in f.foes:
				if e.boss and not e.dead and not e.gone:
					var move: String = what.substr(5)
					var sp: Dictionary = e.spec.duplicate()
					sp["attack"] = move
					e.spec = sp
					e.wind_max = 1.0
					e.wind = 0.4
					e.move_a = atan2(h.y - e.y, h.x - e.x)
					e.move_x = h.x + (170.0 if move == "blink" else 0.0)
					e.move_y = h.y
					if move == "cross":
						e.move_x = e.x
						e.move_y = e.y
					var offs: Array[int] = [0, 1]
					e.lanes = f.lanes_at(h, e.move_a + PI / 2.0, offs)
					break
		_ when what.begins_with("ev="):
			# A stage event begins (its warning), its spot beside the hero.
			StageEvents.begin(f, what.substr(3))
			f.ev.spot_x = h.x + 160.0
			f.ev.spot_y = h.y - 40.0
		"bursts":
			var ids: PackedStringArray = PackedStringArray(["ward", "revive", "chest", "vortex", "talisman", "elite_kill"])
			for i: int in ids.size():
				var a: float = float(i) * TAU / float(ids.size())
				fx._burst_ev(ids[i], h.x + cos(a) * 260.0, h.y + sin(a) * 200.0)
		_:
			var ids: Array = []
			if what.begins_with("looks:"):
				var all: Array = fx.looks.keys()
				var from: int = all.find(what.substr(6))
				for i: int in range(maxi(0, from), mini(all.size(), maxi(0, from) + 12)):
					ids.append(all[i])
			else:
				ids.append(what)
			for i: int in ids.size():
				var a: float = float(i) * TAU / float(ids.size())
				var d: float = 0.0 if ids.size() == 1 else 330.0
				var x: float = h.x + cos(a) * d
				var y: float = h.y + sin(a) * d * 0.75
				var k: Variant = fx.looks.get(ids[i])
				var r: float = (k as FightFx.Look).r if k is FightFx.Look else 0.0
				var half: float = (k as FightFx.Look).half if k is FightFx.Look else 0.0
				# As the browser game's check passes them: a lash turns the positive way (its x2) and a fan is 0.9 wide.
				var lash: bool = k is FightFx.Look and (k as FightFx.Look).draw in [ArtLooks.RIBBON, ArtLooks.AURORA]
				evs.append({"type": "vfx", "foe": null, "hero": null, "amount": r if r > 0.0 else 120.0,
					"source": str(ids[i]), "x": x, "y": y, "a": a + 0.6, "half": half if half > 0.0 else 0.9,
					"x2": 1.0 if lash else x + 140.0, "y2": y - 60.0})
	if not evs.is_empty():
		fx.take(f, evs)


## The fight suites' two heaviest crowd scenes, stepped in the browser with no drawing, so the web build's fight
## speed can be set beside the desktop's INFO lines: stage 1 to the master at 3:00 with an unarmed hero that cannot
## fall (test_fight's crowd test, up to about 160 foes), and stage 6 at Tribulation 5 with storms and events for
## 180 s (test_stage_events' speed test), both at the JavaScript game's 3:00 pace so the numbers compare with the
## earlier ones. Prints WEBBENCH lines.
func _bench() -> void:
	var f: Fight = Fight.new(11, 0, 0, [["max", "=", float(1000000000)]])
	f.use_js_pace()
	for h: FightHero in f.heroes:
		h.armory.weapons.clear()
	var most: int = 0
	var worst: int = 0
	var t0: int = Time.get_ticks_usec()
	while f.master == null and f.steps < 200 * 60:
		var a: float = float(f.steps) / float(240)
		f.set_move(0, DetMathV8.cos_v8(a), DetMathV8.sin_v8(a))
		var s0: int = Time.get_ticks_usec()
		f.step()
		worst = maxi(worst, Time.get_ticks_usec() - s0)
		most = maxi(most, f.foes.size())
	var us: int = Time.get_ticks_usec() - t0
	print("WEBBENCH crowd: %d steps of stage 1, %.3f ms a step, worst %.2f ms, up to %d foes" % [f.steps,
			us / float(1000) / f.steps, worst / float(1000), most])
	var g: Fight = Fight.new(2026, 5, 5)
	g.use_js_pace()
	most = 0
	worst = 0
	t0 = Time.get_ticks_usec()
	while g.time() < float(180) and g.result == "":
		var s1: int = Time.get_ticks_usec()
		g.step()
		worst = maxi(worst, Time.get_ticks_usec() - s1)
		g.mine().hp = g.mine().stats.get_stat("max")
		most = maxi(most, g.foes.size())
	us = Time.get_ticks_usec() - t0
	print("WEBBENCH storms: %d steps of stage 6 at Tribulation 5, %.3f ms a step, worst %.2f ms, up to %d foes" % [
			g.steps, us / float(1000) / g.steps, worst / float(1000), most])


func _process(_delta: float) -> void:
	var now: int = Time.get_ticks_usec()
	if _last_us > 0:
		var us: int = now - _last_us
		_frames += 1
		_frame_us += us
		_frame_max = maxi(_frame_max, us)
		if us > SLOW_US:
			print("WEBSLOW frame_ms=%.1f state=%s fight_s=%.2f" % [us / 1000.0, GameMain.State.keys()[main.state],
					main.fight.time() if main.fight != null else 0.0])
	else:
		_win_start = now
	_last_us = now
	if main.state != _state:
		_state = main.state
		print("WEBSTATE %s" % GameMain.State.keys()[_state])
	if not _ready_told and main.state == GameMain.State.MENU and not main.warming() and main.menu.visible:
		_ready_told = true
		print("WEBREADY lobby takes input ms=%d" % Time.get_ticks_msec())
	if not _warm_told and _ready_told and main.world.warming == 0:
		_warm_told = true
		print("WEBWARM the world's shaders are ready ms=%d" % Time.get_ticks_msec())
	if not _show_told and main.menu != null and main.menu.showcase.live() and main.menu.showcase.steps > 0:
		_show_told = true
		print("WEBSHOW first " + _show_state())
	if main.driver != _driver:
		_driver = main.driver
		_steps0 = _driver.steps_run if _driver != null else 0
		_step_us0 = _driver.step_us if _driver != null else 0
	if now - _win_start < EVERY_US or _frames == 0:
		return
	var steps: int = 0
	var step_us: int = 0
	var step_max: int = 0
	if _driver != null:
		steps = _driver.steps_run - _steps0
		step_us = _driver.step_us - _step_us0
		step_max = _driver.step_us_max
		_steps0 = _driver.steps_run
		_step_us0 = _driver.step_us
		_driver.step_us_max = 0
	var f: Fight = main.fight
	print("WEBSTAT state=%s fight_s=%.1f frames=%d frame_avg_ms=%.2f frame_max_ms=%.1f steps=%d step_avg_ms=%.3f step_max_ms=%.3f world_ms=%.3f foes=%d" % [
		GameMain.State.keys()[main.state], f.time() if f != null else 0.0, _frames, _frame_us / 1000.0 / _frames,
		_frame_max / 1000.0, steps, step_us / 1000.0 / steps if steps > 0 else 0.0, step_max / 1000.0,
		main.world.last_ms if main.world != null else 0.0, f.alive_count() if f != null else 0])
	if main.world != null and main.world.prof_frames > 0:
		var w: WorldView = main.world
		var parts: PackedStringArray = PackedStringArray()
		for i: int in w.prof.size():
			parts.append("%s=%.2f" % [WorldView.PROF_NAMES[i], float(w.prof[i]) / 1000.0 / w.prof_frames])
			w.prof[i] = 0
		w.prof_frames = 0
		parts.append("draws=%d objects=%d ribbon_kb=%.0f" % [
			int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)),
			int(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME)),
			float(w.art.sent_bytes) / 1024.0 if w.art != null else 0.0])
		print("WEBPROF " + " ".join(parts))
	_sound_line()
	_win_start = now
	_frames = 0
	_frame_us = 0
	_frame_max = 0


func _sound_line() -> void:
	var mx: SoundMixer = main.sound
	var mu: MusicPlayer = main.music
	if mx == null or mu == null:
		return
	var rec: String = "-"
	for pc: MusicPlayer.Piece in mu.pieces:
		if pc.dead < 0.0 and pc.rec != null:
			rec = pc.rec_name
	print("WEBSOUND voices=%d playing=%d stolen=%d renders=%d render_ms=%.0f warm_left=%d mixer_ms=%.3f music_ms=%.3f notes=%d recording=%s warm_worst_ms=%.1f note_worst_ms=%.1f arrive_worst_ms=%.1f unready=%d notes_skipped=%d" % [
		mx.plays, mx.active(), mx.stolen, mx.renders + mu.renders, mx.render_ms + mu.render_ms, mx.warm_left(),
		mx.tick_us / 1000.0 / maxi(1, mx.ticks), mu.tick_us / 1000.0 / maxi(1, mu.ticks), mu.notes_played, rec,
		mx.warm_worst_ms, mu.note_worst_ms, mu.arrive_worst_ms, mx.unready, mu.skipped])


## The lobby's figure: where it stands, whether its model is shown, which, how long the model took to read and
## build (ms) and the longest step of that one frame held, the figure's slowest step, its turn, models had and failed,
## downloads cut off.
func _show_state() -> String:
	var sc: HeroShowcase = main.menu.showcase
	var hm: HeroModels = sc.models
	return "kind=%s live=%s hero=%d file=%s parse_ms=%.1f build_ms=%.1f arrive_worst_ms=%.1f step_worst_ms=%.2f steps=%d yaw=%.3f arrived=%d failed=%d cut=%d ms=%d" % [
		sc.kind if sc.kind != "" else "-", sc.live(), sc.hero, sc.model.file if sc.model != null else "-", hm.last_parse_ms,
		hm.last_build_ms, hm.arrive_worst_ms, sc.step_worst_ms, sc.steps, sc.yaw, hm.arrived_n, hm.failed_n, hm.cut_n,
		Time.get_ticks_msec()]


func _size() -> String:
	var v: Vector2 = main.get_viewport().get_visible_rect().size
	return "%d,%d" % [roundi(v.x), roundi(v.y)]


## The rectangle (x,y,w,h in the view's units) of what the touch check wants to tap, or "none".
func _where(what: String) -> String:
	var r: Rect2 = Rect2()
	var hud: FightHud = main.hud
	if what == "pad:dash":
		var c: Vector2 = FightHud.TouchPad.dash_at(hud.pad_size())
		r = Rect2(c - Vector2(20.0, 20.0), Vector2(40.0, 40.0))
	elif what == "pad:pause":
		r = FightHud.TouchPad.pause_rect(hud.pad_size())
	elif what == "equipped":
		if not hud.build_bar.equipped.is_empty():
			r = (hud.build_bar.equipped.values()[0] as Control).get_global_rect()
	elif what.begins_with("inspect:") and hud.readout.is_visible_in_tree():
		var tab: Button = hud.readout.buttons.get(what.substr(8))
		if tab != null and tab.is_visible_in_tree():
			r = tab.get_global_rect()
	elif what.begins_with("card:"):
		var i: int = what.substr(5).to_int()
		if i >= 0 and i < hud.card_buttons.size() and hud.card_buttons[i].is_visible_in_tree():
			r = hud.card_buttons[i].get_global_rect()
	elif what.begins_with("nav:"):
		var nb: Variant = main.menu.nav_buttons.get(what.substr(4), null)
		if nb is Button and (nb as Button).is_visible_in_tree():
			r = (nb as Button).get_global_rect()
	elif what.begins_with("hero:"):
		var hi: int = what.substr(5).to_int()
		var hb: Array[Button] = main.menu.hero_buttons
		if hi >= 0 and hi < hb.size() and hb[hi].is_visible_in_tree():
			r = hb[hi].get_global_rect()
	elif what == "figure":
		var g: Control = main.menu.showcase.grip
		if g.is_visible_in_tree():
			r = g.get_global_rect()
	elif what == "bag" and main.menu.gear_bag != null:
		r = main.menu.gear_bag.get_global_rect()
	elif what == "details" and main.menu.gear_details != null:
		r = main.menu.gear_details.get_global_rect()
	elif what.begins_with("item:"):
		var item: Button = main.menu.gear_buttons.get(what.substr(5).to_float()) as Button
		if item != null:
			r = item.get_global_rect()
	elif what == "meridian" or what.begins_with("meridian:"):
		var stage: LobbyChart.Stage = main.menu.chart_stage as LobbyChart.Stage
		if is_instance_valid(stage) and stage.is_visible_in_tree() and main.menu.chart_layer == "":
			var owned: Dictionary = MeridianChart.owned_set(main.menu.account)
			for button: Button in stage.buttons:
				var id: String = str(button.get_meta("chart_id"))
				var pick: bool = LobbyChart.buyable(main.menu.account, id, owned) if what == "meridian" else what == "meridian:" + id
				if pick and stage.get_global_rect().has_point(button.get_global_rect().get_center()):
					r = button.get_global_rect()
					break
	elif what == "chart":
		var st: Control = main.menu.chart_stage
		if st != null and is_instance_valid(st) and st.is_visible_in_tree():
			r = st.get_global_rect()
	elif what == "slider":
		var sliders: Array[Control] = []
		_shown(main, func(n: Node) -> bool: return n is HSlider, sliders)
		if not sliders.is_empty():
			r = sliders[0].get_global_rect()
	elif what == "ring":
		# What the tutorial's ring goes round.
		r = main.menu.coach_ring.place()
	elif what == "coach":
		r = main.hud.coach_box.get_global_rect() if main.hud.coach_box.is_visible_in_tree() else main.menu.coach_box.get_global_rect()
	elif what.begins_with("button:"):
		var text: String = what.substr(7)
		var buttons: Array[Control] = []
		_shown(main, func(n: Node) -> bool: return n is Button and (n as Button).text.begins_with(text), buttons)
		if not buttons.is_empty():
			r = buttons[buttons.size() - 1].get_global_rect()
	if r.size == Vector2.ZERO:
		return "none"
	return "%d,%d,%d,%d" % [roundi(r.position.x), roundi(r.position.y), roundi(r.size.x), roundi(r.size.y)]


## The shown controls under n for which test is true, in drawing order (the last is drawn on top).
func _shown(n: Node, test: Callable, out: Array[Control]) -> void:
	for c: Node in n.get_children():
		if c is CanvasItem and not (c as CanvasItem).visible:
			continue
		if c is CanvasLayer and not (c as CanvasLayer).visible:
			continue
		if c is Control and (c as Control).is_visible_in_tree() and test.call(c) == true:
			out.append(c as Control)
		_shown(c, test, out)


## What touch has done, for the touch check: whether it is in use, the state, the page, the chart's view, the page's
## and the open dialog's scroll, the hero's place, the stick, the "turn sideways" hint, Wind Step's charges and the
## settings' volumes.
func _touch_state() -> String:
	var l: Lobby = main.menu
	var parts: PackedStringArray = PackedStringArray()
	parts.append("used=%s" % main.touch.used)
	parts.append("state=%d" % main.state)
	parts.append("page=%s" % l.page)
	parts.append("item=%d" % int(l.item_id))
	parts.append("bag_scroll=%d" % (l.gear_bag.scroll_vertical if l.gear_bag != null else 0))
	parts.append("meridians=%d" % MeridianChart.owned_set(l.account).size())
	parts.append("chart=%.4f,%.1f,%.1f" % [l.chart_view.z, l.chart_view.x, l.chart_view.y])
	parts.append("scroll=%d" % (l.scroll.scroll_vertical if l.scroll != null and is_instance_valid(l.scroll) else -1))
	if l.scroll != null and is_instance_valid(l.scroll):
		var bar: VScrollBar = l.scroll.get_v_scroll_bar()
		parts.append("scroll_top=%d" % roundi(bar.max_value - bar.page))
	parts.append("dialog=%s" % l.dialog_open())
	parts.append("yaw=%.3f" % l.showcase.yaw)
	parts.append("hero_pick=%d" % l.hero)
	if main.fight != null:
		var h: FightHero = main.fight.mine()
		parts.append("readout=%s" % main.hud.readout.is_visible_in_tree())
		if main.hud.readout.is_visible_in_tree():
			parts.append("inspected=%s" % main.hud.readout.selected_id)
		parts.append("hero=%.2f,%.2f" % [h.x, h.y])
		parts.append("charges=%d" % h.charges)
		parts.append("cool=%.3f" % h.cool)
	parts.append("stick=%s" % main.touch.stick_on)
	parts.append("turn=%s" % (main.turn_hint != null and main.turn_hint.visible))
	if main.settings != null:
		parts.append("master=%.3f" % main.settings.master)
	return " ".join(parts)


## The co-op check's line: the connection, the party and the fight.
func _coop_state() -> String:
	var o: Online = main.online
	var c: CoopGame = main.coop
	var fight: String = "none"
	if c != null and c.begun:
		fight = "steps=%d waiting=%d waits=%d choosing=%d foes=%d time=%.1f" % [c.run.fight.steps, c.driver.waiting_steps(), c.driver.taken,
				c.run.choosing.size(), c.run.fight.foes.size(), c.run.fight.time()]
	return "on=%s room=%s players=%d state=%d build=%s fight: %s" % [o.link.on(), str(o.room.get("code", "-")),
			(o.room.get("players", []) as Array).size(), main.state, Online.build().left(8), fight]
