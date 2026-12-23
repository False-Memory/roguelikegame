class_name Afflict
extends RefCounted
## What a hero's hits leave on foes, and what a kill sets off (the JavaScript game's artOnHit, artInscribe,
## artIgnite, artStepSick, artFlushDots, artChain, artOnKill and artSpreadFire in src/weapons/arts.js).
## Static, with the Fight passed in, like Arms. Numbers are in data/fight/weapons.json, group "afflict".
##
## Burn, venom, Viper Venom (status "daggers"), chill and ice are counted down here, once a step, at the end of the
## weapons' step (statuses.json marks them "clock": "own"); their damage builds up and is paid out every half
## second, and the rest when a status ends. Only the foes on f.sick are visited, at most most_sick of them.
##
## Shifts from the JavaScript game, on purpose: the random draws (Frost Script's freeze, Thunder Verse's arcs,
## Lotus Heart's heal) come from the fight's own stream; with more than one hero the damage over time on a foe is
## counted with the hero who last afflicted it (sick_by), and a kill's effects belong to the hero who struck it;
## the extension hooks (artX) come with the hero-only weapons (the kill hook so far: ArmsHero1.on_kill, whose thorns
## are the first source of the Exposed status).


static func _n(f: Fight, key: String) -> float:
	return Arms._n(f, "afflict", key)


static func _at(f: Fight, key: String, lv: int) -> float:
	return ArmsCommon._at(f, "afflict", key, lv)


## Puts a foe on the list of the afflicted. False when the list is full (the status is then not put on at all).
static func track(f: Fight, e: Foe) -> bool:
	if e.sick:
		return true
	if f.sick.size() >= int(_n(f, "most_sick")):
		return false
	e.sick = true
	f.sick.append(e)
	return true


## Sets a foe alight: a stronger burn (or any burn on a foe not burning) replaces the one there; the time left is
## the longer of the two. spread: "dragon" makes the fire leap on when the foe falls while burning.
static func ignite(f: Fight, h: FightHero, e: Foe, dps: float, secs: float, source: String, spread: String = "") -> void:
	if not track(f, e):
		return
	var st: StatusList = e.statuses
	var left: float = st.left("burn")
	var power: float = st.power_raw("burn")
	if not (left > 0.0) or dps >= power:
		power = dps
		e.burn_src = source
	st.put("burn", maxf(left, secs), power)
	if spread != "":
		e.spread = spread
	e.sick_by = h.seat


## Venom stacks and freezing raise the damage a foe takes (Foe.vuln, read by Fight.deal).
static func vuln(f: Fight, h: FightHero, e: Foe) -> void:
	var venom_lv: int = h.armory.inscriptions.get("venom", 0)
	var frost_lv: int = h.armory.inscriptions.get("frost", 0)
	var venom: float = 0.0
	if e.statuses.has("venom"):
		venom = e.statuses.power("venom") * (_n(f, "venom_vuln3") if venom_lv >= 3 else _n(f, "venom_vuln"))
	var ice: float = _n(f, "ice_vuln") if e.statuses.has("ice") and frost_lv >= 3 else 0.0
	e.vuln = (1.0 + venom) * (1.0 + ice)


# ---------- on every hit that may set something off ----------

