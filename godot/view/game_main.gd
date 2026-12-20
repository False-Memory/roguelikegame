class_name GameMain
extends Node
## The test build's main node: the lobby (Lobby), then a fight drawn by WorldView and FightHud and run by FightDriver.
## This is the only place that reads the keyboard and the clock. It passes the player's wishes to the fight through
## the fight's own input and choice calls (set_move, dash, next_choice, pick, reroll, banish_card) and never writes
## the fight's state. The fight's seed comes from the clock here.

enum State { MENU, RUNNING, CHOOSING, PAUSED, RESULT }

## Longest real time one frame may count (a stall longer than this is not caught up).
const MAX_FRAME_US: int = 250000

var state: int = State.MENU
var fight: Fight
var driver: FightDriver
var world: WorldView
var hud: FightHud
var menu: Lobby
var fight_seed: int = 0
var hero_i: int = 0
var stage_i: int = 0
var peril_n: int = 0
## Extra stat changes for hero 0 (tests use them; the menu passes none).
var extra_mods: Array = []
## The account the heroes are built from, and where it is kept. The game opens the save in its user folder
## (SaveStore: user://account.json) and writes it after every run. With -- --account=<path> it plays that file
## and writes nothing; tests (which call setup() without _ready) get a fresh account in memory and no store.
var account: Dictionary = {}
var store: SaveStore = null
## True when the account came from --account=<path>: the lobby may change it in memory, nothing is written.
var read_only: bool = false
## The account's random draws (gear, shard heroes, pages, a save's id): one stream, seeded from the clock.
var account_rng: RngStream = null
## The account's side of the running fight (RunBank.start), and what the last run banked (RunBank.bank's value).
var run_start: Dictionary = {}
var banked: Dictionary = {}
## Whether the fight on screen is a run not banked yet (every way out of it banks it: _show_result, or end_run).
var run_open: bool = false
## The choice being answered (Fight.next_choice), and whether the next card chosen is banished.
var choice: Dictionary = {}
var banishing: bool = false
## Tests drive the fight with script_move instead of the keyboard.
var scripted: bool = false
var script_move: Vector2 = Vector2.ZERO

var _last_us: int = 0
## The floors the purse on the HUD was counted for (-1: not counted).
var _purse_n: String = ""
## saves.js's Undo for this session: {path (the copy the store kept), at (ms), after ({id, runs, fame} of the
## progress the load put in place, or {} after an Undo)}; {} when nothing was loaded.
var undo: Dictionary = {}
var _smoke: bool = false


func _ready() -> void:
	open_account(OS.get_cmdline_user_args())
	setup()
	WebProbe.attach(self)
	# A check that the built game runs a fight with nobody at the keys: Godot ... -- --smoke starts one, walks in
	# a circle and takes the first card of every hand (the test build's own check; a player never passes it).
	if OS.get_cmdline_user_args().has("--smoke"):
		_smoke = true
		scripted = true
		start_fight(0, 0, 0)


## Builds the world, the HUD and the menu (once).
func setup() -> void:
	GameFont.install()
	GameTheme.install()
	if world != null:
		return
	if account.is_empty():
		account = SaveClean.new().fresh()
		AccountArsenal.keep(account, false)
	world = WorldView.new()
	add_child(world)
	hud = FightHud.new()
	add_child(hud)
	menu = Lobby.new()
	menu.main = self
	menu.set_account(account)
	if store != null:
		menu.set_notice(store.notice())
	add_child(menu)
	menu.start_pressed.connect(func() -> void: start_fight(menu.hero, menu.stage, menu.peril))
	hud.card_clicked.connect(choose)
	hud.reroll_clicked.connect(reroll)
	hud.banish_clicked.connect(toggle_banish)
	hud.descend_clicked.connect(descend)
	hud.resume_clicked.connect(resume)
	hud.restart_clicked.connect(restart)
	hud.menu_clicked.connect(show_menu)
	show_menu()


func _exit_tree() -> void:
	if _smoke and fight != null:
		print("SMOKE fight steps=%d foes=%d drawn=%d level=%d kills=%d state=%d world_ms=%.3f heroes=%d" % [fight.steps,
				fight.alive_count(), world.shown_foes, fight.heroes[0].level, fight.kills, state, world.last_ms,
				TestAccount.heroes().size()])


