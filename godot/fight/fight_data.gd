class_name FightData
extends RefCounted
## The fight's numbers, read from data/fight/*.json through JsJson, so every number is exactly the one written there.
## Content numbers live in those files and never in .gd text (godot/AGENTS.md, "Numbers written in code").
## Read once and shared: nothing in here changes during a fight.

const DIR: String = "res://data/fight/"

var rules: Dictionary = {}
var hero: Dictionary = {}
## name -> FoeKind
var kinds: Dictionary = {}
var stages: Array[StageRules] = []
## status kind -> "immune" | "double" | "normal" (what a master does with it)
var status_on_master: Dictionary = {}
## Kinds whose time is counted by their own step (Afflict: damage over time, frost), not by StatusList.tick.
var status_own_clock: Dictionary = {}
## masters.json: one master per stage, the master's own numbers, the masters' moves, archers, rivals and shots.
var masters: Array[Dictionary] = []
var master: Dictionary = {}
var moves: Dictionary = {}
var archer: Dictionary = {}
var rival: Dictionary = {}
var shot: Dictionary = {}
## arts.json (written from the JavaScript game by tests/godot/ref/arts_data.cjs): id -> definition, in the game's
## order (the order of the card pool), the unions in order, the boons, what each passive changes, the arts a ward
## vow bars, and the card deal's weights.
var arts: Dictionary = {}
var art_order: PackedStringArray = PackedStringArray()
var unions: Array[Dictionary] = []
var boons: Array[Dictionary] = []
var boon_gain: Dictionary = {}
var passive_fx: Dictionary = {}
var ward_arts: PackedStringArray = PackedStringArray()
var deal: Dictionary = {}
## arts_wide.json, the wider arsenal (used only by an Armory with wide on): its arts are in arts above too (so every
## lookup by id finds them), in their own card order here; its unions.
var wide_order: PackedStringArray = PackedStringArray()
var wide_unions: Array[Dictionary] = []
var wide_union_by_id: Dictionary = {}
## weapons.json: each weapon's numbers (id -> name -> number), and "shared" for the numbers every weapon uses.
var weapons: Dictionary = {}
## loot.json: drops, pick-ups and level-ups (Loot); drop_tables: loot table name -> Array of LootRoll, the base
## table already scaled for each ordinary kind; loot_kinds, valuable, swept: type -> true.
var loot: Dictionary = {}
var drop_tables: Dictionary = {}
var loot_kinds: Dictionary = {}
var valuable: Dictionary = {}
var swept: Dictionary = {}
## Hazard storms and the stage events (storms.json, events.json): their numbers, texts and blessings.
var storms: Dictionary = {}
var events: Dictionary = {}
## The terrain's numbers and each stage's solids and breakables (terrain.json; Terrain reads it).
var terrain: Dictionary = {}
## The Vows' and the Ascent's fight numbers and texts (vows.json, ascent.json; FightVows and FightAscent read them).
var vows: Dictionary = {}
var ascent: Dictionary = {}
## The endless stages past the sixth (endless.json; stage_rules): each stage's step past stage 6, names and texts.
var endless: Dictionary = {}
## Co-op's numbers (coop.json; Coop and CoopRun read them).
var coop: Dictionary = {}
## Reasons the files could not be read; empty when all is well.
var errors: PackedStringArray = PackedStringArray()
var _dir: String = DIR
var _wide_weapons: Dictionary = {}
var _all_unions: Array[Dictionary] = []

static var _shared: FightData = null


static func shared() -> FightData:
	if _shared == null:
		_shared = FightData.new()
		_shared._load(DIR)
	return _shared


## How a kind moves (FoeKind.ai_id).
enum Ai { CHASE, ARCHER, RIDER, WARDEN, THIEF, RIVAL, MASTER }
const AI_NAMES: Dictionary = {"chase": Ai.CHASE, "archer": Ai.ARCHER, "rider": Ai.RIDER, "warden": Ai.WARDEN,
	"thief": Ai.THIEF, "rival": Ai.RIVAL, "master": Ai.MASTER}


class FoeKind:
	var name: String
	var ai_id: int
	var hp: float
	var r: float
	var speed: float
	var growth: float
	var dmg: float
	var qi: float
	var ai: String
	var solid: bool
	var jade: bool
	## Health does not grow with time.
	var fixed: bool
	var boss: bool
	## Armor at depth 1 (Fight.foe_armor_at scales it with the stage, the Tribulation and the Ascent floor), the
	## share of a hero's Armor its hits take away (penetration, at most pen_cap), and whether its hits skip a hero's
	## Armor altogether (ignoreArmor). Neither touches damage reduction (the hero's "armor" percentage).
	var armor: float
	var pen: float
	var ignore_armor: bool


