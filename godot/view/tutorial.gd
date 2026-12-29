class_name Tutorial
extends RefCounted
## The tutorial for a new player: a first run on stage 1 with a coach (what to press, which card to take and why, up
## to the first awakening and union: TutorialPlan), then a short tour of the Sect Hall (the Meridian Chart, gear and
## slot upgrades), however the run ended. It can be skipped at any moment and played again from How to play.
## The words are data/view/tutorial.json. It reads the fight and the account and changes neither; the one rule it
## asks for is Armory.guided (a wanted art is always in the hand). How far the player is, is a preference on this
## device (GameSettings.tutorial), not part of the save.

## OFF: nothing shows. RUN: the guided run. HALL: the tour of the Sect Hall.
enum Mode { OFF, RUN, HALL }

const WORDS: String = "res://data/view/tutorial.json"
## The basics taught first, in order, and how long one waits for the player before the next (seconds of the fight).
const BASICS: Array[String] = ["move", "dash", "qi"]
const BASIC_SECS: float = 40.0
## How far the hero must walk for "move" (world units), and how long a lesson stays (seconds of the fight).
const WALK: float = 220.0
const LESSON_SECS: float = 9.0
const SHORT_SECS: float = 7.0
## The tour's steps, in order.
const TOUR: Array[String] = ["chart", "point", "armory", "equip", "slot", "go"]

static var _words: Dictionary = {}

var main: GameMain
var mode: int = Mode.OFF
## The run now fought (or just ended) is the tutorial's.
var guided: bool = false
## The place in BASICS and in TOUR.
var basic: int = 0
var tour: int = 0
## The question is open now, and was asked since the game opened (it is asked once).
var offering: bool = false
var offered: bool = false

var _basic_t: float = 0.0
var _walked: float = 0.0
var _last: Vector2 = Vector2.INF
var _lessons: Array[Dictionary] = []
var _told: Dictionary = {}
var _first_hand: bool = true
## The goal's words and what they were made from (they change with a pick, a banish or the master, not every frame).
var _goal: PackedStringArray = PackedStringArray()
var _goal_of: Array = []
## The tour's step as it began: the chart's points, what is worn and the slots' levels, to see the step done.
var _was: Array = []


func _init(m: GameMain) -> void:
	main = m


## The words of data/view/tutorial.json: word("goals", "awaken", "title").
static func word(a: String, b: String = "", c: String = "") -> String:
	if _words.is_empty():
		var p: JsJson.Parsed = JsJson.parse(FileAccess.get_file_as_string(WORDS))
		if p == null or not p.ok or not (p.value is Dictionary):
			push_error("Tutorial: %s could not be read" % WORDS)
			_words = {"": ""}
		else:
			_words = p.value
	var v: Variant = _words
	for k: String in [a, b, c]:
		if k == "":
			break
		v = (v as Dictionary).get(k, "") if v is Dictionary else ""
	return GameFont.shown(str(v)) if v is String else ""


## The text of a step or lesson, for keys or for touch.
func _said(a: String, b: String) -> String:
	var t: String = word(a, b, "touch") if main.touch.used else ""
	return t if t != "" else word(a, b, "text")


# ---------------------------------------------------------------- starting and stopping

## Whether a player should be asked now: at the open lobby with nothing else up, on an account that never played, once.
## A cloud account that is still being read is waited for: it may hold progress. A player whose save could not be read,
## or who has progress in the cloud or on the old site, is not new.
func may_offer() -> bool:
	return mode == Mode.OFF and _new_player() and not offered and main.state == GameMain.State.MENU \
			and not main.dev_locked and not main.warming() and not main.menu.dialog_open()


func _new_player() -> bool:
	return main.store != null and main.settings != null and main.settings.tutorial == "" \
			and main.store.held == "" and main.store.status != "unreadable" and SaveImport.is_empty(main.account) \
			and (main.cloud == null or (main.cloud.settled() and not main.cloud.elsewhere))


func offer() -> void:
	offering = true
	offered = true
	main.menu.open_dialog(word("offer", "eyebrow"), word("offer", "title"), word("offer", "text"),
			[[word("offer", "play"), start, "primary"], [word("offer", "skip"), skip, ""]])