## The account at start: the file named by --account=<path> (read only), a fresh one in memory for --smoke, else
## the save in the user folder (written after every run).
func open_account(args: PackedStringArray) -> void:
	for a: String in args:
		if a.begins_with("--account="):
			account = TestAccount.load_account(args)
			AccountArsenal.keep(account, true)
			read_only = true
			return
	if args.has("--smoke"):
		return
	# A web build keeps its save in the browser's storage (WebSaveStore), the desktop in the user folder.
	store = WebSaveStore.new() if OS.has_feature("web") else SaveStore.new()
	account = store.load_account(account_ctx())
	print("SAVE %s read as %s" % [store.where(), store.status])
	for n: String in store.notes:
		print("SAVE " + n)


## One of the lobby's account actions (a Callable taking the account and a context, returning a Result): the
## account it returns is kept when it went through, and written through the store when it asks for writes, as
## the JavaScript hall saves after each action. A refusal changes nothing.
func account_action(f: Callable) -> AccountActions.Result:
	var ctx: AccountCtx = account_ctx()
	var r: AccountActions.Result = f.call(account, ctx)
	if not r.ok:
		return r
	account = r.account
	if store != null and r.writes > 0 and not store.write(account, ctx, r.writes):
		_save_failed()
	return r


## A save the player chose to load (already checked by SaveImport.check; text is its account as save text). With a
## store the file is replaced (the old one kept beside it as account.json.before-load-<time>) and read back as at
## start; without one the account is replaced in memory. Returns "" when loaded, else why not.
func load_save(acc: Dictionary, text: String) -> String:
	var ctx: AccountCtx = account_ctx()
	if store == null:
		account = acc
		# Only an account opened from a file (--account) came from a stored save; smoke and tests have none.
		AccountArsenal.keep(account, read_only)
		return ""
	var seen: int = store.notes.size()
	if not store.replace_with(text, ctx):
		return "The save could not be written: " + "; ".join(store.notes.slice(seen))
	var kept: String = store.backup_path
	var keep_old: bool = undo_keeps()
	store = store.reopened()
	store.backup_path = kept
	account = store.load_account(account_ctx())
	for n: String in store.notes:
		print("SAVE " + n)
	if keep_old:
		undo["after"] = undo_after(account)
	elif kept != "":
		undo = {"path": kept, "at": ctx.now_ms, "after": undo_after(account)}
	else:
		undo = {}
	return ""


## saves.js savUndoKeep: a second load before anything was played keeps the first Undo.
func undo_keeps() -> bool:
	return not undo.is_empty() and JsJson.write(undo.get("after", {})) == JsJson.write(undo_after(account))


## saves.js savAfter: what tells the progress a load put in place.
static func undo_after(a: Dictionary) -> Dictionary:
	return {"id": str(AccountNum.at(a.get("sav", null), "id")) if AccountNum.at(a.get("sav", null), "id") is String else "",
		"runs": AccountNum.meta_int(AccountNum.at(a.get("totals", null), "runs")), "fame": AccountNum.meta_int(a.get("fame", null))}


## saves.js savUndoShown: the Undo is offered for a week, and only until a run has been played since the load.
func undo_shown() -> bool:
	if undo.is_empty() or SaveStore.now_ms() - AccountNum.f(undo.get("at", 0.0)) >= 7.0 * 864e5:
		return false
	var after: Dictionary = undo.get("after", {})
	return after.is_empty() or AccountNum.meta_int(AccountNum.at(account.get("totals", null), "runs")) <= AccountNum.f(after.get("runs", 0.0))


## The progress from before the load (its stored text), "" when the copy is gone.
func undo_text() -> String:
	return store.kept_text(str(undo.get("path", ""))) if store != null and not undo.is_empty() else ""