## A hero's hit landed (Fight.deal, unless the hit says proc false). base: the hit's damage before the hero's
## damage multiplier, the foe's vulnerability and Assassin's Mark, which the burns and arcs started here get again.
static func on_hit(f: Fight, h: FightHero, e: Foe, base: float, crit: bool) -> void:
	var ins: Dictionary = h.armory.inscriptions
	var alive: bool = e.hp > 0.0
	var lv: int = ins.get("flame", 0)
	if lv > 0 and alive:
		ignite(f, h, e, base * _at(f, "flame", lv), _n(f, "flame_secs3") if lv >= 3 else _n(f, "flame_secs"), "flame")
	lv = ins.get("frost", 0)
	if lv > 0 and alive and track(f, e):
		var secs: float = _n(f, "frost_slow") + _n(f, "frost_per") * lv
		e.statuses.afflict("slow", secs)
		f.record_support("frost", "Chill applications")
		e.statuses.put("chill", maxf(e.statuses.left("chill"), secs))
		e.sick_by = h.seat
		if not e.boss and not (e.thaw > f.time()) and f.rng.next() < _at(f, "freeze", lv):
			e.statuses.afflict("stun", _n(f, "ice_secs"))
			e.statuses.put("ice", _n(f, "ice_secs"))
			f.record_support("frost", "Freezes")
			e.thaw = f.time() + _n(f, "thaw")
			vuln(f, h, e)
	lv = ins.get("venom", 0)
	if lv > 0 and alive and track(f, e):
		var stacks: float = minf(_at(f, "venom_most", lv), e.statuses.power("venom") + 1.0)
		e.statuses.put("venom", _n(f, "venom_secs"), stacks)
		e.sick_by = h.seat
		vuln(f, h, e)
	lv = ins.get("gale", 0)
	if lv > 0 and alive and Arms.cooled(f, e, "gale", _n(f, "gale_cd")):
		var kx: float = e.kx
		var ky: float = e.ky
		f.knock(e, h.x, h.y, _n(f, "gale_push") + _n(f, "gale_per") * lv)
		if e.kx != kx or e.ky != ky:
			f.record_support("gale", "Knockbacks")
	lv = ins.get("volt", 0)
	if lv > 0 and f.volts > 0 and f.rng.next() < _at(f, "volt", lv):
		f.volts -= 1
		chain(f, h, e, lv + 1, base * (_n(f, "volt_mul3") if lv >= 3 else _n(f, "volt_mul")), "volt")
	if h.armory.wide:
		ArmsWide.on_hit(f, h, e, base, crit)
	# Gu Feng's Viper Venom (three stars): a critical hit poisons for more over two seconds.
	if crit and h.index == 3 and h.stars >= 3 and e.hp > 0.0 and track(f, e):
		e.vip_src = "daggers"
		e.statuses.put("daggers", _n(f, "viper_secs"), base * _n(f, "viper_mul"))
		e.sick_by = h.seat


## Lightning that leaps from foe to foe, n times, to the nearest foe not yet struck within chain_reach. The arcs
## set nothing off and are never critical (crit -1: they roll, as the Tribulation union's do).
static func chain(f: Fight, h: FightHero, from: Foe, n: int, dmg: float, source: String, crit: int = 0) -> void:
	var struck: Dictionary = {from.id: true}
	var at: Foe = from
	for i: int in n:
		var next: Foe = Arms.nearest(f, at.x, at.y, _n(f, "chain_reach"), struck)
		if next == null:
			break
		struck[next.id] = true
		f.vfx("chain_trib" if source == "tribulation" else "chain", h, at.x, at.y, 0.0, 0.0, 0.0, next.x, next.y)
		Arms.hit(f, h, next, dmg, source, crit, false)
		at = next


## A hero's hit killed a foe: Ghost Step's quicker dash on a critical kill, Lotus Heart's chance to heal, and the
## fire a burning foe spreads when it falls (Dragon's Breath Wine; true fire from Samadhi Wildfire).
static func on_kill(f: Fight, h: FightHero, e: Foe, crit: bool) -> void:
	if crit and Arms._flag(h, "ghost"):
		h.cool -= _n(f, "ghost")
	var lotus: int = h.armory.passives.get("lotus", 0)
	if lotus > 0 and f.rng.next() < _n(f, "lotus") * lotus:
		f.heal(h, _n(f, "lotus_heal"), "lotus")
	if e.spread != "" and e.statuses.has("burn"):
		spread_fire(f, h, e, e.spread)
	# The hero-only weapons' kill hooks (the JavaScript game's artX.kill), in the order their files load.
	ArmsHero1.on_kill(f, h, e)
	if h.armory.wide:
		ArmsWide.on_kill(f, h, e)