## The guided run on stage 1 with the hero chosen in the Courtyard, or the first hero while that one is locked.
func start() -> void:
	offering = false
	mode = Mode.RUN
	basic = 0
	_first_hand = true
	_told = {}
	main.start_fight(main.menu.hero if main.menu.is_hero_open(main.menu.hero) else 0, 0, 0)


## No more of it, now or later (How to play still offers it).
func skip() -> void:
	offering = false
	mode = Mode.OFF
	_keep("done")
	if guided and main.fight != null:
		main.fight.heroes[0].armory.guided = false
	guided = false
	if main.hud != null:
		main.hud.coach("", "")
		main.hud.advise(-1, "")
		if main.state == GameMain.State.CHOOSING:
			main.redraw_cards()
	if main.menu != null:
		main.menu.coach("", "", "")


func _keep(v: String) -> void:
	if main.settings != null:
		main.settings.set_tutorial(v)


## GameMain.start_fight made fight f (from: the Ascent's checkpoint, or -1).
func run_began(f: Fight, from: int) -> void:
	main.menu.coach("", "", "")
	guided = mode == Mode.RUN and f.stage_index == 0 and from < 0
	if mode == Mode.RUN and not guided:
		mode = Mode.OFF
	if mode == Mode.HALL and TOUR[tour] == "go":
		# The tour's last step is to begin a run.
		mode = Mode.OFF
		tour = 0
		_keep("done")
	_basic_t = 0.0
	_walked = 0.0
	_last = Vector2.INF
	_lessons.clear()
	_goal_of = []
	if guided:
		f.heroes[0].armory.guided = true
		_coach(f)


## GameMain.restart: the same run again keeps its coach.
func again() -> void:
	if guided:
		mode = Mode.RUN


## The guided run ended (its results show) or was left: the Sect Hall's part is next, also after a reload.
func run_ended() -> void:
	if mode != Mode.RUN or not guided:
		return
	mode = Mode.HALL
	tour = 0
	_was = []
	_keep("hall")


## GameMain.show_menu: back at the lobby. ran: a run was on.
func at_menu(ran: bool) -> void:
	if ran:
		run_ended()
	elif mode == Mode.RUN:
		mode = Mode.OFF
	guided = false


# ---------------------------------------------------------------- the run

## What a step's events teach (GameMain gives them with the HUD's).
func hear(f: Fight, evs: Array[Dictionary]) -> void:
	if mode != Mode.RUN or not guided:
		return
	for ev: Dictionary in evs:
		var src: String = str(ev["source"])
		match str(ev["type"]):
			"dash":
				if basic == 1:
					_next_basic()
			"awaken":
				_teach("awaken", FightHud.art_name(f, src), LESSON_SECS)
			"union":
				_teach("union", FightHud.art_name(f, src), LESSON_SECS)
			"elite":
				_teach("elite", "", SHORT_SECS)
			"event_warn":
				_teach("event", "", SHORT_SECS)


## Each lesson is told once a tutorial.
func _teach(id: String, what: String, secs: float) -> void:
	if _told.has(id):
		return
	_told[id] = true
	var title: String = word("lessons", id, "title")
	_lessons.append({"title": title % what if what != "" else title, "text": _said("lessons", id), "left": secs})


func _next_basic() -> void:
	basic += 1
	_basic_t = 0.0


## A frame of the run, dt seconds of it.
func run_frame(f: Fight, dt: float) -> void:
	if mode != Mode.RUN or not guided:
		return
	var h: FightHero = f.heroes[0]
	var at: Vector2 = Vector2(h.x, h.y)
	if _last != Vector2.INF:
		_walked += _last.distance_to(at)
	_last = at
	_basic_t += dt
	if basic < BASICS.size():
		if (basic == 0 and _walked >= WALK) or (basic == 2 and h.level > 1) or _basic_t >= BASIC_SECS:
			_next_basic()
	elif h.hp < h.stats.get_stat("max") * 0.4:
		_teach("hurt", "", SHORT_SECS)
	if not _lessons.is_empty():
		var left: float = _lessons[0]["left"]
		_lessons[0]["left"] = left - dt
		if left - dt <= 0.0:
			_lessons.remove_at(0)
	_coach(f)


