class_name LobbyAscent
extends RefCounted
## The Courtyard's Ascent, its own endless mode (AscentMode): the dialog the Ascent chip opens. It shows the six
## looks a climb can take (open, or what opens it), the checkpoint to start from (◀ ▶ through the checkpoints the
## look has reached, and a jump to the highest), the look's record, the rules in short, and "Begin the climb",
## which asks GameMain for the climb through the lobby's signal ascent_pressed (Lobby.asc_look, Lobby.asc_from).
## Nothing here changes the account.


static func _c() -> AccountContent:
	return AccountContent.shared()


## The chip's text: the mode's best floor, or the rank that opens it.
static func chip_text(acc: Dictionary) -> String:
	if not AscentMode.any_open(acc):
		return "登 Ascent: reach " + LobbyVows.rank_name(Ranks.ascent_rank(0) + 1)
	var top: float = 0.0
	for s: int in AscentMode.looks():
		top = maxf(top, AscentMode.best(acc, s))
	return "登 Ascent · " + ("best floor %d" % roundi(top) if top > 0.0 else "no climb yet")


## Why look s is shut, or "" when it is open.
static func look_lock(acc: Dictionary, s: int) -> String:
	if AscentMode.look_open(acc, s):
		return ""
	return "Opens at " + LobbyVows.rank_line(Ranks.ascent_rank(s))


## The start a checkpoint gives, in words: "Floor 1" or "Floor 11 · checkpoint 10".
static func from_text(from: int) -> String:
	return "Floor 1" if from <= 0 else "Floor %d · checkpoint %d" % [from + 1, from]


## Keeps the lobby's choice inside what the account allows: an open look (the Courtyard's stage's look when it is
## open, else the first open one) and a checkpoint it has reached.
static func settle(l: Lobby) -> void:
	var acc: Dictionary = l.account
	if not AscentMode.look_open(acc, l.asc_look):
		var want: int = posmod(l.stage, AscentMode.looks())
		l.asc_look = want if AscentMode.look_open(acc, want) else 0
		for s: int in AscentMode.looks():
			if not AscentMode.look_open(acc, l.asc_look) and AscentMode.look_open(acc, s):
				l.asc_look = s
	var top: int = AscentMode.top_checkpoint(acc, l.asc_look)
	l.asc_from = clampi(l.asc_from, 0, top)
	l.asc_from -= l.asc_from % AscentMode.every()


static func open(l: Lobby) -> void:
	settle(l)
	var acc: Dictionary = l.account
	var any: bool = AscentMode.any_open(acc)
	var s: int = l.asc_look
	var best: float = AscentMode.best(acc, s)
	var text: String
	if any:
		text = "Endless floors in the look of a stage: each floor is a 50 s wave and a guardian (Gate Wardens, a Duel of Echoes or the echo of a master), and foes grow stronger every floor. No Tribulation here."
		text += "\n\nEvery floor cleared adds to a purse. Descend at a rest and keep it all; fall, and you keep part of it. Items, shards and stones found are always kept."
		text += "\n\nCheckpoints every %d floors: clear floor %d in a look and later climbs there may start on floor %d." % [AscentMode.every(), AscentMode.every(), AscentMode.every() + 1]
		text += "\n\nBest in %s: %s" % [TestAccount.stage_name(s), ("floor %d" % roundi(best)) if best > 0.0 else "none yet"]
	else:
		text = "The Ascent is an endless climb of floors in the look of a stage. Reach %s to open it; later Renown ranks open the other looks." \
				% LobbyVows.ascent_rank(0)
	var go_ok: bool = any and AscentMode.can_start(acc, s, l.asc_from) and l.is_hero_open(l.hero)
	l.open_dialog("Endless mode", "The Ascent", text,
			[["Begin the climb · " + from_text(l.asc_from), begin.bind(l), "primary", not go_ok], ["Close", null, "ghost"]])
	var x: VBoxContainer = l.dialog_extra
	l.label(x, "Look", 15, Lobby.GOLD)
	var looks: GridContainer = GridContainer.new()
	looks.columns = 3
	looks.add_theme_constant_override("h_separation", 6)
	looks.add_theme_constant_override("v_separation", 6)
	x.add_child(looks)
	for i: int in AscentMode.looks():
		var lock: String = look_lock(acc, i)
		var b: Button = l.button(looks, TestAccount.stage_name(i) + ("\n" + lock if lock != "" else
				"\nbest floor %d" % roundi(AscentMode.best(acc, i)) if AscentMode.best(acc, i) > 0.0 else "\nno climb yet"),
				pick_look.bind(l, i), true, lock != "")
		b.theme_type_variation = "TileButton"
		b.toggle_mode = true
		b.set_pressed_no_signal(i == s and lock == "")
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.add_theme_font_size_override("font_size", 14)
	if not any:
		return
	var top: int = AscentMode.top_checkpoint(acc, s)
	l.label(x, "Start", 15, Lobby.GOLD)
	var r: HBoxContainer = l.row(x, 8)
	var e: int = AscentMode.every()
	l.button(r, "◀", pick_from.bind(l, l.asc_from - e), true, l.asc_from <= 0).tooltip_text = "An earlier checkpoint"
	var at: Label = l.label(r, from_text(l.asc_from), 17, Lobby.GOLD)
	at.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	at.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	l.button(r, "▶", pick_from.bind(l, l.asc_from + e), true, l.asc_from >= top).tooltip_text = "A later checkpoint"
	l.role(l.button(r, "Highest", pick_from.bind(l, top), true, l.asc_from >= top), "ghost")
	l.para(x, "Checkpoints reached here: %s" % ("none yet: clear floor %d" % e if top <= 0 else "up to floor %d" % top), 13, Lobby.DIM)


static func pick_look(l: Lobby, s: int) -> void:
	if l.asc_look != s:
		l.asc_look = s
		l.asc_from = AscentMode.top_checkpoint(l.account, s)
	open(l)


static func pick_from(l: Lobby, from: int) -> void:
	l.asc_from = from
	open(l)


static func begin(l: Lobby) -> void:
	settle(l)
	if not AscentMode.can_start(l.account, l.asc_look, l.asc_from) or not l.is_hero_open(l.hero):
		l.flash("That climb is not open")
		return
	l.ascent_pressed.emit()
