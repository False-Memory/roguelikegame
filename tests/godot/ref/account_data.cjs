'use strict'
// Writes godot/data/account/account.json from the JavaScript game's account code (src/shared/data.js, tree.js,
// meta.js, ranks.js, vows.js, ascent.js, saves.js, loaded by account_ref.cjs): the heroes and their talents, the
// realms, stages, stats, gear slots, rarities and uniques, the bounty types, the Meridian Chart's nodes and links, the
// old rank refund prices, the arts the 0->1 save step keeps, the vows' points and the tier multipliers.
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
  meta_v: J('metaV'),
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
  chart: J(`({branches:treeBranches.map(b=>({id:b.id,name:b.name,glyph:b.glyph,color:b.color,blurb:b.blurb})),
    nodes:treeNodes.map(n=>({id:n.id,branch:n.branch,kind:n.kind,name:n.name,desc:n.desc,cost:n.cost,stats:n.stats,x:n.x,y:n.y,links:n.links}))})`),
  old_ranks: J('metaOldRanks.map(([top,price])=>({top,prices:Array.from({length:top},(_,r)=>price(r))}))'),
  keep_arts: J('(()=>{const o={};metaSteps[0](o);return o.arsenal.keep})()'),
  renown_first_paid: J('rankFirstPaid'),
  vows: J('vowIds.map(id=>({id,pts:vowDefs[id].pts}))'),
  tier_mul: J(`Array.from({length:${TIER_TOP}},(_,i)=>tierMul(i+1))`),
  rules: {
    clean: { safe_max: 9007199254740991, stars_min: 1, stars_max: 5, level_per_star: 10, rarity_max: 4, tier_min: 1,
      tier_max: 99, plus_max: 10, factor_min: 0.1, factor_max: 2, peril_max: 10, vow_cap: 30, vow_best: 6,
      vow_best_max: 60, ascent_best: 6, ascent_max: 9999, sav_id_max: 24 },
    progress: { xp_base: 50, xp_per_level: 35, level_per_star: 10, star_shards: [10, 20, 40, 80],
      star_jade: [50, 150, 1500, 4000], free_heroes: 2, rank_hero: 2, rank_hero_at: 1, stage_peril_from: 3 },
    gear: { main_mul: 2, plus_knee: 3, plus_main: [0.1, 0.03], plus_affix: [0.04, 0.01] },
    build: { max_min: 10, max_base: 100, hp_per_level: 2, regen_per: 5, lives_stars: 4, damage_min: 1, damage_base: 13,
      dmg_mul_min: 0.1, pct: 100, dmg_per_level: 0.02, per_star: 0.08, haste_min: 1, area_min: 1, crit_base: 0.05,
      crit_dmg_base: 1.5, speed_base: 195, dash_cap: 60, swallow: 0.65, dash_charges: 1, pickup_base: 100,
      jade_cap: 0.6, weapon_slots: 3, bell_rank: 5, passive_slots: 4, inscription_slots: 2, enemy_hp_min: 0.25,
      sig_start: 1, sig_rank: 4, sig_stars: 2, start_with: ['bell'], dash_min: 0.4, turtle_ward: 10 },
    power: { crit_cap: 0.75, count: 0.2, pierce: 0.05, weapon_slot: 0.25, passive_slot: 0.08, inscription_slot: 0.1,
      sig: 0.05, start_level: 0.04, start_with: 0.04, lives: 0.4, armor_cap: 60, regen: 45, ward: 300, speed: 0.4,
      charge: 20, offence: 16.5, toughness: 1.5 }
  }
}
const text = JSON.stringify(data, null, 1) + '\n'
if (check) {
  const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''
  if (now !== text) { console.log('account.json differs from the JavaScript game: run tests/godot/ref/account_data.cjs'); process.exit(1) }
  console.log('account.json matches the JavaScript game')
} else {
  fs.writeFileSync(out, text)
  console.log('wrote', out, data.heroes.length, 'heroes,', data.chart.nodes.length, 'chart nodes')
}
