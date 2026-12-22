'use strict'
// Writes godot/data/account/account.json from the JavaScript game's account code (src/shared/data.js, tree.js,
// meta.js, ranks.js, vows.js, ascent.js, saves.js, loaded by account_ref.cjs): the heroes and their talents, the
// realms, stages, stats, gear slots, rarities and uniques, the bounty types, the old rank refund prices, the arts the
// 0->1 save step keeps, the vows' points and the tier multipliers. The Meridian Chart is the port's own
// (godot/data/account/chart.json, tools/chart/make_chart.cjs) and the save version the port's (account_ref.cjs PORT_V).
//
//   node tests/godot/ref/account_data.cjs [root of a JavaScript checkout] [--check]
//
// Not read from the game, so --check cannot see them change: the numbers under "rules" are copied by hand from the
// formulas in meta.js (metaHero, metaItem, xpNeed, levelCap, starCost, isUnlocked, stageUnlocked, metaPlusMain,
// metaPlusAffix, itemStats, metaWardCd, buildHero, power), vows.js (the cleaner's caps), ascent.js (its cleaner) and
// saves.js (the `sav` id rule). The suite "account" (tests/godot/expect/account.cjs) runs the real JavaScript on every
// save fixture and compares Godot's answers with it, so a change there fails that suite.
//
// With --check it writes nothing and fails when the file in the port differs from what the game says now.
const fs = require('fs'), path = require('path')
const args = process.argv.slice(2), check = args.includes('--check')
const root = args.find(a => !a.startsWith('--'))
const out = path.join(__dirname, '../../../godot/data/account/account.json')
const game = require('./account_ref.cjs').load(root)
const J = code => JSON.parse(game.run('JSON.stringify(' + code + ')'))