## One roll of a drop table: a drop of type with chance (1 or more: certain), its value (0: the type's own) and,
## for gear, the lowest rarity.
class LootRoll:
	var type: String
	var chance: float
	var value: float = 0.0
	var min: float = 0.0
	## Gear, chests, shards and pages: their odds follow the world's loot tune.
	var loot_kind: bool = false


class StageRules:
	var name: String
	var hp: float
	var speed: float
	var dmg: float
	## The foes' armor depth on this stage (0: none; Fight.foe_armor_at).
	var armor: float
	## Chances: guard, archer, scout (see Fight._pick_kind).
	var mix: PackedFloat64Array
	var archer_after: float
	## The hazard storm: every (seconds), n (shells), r (burst radius), pattern (spiral, ring, line, rain), look.
	var storm: Dictionary
	## Stage 6's desert wind.
	var gust: bool


## The look of stage i (0, 1, 2, ...): the original stage it wears, ((i) mod 6) by position in stages.json.
func look_of(i: int) -> int:
	return posmod(i, maxi(1, stages.size()))


## Stage i's rules (0, 1, 2, ... without end; the owner, 21 December 2026). Stages 1 to 6 are stages.json's rows
## themselves, so their fights are exactly as before. Past the sixth a stage has its look's pace, mix, storm and
## wind; foe health and damage grow from the last row's by Tribulation's step times endless.json's past.over a stage,
## and the Armor depth by past.armor.
func stage_rules(i: int) -> StageRules:
	if i < stages.size():
		return stages[maxi(i, 0)]
	var last: StageRules = stages[stages.size() - 1]
	var look: StageRules = stages[look_of(i)]
	var past: Dictionary = endless.get("past", {})
	# Each stage past the sixth is a little harder than the stage before it at Tribulation 1 (the owner, 21 December
	# 2026): health and damage times Tribulation's own step (rules.json peril_hp, peril_dmg) times past.over, a stage
	# at a time (no pow: the same product on every machine); Armor depth past.armor deeper a stage.
	var hp_step: float = rule("peril_hp") * num(past, "over")
	var dmg_step: float = rule("peril_dmg") * num(past, "over")
	var st: StageRules = StageRules.new()
	st.name = stage_name(i)
	st.hp = last.hp
	st.dmg = last.dmg
	for _k: int in i - (stages.size() - 1):
		st.hp *= hp_step
		st.dmg *= dmg_step
	st.armor = last.armor + num(past, "armor") * float(i - (stages.size() - 1))
	st.speed = look.speed
	st.mix = look.mix
	st.archer_after = look.archer_after
	st.storm = look.storm
	st.gust = look.gust
	return st


## Stage i's name past the sixth: endless.json's name with its look's ({look}) and the round in Roman numerals
## ({cycle}: II from stage 7). The first six keep their own; look_name names a look.
func stage_name(i: int, look_name: String = "") -> String:
	if i < stages.size():
		return look_name if look_name != "" else stages[maxi(i, 0)].name
	@warning_ignore("integer_division")
	var cycle: int = i / maxi(1, stages.size()) + 1
	var ln: String = look_name if look_name != "" else stages[look_of(i)].name
	return str(endless.get("name", "{look} {cycle}")).replace("{look}", ln).replace("{cycle}", roman(cycle))


## n (1 to 3999) in Roman numerals; larger n as digits.
static func roman(n: int) -> String:
	if n < 1 or n > 3999:
		return str(n)
	var vals: PackedInt32Array = PackedInt32Array([1000, 900, 500, 400, 100, 90, 50, 40, 10, 9, 5, 4, 1])
	var syms: PackedStringArray = PackedStringArray(["M", "CM", "D", "CD", "C", "XC", "L", "XL", "X", "IX", "V", "IV", "I"])
	var out: String = ""
	var left: int = n
	for k: int in vals.size():
		while left >= vals[k]:
			out += syms[k]
			left -= vals[k]
	return out


## A stage's length in seconds: the pace's run_length when on (data/fight/rules.json pace), else run_length.
func stage_seconds() -> float:
	var pace: Dictionary = rules.get("pace", {})
	return num(pace, "run_length") if num(pace, "on") > 0.0 else rule("run_length")


