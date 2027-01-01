class_name GameMain
extends Node
## The test build's main node: the lobby (Lobby), then a fight drawn by WorldView and FightHud and run by FightDriver.
## This is the only place that reads the keyboard, touch and the clock. It passes the player's wishes to the fight
## through the fight's own input and choice calls (set_move, dash, next_choice, pick, reroll, banish_card) and never
## writes the fight's state. The fight's seed comes from the clock here. Touch (TouchInput): a finger dragged on the
## fight is a stick that moves the hero as the keys do, and the HUD shows Wind Step and pause buttons.

enum State { MENU, RUNNING, CHOOSING, PAUSED, RESULT }

## Longest real time one frame may count (a stall longer than this is not caught up).
const MAX_FRAME_US: int = 250000
## Without threads (the web): the time each frame may spend making sounds ahead, outside a fight and in one.
const WARM_MENU_US: int = 4000
const WARM_FIGHT_US: int = 2000
## The world's warm-up behind the lobby: the time from the end of one part's frame to the next part, so that the
## lobby stays usable between them.
const WARM_GAP_US: int = 150000
## How long an asked fight waits for the hero's model at most, once its shaders are done (the capsule stands in for
## a model that comes later, all through the fight).
const MODEL_WAIT_US: int = 4000000
## A party waits longer for its heroes' models: the server gives everybody 25 s (cloud/rooms.js LOAD_MS).
const PARTY_WAIT_US: int = 12000000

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
## The Ascent mode's checkpoint (the floors behind the climb's start; stage_i is its look), or -1 for a stage run.
var ascent_from: int = -1
## Extra stat changes for hero 0 (tests use them; the menu passes none).
var extra_mods: Array = []
## The account the heroes are built from, and where it is kept. The game opens the save in its user folder
## (SaveStore: user://account.json) and writes it after every run. With -- --account=<path> it plays that file
## and writes nothing; tests (which call setup() without _ready) get a fresh account in memory and no store.
var account: Dictionary = {}
var store: SaveStore = null
## Sign-in and cloud saves (web build only, when the server names a sign-in key); null elsewhere.
var cloud: CloudSync = null
## Friends, guilds, rankings and parties, and the co-op fight on screen or being prepared (null: none).
var online: Online = null
## Up while the account is played elsewhere: this window stands still behind it.
var away: AwayScreen = null
var coop: CoopGame = null
## The developers' test build (export preset "Web (developers)", feature dev_only; or a check build opened with
## ?devonly): nothing is played, saved or sent until an account with a developer's number has signed in
## (CloudRules.is_dev). While dev_locked the lobby is hidden behind the gate, the save is opened read only and no
## fight starts; a developer's sign-in opens it (dev_unlock) and a sign-out closes it again (dev_lock).
var dev_only: bool = false
var dev_locked: bool = false
var gate: DevGate = null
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
var _smoke: bool = false
## The player's settings (sound, auto-select), the sound effects, the music and what makes the sounds.
var settings: GameSettings = null
var sound: SoundMixer = null
var music: MusicPlayer = null
var cues: SoundCues = null
## The developers' auto-dodge and the drawing of what it sees (dodge_allowed; _set_dodge each frame of a fight).
var dodge: AutoDodge = AutoDodge.new()
var dodge_paths: DodgePaths = null
## The developers' player numbers (data/web/cloud.json), read once.
var _dev_numbers: Variant = null
## The new player's tutorial (setup makes it).
var tutor: Tutorial = null
## Whether the shown hand is choosing the boon auto-select takes (hud.js s.autoing).
var autoing: bool = false
var _rank_before: int = -1
## Whether the warm-up has begun (warm_up, once).
var _warmed: bool = false
## Frames until the lobby has been drawn with everything it needs (warm_up); it takes no input before.
var _lobby_in: int = 0
## Real time until the world's next warm-up part (WorldView.warm_frame), and whether the last frame drew one.
var _warm_in: int = 0
var _warm_drew: bool = false
## A fight asked for before the world's warm-up was done, kept until it is: hero, stage, peril, seed, from (empty:
## none), and the extra stat changes it was asked for with.
var _asked: PackedInt64Array = PackedInt64Array()
var _asked_mods: Array = []
## The account it was asked for on: another one read meanwhile (a cloud sign-out) may not have that hero or stage.
var _asked_on: Dictionary = {}
## Real time the asked fight may still wait for the hero's model once the shaders are done.
var _model_us: int = 0
## The "Preparing the world" screen, shown over everything while an asked fight waits, and its bar's filled part.
var preparing: CanvasLayer = null
var _prep_bar: ColorRect = null
## The lobby figure's warm-up drawing (HeroShowcase.prewarm), while the lobby is first drawn.
var _show_warm: Control = null
## Touch: whether it is in use, the drag stick, a list scrolled by a finger (TouchInput).
var touch: TouchInput = TouchInput.new()
## "Turn your phone sideways": shown over everything while touch is in use and the screen is taller than wide.
var turn_hint: CanvasLayer = null
## When the hand or the results on screen opened (Time.get_ticks_msec), for the taps' grace (in_grace).
var opened_ms: int = -1000000
## The finger Godot turns into the mouse (the first one down), -1 when none is down.
var _first_finger: int = -1
## Every finger down, by index (a phone may give a new finger the index of one that let go).
var _fingers: Dictionary = {}


## Canvas items and pointer input share Godot's expand transform. Desktop controls keep their CSS
## pixel sizes through 1440p, using extra room for content. A short landscape screen can trade
## some vertical space for larger text and buttons, keeping all four cards across.
static func ui_canvas(points: Vector2) -> Vector2i:
	var fit: float = minf(points.x / 1280.0, points.y / 720.0)
	var growth: float = clampf(fit - 1.0, 0.0, 1.0)
	var height: float = clampf(360.0 + points.y * 0.5, 600.0, 720.0)
	return Vector2i(roundi(1280.0 * (1.0 + growth)), roundi(height * (1.0 + growth)))


func _resize_ui() -> void:
	var window: Window = get_window()
	if window.size.x <= 0 or window.size.y <= 0:
		return
	var points: Vector2 = Vector2(window.size)
	if OS.has_feature("web"):
		# The web export fills the page. Use CSS pixels so a Retina phone keeps its
		# compact layout regardless of the canvas backing resolution and browser zoom.
		var css: Variant = JavaScriptBridge.eval("window.innerWidth + ',' + window.innerHeight", true)
		if css is String:
			var dims: PackedStringArray = (css as String).split(",")
			if dims.size() == 2:
				points = Vector2(dims[0].to_float(), dims[1].to_float())
	else:
		points /= maxf(1.0, DisplayServer.screen_get_scale(window.current_screen))
	var target: Vector2i = ui_canvas(points)
	if window.content_scale_size != target:
		window.content_scale_size = target