static func spread_fire(f: Fight, h: FightHero, e: Foe, kind: String) -> void:
	if f.hero_zones.size() > int(Arms._sh(f, "max_zones") - _n(f, "fire_room")):
		return
	var wild: bool = kind == "samadhi"
	var dmg: float = h.stats.get_stat("damage") * (_n(f, "wild_mul") if wild else _n(f, "fire_mul"))
	var z: Attack = Arms.zone(f, h, e.x, e.y, (_n(f, "wild_r") if wild else _n(f, "fire_r")) * h.stats.get_stat("area"),
		_n(f, "fire_life"), _n(f, "fire_every"), dmg, "wildfire" if wild else "gourd", "samadhi" if wild else "dragonfire")
	z.burn = dmg * _n(f, "fire_burn")


# ---------- the afflicted foes' clock ----------

## Counts burn, venom, Viper Venom, chill and ice down on every afflicted foe, builds their damage and pays it out
## (at least dot_min every dot_every seconds; a status that ends pays its tail). A foe with nothing left leaves.
static func step_sick(f: Fight) -> void:
	var dt: float = f.dt
	var i: int = 0
	var w: int = 0
	# Foes put on the list while it is walked are walked too, as a JavaScript Set does.
	while i < f.sick.size():
		var e: Foe = f.sick[i]
		i += 1
		if not (e.hp > 0.0) or e.dead:
			e.sick = false
			continue
		var st: StatusList = e.statuses
		var live: bool = false
		var ended: int = 0
		# The last step is cut to the time left, so a status deals exactly its stated total.
		var t: float = st.left("burn")
		if t > 0.0:
			e.burn_acc += st.power_raw("burn") * minf(dt, t)
			live = true
			if _down(st, "burn", t, dt):
				e.spread = ""
				ended |= 1
		t = st.left("venom")
		if t > 0.0:
			var dmg: float = f.heroes[e.sick_by].stats.get_stat("damage")
			e.psn_acc += st.power_raw("venom") * dmg * _n(f, "venom_tick") * minf(dt, t)
			live = true
			if _down(st, "venom", t, dt):
				vuln(f, f.heroes[e.sick_by], e)
				ended |= 2
		t = st.left("daggers")
		if t > 0.0:
			e.vip_acc += st.power_raw("daggers") * minf(dt, t)
			live = true
			if _down(st, "daggers", t, dt):
				ended |= 4
		t = st.left("ice")
		if t > 0.0:
			live = true
			if _down(st, "ice", t, dt):
				vuln(f, f.heroes[e.sick_by], e)
		t = st.left("chill")
		if t > 0.0:
			live = true
			_down(st, "chill", t, dt)
		e.dot_t -= dt
		if e.dot_t <= 0.0:
			e.dot_t = _n(f, "dot_every")
			_flush(f, e, _n(f, "dot_min"), 7)
		if ended != 0:
			_flush(f, e, _n(f, "tail_min"), ended)
		if not live:
			# Crumbs under tail_min are rounding left-overs: a hit would make each a whole point.
			_flush(f, e, _n(f, "tail_min"), 7)
			e.burn_acc = 0.0
			e.psn_acc = 0.0
			e.vip_acc = 0.0
			e.sick = false
			continue
		f.sick[w] = e
		w += 1
	f.sick.resize(w)


## Counts one own-clock status down by dt, keeping its power. True when it ended.
static func _down(st: StatusList, kind: String, left: float, dt: float) -> bool:
	st.put(kind, left - dt, st.power_raw(kind))
	return not (left - dt > 0.0)


## Pays out the built-up damage of burn (1), venom (2) and Viper Venom (4) of at least least.
static func _flush(f: Fight, e: Foe, least: float, which: int) -> void:
	var h: FightHero = f.heroes[e.sick_by]
	if which & 1 and e.burn_acc >= least and e.hp > 0.0:
		Arms.hit(f, h, e, e.burn_acc, e.burn_src if e.burn_src != "" else "flame", 0, false, true)
		e.burn_acc = 0.0
	if which & 2 and e.psn_acc >= least and e.hp > 0.0:
		Arms.hit(f, h, e, e.psn_acc, "venom", 0, false, true)
		e.psn_acc = 0.0
	if which & 4 and e.vip_acc >= least and e.hp > 0.0:
		Arms.hit(f, h, e, e.vip_acc, e.vip_src, 0, false, true)
		e.vip_acc = 0.0