func rule(key: String) -> float:
	if not rules.has(key):
		push_error("FightData: no rule " + key)
		return NAN
	var v: float = rules[key]
	return v


func kind(name: String) -> FoeKind:
	var k: FoeKind = kinds.get(name)
	if k == null:
		push_error("FightData: no foe kind " + name)
	return k


func _read(file: String) -> Variant:
	var text: String = FileAccess.get_file_as_string(_dir + file)
	if text == "":
		errors.append(file + ": missing or empty")
		return null
	var parsed: JsJson.Parsed = JsJson.parse(text)
	if not parsed.ok:
		errors.append(file + ": " + parsed.error)
		return null
	return parsed.value


func _load(dir: String) -> void:
	_dir = dir
	var r: Variant = _read("rules.json")
	if r is Dictionary:
		rules = r
		var h: Variant = rules.get("hero")
		if h is Dictionary:
			hero = h
		else:
			errors.append("rules.json: no hero")
	var f: Variant = _read("foes.json")
	if f is Dictionary:
		var fd: Dictionary = f
		for name: String in fd:
			var d: Dictionary = fd[name]
			var k: FoeKind = FoeKind.new()
			k.name = name
			k.hp = _num(d, "hp", name)
			k.r = _num(d, "r", name)
			k.speed = _num(d, "speed", name)
			k.growth = _num(d, "growth", name)
			k.dmg = _num(d, "dmg", name)
			k.qi = _num(d, "qi", name)
			k.ai = str(d.get("ai", "chase"))
			if not AI_NAMES.has(k.ai):
				errors.append("foes.json: " + name + " has an unknown ai " + k.ai)
			k.ai_id = AI_NAMES.get(k.ai, Ai.CHASE)
			k.solid = d.get("solid", false) == true
			k.jade = d.get("jade", false) == true
			k.fixed = d.get("fixed", false) == true
			k.boss = d.get("boss", false) == true
			k.armor = _num(d, "armor", name)
			k.pen = _num(d, "pen", name)
			k.ignore_armor = d.get("ignoreArmor", false) == true
			kinds[name] = k
	var s: Variant = _read("stages.json")
	if s is Array:
		var sa: Array = s
		for v: Variant in sa:
			var d: Dictionary = v
			var st: StageRules = StageRules.new()
			st.name = str(d.get("name", ""))
			st.hp = _num(d, "hp", st.name)
			st.speed = _num(d, "speed", st.name)
			st.dmg = _num(d, "dmg", st.name)
			st.armor = _num(d, "armor", st.name)
			st.archer_after = _num(d, "archer_after", st.name)
			var mix: Array = d.get("mix", [])
			for m: Variant in mix:
				var mf: float = m
				st.mix.append(mf)
			st.storm = d.get("storm", {})
			for key: String in ["every", "n", "r"]:
				if is_nan(_num(st.storm, key, st.name + " storm")):
					continue
			st.gust = d.get("gust", false) == true
			if st.mix.size() != 3:
				errors.append("stages.json: " + st.name + " needs three mix numbers")
			stages.append(st)
	var ms: Variant = _read("masters.json")
	if ms is Dictionary:
		var md: Dictionary = ms
		for v: Variant in md.get("masters", []):
			var one: Dictionary = v
			masters.append(one)
		master = md.get("master", {})
		moves = md.get("moves", {})
		archer = md.get("archer", {})
		rival = md.get("rival", {})
		shot = md.get("shot", {})
	var t: Variant = _read("statuses.json")
	if t is Dictionary:
		var td: Dictionary = t
		for name: String in td:
			var d: Dictionary = td[name]
			status_on_master[name] = str(d.get("on_master", "normal"))
			if str(d.get("clock", "")) == "own":
				status_own_clock[name] = true
	var a: Variant = _read("arts.json")
	if a is Dictionary:
		var ad: Dictionary = a
		for v: Variant in ad.get("arts", []):
			var one: Dictionary = v
			var id: String = str(one.get("id"))
			arts[id] = one
			art_order.append(id)
		for v: Variant in ad.get("unions", []):
			var one: Dictionary = v
			unions.append(one)
		for v: Variant in ad.get("boons", []):
			var one: Dictionary = v
			boons.append(one)
		boon_gain = ad.get("boon_gain", {})
		passive_fx = ad.get("passives", {})
		for v: Variant in ad.get("ward_arts", []):
			ward_arts.append(str(v))
		deal = ad.get("deal", {})
	_load_wide()
	var lt: Variant = _read("loot.json")
	if lt is Dictionary:
		loot = lt
		_load_loot()
	var sm: Variant = _read("storms.json")
	if sm is Dictionary:
		storms = sm
	var ev: Variant = _read("events.json")
	if ev is Dictionary:
		events = ev
	var tr: Variant = _read("terrain.json")
	if tr is Dictionary:
		terrain = tr
	var vw: Variant = _read("vows.json")
	if vw is Dictionary:
		vows = vw
	var asc: Variant = _read("ascent.json")
	if asc is Dictionary:
		ascent = asc
	var co: Variant = _read("coop.json")
	if co is Dictionary:
		coop = co
	var wp: Variant = _read("weapons.json")
	if wp is Dictionary:
		weapons = wp
	for id: String in _wide_weapons:
		if weapons.has(id):
			errors.append("arts_wide.json: weapons." + id + " is already in weapons.json")
		else:
			weapons[id] = _wide_weapons[id]
	var en: Variant = _read("endless.json")
	if en is Dictionary:
		endless = en
		for key: String in ["over", "armor"]:
			_num(endless.get("past", {}) as Dictionary, key, "endless.json past")