## The coach's words now: a lesson, else the basics, else the goal.
func _coach(f: Fight) -> void:
	if not _lessons.is_empty():
		main.hud.coach(str(_lessons[0]["title"]), str(_lessons[0]["text"]))
	elif basic < BASICS.size():
		main.hud.coach(word("steps", BASICS[basic], "title"), _said("steps", BASICS[basic]))
	else:
		var a: Armory = f.heroes[0].armory
		var of: Array = [f.master != null, a.weapons.hash(), a.passives.hash(), a.awake.size(), a.fused.size(), a.banned.size()]
		if of != _goal_of:
			_goal_of = of
			_goal = goal(f)
		main.hud.coach(_goal[0], _goal[1])


## What the player is working toward: [title, text].
static func goal(f: Fight) -> PackedStringArray:
	if f.master != null:
		return PackedStringArray([word("goals", "fight", "title"), word("goals", "fight", "text")])
	var a: Armory = f.heroes[0].armory
	if a.fused.is_empty():
		var wants: Array[Dictionary] = TutorialPlan.wants(a)
		if not wants.is_empty() and str(wants[0]["why"]) == TutorialPlan.UNION:
			return PackedStringArray([word("goals", "forge", "title") % FightHud.art_name(f, str(wants[0]["id"])), word("goals", "forge", "text")])
		if a.awake.is_empty() and not wants.is_empty():
			var w: String = str(wants[0]["for"])
			var p: String = TutorialPlan.passive_of(a, w)
			return PackedStringArray([word("goals", "awaken", "title") % FightHud.art_name(f, w),
					word("goals", "awaken", "text") % [a.level(w), a.awaken_at(w), FightHud.art_name(f, p),
					word("goals", "held" if a.level(p) > 0 else "missing")]])
		var u: Dictionary = TutorialPlan.union_goal(a)
		if not a.awake.is_empty() and not u.is_empty():
			var lines: PackedStringArray = PackedStringArray()
			for v: Variant in (u["needs"] as Array):
				lines.append(word("goals", "part") % [FightHud.art_name(f, str(v)), _part(f, a, str(v))])
			return PackedStringArray([word("goals", "union", "title") % FightHud.art_name(f, str(u["id"])),
					word("goals", "union", "text") % "\n".join(lines)])
	return PackedStringArray([word("goals", "master", "title"), word("goals", "master", "text") % FightHud.clock_text(f.master_at())])


## How far a union's part is: awakened, its level and the catalyst it still needs, or not found yet.
static func _part(f: Fight, a: Armory, w: String) -> String:
	if a.awake.has(w):
		return word("goals", "part_awake")
	if a.level(w) == 0:
		return word("goals", "part_none")
	var p: String = TutorialPlan.passive_of(a, w)
	var need: String = FightHud.art_name(f, p)
	return word("goals", "part_level") % [a.level(w), a.awaken_at(w), need + (" (%s)" % word("goals", "held") if a.level(p) > 0 else "")]


## The hand's advice on the HUD, before it is drawn: the card to take and why. banishing: none.
func hand(f: Fight, c: Dictionary, banishing: bool) -> void:
	if mode != Mode.RUN or not guided or banishing:
		main.hud.advise(-1, "")
		return
	var h: FightHero = f.heroes[0]
	if c.has("hand"):
		main.hud.advise(-1, word("hands", "blessing"))
		return
	var a: Dictionary = TutorialPlan.advise(h.armory, h.hand)
	var text: String = word("hands", "other")
	if not a.is_empty():
		var why: String = str(a["why"])
		var name: String = FightHud.art_name(f, str(a["id"]))
		text = word("why", why)
		text = text % ([name, FightHud.art_name(f, str(a["for"]))] if text.count("%s") == 2 else [name])
	if _first_hand:
		text = word("first") + "\n" + text
	var at: int = a.get("i", -1)
	main.hud.advise(at, text)


## A card was taken (not banished): the first hand's words are done.
func picked() -> void:
	_first_hand = false


# ---------------------------------------------------------------- the Sect Hall