## saves.js savUndo: puts back the progress from before the load through the store, which keeps the progress it
## replaces as the next Undo (an Undo can itself be undone). A held store writes nothing. "" when done, else why not.
func undo_load() -> String:
	var text: String = undo_text()
	if text == "":
		return "the progress from before the load is no longer there"
	if state != State.MENU:
		return "finish the run first"
	var ctx: AccountCtx = account_ctx()
	var seen: int = store.notes.size()
	var was: String = store.backup_path
	store.backup_path = ""
	if not store.replace_with(text, ctx):
		store.backup_path = was
		return "; ".join(store.notes.slice(seen))
	var kept: String = store.backup_path
	store = store.reopened()
	store.backup_path = kept
	account = store.load_account(account_ctx())
	for n: String in store.notes:
		print("SAVE " + n)
	undo = {"path": kept, "at": ctx.now_ms, "after": {}} if kept != "" else {}
	return ""


## What the account's actions may know of the world now: the stream, today, the time, whether a save was stored.
func account_ctx() -> AccountCtx:
	if account_rng == null:
		account_rng = RngStream.new(clock_seed())
	return AccountCtx.new(account_rng, SaveStore.today(), SaveStore.now_ms(), store != null and store.stored)


func show_menu() -> void:
	end_run()
	state = State.MENU
	fight = null
	driver = null
	menu.set_account(account)
	menu.visible = true
	menu.refund_notice()
	if store != null and not store.rank_notes.is_empty() and menu.rank_notice(store.rank_notes):
		store.rank_notes = []
	hud.visible = false
	hud.reset()
	world.visible = false


## A new fight. seed_in below 0: a seed from the clock.
func start_fight(hero: int, stage: int, peril: int, seed_in: int = -1) -> void:
	end_run()
	hero_i = hero
	stage_i = stage
	peril_n = peril
	fight_seed = seed_in if seed_in >= 0 else clock_seed()
	# The hero as the account builds it (meta.js buildHero) with the rank perks (ranks.js prestart and start) and the
	# sworn Vows (vows.js prestart); the Vows' fight rules and the Ascent's rank perks go to the fight.
	run_start = RunBank.start(account, hero, stage)
	banked = {}
	run_open = true
	var built: Dictionary = run_start["p"]
	var start_with: PackedStringArray = built["startWith"]
	fight = Fight.new(fight_seed, stage, peril, HeroBuild.fight_mods(built) + extra_mods,
			RunBank.world_mods(run_start["tune"] as Dictionary), hero, int(AccountNum.f(built["stars"])), start_with)
	var vows: Dictionary = run_start["vows"]
	if not vows.is_empty():
		fight.set_vows(vows["deg"] as Dictionary, AccountNum.f(vows["pts"]))
	var asc: Dictionary = run_start["ascent"]
	fight.ascent_rules(AccountNum.truthy(asc["open"]), AccountNum.f(asc["gifts"]), AccountNum.f(asc["rest_heal"]),
			AccountNum.truthy(asc["start_gift"]), AccountNum.truthy(asc["life"]))
	if run_start["ward"] == true:
		fight.start_ward()
	fight.account_arts(0, int(AccountNum.f(built["heroLevel"])), _kept_arts(), _learned_manuals())
	driver = FightDriver.new(fight)
	world.begin_fight(fight, TestAccount.hero_color(hero))
	world.visible = true
	hud.reset()
	hud.run_start = run_start
	_purse_n = "-"
	_keep_purse()
	hud.visible = true
	menu.visible = false
	state = State.RUNNING
	banishing = false
	hud.note("Move: WASD or arrows   ·   Wind Step: Space   ·   Pause: Esc")
	if driver.waiting():
		_open_choice()
	world.update(fight, 0.0)
	hud.update(fight, 0.0)


func restart() -> void:
	start_fight(hero_i, stage_i, peril_n)


static func clock_seed() -> int:
	return (Time.get_ticks_usec() * 2654435761 + int(Time.get_unix_time_from_system())) & 0xFFFFFFFF


func _process(_delta: float) -> void:
	var now: int = Time.get_ticks_usec()
	var us: int = now - _last_us if _last_us > 0 else 16667
	_last_us = now
	if _smoke and fight != null:
		var a: float = fight.time() / 1.5
		script_move = Vector2(cos(a), sin(a))
		if state == State.CHOOSING:
			choose(0)
		elif state == State.RESULT:
			restart()
	frame(mini(us, MAX_FRAME_US))