// The highest tier a tier multiplier is listed for (metaItem keeps 1..99 in a save; a run can make higher tiers).
const TIER_TOP = 999
const data = {
  about: 'Written by tests/godot/ref/account_data.cjs from the JavaScript game. Do not edit by hand: run it again.',
  // The port's save version: the JavaScript game's and the port's own steps (account_ref.cjs PORT_V).
  meta_v: require('./account_ref.cjs').PORT_V,
  heroes: J(`heroes.map((h,i)=>({name:h.name,weapon:h.weapon,weapon_id:h.weaponId,color:h.color,dash:h.dash,trait:h.trait,
    base:metaHeroBase[i]||{},talents:h.talents.map(([level,name,desc,mods])=>({level,name,desc,mods})),
    signature:h.signature}))`),
  recruit_cost: J('recruitCost'),
  pages_per_manual: J('pagesPerManual'),
  bag_cap: J('bagCap'),
  realms: J('realms.map(([need,name,reward])=>({need,name,reward}))'),
  stages: J('stages.map((name,i)=>({name,info:stageInfo[i]}))'),
  stats: J(`Object.fromEntries(Object.entries(STATS).map(([k,s])=>[k,Object.fromEntries(Object.entries(s).filter(e=>typeof e[1]!=='function'))]))`),
  slots: J('slots'),
  rarities: J('rarities.map(([name,color],i)=>({name,color,mul:rarityMul[i]}))'),
  uniques: J('uniques'),
  bounty_types: J('bountyTypes.map(b=>Object.fromEntries(Object.entries(b).filter(e=>typeof e[1]!=="function")))'),
  bounty_reward: J('bountyReward'),
  old_ranks: J('metaOldRanks.map(([top,price])=>({top,prices:Array.from({length:top},(_,r)=>price(r))}))'),
  keep_arts: J('(()=>{const o={};metaSteps[0](o);return o.arsenal.keep})()'),
  renown_first_paid: J('rankFirstPaid'),
  vows: J('vowIds.map(id=>({id,set:vowDefs[id].set,name:vowDefs[id].name,full:vowFull(id),glyph:vowDefs[id].glyph,deg:vowDefs[id].deg,pts:vowDefs[id].pts}))'),
  tier_mul: J(`Array.from({length:${TIER_TOP}},(_,i)=>tierMul(i+1))`),
  // The manuals (arts.js manualIds, the order nextPage picks from) and each hero's arts and unions in the order of
  // artArsenal (what an unlock rule a row has, and the passives that awaken a union's parts).
  manual_ids: J('Object.keys(arts).filter(id=>arts[id].manual)'),
  arsenal: J(`heroes.map((h,i)=>artArsenal(i).map(r=>{const d=r.def,need=Array.isArray(d.needs)
    return {id:d.id,unlock:d.unlock||null,hero:d.hero??null,union:need,
      awakeners:need?d.needs.map(artArsAwakener).filter(Boolean).map(pa=>({id:pa.id,unlock:pa.unlock||null,hero:pa.hero??null})):[]}}))`),
  // The Renown ranks (ranks.js, as account_ref.cjs gives them to the port: unlocks only): the perks by rank index and
  // the one-time gifts (read from each once()'s source: rankGiveJade/Stones/Shards/Item and their numbers, in order);
  // vow_order: the order the vows open in (perk vowOpen counts along it); legacy: the old table's Ascent and vow perks
  // an account upgraded from the JavaScript game keeps up to its legacyRank; old_bonus: the old table's stat bonuses
  // in words, by rank index (the lobby's notice); "chart": the Meridian Chart's stats that do what the ranks' stat
  // bonuses did (account_ref.cjs PORT_CHART).
  ranks: Object.assign(J(`(()=>{const out=[];for(const [k,v] of Object.entries(rankTable)){
    if(v.mods||v.run)throw new Error('rank '+k+' still changes stats')
    const gifts=v.once?[...v.once.toString().matchAll(/rankGive(\\w+)\\((\\d+)\\)/g)].map(m=>({type:m[1].toLowerCase(),n:+m[2]})):[]
    out.push({k:+k,perk:v.perk||null,gifts})}
    return {defaults:rankDefaults,table:out,first_paid:rankFirstPaid,echo_at:rankEchoAt,
      echo_step:rankEchoStep,echo_pay:rankEchoPay,vow_order:__portVowOrder,legacy:__portLegacy,old_bonus:__portOldBonus}})()`),
    { chart: require('./account_ref.cjs').PORT_CHART }),
  rules: {
    clean: { safe_max: 9007199254740991, stars_min: 1, stars_max: 5, level_per_star: 10, rarity_max: 4, tier_min: 1,
      tier_max: 99, plus_max: 10, factor_min: 0.1, factor_max: 2, peril_max: 10, vow_cap: J('__vowFull'), vow_best: 6,
      vow_best_max: J('__vowFull'), ascent_best: 6, ascent_max: 9999, sav_id_max: 24,
      // The endless stages (the port's own): the Tribulations saved for at most stage_max stages.
      stage_max: require('./account_ref.cjs').PORT_ENDLESS.stage_max },
    progress: { xp_base: 50, xp_per_level: 35, level_per_star: 10, star_shards: [10, 20, 40, 80],
      star_jade: [50, 150, 1500, 4000], free_heroes: 2, rank_hero: 2, rank_hero_at: 1, stage_peril_from: 3,
      // The endless stages (the port's own, the owner, 21 December 2026: "players must clear the previous stage before
      // continuing on"): every stage after the first needs the one before it cleared; the ranks still open the first
      // ranked stages (stage i below ranked needs a rank above i). stage_peril_from is the JavaScript game's rule.
      ranked: require('./account_ref.cjs').PORT_ENDLESS.ranked },
    gear: { main_mul: 2, plus_knee: 3, plus_main: [0.1, 0.03], plus_affix: [0.04, 0.01] },
    build: { max_min: 10, max_base: 100, hp_per_level: 2, regen_per: 5, lives_stars: 4, damage_min: 1, damage_base: 13,
      dmg_mul_min: 0.1, pct: 100, dmg_per_level: 0.02, per_star: 0.08, haste_min: 1, area_min: 1, crit_base: 0.05,
      crit_dmg_base: 1.5, speed_base: 195, dash_cap: 60, swallow: 0.65, dash_charges: 1, pickup_base: 100,
      jade_cap: 0.6, weapon_slots: 3, passive_slots: 4, inscription_slots: 2, enemy_hp_min: 0.25,
      sig_start: 1, sig_stars: 2, start_with: ['bell'], dash_min: 0.4, turtle_ward: 10,
      // Armor penetration from gear and the chart, at most this many percent (the fight's hero_pen_cap,
      // data/fight/rules.json, as a share; account_ref.cjs buildHero has the same 50).
      armor_pen_max: 50 },
    power: { crit_cap: 0.75, count: 0.2, pierce: 0.05, weapon_slot: 0.25, passive_slot: 0.08, inscription_slot: 0.1,
      sig: 0.05, start_level: 0.04, start_with: 0.04, lives: 0.4, armor_cap: 60, regen: 45, ward: 300, speed: 0.4,
      charge: 20, offence: 16.5, toughness: 1.5,
      // Armor (the chart's prestige layers, the port's own): the fight's armor_flat_k and armor_flat_cap
      // (data/fight/rules.json) and the hit the rating counts it against.
      armor_flat_k: 10, armor_flat_cap: 0.5, armor_flat_hit: 20 },
    // meta.js rollRarity, makeItem, randomShardHero, enhanceCost (an item's old prices, which the move of the
    // upgrades to the slots refunds), salvageValue (without the half of `spent`: account_ref.cjs portSlots), claimBonus;
    // the slots' upgrade prices (slot_stones, slot_jade: account_ref.cjs PORT_SLOT); daily's deal; artArsFresh's cap. The rarity thresholds' natural logarithms are V8's (Math.log): rollRarity compares the
    // draw with threshold^(1 + luck) = exp((1 + luck) ln threshold), with no pow (godot/status/H1.md, P13).
    rolls: { thresholds: [0.985, 0.92, 0.76, 0.46], rarity_of: [4, 3, 2, 1], ln_thresholds: [0.985, 0.92, 0.76, 0.46].map(Math.log),
      rarity_max: 4, luck_per_tier: 0.08, affix_counts: [0, 1, 2, 3, 3], factor_base: 0.7, factor_span: 0.6,
      legend: 4, shard_locked_from: 3, shard_locked_odds: 0.5 },
    actions: { enhance_stones: 4, enhance_jade: 5, plus_max: 10, salvage: [2, 5, 12, 30, 80],
      slot_stones: require('./account_ref.cjs').PORT_SLOT.stones, slot_jade: require('./account_ref.cjs').PORT_SLOT.jade,
      bonus_tier: 3, bonus_luck: 0, bonus_min: 3, bonus_shards: 5, fresh_cap: 64 },
    daily: { seed_start: 7, seed_mul: 31, seed_mod: 2147483646, lcg_mul: 16807, lcg_mod: 2147483647, count: 3 },
    // game.js runBank, jadeReward (without Sect Elder's +10%: a chart point now), the page found when every manual is
    // complete (5 Jade).
    bank: { win_fame: 50, elite_fame: 5, jade_stage: 0.25, jade_peril: 0.15, toad: 1.4,
      xp_time: 1.2, xp_kill: 0.3, xp_win: 150, xp_peril: 0.1, peril_max: 10, page_jade: 5, win_jade: 40,
      // The endless stages (the port's own): past the sixth stage Renown and hero experience grow by these shares a
      // stage (1 + fame_past x (stage - past_from)). Jade (the owner, 21 December 2026: each stage adds half of stage
      // 1's Jade): the first six keep jade_stage's line (stage 6 x2.25), and each stage past them adds jade_past.
      past_from: 5, fame_past: 0.1, xp_past: 0.1, jade_past: 0.5 },
    // vows.js: vowBonus (per point: Jade, Renown, hero XP, loot; points counted up to bonus_cap, every vow's highest
    // degree: the last rank's limit), the 'prestart' changes by vow and degree, in the order vows.js makes them: the
    // run tunes multiplied (runTune keys) and the hero's stat changes (statApply lists), and the pillar of growth each
    // peak vow leaves out of the built hero (off, account_ref.cjs PORT_PILLAR). The suite "bank" banks runs with vows
    // against vows.js itself, so a change there shows.
    vows: { bonus: [0.04, 0.04, 0.03, 0.02], bonus_cap: J('__vowFull'), off: require('./account_ref.cjs').PORT_PILLAR,
      tune: { iron: [{ foeHp: 1.25, bossHp: 1.15 }, { foeHp: 1.5, bossHp: 1.3 }, { foeHp: 2, bossHp: 1.5 }],
        silk: [{ foeDmg: 1.25, bossDmg: 1.25 }, { foeDmg: 1.5, bossDmg: 1.5 }, { foeDmg: 2, bossDmg: 2 }],
        thunder: [{ storm: 1.6 }, { storm: 2.5 }], swift: [{ foeSpeed: 1.12 }, { foeSpeed: 1.25 }],
        beggar: [{}, { qi: 0.7 }], bowl: [{ heal: 0.5 }, { heal: 0 }], wrath: [{}, { bossHp: 1.5, bossDmg: 1.25 }],
        incense: [{ bossHp: 1.25, fame: 1.3, jade: 1.3, heroXp: 1.2 }, { bossHp: 1.5, fame: 1.8, jade: 1.8, heroXp: 1.5 }] },
      hero: { pond: [[['dashCharges', '+', -1], ['dashCharges', 'max', 1], ['dashCd', '*', 1.5]], [['dashCharges', '=', 0]]],
        blade: [[['weaponSlots', '+', -1], ['weaponSlots', 'max', 1]], [['weaponSlots', '=', 1], ['startWith', '=', []]]],
        breath: [[['lives', '=', 0], ['wardCd', '=', 0], ['ward', '=', false]]] } },
    // The port's own: hero levels bought with Jade and pills, shards cut, pills where shards dropped
    // (account_ref.cjs PORT_LEVELS), and the starting weapon (PORT_START).
    levels: require('./account_ref.cjs').PORT_LEVELS,
    start: require('./account_ref.cjs').PORT_START,
    // ascent.js: ascShare (min(share_max, share_base + share_step * floor)), ascKeep's least, the purse's floors.
    ascent: { share_base: 0.5, share_step: 0.05, share_max: 1.25, keep_least: 0.5, keep_fallback: 0.5,
      // The Ascent as its own mode (the port's own, the owner, 21 December 2026): a checkpoint every checkpoint_every
      // floors; the nominal trial a climb's purse pays its shares of, as a won trial would be paid.
      checkpoint_every: 5, mode_trial: { kills: 300, elites: 4, time: 180, jade: 60 } }
  }
}
const text = JSON.stringify(data, null, 1) + '\n'
if (check) {
  const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''
  if (now !== text) { console.log('account.json differs from the JavaScript game: run tests/godot/ref/account_data.cjs'); process.exit(1) }
  console.log('account.json matches the JavaScript game')
} else {
  fs.writeFileSync(out, text)
  console.log('wrote', out, data.heroes.length, 'heroes')
}