## A frame at the lobby: the question for a new player, then the tour.
func hall_frame() -> void:
	if offering and (not main.menu.dialog_open() or not _new_player()):
		# Closed with Escape, or a cloud save came while it was up (its own question may already stand in the offer's place).
		offering = false
		if main.menu.dialog_open() and main.menu.dialog_title.text == word("offer", "title"):
			offered = false
			main.menu.close_dialog()
	if main.is_inside_tree() and may_offer():
		offer()
	if mode == Mode.OFF and main.settings != null and main.settings.tutorial == "hall" and main.state == GameMain.State.MENU:
		mode = Mode.HALL
		tour = 0
		_was = []
	if mode == Mode.HALL and main.state == GameMain.State.MENU:
		_tour()


func _tour() -> void:
	var l: Lobby = main.menu
	if l.dialog_open() or main.dev_locked or main.warming():
		l.coach("", "", "")
		return
	if _was.is_empty():
		_was = _progress()
	if _step_done(TOUR[tour]):
		tour_next()
		if mode != Mode.HALL:
			return
	var at: Array = _point_at(TOUR[tour])
	var id: String = at[0]
	l.coach(word("hall", id, "title"), word("hall", id, "text"), word("finish" if TOUR[tour] == "go" else "next"), at[1] as Control)


## Next was pressed (a step that opens a page opens it), or the step was done.
func tour_pressed() -> void:
	if mode != Mode.HALL:
		return
	match TOUR[tour]:
		"chart":
			main.menu.open_page("tree")
		"armory":
			main.menu.open_page("armory")
	tour_next()


func tour_next() -> void:
	tour += 1
	_was = _progress()
	if tour >= TOUR.size():
		tour = 0
		skip()
		main.menu.open_page("court")


func _progress() -> Array:
	var acc: Dictionary = main.account
	var worn: float = 0.0
	for v: Variant in AccountNum.meta_obj(acc.get("equip", null)).values():
		worn += 1.0 if AccountNum.truthy(v) else 0.0
	var levels: float = 0.0
	for sv: Variant in AccountContent.shared().slots:
		levels += AccountGear.slot_level(acc, str((sv as Dictionary)["id"]))
	return [MeridianChart.owned(acc).size(), worn, levels]


func _step_done(id: String) -> bool:
	var now: Array = _progress()
	match id:
		"chart":
			return main.menu.page == "tree"
		"point":
			return now[0] > _was[0]
		"armory":
			return main.menu.page == "armory"
		"equip":
			return now[1] > _was[1]
		"slot":
			return now[2] > _was[2]
	return false


## The words' id for step id as the pages stand, and the control the ring goes round (or null).
func _point_at(id: String) -> Array:
	var l: Lobby = main.menu
	match id:
		"chart":
			return [id, l.nav_buttons["tree"]]
		"armory":
			return [id, l.nav_buttons["armory"]]
		"point":
			var st: LobbyChart.Stage = l.chart_stage as LobbyChart.Stage if l.page == "tree" and is_instance_valid(l.chart_stage) else null
			if st == null:
				return ["point", l.nav_buttons["tree"]]
			var buy: Button = l.find_button("Open for")
			if buy != null:
				return ["point_buy", buy]
			var own: Dictionary = MeridianChart.owned_set(l.account)
			for pid: String in st.points:
				if l.chart_layer == "" and LobbyChart.buyable(l.account, pid, own):
					return ["point", st.points[pid]]
			return ["point_poor", null]
		"equip":
			if l.page != "armory":
				return ["equip", l.nav_buttons["armory"]]
			var on: Array = AccountNum.meta_obj(l.account.get("equip", null)).values()
			var put: Button = l.find_button("Equip")
			if put != null and not on.has(l.item_id):
				return ["equip_worn", put]
			for k: float in l.gear_buttons:
				if not on.has(k):
					return ["equip", l.gear_buttons[k]]
			return ["equip_none", null]
		"slot":
			if l.page != "armory":
				return ["slot", l.nav_buttons["armory"]]
			var up: Button = l.find_button("Upgrade +")
			return ["slot", up if up != null and not up.disabled else null]
	return [id, l.nav_buttons["court"] if l.page != "court" else l.go_button]