## The wider arsenal (arts_wide.json): its arts join arts by id (wide_order keeps their card order), its passives
## join passive_fx, its weapons' numbers join weapons (read after weapons.json is), its unions go to wide_unions.
func _load_wide() -> void:
	var v: Variant = _read("arts_wide.json")
	if not (v is Dictionary):
		return
	var wd: Dictionary = v
	for one_v: Variant in wd.get("arts", []):
		var one: Dictionary = one_v
		var id: String = str(one.get("id"))
		if arts.has(id):
			errors.append("arts_wide.json: " + id + " is already an art")
			continue
		arts[id] = one
		wide_order.append(id)
	for one_v: Variant in wd.get("unions", []):
		var one: Dictionary = one_v
		wide_unions.append(one)
		wide_union_by_id[str(one.get("id"))] = one
	var fx: Dictionary = wd.get("passives", {})
	for id: String in fx:
		passive_fx[id] = fx[id]
	_wide_weapons = wd.get("weapons", {})


## Every union, the wider arsenal's after the first eighteen (for the view's lookups by id).
func all_unions() -> Array[Dictionary]:
	if _all_unions.size() != unions.size() + wide_unions.size():
		_all_unions = unions.duplicate()
		_all_unions.append_array(wide_unions)
	return _all_unions


func _load_loot() -> void:
	for key: String in ["loot_kinds", "valuable", "swept"]:
		var into: Dictionary = {}
		var list: Array = loot.get(key, [])
		for v: Variant in list:
			into[str(v)] = true
		set(key, into)
	var base: Array = loot.get("base", [])
	var scale: Dictionary = loot.get("scale", {})
	for name: String in scale:
		var m: float = scale[name]
		drop_tables[name] = _loot_rolls(base, m, name)
	var tables: Dictionary = loot.get("tables", {})
	for name: String in tables:
		var list: Array = tables[name]
		drop_tables[name] = _loot_rolls(list, 1.0, name)


# A table's rolls; each chance times m (runScaled in the JavaScript game multiplies, so m 1 keeps it exact).
func _loot_rolls(list: Array, m: float, name: String) -> Array:
	var out: Array = []
	for v: Variant in list:
		var row: Array = v
		var r: LootRoll = LootRoll.new()
		r.type = str(row[0])
		var c: Variant = row[1]
		if not (c is float):
			errors.append("loot.json: " + name + " has a chance that is not a number")
			continue
		var cf: float = c
		r.chance = cf * m
		if row.size() > 2:
			var opts: Dictionary = row[2]
			r.value = opts.get("value", 0.0)
			r.min = opts.get("min", 0.0)
		r.loot_kind = loot_kinds.has(r.type)
		out.append(r)
	return out


func _num(d: Dictionary, key: String, owner: String) -> float:
	var v: Variant = d.get(key)
	if not (v is float):
		errors.append(owner + ": " + key + " is not a number")
		return NAN
	var f: float = v
	return f


## A number from one of the masters.json groups (master, archer, rival, shot, or a move).
static func num(group: Dictionary, key: String) -> float:
	var v: Variant = group.get(key)
	if not (v is float):
		push_error("FightData: no number " + key)
		return NAN
	var f: float = v
	return f