func _ready() -> void:
	get_window().size_changed.connect(_resize_ui, CONNECT_DEFERRED)
	_resize_ui()
	open_account(OS.get_cmdline_user_args())
	# The built game's own check (below) starts its fight at once, with no lobby to warm up behind.
	_warmed = OS.get_cmdline_user_args().has("--smoke")
	setup()
	world.masters.stream_encounters = true
	set_touch(TouchInput.coarse_pointer())
	sound.start_warm()
	# The web build's cloud sign-in starts after the save is read, so guest play never waits for the network.
	if OS.has_feature("web") and store is WebSaveStore:
		cloud = CloudSync.new(self, CloudLink.new())
		_watch_store()
		cloud.start()
	online = Online.new(self)
	online.setup(OS.get_cmdline_user_args())
	if dev_locked:
		_show_gate()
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
	# Settings are kept where the account is (a file in the user folder, or the browser's storage); with no store
	# (tests, --smoke, --account) in memory only.
	if settings == null:
		settings = GameSettings.for_build(not dev_locked) if store != null else GameSettings.new()
	sound = SoundMixer.new()
	sound.settings = settings
	add_child(sound)
	music = MusicPlayer.new(sound)
	add_child(music)
	cues = SoundCues.new(sound)
	hud.settings = settings
	menu = Lobby.new()
	menu.main = self
	menu.ui.connect(cues.ui)
	menu.set_account(account)
	if store != null:
		menu.set_notice(store.notice())
	add_child(menu)
	# The fight's hero is a copy of the model the lobby has loaded.
	world.models = menu.models
	# The masters' models and the rivals' hero models are read while a fight runs (the lobby's loader is paused).
	world.masters.lobby = menu.models
	world.masters.make_loaders()
	tutor = Tutorial.new(self)
	hud.coach_skipped.connect(func() -> void: tutor.skip())
	menu.coach_skipped.connect(func() -> void: tutor.skip())
	menu.coach_next.connect(func() -> void: tutor.tour_pressed())
	menu.start_pressed.connect(func() -> void: start_fight(menu.hero, menu.stage, menu.peril))
	menu.ascent_pressed.connect(func() -> void: start_fight(menu.hero, menu.asc_look, 0, -1, menu.asc_from))
	hud.card_clicked.connect(choose)
	hud.reroll_clicked.connect(reroll)
	hud.banish_clicked.connect(toggle_banish)
	hud.descend_clicked.connect(descend)
	hud.resume_clicked.connect(resume)
	hud.restart_clicked.connect(restart)
	hud.menu_clicked.connect(show_menu)
	hud.auto_clicked.connect(toggle_auto)
	hud.auto_off_clicked.connect(auto_off)
	hud.dodge_off_clicked.connect(dodge_off)
	dodge_paths = DodgePaths.new()
	dodge_paths.dodge = dodge
	dodge_paths.camera = world.camera
	hud.root.add_child(dodge_paths)
	hud.root.move_child(dodge_paths, 0)
	hud.setting_changed.connect(settings_changed)
	show_menu()


