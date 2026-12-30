class_name CoopRun
extends RefCounted
## A co-op fight as every player's game runs it. The fight itself is never sent: the server sends the same setup and
## the same numbered turns (what each player pressed) to everybody, and each game works out the same fight from them.
## So nothing here may depend on whose screen it is. One turn is data/fight/coop.json turn.steps fight steps, or,
## while anybody still has a card to choose, a tick of the choice's clock with the fight standing still.
##
## setup: {seed, stage, peril, bond, party: [loadout, ...]} (loadout: account/coop_loadout.gd), as read from the
## server's text. An input: {s: seat, m: [x, y] the wish to move in -100..100 (kept until changed), d: 1 Wind Step,
## a: ["pick" | "banish", hand number, card] or ["reroll", hand number], q: 1 the player left}.

const MOVE: float = 100.0
const OPS: Array[String] = ["=", "+", "*", "/", "min", "max", "flag"]

var fight: Fight = null
## Why the setup was refused ("" when the fight began).
var error: String = ""
var turns: int = 0
## Goes left in the turn begun (go).
var left_in_turn: int = 0
## Everything the fight told since the last turn began (the view shows it).
var events: Array[Dictionary] = []
## Seats with a hand on the table, and the seconds left before their first card is taken for them.
var choosing: PackedInt32Array = PackedInt32Array()
var choose_left: float = 0.0
## Each seat's hand's title and kicker (Fight.next_choice), for the player's own cards.
var titles: Array[Dictionary] = []
var _steps: int = 3
var _turn_secs: float = 0.05
var _choose_secs: float = 20.0
var _check: int = 40


func _init(setup: Dictionary) -> void:
	error = _begin(setup)
	if error != "":
		fight = null


## One player's build as it came over the network, or why it cannot be used. Every game checks the same text, so all
## of them refuse the same party.
static func loadout_error(v: Variant, data: FightData) -> String:
	if not v is Dictionary:
		return "not a loadout"
	var d: Dictionary = v
	for key: String in ["hero", "stars", "level", "loot", "qi", "heal"]:
		if not d.get(key) is float or not is_finite(d[key] as float):
			return "no " + key
	if (d["hero"] as float) < 0.0 or (d["hero"] as float) > 99.0 or (d["stars"] as float) < 0.0:
		return "no such hero"
	if not d.get("weapon", "") is String:
		return "bad weapon"
	for key: String in ["keep", "learned"]:
		if not d.get(key) is Array:
			return "no " + key
	if not d.get("mods") is Array or (d["mods"] as Array).size() > 200:
		return "no stats"
	for m: Variant in d["mods"] as Array:
		if not m is Array or (m as Array).size() != 3:
			return "a bad stat"
		var one: Array = m
		if not one[0] is String or not one[1] is String or not OPS.has(one[1] as String):
			return "a bad stat"
		if one[1] == "flag":
			if not one[2] is String:
				return "a bad flag"
		elif not one[2] is float or not is_finite(one[2] as float):
			return "a bad stat: " + str(one[0])
		elif not data.hero.has(one[0]) and one[1] != "=" and one[1] != "+":
			# Only a stat the fight's sheet holds can be multiplied (StatSheet).
			return "a bad stat: " + str(one[0])
	return ""


func _begin(setup: Dictionary) -> String:
	var data: FightData = FightData.shared()
	var turn_rules: Dictionary = data.coop["turn"]
	_steps = int(FightData.num(turn_rules, "steps"))
	_turn_secs = float(_steps) / data.rule("steps_per_second")
	_choose_secs = FightData.num(turn_rules, "choose_secs")
	_check = int(FightData.num(turn_rules, "check_every"))
	for key: String in ["seed", "stage", "peril"]:
		if not setup.get(key) is float or not ((setup[key] as float) >= 0.0):
			return "no " + key
	if not setup.get("party") is Array:
		return "no party"
	var party: Array = setup["party"]
	if party.size() < 2 or party.size() > Coop.most(data):
		return "a party is 2 to %d players" % Coop.most(data)
	var loot: float = 1.0
	var qi: float = 1.0
	var healing: float = 1.0
	for v: Variant in party:
		var why: String = loadout_error(v, data)
		if why != "":
			return why
		var d: Dictionary = v
		# The ranks' run-wide gains belong to the whole field: the party has its best member's.
		loot = maxf(loot, d["loot"] as float)
		qi = maxf(qi, d["qi"] as float)
		healing = maxf(healing, d["heal"] as float)
	var first: Dictionary = party[0]
	fight = Fight.new(int(setup["seed"] as float), int(setup["stage"] as float), int(setup["peril"] as float), first["mods"] as Array,
		[["loot", "*", loot], ["qi", "*", qi], ["heal", "*", healing]], int(first["hero"] as float),
		int(first["stars"] as float), PackedStringArray(), str(first["weapon"]))
	for i: int in range(1, party.size()):
		var d: Dictionary = party[i]
		if fight.join(d["mods"] as Array, int(d["hero"] as float), int(d["stars"] as float), str(d["weapon"])) != i:
			return "no seat left"
	for i: int in party.size():
		var d: Dictionary = party[i]
		fight.account_arts(i, int(d["level"] as float), _texts(d["keep"] as Array), _texts(d["learned"] as Array))
		if d.get("ward") == true:
			fight.heroes[i].ward = true
		titles.append({})
	var bond: bool = setup.get("bond") == true
	fight.begin_coop(bond)
	_deal()
	return ""