## One frame of usec microseconds of real time.
func frame(usec: int) -> void:
	if fight == null:
		return
	var dt: float = usec / 1000000.0
	if state == State.RUNNING:
		var mv: Vector2 = _move()
		driver.advance(usec, mv.x, mv.y)
		world.note_events(fight, driver.frame_events)
		hud.take_events(fight, driver.frame_events)
		if fight.result != "":
			_show_result()
		elif driver.waiting():
			_open_choice()
	_keep_purse()
	world.update(fight, dt)
	hud.update(fight, dt if state == State.RUNNING else 0.0)
	if driver.slow_frames > 0:
		# The fight could not keep up with real time this last second: it is playing slower than it should.
		hud.time_label.text += "  (slowed)"


func _move() -> Vector2:
	if scripted:
		return script_move
	var v: Vector2 = Vector2.ZERO
	if Input.is_physical_key_pressed(KEY_A) or Input.is_key_pressed(KEY_LEFT):
		v.x -= 1.0
	if Input.is_physical_key_pressed(KEY_D) or Input.is_key_pressed(KEY_RIGHT):
		v.x += 1.0
	if Input.is_physical_key_pressed(KEY_W) or Input.is_key_pressed(KEY_UP):
		v.y -= 1.0
	if Input.is_physical_key_pressed(KEY_S) or Input.is_key_pressed(KEY_DOWN):
		v.y += 1.0
	return v


func _unhandled_input(event: InputEvent) -> void:
	var k: InputEventKey = event as InputEventKey
	if k == null or not k.pressed or k.echo:
		return
	if handle_key(k.keycode) and is_inside_tree():
		get_viewport().set_input_as_handled()


## What a key does in each state. Returns true when it was used.
func handle_key(code: Key) -> bool:
	match state:
		State.MENU:
			return menu.key(code)
		State.RUNNING:
			if code == KEY_SPACE:
				driver.press_dash()
				return true
			if code == KEY_ESCAPE or code == KEY_P:
				pause()
				return true
		State.CHOOSING:
			if code >= KEY_1 and code <= KEY_4:
				choose(code - KEY_1)
				return true
			if code >= KEY_KP_1 and code <= KEY_KP_4:
				choose(code - KEY_KP_1)
				return true
			if code == KEY_R:
				reroll()
				return true
			if code == KEY_B:
				toggle_banish()
				return true
			if code == KEY_D:
				descend()
				return true
		State.PAUSED:
			if code == KEY_ESCAPE or code == KEY_P:
				resume()
				return true
			if code == KEY_R:
				restart()
				return true
			if code == KEY_M:
				show_menu()
				return true
		State.RESULT:
			if code == KEY_R or code == KEY_ENTER or code == KEY_KP_ENTER:
				restart()
				return true
			if code == KEY_M or code == KEY_ESCAPE:
				show_menu()
				return true
	return false


## The climb's purse for the HUD and the pause (ascent.js's chip and pause line): counted again only when a floor
## is cleared, by banking a copy of the account (RunBank.purse_now) with a stream of its own, so the account and its
## stream are untouched.
## Once the Ascent began: the trial's Jade and the climb's purse as the bank would pay them now (a bank of a copy,
## redone only when the gate opens, the climb starts, a floor pays, or the hero's Jade find changes).
func _keep_purse() -> void:
	var began: bool = fight.asc != null and fight.asc.began and run_open
	var key: String = ""
	if began:
		key = "%s|%d|%s" % [fight.asc.on, fight.asc.pay.size(), fight.heroes[0].stats.get_stat("jade_find")]
	if key == _purse_n:
		return
	_purse_n = key
	if not began:
		hud.purse = {}
		hud.trial_jade = -1.0
		return
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(1), SaveStore.today(), SaveStore.now_ms(), store != null and store.stored)
	var now: Dictionary = RunBank.sealed_now(account, ctx, RunBank.summary(fight, hero_i, run_start))
	hud.purse = now["ascent"] if fight.asc.on else {}
	hud.trial_jade = AccountNum.f(now["trial_jade"])


func pause() -> void:
	if state != State.RUNNING:
		return
	state = State.PAUSED
	hud.show_pause(fight, fight_seed)