func _exit_tree() -> void:
	if _smoke and fight != null:
		print("SMOKE fight steps=%d foes=%d drawn=%d level=%d kills=%d state=%d world_ms=%.3f heroes=%d" % [fight.steps,
				fight.alive_count(), world.shown_foes, fight.mine().level, fight.kills, state, world.last_ms,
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
	# A web build keeps its save in the browser's storage (WebSaveStore), the desktop in the user folder. The
	# developers' test build opens it read only until a developer has signed in.
	dev_only = dev_build()
	dev_locked = dev_only
	store = WebSaveStore.new(null, dev_locked) if OS.has_feature("web") else SaveStore.new()
	account = store.load_account(account_ctx())
	print("SAVE %s read as %s" % [store.where(), store.status])
	for n: String in store.notes:
		print("SAVE " + n)


## Whether this is the developers' test build: a web build exported with the feature dev_only, or a check build
## (WebProbe.checks_allowed) opened with ?devonly in its address, for tests/godot/cloud-check.cjs.
static func dev_build() -> bool:
	if not OS.has_feature("web"):
		return false
	if OS.has_feature("dev_only"):
		return true
	if not WebProbe.checks_allowed():
		return false
	var q: Variant = JavaScriptBridge.eval("new URLSearchParams(location.search).has('devonly')?'yes':'no'", true)
	return q is String and q == "yes"


func _show_gate() -> void:
	if menu != null:
		menu.close_dialog()
		menu.visible = false
	if gate == null:
		gate = DevGate.new(self)
		add_child(gate)
	gate.visible = true
	gate.refresh()


## The developers' test build, once an account with a developer's number has signed in (CloudSync): the save is
## opened again, now written, and the lobby shown.
func dev_unlock() -> void:
	if not dev_locked:
		return
	dev_locked = false
	if settings != null:
		settings.load_all()
	store = WebSaveStore.new()
	account = store.load_account(account_ctx())
	_watch_store()
	if menu != null:
		menu.set_notice(store.notice())
	if gate != null:
		gate.visible = false
	show_menu()


## The developers' test build after a sign-out: locked again, the save read only.
func dev_lock() -> void:
	if not dev_only or dev_locked:
		return
	dev_locked = true
	_drop_asked()
	store = WebSaveStore.new(null, true)
	account = store.load_account(account_ctx())
	_watch_store()
	if menu != null:
		menu.set_account(account)
	_show_gate()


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
		save_failed()
	return r


## A save the player chose to load (already checked by SaveImport.check; text is its account as save text). With a
## store, saves.js savApply: first the Undo record is written (what the store holds now, or the one from before an
## earlier load when nothing was played since), then the save is replaced (the store also keeps the old one beside
## it as account.json.before-load-<time>) and read back as at start; if the replace fails, the record is put back
## as it was. Without a store the account is replaced in memory. Returns "" when loaded, else why not.
func load_save(acc: Dictionary, text: String) -> String:
	var ctx: AccountCtx = account_ctx()
	if store == null:
		account = acc
		# Only an account opened from a file (--account) came from a stored save; smoke and tests have none.
		AccountArsenal.keep(account, read_only)
		return ""
	if not store.writable:
		return "The save could not be written: this session's progress is not saved: nothing was loaded"
	var undo_was: String = store.undo_read()
	var old: Dictionary = undo_record() if undo_keeps() else {}
	var before: Dictionary = _undo_keys()
	if before[SaveStore.UNDO_ACC] == null:
		before[SaveStore.UNDO_ACC] = JsJson.write(account)
	var rec: Dictionary = {"at": old["at"] if not old.is_empty() else ctx.now_ms, "keys": old["keys"] if not old.is_empty() else before,
			"after": undo_after(acc)}
	var err: String = store.undo_write(JsJson.write(rec))
	if err != "":
		return "The save could not be written: the Undo copy could not be kept (%s): nothing was loaded" % err
	var seen: int = store.notes.size()
	if not store.replace_with(text, ctx):
		_undo_put_back(undo_was)
		return "The save could not be written: " + "; ".join(store.notes.slice(seen))
	_reopen()
	return ""


## The store again over the same place, and the account read from it as at start (a page reload in saves.js).
func _reopen() -> void:
	var kept: String = store.backup_path
	store = store.reopened()
	store.backup_path = kept
	account = store.load_account(account_ctx())
	for n: String in store.notes:
		print("SAVE " + n)
	_watch_store()
	if cloud != null:
		cloud.store_replaced()


## Each write of the store is told to the cloud sync (CloudSync.saved), which sends it while sync is on.
func _watch_store() -> void:
	if store != null and cloud != null:
		store.on_write = cloud.saved


## For the cloud sync: the account written as it is now (stamped), so that it has a save text of its own to send.
func cloud_write() -> bool:
	return store != null and store.write(account, account_ctx())


## For the cloud sync's sign-out in cloud-only mode, once the cloud holds this browser's progress: a fresh account
## (as the browser game's sign-out gives) is loaded over this build's own save as any load is (load_save: the Undo
## record is kept, and the save it replaces is kept beside it). Returns "" when done, else why not (nothing changed).
func cloud_fresh() -> String:
	var fresh: Dictionary = SaveClean.new().fresh()
	var err: String = load_save(fresh, JsJson.write(fresh))
	if menu != null:
		menu.set_account(account)
		menu.set_notice(store.notice() if store != null else "")
	return err


func _undo_put_back(was: String) -> void:
	if was == "":
		store.undo_remove()
	else:
		store.undo_write(was)


## saves.js savKeys as they are stored now, in its order: the account's text, the 3D view's and the sound's
## settings, the set-aside unreadable save; null for what is not stored.
func _undo_keys() -> Dictionary:
	var acc_text: String = store.stored_text()
	var gfx: String = settings.read(GameSettings.GFX_KEY) if settings != null else ""
	var snd: String = settings.read(GameSettings.AUDIO_KEY) if settings != null else ""
	return {SaveStore.UNDO_ACC: acc_text if acc_text != "" else null, GameSettings.GFX_KEY: gfx if gfx != "" else null,
		GameSettings.OLD_AUDIO_KEY: snd if snd != "" else null, SaveStore.UNDO_ACC + ".unreadable": store.unreadable_text()}


## saves.js savUndoRead: the stored Undo record, checked: {at, keys, acc (the account before the load, as text),
## after ({id, runs, fame}, or {} when the record has none)}; {} when there is none or it does not hold a readable
## account.
func undo_record() -> Dictionary:
	if store == null:
		return {}
	var text: String = store.undo_read()
	if text == "":
		return {}
	var p: JsJson.Parsed = JsJson.parse(text)
	if not p.ok or not (p.value is Dictionary):
		return {}
	var u: Dictionary = p.value
	var keys: Variant = u.get("keys", null)
	if not (keys is Dictionary) or not ((keys as Dictionary).get(SaveStore.UNDO_ACC, null) is String):
		return {}
	var acc_text: String = (keys as Dictionary)[SaveStore.UNDO_ACC]
	var pa: JsJson.Parsed = JsJson.parse(acc_text)
	if not pa.ok or not (pa.value is Dictionary):
		return {}
	var af: Variant = u.get("after", null)
	var after: Dictionary = {}
	if af is Dictionary:
		var ad: Dictionary = af
		after = {"id": ad["id"] if ad.get("id", null) is String else "", "runs": AccountNum.meta_int(ad.get("runs", null)),
			"fame": AccountNum.meta_int(ad.get("fame", null))}
	return {"at": AccountNum.meta_int(u.get("at", null)), "keys": keys, "acc": acc_text, "after": after}


## saves.js savUndoKeep: a second load before anything was played keeps the first Undo.
func undo_keeps() -> bool:
	var u: Dictionary = undo_record()
	return not u.is_empty() and not (u["after"] as Dictionary).is_empty() and JsJson.write(u["after"]) == JsJson.write(undo_after(account))


## saves.js savAfter: what tells the progress a load put in place.
static func undo_after(a: Dictionary) -> Dictionary:
	return {"id": str(AccountNum.at(a.get("sav", null), "id")) if AccountNum.at(a.get("sav", null), "id") is String else "",
		"runs": AccountNum.meta_int(AccountNum.at(a.get("totals", null), "runs")), "fame": AccountNum.meta_int(a.get("fame", null))}


## saves.js savUndoShown: the Undo is offered for a week, and only until a run has been played since the load.
func undo_shown() -> bool:
	var u: Dictionary = undo_record()
	if u.is_empty() or SaveStore.now_ms() - AccountNum.f(u["at"]) >= 7.0 * 864e5:
		return false
	var after: Dictionary = u["after"]
	return after.is_empty() or AccountNum.meta_int(AccountNum.at(account.get("totals", null), "runs")) <= AccountNum.f(after.get("runs", 0.0))


## When the shown Undo's load was (ms), 0 when there is none.
func undo_at() -> float:
	var u: Dictionary = undo_record()
	return AccountNum.f(u["at"]) if not u.is_empty() else 0.0


## The progress from before the load (its stored text), "" when there is none.
func undo_text() -> String:
	var u: Dictionary = undo_record()
	return str(u["acc"]) if not u.is_empty() else ""


## saves.js savUndo: puts back what the record holds (the account through the store, the sound setting through the
## settings), then stores what it replaced as the next record, with no "after", so an Undo can itself be undone. A
## held store writes nothing. "" when done, else why not.
func undo_load() -> String:
	var u: Dictionary = undo_record()
	if u.is_empty():
		return "the progress from before the load is no longer there"
	if state != State.MENU:
		return "finish the run first"
	if not store.writable:
		return "this session's progress is not saved"
	var ctx: AccountCtx = account_ctx()
	var now: Dictionary = _undo_keys()
	var keys: Dictionary = u["keys"]
	var seen: int = store.notes.size()
	var was: String = store.backup_path
	if not store.replace_with(str(u["acc"]), ctx):
		store.backup_path = was
		return "; ".join(store.notes.slice(seen))
	# saves.js savUndo: each key is written back, and removed when the record holds no string for it.
	var snd: Variant = keys.get(GameSettings.OLD_AUDIO_KEY, null)
	if settings != null and snd is String and str(snd) != settings.read(GameSettings.AUDIO_KEY):
		settings.apply_loaded_audio(str(snd))
	elif settings != null and not (snd is String) and settings.read(GameSettings.AUDIO_KEY) != "":
		settings.clear_audio()
	var err: String = store.undo_write(JsJson.write({"at": ctx.now_ms, "keys": now}))
	if err != "":
		print("SAVE the next Undo could not be kept: " + err)
	_reopen()
	return ""


## What the account's actions may know of the world now: the stream, today, the time, whether a save was stored.
func account_ctx() -> AccountCtx:
	if account_rng == null:
		account_rng = RngStream.new(clock_seed())
	return AccountCtx.new(account_rng, SaveStore.today(), SaveStore.now_ms(), store != null and store.stored)


func show_menu() -> void:
	end_run(true)
	if coop != null:
		var was: CoopGame = coop
		coop = null
		was.close()
	if cues != null:
		cues.lobby()
		music.lobby()
	state = State.MENU
	tutor.at_menu(fight != null)
	fight = null
	driver = null
	menu.set_account(account)
	menu.visible = not dev_locked
	if not dev_locked:
		menu.welcome_notice()
	if store != null and not store.rank_notes.is_empty() and menu.rank_notice(store.rank_notes):
		store.rank_notes = []
	hud.visible = false
	hud.reset()
	world.visible = false
	world.leave()
	# The warm-up runs only for a game that draws (in the tree); tests that drive the lobby by hand start it with
	# warm_up().
	if not _warmed and is_inside_tree():
		warm_up()


## In the web build the first use of each shader stops a frame, seconds in all. So the first frame draws the lobby
## with only what it needs (its own pictures, and the figure's shaders by HeroShowcase.prewarm behind them), and the
## world's meshes, materials and the feedback's text are drawn once a part at a time behind the open lobby
## (WorldView.prewarm, _warm_step). A fight asked for before that is done waits for the rest (start_fight).
func warm_up() -> void:
	_warmed = true
	_lobby_in = 2
	world.prewarm()
	if _show_warm == null:
		_show_warm = HeroShowcase.prewarm()
		menu.root.add_child(_show_warm)
		menu.root.move_child(_show_warm, 0)
	# The chosen hero's model is asked for now (behind the developers' gate too).
	menu.loads_while_hidden = true
	menu.showcase.prefetch(menu.hero)


## Whether the game is held: the lobby has not been drawn yet, or an asked fight waits behind the "Preparing the
## world" screen. (The world's warm-up behind the open lobby holds nothing: world.warming tells of it.)
func warming() -> bool:
	return _lobby_in > 0 or not _asked.is_empty()


## A frame's share of the warm-up: first the lobby is drawn, then a part of the world every WARM_GAP_US, or one a
## frame while a fight waits for it. A finger or mouse button held down (the figure turned, a page scrolled) waits
## for no part.
func _warm_step(usec: int) -> void:
	if _lobby_in > 0:
		_lobby_in -= 1
		if _lobby_in > 0:
			return
		if _show_warm != null:
			_show_warm.queue_free()
			_show_warm = null
		_warm_in = WARM_GAP_US
	if world.warming > 0:
		var hurry: bool = not _asked.is_empty()
		if _warm_drew:
			# This frame's time is the part's own.
			_warm_drew = false
			world.warm_rest()
		else:
			_warm_in -= usec
		if hurry or (_warm_in <= 0 and _fingers.is_empty() and not Input.is_mouse_button_pressed(MOUSE_BUTTON_LEFT)):
			_warm_in = WARM_GAP_US
			_warm_drew = true
			world.warm_frame()
		if world.warming == 0:
			_warm_drew = false
			menu.loads_while_hidden = hurry
	if _asked.is_empty():
		return
	_show_share()
	if world.warming > 0:
		return
	_model_us -= usec
	if coop != null:
		# Everybody's models: the lobby's loader reads the player's own (the lobby may not have shown it), the
		# world's the companions'.
		var own: String = LobbyScene.hero_model(_asked[0])
		var here: bool = own == "" or menu.models.has(own) or not menu.models.may_try(own)
		if not here:
			menu.models.want(own, LobbyScene.hero_clip(_asked[0]))
		if (world.want_party(coop.heroes()) and here) or _model_us <= 0:
			_start_asked()
		return
	if _model_us <= 0 or not menu.models.busy(LobbyScene.hero_model(_asked[0])):
		_start_asked()


## The asked fight begins.
func _start_asked() -> void:
	var a: PackedInt64Array = _asked
	var mods: Array = extra_mods
	extra_mods = _asked_mods
	var same: bool = is_same(account, _asked_on)
	_drop_asked()
	if coop != null:
		extra_mods = mods
		_begin_coop()
		return
	if not same:
		extra_mods = mods
		show_menu()
		return
	start_fight(a[0], a[1], a[2], a[3], a[4])
	extra_mods = mods


## No fight waits any more: the "Preparing the world" screen goes.
func _drop_asked() -> void:
	_asked = PackedInt64Array()
	_asked_mods = []
	_asked_on = {}
	menu.loads_while_hidden = world.warming > 0
	if preparing != null:
		preparing.visible = false


## The "Preparing the world" screen: a heading and a bar that fills with the warm-up.
func _show_preparing() -> void:
	if preparing == null:
		preparing = CanvasLayer.new()
		preparing.name = "Preparing"
		preparing.layer = 3
		var back: TextureRect = TextureRect.new()
		back.texture = GameTheme.backdrop_texture()
		back.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		back.stretch_mode = TextureRect.STRETCH_SCALE
		back.set_anchors_preset(Control.PRESET_FULL_RECT)
		back.mouse_filter = Control.MOUSE_FILTER_STOP
		preparing.add_child(back)
		var center: CenterContainer = CenterContainer.new()
		center.set_anchors_preset(Control.PRESET_FULL_RECT)
		center.mouse_filter = Control.MOUSE_FILTER_IGNORE
		back.add_child(center)
		var col: VBoxContainer = VBoxContainer.new()
		col.add_theme_constant_override("separation", 18)
		center.add_child(col)
		var line: Label = Label.new()
		line.theme_type_variation = "HeadingLabel"
		line.text = GameFont.shown("Preparing the world…")
		line.add_theme_font_size_override("font_size", 22)
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		col.add_child(line)
		var trough: Panel = Panel.new()
		trough.add_theme_stylebox_override("panel", GameTheme.box("bar_back"))
		trough.custom_minimum_size = Vector2(280.0, 10.0)
		col.add_child(trough)
		_prep_bar = ColorRect.new()
		_prep_bar.color = Lobby.GOLD
		_prep_bar.set_anchors_preset(Control.PRESET_FULL_RECT)
		trough.add_child(_prep_bar)
		add_child(preparing)
	preparing.visible = true
	_show_share()


func _show_share() -> void:
	if _prep_bar != null:
		_prep_bar.anchor_right = maxf(0.03, world.warm_share())


## A new fight (before the warm-up is done: as soon as it is). seed_in below 0: a seed from the clock. from 0 or more:
## the Ascent mode in stage's look (0 to 5) from that checkpoint (AscentMode), with no Tribulation.
func start_fight(hero: int, stage: int, peril: int, seed_in: int = -1, from: int = -1) -> void:
	if dev_locked:
		return
	if _lobby_in > 0 or world.warming > 0:
		# Asked for before the world's shaders are ready: they are finished behind the "Preparing the world" screen
		# (a part a frame, _warm_step), which also gives the hero's model a moment to come, and then it starts.
		_asked = PackedInt64Array([hero, stage, peril, seed_in, from])
		_asked_mods = extra_mods.duplicate()
		_asked_on = account
		_model_us = MODEL_WAIT_US
		menu.visible = false
		menu.loads_while_hidden = true
		_show_preparing()
		return
	end_run(true)
	if online != null:
		online.unready()
	hero_i = hero
	stage_i = stage
	peril_n = peril if from < 0 else 0
	ascent_from = from
	fight_seed = seed_in if seed_in >= 0 else clock_seed()
	# The hero as the account builds it (meta.js buildHero) with the run perks (Ranks.apply_run_perks) and the
	# sworn Vows (vows.js prestart); the Vows' fight rules and the Ascent's rank perks go to the fight.
	_rank_before = AccountProgress.rank_index(account)
	run_start = RunBank.start(account, hero, stage, from)
	banked = {}
	run_open = true
	var built: Dictionary = run_start["p"]
	var start_with: PackedStringArray = built["startWith"]
	fight = Fight.new(fight_seed, stage, peril_n, HeroBuild.fight_mods(built) + extra_mods,
			RunBank.world_mods(run_start["tune"] as Dictionary), hero, int(AccountNum.f(built["stars"])), start_with,
			AccountActions.start_weapon(account, hero, AccountNum.f(built["stars"])))
	var vows: Dictionary = run_start["vows"]
	if not vows.is_empty():
		fight.set_vows(vows["deg"] as Dictionary, AccountNum.f(vows["pts"]))
	var asc: Dictionary = run_start["ascent"]
	fight.ascent_rules(AccountNum.truthy(asc["open"]), AccountNum.f(asc["gifts"]), AccountNum.f(asc["rest_heal"]),
			AccountNum.truthy(asc["start_gift"]), AccountNum.truthy(asc["life"]))
	if run_start["ward"] == true:
		fight.start_ward()
	fight.account_arts(0, int(AccountNum.f(built["heroLevel"])), kept_arts(), learned_manuals())
	if AccountNum.truthy(asc["mode"]):
		fight.ascent_mode(int(AccountNum.f(asc["from"])))
	driver = FightDriver.new(fight)
	_open_fight()
	# game.js runStart's announcement, for touch or for keys.
	tutor.run_began(fight, from)
	hud.note("Drag anywhere to move  ·  tap Wind Step to dash" if touch.used else "Move: WASD or arrows   ·   Wind Step: Space   ·   Pause: Esc")
	if driver.waiting():
		_open_choice()
	world.update(fight, 0.0)
	hud.update(fight, 0.0)


## The fight made is put on screen.
func _open_fight() -> void:
	world.begin_fight(fight, TestAccount.hero_color(hero_i))
	world.fx.cine = settings == null or settings.cine
	world.fx.running = true
	world.visible = true
	hud.reset()
	hud.run_start = run_start
	_purse_n = "-"
	_keep_purse()
	hud.visible = true
	menu.visible = false
	state = State.RUNNING
	banishing = false
	autoing = false
	if cues != null:
		cues.run_start(fight.look)
		music.run_start()


## The server began the party's fight, or this player is back in it (Online). The world is prepared behind its screen,
## with the companions' models, and the server told when it is ready (CoopGame.begin).
func start_coop(start: Dictionary) -> void:
	if coop != null and coop.same(start):
		coop.back(start)
		return
	show_menu()
	var c: CoopGame = CoopGame.new(self, online, start)
	if c.error != "" or dev_locked:
		print("COOP refused: " + c.error)
		online.leave()
		menu.flash(Online.word("left", "bad"))
		return
	coop = c
	var f: Fight = c.run.fight
	_asked = PackedInt64Array([f.mine().index, f.stage_index, f.peril, 0, -1])
	_asked_mods = []
	_asked_on = account
	_model_us = PARTY_WAIT_US
	menu.close_dialog()
	menu.visible = false
	menu.loads_while_hidden = true
	_show_preparing()


func _begin_coop() -> void:
	fight = coop.run.fight
	driver = coop.driver
	hero_i = fight.mine().index
	stage_i = fight.stage_index
	peril_n = fight.peril
	ascent_from = -1
	fight_seed = int(coop.seed_value)
	_rank_before = AccountProgress.rank_index(account)
	# The account as it was when the hero was sent; a game started anew works it out again.
	run_start = online.run_start
	if run_start.is_empty() or online.hero != hero_i:
		run_start = RunBank.start(account, hero_i, stage_i, -1, false)
	banked = {}
	run_open = true
	coop.begin()
	_open_fight()
	hud.note("You fight together: stay close" if fight.coop.bond_on else "You fight together")
	world.update(fight, 0.0)
	hud.update(fight, 0.0)


## The co-op fight is over: its results.
func coop_over() -> void:
	hud.hide_pause()
	_show_result()


## The server put the player out of the party or its fight (why: data/view/online.json "left"). A running fight ends
## here and is banked as it stands.
func coop_left(why: String) -> void:
	if coop != null and not coop.ended():
		coop.out = true
		_drop_asked()
		show_menu()
	if why != "" and state == State.MENU:
		menu.flash(Online.word("left", why))


## The account was signed in elsewhere (Online): nothing here goes on or is saved, and a screen says so. A run of the
## player's own stands still behind it and is not lost.
func sent_away() -> void:
	pause()
	away = AwayScreen.new(self)
	add_child(away)


## The player plays here again. In the browser the page is loaded anew, so that the account is the newest one; with a
## run standing still behind the screen the game goes on as it was.
func play_here() -> void:
	if OS.has_feature("web") and not run_open:
		JavaScriptBridge.eval("location.reload()", true)
		return
	let_back()
	online.play_here()


func let_back() -> void:
	if away != null:
		away.queue_free()
		away = null


# Silent while the account is played elsewhere.
func sound_away(dt: float) -> void:
	if sound != null:
		sound.hidden = true
		sound.tick(dt)


func restart() -> void:
	if coop != null:
		show_menu()
		menu.open_page("party")
		return
	tutor.again()
	start_fight(hero_i, stage_i, peril_n, -1, ascent_from)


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
	if is_inside_tree():
		var shape: Vector2 = get_viewport().get_visible_rect().size
		set_portrait(touch.used and shape.y > shape.x)
	if cloud != null:
		cloud.poll()
	if online != null:
		online.poll()
	if away != null:
		sound_away(mini(us, MAX_FRAME_US) / 1000000.0)
		return
	frame(mini(us, MAX_FRAME_US))


## One frame of usec microseconds of real time.
func frame(usec: int) -> void:
	var fight_us: int = usec
	var was_asked: bool = not _asked.is_empty()
	if _lobby_in > 0 or world.warming > 0 or not _asked.is_empty():
		_warm_step(usec)
		if was_asked and fight != null:
			# The fight has just begun: this time was the warm-up's, not its own.
			fight_us = 0
	if fight != null:
		_frame_fight(fight_us)
	elif state == State.MENU:
		tutor.hall_frame()
	audio_frame(usec / 1000000.0)


func _frame_fight(usec: int) -> void:
	var dt: float = usec / 1000000.0
	_set_dodge()
	if coop != null:
		_frame_coop(usec, dt)
		return
	var holding: bool = not world.masters.pending.is_empty()
	if state == State.RUNNING and holding:
		driver.reset_clock()
	elif state == State.RUNNING:
		var mv: Vector2 = player_move()
		driver.advance(usec, mv.x, mv.y, world.masters.stream_encounters)
		world.note_events(fight, driver.frame_events)
		hud.take_events(fight, driver.frame_events)
		tutor.hear(fight, driver.frame_events)
		tutor.run_frame(fight, dt)
		if cues != null:
			cues.hear(fight, driver.frame_events)
			music.hear(driver.frame_events)
		if fight.result != "":
			_show_result()
		elif driver.waiting():
			_open_choice()
	_keep_purse()
	if state != State.RUNNING:
		touch.end_stick()
	hud.show_stick(touch)
	world.fx.running = state == State.RUNNING and not holding
	world.update(fight, dt)
	hud.update(fight, dt if state == State.RUNNING and not holding else 0.0)
	if not world.masters.pending.is_empty():
		hud.time_label.text += "  (loading opponent…)"
	elif driver.slow_frames > 0:
		# The fight could not keep up with real time this last second: it is playing slower than it should.
		hud.time_label.text += "  (slowed)"


## A co-op frame: the fight goes on whatever is open on this screen.
func _frame_coop(usec: int, dt: float) -> void:
	if state != State.RESULT:
		coop.frame(usec)
	_keep_purse()
	if state != State.RUNNING:
		touch.end_stick()
	hud.show_stick(touch)
	var still: bool = state == State.RESULT or not coop.run.choosing.is_empty()
	world.fx.running = not still
	world.update(fight, dt)
	hud.update(fight, 0.0 if still else dt)


## The sound of a frame: what the game is doing, the per-frame sounds (low health, the gust, merged kills), the
## mixer and the music. In a web build (no threads) the sounds are made ahead in slices each frame, as the browser
## game does in its idle time: WARM_MENU_US a frame outside the fight, WARM_FIGHT_US in it.
func audio_frame(dt: float) -> void:
	if sound == null:
		return
	sound.phase = "run" if state == State.RUNNING else "paused" if state == State.PAUSED \
			else "choosing" if state == State.CHOOSING else "lobby"
	sound.hidden = is_inside_tree() and DisplayServer.window_get_mode() == DisplayServer.WINDOW_MODE_MINIMIZED
	cues.frame(fight, state == State.RUNNING)
	sound.tick(dt)
	var ms: String = "running" if state == State.RUNNING else "paused" if state == State.PAUSED \
			else "choosing" if state == State.CHOOSING else "over" if state == State.RESULT else "lobby"
	music.tick(ms, fight)
	# The notes of the composed music first (half the budget while sounds are still to make), the sounds after.
	var b: int = WARM_FIGHT_US if state == State.RUNNING else WARM_MENU_US
	var used: int = music.note_step(b if sound.warm_left() == 0 else b >> 1)
	sound.warm_step(maxi(0, b - used))


## A settings row changed (the pause's or the lobby's): the effects slider plays a click (sound.js sndFx row), the
## pause and the HUD show the change.
func settings_changed(which: String = "") -> void:
	if sound != null and which == "effects":
		sound.q("ui_click")
	if state == State.PAUSED and which == "auto":
		hud.show_settings()


## The player's wish to move now: the keys or the stick (a script's in a test).
func player_move() -> Vector2:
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
	return touch.move(v)


## Pointer events before the GUI sees them: touch, and the mouse that says touch is no longer in use.
func _input(event: InputEvent) -> void:
	if away != null:
		return
	# Under the "turn your phone sideways" screen no key reaches the game or the GUI (a focused button's Enter).
	if (touch_event(event) or (event is InputEventKey and portrait_shown())) and is_inside_tree():
		get_viewport().set_input_as_handled()


## One pointer event (_input's work; tests call it). During a run a finger on the fight is the stick (game.js's
## canvas pointerdown) or presses the HUD's Wind Step or pause button; elsewhere the first finger moved up or down
## scrolls the list it is on. A real mouse click means touch is no longer in use. True when the event is used up
## (the GUI and _unhandled_input do not see it).
func touch_event(event: InputEvent) -> bool:
	var mb: InputEventMouseButton = event as InputEventMouseButton
	if mb != null:
		if mb.device != InputEvent.DEVICE_ID_EMULATION:
			if mb.pressed and touch.used:
				set_touch(false)
			if mb.pressed and mb.button_index == MOUSE_BUTTON_LEFT and state == State.RUNNING:
				return _inspect_slot(mb.position)
			return false
		touch.steer_emulated(mb)
		return mb.pressed and in_grace()
	var mm: InputEventMouseMotion = event as InputEventMouseMotion
	if mm != null:
		if mm.device == InputEvent.DEVICE_ID_EMULATION:
			touch.steer_emulated(mm)
			return false
		# A browser also hands the finger's moves on as moves of a mouse of its own (measured: device 32, beside
		# Godot's emulated mouse at the same place), which would pan the chart twice. While a finger is down only
		# Godot's emulated mouse moves.
		if not _fingers.is_empty():
			mm.relative = Vector2.ZERO
			mm.screen_relative = Vector2.ZERO
			mm.velocity = Vector2.ZERO
			return true
		return false
	var st: InputEventScreenTouch = event as InputEventScreenTouch
	if st != null:
		if not touch.used:
			set_touch(true)
		return _screen_touch(st)
	var sd: InputEventScreenDrag = event as InputEventScreenDrag
	if sd != null:
		touch.tap_drag(sd.index, sd.position)
		if touch.stick_drag(sd.index, sd.position):
			return true
		return sd.index == _first_finger and touch.scroll_drag(sd.relative)
	return false


func _screen_touch(st: InputEventScreenTouch) -> bool:
	if not st.pressed:
		_fingers.erase(st.index)
		var tapped: String = touch.tap_release(st.index, st.position)
		touch.stick_release(st.index)
		if st.index == _first_finger:
			_first_finger = -1
			touch.scroll_release()
		if tapped != "" and not st.canceled and not portrait_shown():
			pause(tapped)
		return false
	_fingers[st.index] = true
	if _first_finger < 0:
		_first_finger = st.index
	if portrait_shown():
		return true
	if state == State.RUNNING:
		match hud.touch_hit(st.position):
			"dash":
				driver.press_dash()
				return true
			"pause":
				pause()
				return true
			"button":
				return false
		# The build bar is where a thumb lands to steer: the finger is the stick there too, and only a quick tap
		# opens the build, when it lets go.
		var on_art: String = hud.build_bar.equipped_at(st.position)
		if on_art != "":
			touch.tap_press(st.index, st.position, on_art)
		touch.stick_press(st.index, st.position)
		return true
	if st.index == _first_finger and not warming():
		var over: Node = hud
		if state == State.MENU:
			over = menu.dialog if menu.dialog_open() else menu
		touch.scroll_press(TouchInput.list_under(over, st.position))
	return false


## Touch in use or not: the HUD's touch buttons and the hints follow.
func set_touch(on: bool) -> void:
	touch.used = on
	if not on:
		touch.end_stick()
		set_portrait(false)
	hud.set_touch(on)
	menu.set_touch(on)


## hud.js hudGrace: a tap that lands just after a hand (350 ms) or the results (500 ms) opened is the tail of a quick
## second tap or a Wind Step tap aimed at the screen before, so it cannot pick a card the player has not seen. Only
## taps wait (the mouse Godot makes from a finger); keys and mouse clicks never do.
func in_grace() -> bool:
	var g: int = TouchInput.GRACE_CHOICES_MS if state == State.CHOOSING else TouchInput.GRACE_RESULTS_MS if state == State.RESULT else 0
	return g > 0 and Time.get_ticks_msec() - opened_ms < g


## Whether the "turn your phone sideways" screen shows: then no key, tap or chart drag reaches the game.
func portrait_shown() -> bool:
	return turn_hint != null and turn_hint.visible


## "Turn your phone sideways" over everything (on: touch is in use and the screen is taller than wide; _process asks
## every frame). A run is kept paused for as long as it shows. The JavaScript game plays upright with a narrow view;
## the port's fight view is a fixed 1280x720.
func set_portrait(on: bool) -> void:
	if on and state == State.RUNNING:
		pause()
	if on == portrait_shown():
		return
	if on and turn_hint == null:
		turn_hint = CanvasLayer.new()
		turn_hint.name = "TurnHint"
		turn_hint.layer = 5
		var back: TextureRect = TextureRect.new()
		back.texture = GameTheme.backdrop_texture()
		back.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		back.stretch_mode = TextureRect.STRETCH_SCALE
		back.set_anchors_preset(Control.PRESET_FULL_RECT)
		back.mouse_filter = Control.MOUSE_FILTER_STOP
		turn_hint.add_child(back)
		var col: VBoxContainer = VBoxContainer.new()
		col.set_anchors_preset(Control.PRESET_FULL_RECT)
		col.alignment = BoxContainer.ALIGNMENT_CENTER
		col.add_theme_constant_override("separation", 28)
		back.add_child(col)
		var line: Label = Label.new()
		line.theme_type_variation = "TitleLabel"
		line.text = "Turn your phone sideways"
		line.add_theme_font_size_override("font_size", 72)
		line.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		col.add_child(line)
		var sub: Label = Label.new()
		sub.text = "Sworn to the End is played with the screen held wide."
		sub.add_theme_font_size_override("font_size", 40)
		sub.add_theme_color_override("font_color", GameTheme.color("mute"))
		sub.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		sub.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		col.add_child(sub)
		add_child(turn_hint)
	turn_hint.visible = on
	menu.covered = on
	if on:
		touch.end_stick()
		touch.scroll_release()


func _unhandled_input(event: InputEvent) -> void:
	var k: InputEventKey = event as InputEventKey
	if k == null or not k.pressed or k.echo:
		return
	if handle_key(k.keycode) and is_inside_tree():
		get_viewport().set_input_as_handled()


## What a key does in each state. Returns true when it was used.
func handle_key(code: Key) -> bool:
	if portrait_shown():
		return true
	# The developers' gate takes no keys: the lobby behind it stays shut.
	if dev_locked:
		return true
	match state:
		State.MENU:
			if warming():
				return true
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
			if code == KEY_A:
				toggle_auto()
				return true
			if code == KEY_ESCAPE and autoing:
				toggle_auto()
				return true
		State.PAUSED:
			if code == KEY_ESCAPE or code == KEY_P:
				resume()
				return true
			if hud.readout.visible:
				return false
			if code == KEY_R and coop == null:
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
		key = "%s|%d|%s" % [fight.asc.on, fight.asc.pay.size(), fight.mine().stats.get_stat("jade_find")]
	if key == _purse_n:
		return
	_purse_n = key
	if not began:
		hud.purse = {}
		hud.trial_jade = -1.0
		return
	var ctx: AccountCtx = AccountCtx.new(RngStream.new(1), SaveStore.today(), SaveStore.now_ms(), store != null and store.stored)
	var now: Dictionary = RunBank.sealed_now(account, ctx, RunBank.summary(fight, hero_i, run_start, fight.view_seat))
	hud.purse = now["ascent"] if fight.asc.on else {}
	hud.trial_jade = AccountNum.f(now["trial_jade"])


func _inspect_slot(point: Vector2) -> bool:
	var id: String = hud.build_bar.equipped_at(point)
	if id == "":
		return false
	pause(id)
	return true


func pause(inspect_id: String = "") -> void:
	if state != State.RUNNING:
		return
	state = State.PAUSED
	touch.end_stick()
	if inspect_id == "":
		hud.show_pause(fight, fight_seed)
	else:
		hud.readout.present(fight, hud.build_bar.slots, inspect_id)
	if sound != null:
		sound.q("ui_open")


func resume() -> void:
	if state != State.PAUSED:
		return
	state = State.RUNNING
	hud.hide_pause()
	driver.reset_clock()
	if sound != null:
		sound.q("ui_close")


func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT and state == State.RUNNING and coop == null:
		pause()
	# Closing the program on the Ascent (ascent.js pagehide): the climb is banked as a fall, so the sealed trial and
	# the floors cleared are kept. Any other run left open is not banked, as in the JavaScript game.
	if what == NOTIFICATION_WM_CLOSE_REQUEST and climbing():
		end_run(true)


## Whether a run on screen is past its master's fall (the Ascent's gate) and not banked yet.
func climbing() -> bool:
	return run_open and fight != null and fight.asc != null and fight.asc.began and fight.result == ""


## Opens the next waiting choice (deals its hand), or goes back to the fight when none waits. A hand of boons only
## is taken by itself when auto-select is on (hud.js hudTryAutoChoice).
func _open_choice() -> void:
	var h: FightHero = fight.mine()
	while true:
		while h.hand.is_empty():
			if h.choices.is_empty():
				back_to_fight()
				return
			var before: int = fight.events.size()
			choice = fight.next_choice(0)
			_take_loose_events(before)
		if not _auto_pick():
			break
		if fight.result != "":
			_show_result()
			return
	show_hand()


## The hand dealt is put before the player.
func show_hand() -> void:
	if state == State.PAUSED:
		hud.hide_pause()
	state = State.CHOOSING
	banishing = false
	autoing = false
	touch.end_stick()
	_show_cards()


## The hand drawn again. hud.js hudOpen: every deal, reroll and banish redraw restarts the tap grace, so a quick
## second tap on Reroll does not spend a second reroll and a tap in banish mode cannot take the card just dealt.
func _show_cards() -> void:
	opened_ms = Time.get_ticks_msec()
	redraw_cards()


## The hand as it stands, with the tutorial's advice, without the tap grace starting again.
func redraw_cards() -> void:
	if coop == null:
		tutor.hand(fight, choice, banishing)
	hud.show_cards(fight, choice, banishing, (2 if autoing else 1) if all_boons() else 0)


## hud.js hudAllBoons: a hand the game dealt itself (not a shrine's or the climb's) of boons only, one of them a boon
## auto-select can take.
func all_boons() -> bool:
	if fight == null or choice.has("hand"):
		return false
	var hand: Array[Dictionary] = fight.mine().hand
	if hand.is_empty():
		return false
	var some: bool = false
	for c: Dictionary in hand:
		if str(c.get("kind", "")) != "boon":
			return false
		if GameSettings.AUTO_META.has(str(c.get("id", ""))):
			some = true
	return some


## The card auto-select takes of this hand (the boon it names, else the first), or -1: the player chooses.
func auto_index() -> int:
	if settings == null or settings.auto_boon == "" or not all_boons():
		return -1
	var h: FightHero = fight.mine()
	for k: int in h.hand.size():
		if str(h.hand[k].get("id", "")) == settings.auto_boon:
			return k
	return 0


## A note of what auto-select took in a co-op fight (the card is taken a moment later).
func note_auto(card: Dictionary) -> void:
	var m: Array = GameSettings.AUTO_META.get(str(card.get("id", "")), [])
	if not m.is_empty():
		hud.note(GameFont.shown("Auto · " + str(hud.card_text(fight, card)["name"])), Color.html(str(m[3])))


## The boon auto-select names taken through the fight's own pick, and told.
func _auto_pick() -> bool:
	var i: int = auto_index()
	if i < 0:
		return false
	var h: FightHero = fight.mine()
	var card: Dictionary = h.hand[i]
	var id: String = str(card.get("id", ""))
	var hp_before: float = h.hp
	var before: int = fight.events.size()
	fight.pick(0, i)
	_take_loose_events(before)
	var m: Array = GameSettings.AUTO_META.get(id, [])
	if not m.is_empty():
		var gain: String = m[4]
		if id == "ginseng":
			var healed: int = roundi(h.hp - hp_before)
			gain = "+%d health" % healed if healed > 0 else "full health" if h.hp >= h.stats.get_stat("max") else "no heal"
		hud.note(GameFont.shown("Auto · %s (%s)" % [str(hud.card_text(fight, card)["name"]), gain]), Color.html(str(m[3])))
		world.fx.float_text(h.x, h.y, gain, Color.html(str(m[3])))
	return true


## The choice's Auto-select button (A): the next card picked is also the boon taken from now on.
func toggle_auto() -> void:
	if state != State.CHOOSING or banishing or not all_boons():
		return
	autoing = not autoing
	_show_cards()


## The HUD chip or the pause's Turn off: level-ups ask again.
func auto_off() -> void:
	if settings == null or settings.auto_boon == "":
		return
	settings.set_auto_boon("")
	hud.note("Auto-select off · level-ups will pause again", Color.html("#deb978"))
	if sound != null:
		sound.q("ui_click")
	if state == State.PAUSED:
		hud.show_settings()


## The auto-dodge chip on the HUD: off (autododge.js autoDodgeOff).
func dodge_off() -> void:
	settings.set_auto_dodge(false)
	hud.note("Auto-dodge off · manual movement restored", Color.html("#deb978"))
	if sound != null:
		sound.q("ui_click")
	if state == State.PAUSED:
		hud.show_settings()


## Whether this player has the developers' auto-dodge (autoDodgeAllowed): signed in with a developer's number, or a
## developer's own build (run from the project, or a debug or check build) with nobody signed in.
func dodge_allowed() -> bool:
	if cloud != null and cloud.number >= 0.0:
		if _dev_numbers == null:
			_dev_numbers = CloudLink.data().get("dev_numbers", [])
		return CloudRules.is_dev(cloud.number, _dev_numbers)
	return WebProbe.checks_allowed()


# The auto-dodge as the settings and the account have it now. Never in a co-op fight, whose moves go by the server.
func _set_dodge() -> void:
	hud.dev = coop == null and dodge_allowed()
	var on: bool = hud.dev and settings != null and settings.auto_dodge
	var paths: bool = hud.dev and settings != null and settings.dodge_paths
	driver.dodge = dodge if on or paths else null
	driver.dodge_on = on
	if driver.dodge == null:
		dodge.reset()
	hud.dodge_chip.visible = on
	dodge_paths.visible = paths and state == State.RUNNING
	if dodge_paths.visible:
		dodge_paths.queue_redraw()


func back_to_fight() -> void:
	state = State.RUNNING
	banishing = false
	hud.hide_cards()
	driver.reset_clock()


## Card i of the hand: taken, or banished in banish mode.
func choose(i: int) -> void:
	if state != State.CHOOSING:
		return
	var h: FightHero = fight.mine()
	if i < 0 or i >= h.hand.size():
		return
	if coop != null and banishing:
		banishing = false
		coop.choose(i, true)
		if sound != null:
			sound.q("banish")
		return
	var before: int = fight.events.size()
	if banishing:
		fight.banish_card(0, i)
		banishing = false
		_take_loose_events(before)
		if sound != null:
			sound.q("banish")
		_show_cards()
		return
	var card: Dictionary = h.hand[i]
	var m: Array = GameSettings.AUTO_META.get(str(card.get("id", "")), []) if autoing else []
	autoing = false
	if not m.is_empty() and settings != null:
		settings.set_auto_boon(str(card.get("id", "")))
		hud.note("Auto-select on · %s · Esc to change" % m[1], Color.html(str(m[3])))
	if coop != null:
		coop.choose(i, false)
		return
	fight.pick(0, i)
	tutor.picked()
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
	if coop != null:
		coop.reroll()
		return
	var before: int = fight.events.size()
	if fight.reroll(0):
		banishing = false
		if sound != null:
			sound.q("reroll")
	_take_loose_events(before)
	_show_cards()


func toggle_banish() -> void:
	if state != State.CHOOSING:
		return
	var h: FightHero = fight.mine()
	banishing = not banishing and h.banishes > 0
	autoing = false
	_show_cards()


## Events the fight made outside a step (a pick's union or heal): the HUD hears them too.
func _take_loose_events(before: int) -> void:
	if fight.events.size() > before:
		world.note_events(fight, fight.events.slice(before))
		hud.take_events(fight, fight.events.slice(before))
		tutor.hear(fight, fight.events.slice(before))
		if cues != null:
			cues.hear(fight, fight.events.slice(before))
			music.hear(fight.events.slice(before))


func _show_result() -> void:
	state = State.RESULT
	opened_ms = Time.get_ticks_msec()
	hud.hide_cards()
	_bank()
	_sound_end()
	if coop == null:
		tutor.run_ended()
	hud.show_result(fight, banked, account, tutor.guided and coop == null)


## The run into the account (RunBank.bank), then the save written when there is a store.
## Ends a run that is still going as the pause menu's "End run and bank rewards" does in the JavaScript game
## (hud.js: end() with no win): it is banked as a loss and saved. Nothing when no run is open. quiet: left by a
## restart, the lobby or closing the program, so the end's sounds (defeat, tally, rank gong) are not played.
func end_run(quiet: bool = false) -> void:
	# A co-op run that went on in another window of this account is banked there.
	if coop != null and coop.moved:
		run_open = false
	if run_open and fight != null:
		# After the master fell the run is a win (hud.js end(): won||run.won), so the master's loot comes first.
		if fight.asc != null and fight.asc.began and fight.result == "":
			fight.end_won()
		_bank()
		if quiet:
			if cues != null:
				cues.run_quiet()
		else:
			_sound_end()


## hud.js end(): the run's last sounds and its closing music (the rank gong when the run raised the rank).
func _sound_end() -> void:
	if cues == null:
		return
	var won: bool = fight.result == "won"
	cues.run_end(won, _rank_before, AccountProgress.rank_index(account))
	music.run_end(won, fight.look)


func _bank() -> void:
	run_open = false
	var ctx: AccountCtx = account_ctx()
	var r: AccountActions.Result = RunBank.bank(account, ctx, RunBank.summary(fight, hero_i, run_start, fight.view_seat))
	account = r.account
	banked = r.value
	if store != null and not store.write(account, ctx, r.writes):
		save_failed()
	if online != null and online.link.on():
		online.report()


## A write the store refused or that failed (a full browser storage, a full disk): the player is told, unless the
## store is held on purpose and already says so on the menu.
func save_failed() -> void:
	var last: String = store.notes[store.notes.size() - 1] if not store.notes.is_empty() else ""
	print("SAVE " + last)
	if store.writable:
		menu.flash("Progress could not be saved: " + last)
		menu.set_notice("The last change could not be saved (%s). It is kept while the game stays open and is saved again with the next change." % last)
	elif store.held == "other-tab" or store.held == "storage":
		# Held by this write (another tab wrote the save, or the storage could not be read): the player is told now,
		# and the cloud sync stops.
		menu.flash("Progress could not be saved: " + last)
		menu.set_notice(store.notice())
		if cloud != null:
			cloud.store_held()


func kept_arts() -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for v: Variant in AccountArsenal.keep(account, store != null and store.stored):
		out.append(str(v))
	return out


func learned_manuals() -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for id: String in AccountContent.shared().manual_ids:
		if AccountProgress.learned(account, id):
			out.append(id)
	return out