static func _texts(a: Array) -> PackedStringArray:
	var out: PackedStringArray = PackedStringArray()
	for v: Variant in a:
		out.append(str(v))
	return out


func over() -> bool:
	return fight == null or fight.result != ""


## One turn from the server, all of it. inputs in the order the server put them.
func turn(inputs: Array) -> void:
	begin_turn(inputs)
	var told: Array[Dictionary] = []
	while left_in_turn > 0:
		told.append_array(events)
		go()
	events = told + events


## Fight steps in a turn.
func turn_steps() -> int:
	return _steps


## The turn's inputs, and how many goes (go) the turn is: a screen shows them one after the other, so that the fight
## moves as smoothly as one that runs by the local clock.
func begin_turn(inputs: Array) -> void:
	events.clear()
	left_in_turn = 0
	if over():
		return
	turns += 1
	for v: Variant in inputs:
		if v is Dictionary:
			_input(v as Dictionary)
	left_in_turn = _steps


## The next step of the turn. The whole turn is one go while the fight stands still for the players' cards.
func go() -> void:
	events.clear()
	if left_in_turn <= 0 or over():
		left_in_turn = 0
		return
	if not choosing.is_empty():
		# Cards dealt within the turn end it: their clock starts with the next one.
		left_in_turn = 0
		choose_left -= _turn_secs
		if choose_left <= 0.0:
			for seat: int in choosing.duplicate():
				_told(func() -> void: fight.pick(seat, 0))
			_deal()
		return
	left_in_turn -= 1
	fight.step()
	events.append_array(fight.events)
	if over():
		left_in_turn = 0
		return
	_deal()
	if not choosing.is_empty():
		left_in_turn = 0


func _input(d: Dictionary) -> void:
	if not d.get("s") is float:
		return
	var seat: int = int(d["s"] as float)
	if seat < 0 or seat >= fight.heroes.size() or fight.coop.mates[seat].gone:
		return
	if d.has("q"):
		_told(func() -> void: fight.coop.leave(fight, seat))
		_deal()
		return
	var m: Variant = d.get("m")
	if m is Array and (m as Array).size() == 2 and (m as Array)[0] is float and (m as Array)[1] is float:
		var x: float = (m as Array)[0]
		var y: float = (m as Array)[1]
		if is_finite(x) and is_finite(y):
			fight.set_move(seat, clampf(x, -MOVE, MOVE) / MOVE, clampf(y, -MOVE, MOVE) / MOVE)
	if d.has("d") and choosing.is_empty():
		_told(func() -> void: fight.dash(seat))
	var a: Variant = d.get("a")
	if a is Array:
		_act(seat, a as Array)


# A card chosen. The hand number says which hand the player was looking at: one that has changed since is left alone.
func _act(seat: int, a: Array) -> void:
	var h: FightHero = fight.heroes[seat]
	if a.size() < 2 or not a[1] is float or int(a[1] as float) != h.hand_n or h.hand.is_empty():
		return
	var card: int = int(a[2] as float) if a.size() > 2 and a[2] is float else -1
	match str(a[0]):
		"pick":
			_told(func() -> void: fight.pick(seat, card))
		"reroll":
			_told(func() -> void:
				if fight.reroll(seat):
					h.hand_n += 1)
		"banish":
			_told(func() -> void:
				if fight.banish_card(seat, card):
					h.hand_n += 1)
	_deal()


## Deals the next waiting choice to every hero without a hand, in seat order, and counts who is choosing.
func _deal() -> void:
	var before: int = choosing.size()
	choosing.clear()
	for h: FightHero in fight.heroes:
		if fight.coop.mates[h.seat].gone:
			continue
		while h.hand.is_empty() and not h.choices.is_empty():
			_told(func() -> void: titles[h.seat] = fight.next_choice(h.seat))
			h.hand_n += 1
			choose_left = _choose_secs
		if not h.hand.is_empty():
			choosing.append(h.seat)
	if before == 0 and not choosing.is_empty():
		choose_left = _choose_secs


# Runs something that happens outside a step and keeps what the fight told about it.
func _told(what: Callable) -> void:
	var before: int = fight.events.size()
	what.call()
	if fight.events.size() > before:
		events.append_array(fight.events.slice(before))


## Whether the games compare notes after this turn (checksum).
func check_due() -> bool:
	return turns % _check == 0


## A number that is the same in every game as long as they run the same fight.
func checksum() -> int:
	var n: PackedFloat64Array = PackedFloat64Array([float(fight.steps), float(fight.rng.state), float(fight.kills),
		float(fight.spawned), fight.damage_total, fight.jade, float(fight.drops.size())])
	for h: FightHero in fight.heroes:
		n.append_array([h.x, h.y, h.hp, h.xp, float(h.level), float(h.hand_n)])
	for e: Foe in fight.foes:
		n.append_array([e.x, e.y, e.hp])
	return hash(n.to_byte_array())