func resume() -> void:
	if state != State.PAUSED:
		return
	state = State.RUNNING
	hud.hide_pause()
	driver.reset_clock()


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and state == State.RUNNING:
		pause()
	# Closing the program on the Ascent (ascent.js pagehide): the climb is banked as a fall, so the sealed trial and
	# the floors cleared are kept. Any other run left open is not banked, as in the JavaScript game.
	if what == NOTIFICATION_WM_CLOSE_REQUEST and climbing():
		end_run()


## Whether a run on screen is past its master's fall (the Ascent's gate) and not banked yet.
func climbing() -> bool:
	return run_open and fight != null and fight.asc != null and fight.asc.began and fight.result == ""


## Opens the next waiting choice (deals its hand), or goes back to the fight when none waits.
func _open_choice() -> void:
	var h: FightHero = fight.heroes[0]
	while h.hand.is_empty():
		if h.choices.is_empty():
			_back_to_fight()
			return
		var before: int = fight.events.size()
		choice = fight.next_choice(0)
		_take_loose_events(before)
	state = State.CHOOSING
	banishing = false
	hud.show_cards(fight, choice, banishing)


func _back_to_fight() -> void:
	state = State.RUNNING
	banishing = false
	hud.hide_cards()
	driver.reset_clock()


## Card i of the hand: taken, or banished in banish mode.
func choose(i: int) -> void:
	if state != State.CHOOSING:
		return
	var h: FightHero = fight.heroes[0]
	if i < 0 or i >= h.hand.size():
		return
	var before: int = fight.events.size()
	if banishing:
		fight.banish_card(0, i)
		banishing = false
		_take_loose_events(before)
		hud.show_cards(fight, choice, banishing)
		return
	fight.pick(0, i)
	_take_loose_events(before)
	if fight.result != "":
		_show_result()
		return
	_open_choice()


## The Ascent's descent at a rest: the climb ends as a victory and is banked.
func descend() -> void:
	if state != State.CHOOSING or not fight.ascent_act("descend"):
		return
	_show_result()


func reroll() -> void:
	if state != State.CHOOSING:
		return
	var before: int = fight.events.size()
	if fight.reroll(0):
		banishing = false
	_take_loose_events(before)
	hud.show_cards(fight, choice, banishing)


func toggle_banish() -> void:
	if state != State.CHOOSING:
		return
	var h: FightHero = fight.heroes[0]
	banishing = not banishing and h.banishes > 0
	hud.show_cards(fight, choice, banishing)


## Events the fight made outside a step (a pick's union or heal): the HUD hears them too.
func _take_loose_events(before: int) -> void:
	if fight.events.size() > before:
		hud.take_events(fight, fight.events.slice(before))


func _show_result() -> void:
	state = State.RESULT
	hud.hide_cards()
	_bank()
	hud.show_result(fight, banked, account)


## The run into the account (RunBank.bank), then the save written when there is a store.
## Ends a run that is still going as the pause menu's "End run and bank rewards" does in the JavaScript game
## (hud.js: end() with no win): it is banked as a loss and saved. Nothing when no run is open.
func end_run() -> void:
	if run_open and fight != null:
		# After the master fell the run is a win (hud.js end(): won||run.won), so the master's loot comes first.
		if fight.asc != null and fight.asc.began and fight.result == "":
			fight.end_won()
		_bank()


func _bank() -> void:
	run_open = false
	var ctx: AccountCtx = account_ctx()
	var r: AccountActions.Result = RunBank.bank(account, ctx, RunBank.summary(fight, hero_i, run_start))
	account = r.account
	banked = r.value
	if store != null and not store.write(account, ctx, r.writes):
		_save_failed()


## A write the store refused or that failed (a full browser storage, a full disk): the player is told, unless the
## store is held on purpose and already says so on the menu.
func _save_failed() -> void:
	var last: String = store.notes[store.notes.size() - 1] if not store.notes.is_empty() else ""
	print("SAVE " + last)
	if store.writable:
		menu.flash("Progress could not be saved: " + last)
		menu.set_notice("The last change could not be saved (%s). It is kept while the game stays open and is saved again with the next change." % last)


func _kept_arts() -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for v: Variant in AccountArsenal.keep(account, store != null and store.stored):
		out.append(str(v))
	return out


func _learned_manuals() -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for id: String in AccountContent.shared().manual_ids:
		if AccountProgress.learned(account, id):
			out.append(id)
	return out
