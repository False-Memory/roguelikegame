'use strict'
// Node side of the suite "account" (the account slice, steps 1 to 5 of docs/port/inventory/account.md section K).
// Every answer comes from the JavaScript game's own code, loaded by tests/godot/ref/account_ref.cjs.
//   prepare(genDir)  writes, for every save fixture in tests/saves/fix/ (order.json aside) and a few odd saves made
//                    here: in/<name>.json (the text), want/<name>.json (JSON.stringify(metaRestore(save))) and
//                    want/<name>.units.json (whether it is newer, buildHero and power for all 7 heroes, itemStats of
//                    the bag, gearTotals, treeTotals, treeSpent, rankIndex, stageUnlocked, isUnlocked, levelCap,
//                    xpNeed, starCost, learned); list.json; and fixed2.json (10,000 numbers and +x.toFixed(2)).
//                    The JavaScript game answers with the port's chart and save steps put in (account_ref.cjs).
//   expect()         the CHECK values: counts, and the unit numbers of section K (each also checked against the
//                    number the inventory measured, so a change in the JavaScript game shows here first).
// Numbers in the .units.json files are written as "h:" + their 64 bits in hex, so -0 and the last bit count.
// Keep FIXED_N and the units' shape equal to godot/tests/account/test_account.gd.
const fs = require('fs'), path = require('path')
const ROOT = path.resolve(__dirname, '..', '..', '..')
const FIX = path.join(ROOT, 'tests', 'saves', 'fix')
const FIXED_N = 10000

const dv = new DataView(new ArrayBuffer(8))
const bitsHex = x => { dv.setFloat64(0, x); return dv.getBigUint64(0).toString(16).padStart(16, '0') }
const fromWords = (hi, lo) => { dv.setUint32(0, hi); dv.setUint32(4, lo); return dv.getFloat64(0) }
const hexed = v => typeof v === 'number' ? 'h:' + bitsHex(v) : Array.isArray(v) ? v.map(hexed)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, hexed(x)])) : v

// Odd saves the fixtures do not hold: wrong types, repeated ids, caps, an old `ranks` list, keys that look like
// numbers. Each is a value JSON can carry.
const ODD = {
  'odd-types': { v: '1', jade: '5', best: -3, fame: 1e300, wins: 2.7, stones: null, heroes: 'x', bag: {}, equip: [],
    pages: [], peril: 'abc', daily: [], totals: 7, tree: 'blade_t1', seen: 3, refund: -1, arsenal: 'z', renown: [],
    vows: null, ascent: 4, sav: 'q' },
  'odd-version': { v: 1.5, jade: 10, ranks: [5, 5, 5, 5, 3, 5, 5] },
  'odd-version-neg': { v: -1, ranks: [2, 9, 0, 1.5, 7, -2, 4, 99], refund: 3 },
  'odd-items': { v: 1, nextId: 3, bag: [
    { id: 2, slot: 'charm', rarity: 9, tier: 300, plus: 12, spent: -4, affixes: [['dmg', 5], ['atk', 1], ['hp', 0.01],
      [['crit'], 1.5], ['speed', null], 'x', ['luck', 0.75, 'extra']], name: '', unique: 'dragon', extra: { a: 1 } },
    { id: 2, slot: 'robe', rarity: 4, tier: 0, unique: 'dragon', fresh: 1, locked: 'yes' },
    { id: 0, slot: 'ring' }, { slot: 'boots', unique: 'swallow', name: 'Mine', rarity: 4.9 }, null, 5,
    { id: 9, slot: 'pendant', affixes: [['jade', 2.5], ['jade', 0.3]], plus: 6.6, tier: 17 }],
    equip: { charm: 2, robe: 2, boots: '4', pendant: 9, ring: 1 } },
  'odd-fields': { v: 1, heroes: [{ level: 99, stars: 2.5, xp: 1e20, shards: -1, recruited: 'no', hat: true }, null,
    { level: 0, stars: 9 }, 7, {}, {}, {}, { level: 3 }, { stars: 4 }],
    pages: { iron: 2.5, lotus: -1, 7: 3, knives: 'x', 2: 1 }, peril: { 0: 3, 1: 11, 2: -1 },
    daily: { day: '2026-1-5', list: [{ type: 'kills', goal: 400.5, claimed: 1 }, { type: 'level', goal: 12 }],
      stats: { seconds: 12.25, kills: -1, 10: 1 }, bonus: 'x' },
    totals: { runs: 3, zebra: 1, 5: 2, kills: -4, bosses: 1.5 },
    tree: ['blade_t1', 'blade_t1', 7, 'nowhere', 'blade_t2', 'root', 'wind_t1', 'body_t5', 'body_t1', 'body_t2',
      'body_t3', 'body_t4'],
    seen: { iron: 1, lotus: 0, 'fus:a': 'x', b: '' },
    arsenal: { v: 3, keep: Array.from({ length: 80 }, (_, i) => 'a' + (i % 70)), fresh: 'no' },
    renown: { paid: 99, echo: 2.5 }, vows: { on: { iron: 3, silk: 3, thunder: 2, swift: 2, beggar: 2, twin: 2,
      bowl: 2, rain: 2, pond: 2, wrath: 2, incense: 2, blade: 2, hunted: 2, breath: 1, bogus: 1 },
      best: [1, 61, -2, 'x'], seals: { iron: 7, silk: 0.5 } },
    ascent: { best: [1, 2, 3, 4, 5, 6, 7, 8], hero: [10000], climbs: 2.2, floors: '3' },
    sav: { id: 'abc123', n: 4, at: 1797529479998, play: 61.9 }, guild: { name: 'x', 0: 1 } },
  // The old Meridian Chart refunded and emptied (SaveClean.old_chart, for a save without chartRefund): a part-bought
  // old chart with repeats, the root, an id the old chart never had and one that is not text; an empty list; no list;
  // a list that is not a list; a version 2 save marked with chartRefund (its points are the second chart's: paid back by the step 4->5), and one of version 5 (kept); a version 0 save with old ranks and old points (both
  // refunds); Jade that is not a number.
  'chart-v1-part': { v: 1, jade: 1000, refund: 0, tree: ['blade_t1', 'blade_t2', 'wind_t1', 'root', 'blade_t1', 'nowhere', 4, 'fortune_k'] },
  'chart-v1-empty': { v: 1, jade: 500, refund: 0, tree: [] },
  'chart-v1-none': { v: 1, jade: 500 },
  'chart-v1-odd': { v: 1, jade: 7, tree: 'blade_t1' },
  'chart-v2-new': { v: 2, jade: 5, refund: 0, chartRefund: 0, tree: ['blade_t2_1', 'blade_t1', 'wind_t1_1'] },
  'chart-v5-new': { v: 5, jade: 5, refund: 0, chartRefund: 0, tree: ['blade_t2_1', 'blade_t1', 'wind_t1_1', 'shared_blade_wind'] },
  // A later JavaScript save numbered 2 (its own step) with old-chart points and no chartRefund: refunded all the
  // same; a save marked as refunded with a value that is not a number: refunded (taken as unmarked).
  'chart-v2-js-old': { v: 2, jade: 5, refund: 0, tree: ['blade_t1', 'wind_t1', 'fortune_k'] },
  'chart-v3-js-old': { v: 3, jade: 5, tree: ['blade_t1'] },
  'chart-mark-text': { v: 2, jade: 5, chartRefund: '0', tree: ['blade_t1'] },
  'chart-v0-ranks': { ranks: [2, 1, 0, 3], tree: ['body_t1', 'body_t2', 'body_k'] },
  'chart-v1-jade-text': { v: 1, jade: '12', tree: ['spirit_t1'] },
  // The endless stages (account_ref.cjs portEndless): Tribulations past the sixth stage kept while each is cleared
  // (a 0, a hole, a text or a negative ends them; past 10 is capped), up to a thousand stages; a peril that is not a
  // list keeps six; stages 2 and 3 opened by rank alone before stay open only where their own master fell.
  'endless-stages': { v: 2, fame: 1.3e6, peril: [3, 2, 1, 1, 1, 4, 2, 11, 1, 0, 5, 5] },
  'endless-holes': { v: 2, fame: 1.3e6, peril: [1, 1, 1, 1, 1, 1, 1, null, 3] },
  'endless-text': { v: 2, fame: 1.3e6, peril: [1, 1, 1, 1, 1, 1, '2', 1.5, -4] },
  'endless-long': { v: 2, fame: 1.3e6, peril: Array.from({ length: 1205 }, (_, i) => 1 + (i % 3)) },
  'endless-rank-only': { v: 2, fame: 2000, peril: [0, 2, 0, 0, 0, 0, 3] },
  'endless-object': { v: 2, fame: 1.3e6, peril: { 0: 1, 1: 1, 6: 3, 7: 2 } },
  'odd-sav': { v: 0, sav: { id: 'ABC', n: -1 }, arsenal: { keep: null, fresh: ['a', 'a', 3] } },
  'odd-gear': { v: 1, fame: 260000, tree: ['blade_t1', 'blade_t2', 'blade_a1', 'blade_b1', 'blade_t3', 'blade_x',
    'body_t1', 'body_t2', 'body_t3', 'body_t4', 'body_t5', 'body_k', 'wind_t1', 'spirit_t1', 'spirit_b1',
    'fortune_t1', 'fortune_t2', 'fortune_t3', 'fortune_t4', 'fortune_t5', 'fortune_k'],
    heroes: [{ level: 50, stars: 5 }, { level: 30, stars: 4 }, { level: 25, stars: 3 }, { level: 15, stars: 2 },
      { level: 40, stars: 4 }, { level: 5, stars: 1 }, { level: 45, stars: 5 }],
    bag: [{ id: 1, slot: 'charm', rarity: 4, tier: 40, plus: 10, affixes: [['dmg', 1.31], ['critDmg', 0.7], ['haste', 2]], unique: 'dragon' },
      { id: 2, slot: 'robe', rarity: 4, tier: 99, plus: 3, affixes: [['hp', 1.3], ['regen', 1.07], ['armor', 0.93]], unique: 'turtle' },
      { id: 3, slot: 'boots', rarity: 4, tier: 12, plus: 4, affixes: [['dash', 2], ['speed', 1.15], ['luck', 0.71]], unique: 'swallow' },
      { id: 4, slot: 'pendant', rarity: 3, tier: 7, plus: 1, affixes: [['jade', 1.9], ['crit', 1.29], ['pickup', 0.88]] }],
    equip: { charm: 1, robe: 2, boots: 3, pendant: 4 }, peril: [3, 2, 1, 0, 0, 0] },
  // The ranks' bonuses as chart points (account_ref.cjs portRanks): a low rank holding them, and the highest rank
  // without them (its unlocks only).
  'chart-rank-points': { v: 5, fame: 300, chartRefund: 0, tree: ['rank_bell', 'rank_sig', 'rank_ward', 'rank_elder', 'rank_rest',
    'rank_fall', 'rank_revive', 'rank_vessel', 'rank_dash', 'rank_crown'], heroes: [{ level: 12, stars: 2 }] },
  'chart-rank-none': { v: 5, fame: 2000000, chartRefund: 0, tree: [] },
  // The Renown ranks redrawn (account_ref.cjs PORT_PERKS): a JavaScript save at rank 10 keeps the Ascent on every
  // map and the first vow set (legacyRank, rankNotice); at rank 11 the second set (Empty Bowl, which the new table
  // opens at 12); at rank 17 the fourth set (Single Breath, which the new table opens at 18); one with a legacyRank
  // that is not a number keeps nothing; a new save at rank 10 has what the new table gives; a save holding every vow
  // at its highest degree at the last rank (no limit: nothing trimmed).
  'legacy-rank-10': { v: 1, fame: 18000, vows: { on: { iron: 3, beggar: 2, twin: 1, incense: 2 } }, tree: ['body_t1'] },
  'legacy-rank-11': { v: 1, fame: 22000, vows: { on: { bowl: 1, rain: 2, pond: 1 } } },
  'legacy-rank-17': { v: 1, fame: 80000, vows: { on: { breath: 1, blade: 2, stars: 1 } } },
  // A save of the JavaScript game numbered 2 or more (a later step of its own) still gets its rank kept, as it gets
  // its chart refunded (no chartRefund field); a legacyRank above the rank the save's Renown gives is lowered to it.
  'legacy-js-v2': { v: 2, fame: 18000, tree: ['body_t1'] },
  'legacy-js-v3': { v: 3, fame: 80000 },
  'legacy-rank-high': { v: 2, fame: 18000, chartRefund: 0, legacyRank: 25, rankNotice: 1 },
  'legacy-rank-text': { v: 2, fame: 18000, chartRefund: 0, legacyRank: '9', rankNotice: 1 },
  'new-rank-10': { v: 2, fame: 18000, chartRefund: 0, vows: { on: { iron: 3, beggar: 2, twin: 1, incense: 2 } } },
  'vows-full': { v: 2, fame: 2000000, chartRefund: 0, vows: { on: { iron: 3, silk: 3, thunder: 2, swift: 2, beggar: 2,
    twin: 2, bowl: 2, rain: 2, pond: 2, wrath: 2, incense: 2, blade: 2, hunted: 2, breath: 1, stars: 1, heart: 1,
    robe: 1, sealed: 1 }, best: [78, 79, 30] } },
  // Gear upgrades moved from the items to the slots (SaveClean.old_gear, account_ref.cjs __oldGear): the owner's
  // example (charms at +3, +7 and +10, the +3 one worn: the slot takes +10, the other two are refunded); a tie for
  // the highest plus won by the worn item, and one won by the first in the bag; an item of every rarity and tiers past
  // the cap; a save holding slotPlus (cleaned, never moved again: odd levels, an unknown slot, a missing one); and
  // slotPlus that is not an object (text, a list, null: moved as if missing; a save of version 3 or more has had its
  // refund, so it only gets its levels made again from its items).
  'gear-move': { v: 1, stones: 5, jade: 7, bag: [
    { id: 1, slot: 'charm', rarity: 2, tier: 3, plus: 3, affixes: [['crit', 1]] },
    { id: 2, slot: 'charm', rarity: 2, tier: 3, plus: 7, affixes: [] },
    { id: 3, slot: 'charm', rarity: 2, tier: 3, plus: 10, affixes: [['atk', 1.2]] },
    { id: 4, slot: 'robe', rarity: 1, tier: 2, plus: 0 }], equip: { charm: 1, robe: 4 } },
  'gear-tie': { v: 2, chartRefund: 0, bag: [
    { id: 1, slot: 'boots', rarity: 4, tier: 9, plus: 5, unique: 'swallow' }, { id: 2, slot: 'boots', rarity: 0, tier: 1, plus: 5 },
    { id: 3, slot: 'pendant', rarity: 3, tier: 4, plus: 2 }, { id: 4, slot: 'pendant', rarity: 1, tier: 6, plus: 2 },
    { id: 5, slot: 'robe', rarity: 4, tier: 120, plus: 14, spent: 999 }, { id: 6, slot: 'robe', rarity: 9, tier: -3, plus: 3.7 }],
    equip: { boots: 2, pendant: 1, robe: 5 } },
  'gear-saved': { v: 3, chartRefund: 0, slotPlus: { robe: 12, charm: 2.5, boots: -1, ring: 4, pendant: '3' },
    bag: [{ id: 1, slot: 'charm', rarity: 3, tier: 5, plus: 9 }, { id: 2, slot: 'robe', rarity: 1, tier: 2, plus: 1 }], equip: { charm: 1, robe: 2 } },
  'gear-saved-empty': { v: 3, chartRefund: 0, slotPlus: {}, slotRefund: 'x', slotNotice: 1,
    bag: [{ id: 1, slot: 'charm', rarity: 3, tier: 5, plus: 9 }], equip: { charm: 1 } },
  'gear-text': { v: 3, chartRefund: 0, slotPlus: 'all', bag: [{ id: 1, slot: 'robe', rarity: 2, tier: 4, plus: 4 }, { id: 2, slot: 'robe', rarity: 2, tier: 4, plus: 1 }] },
  'gear-list': { v: 2, chartRefund: 0, slotPlus: [3, 3], slotRefund: { stones: 1 }, bag: [{ id: 1, slot: 'charm', plus: 2 }] },
  'gear-null': { v: 2, chartRefund: 0, slotPlus: null, bag: [] },
  // The gear rules of 21 December 2026 (godot/data/account/gear.json): old items converted at their slot's level (a
  // Legendary pendant, a deep-tier charm, an old item with a hostile tier), new items kept, cleaned against hostile
  // values (rarity and tier past the lists, substats that are unknown, on the wrong slot, not numbers, negative,
  // huge, too many, not lists), and a save mixing both.
  'gear-old': { v: 3, chartRefund: 0, slotPlus: { charm: 4, pendant: 10 }, bag: [
    { id: 1, slot: 'pendant', rarity: 4, tier: 21, plus: 0, affixes: [['critDmg', 1.3], ['dmg', 0.7], ['hp', 1]], unique: 'moon' },
    { id: 2, slot: 'charm', rarity: 1, tier: 99, plus: 0, affixes: [['armorPen', 2]] },
    { id: 3, slot: 'robe', rarity: 0, tier: 1 }, { id: 4, slot: 'boots', rarity: 3, tier: 'x', affixes: [['speed', 1], ['luck', 0.05]] }],
    equip: { pendant: 1, charm: 2 } },
  'gear-new': { v: 4, chartRefund: 0, slotPlus: { charm: 2 }, bag: [
    { id: 1, slot: 'charm', rarity: 6, tier: 12, plus: 0, spent: 0, affixes: [], subs: [['dmg', 8], ['armorPen', 25], ['crit', 15]], name: 'A' },
    { id: 2, slot: 'robe', rarity: 99, tier: 5000, subs: [['armorPen', 9], ['nope', 3], ['hp', 'many'], ['speed', -4], ['regen', 1e300], 'x', ['luck']] },
    { id: 3, slot: 'boots', rarity: -2, tier: 0.5, subs: [['dmg', 1], ['hp', 2], ['speed', 3], ['crit', 4], ['critDmg', 5], ['haste', 6], ['armor', 7], ['regen', 8], ['pickup', 9]] },
    { id: 4, slot: 'pendant', rarity: 2, tier: 3, subs: 'none', affixes: [['crit', 1]] },
    { id: 5, slot: 'charm', rarity: 3, tier: 2, subs: [], affixes: [['crit', 1]] }],
    equip: { charm: 1, robe: 2 } },
}

// The chart's prestige layers (godot/account/chart_prestige.gd): saves whose base branches are owned whole, with
// layers done and points bought, and odd values (a done that is not a whole number or past the last layer, repeats,
// unknown and unreachable points, a full layer saved as under way, a branch whose base is not all owned, Wind, which
// has no layers, a field that is not an object, an empty one).
const CHART = JSON.parse(fs.readFileSync(path.join(ROOT, 'godot', 'data', 'account', 'chart.json'), 'utf8'))
const branchIds = b => CHART.nodes.filter(n => n.branch === CHART.branches.findIndex(x => x.id === b)).map(n => n.id)
const pp = (b, ...k) => k.map(i => b + '_p' + i)
const allP = b => pp(b, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14)
const FULL = ['blade', 'fortune', 'body', 'spirit', 'wind'].flatMap(branchIds)
Object.assign(ODD, {
  'prestige-layers': { v: 5, fame: 300000, chartRefund: 0, jade: 50, tree: FULL,
    heroes: [{ level: 30, stars: 3 }, { level: 10, stars: 1 }],
    prestige: { blade: { done: 2, cur: pp('blade', 1, 2, 3, 10) }, body: { done: 3, cur: pp('body', 1) },
      fortune: { done: 6, cur: [] }, spirit: { done: 0, cur: pp('spirit', 1, 9, 2) }, sect: { done: 4, cur: pp('sect', 1) },
      wind: { done: 2 }, bogus: { done: 1 } } },
  'prestige-odd': { v: 5, chartRefund: 0, tree: FULL,
    prestige: { blade: { done: 2.7, cur: ['blade_p1', 'blade_p1', 7, 'nowhere', 'body_p1', 'blade_p2', 'blade_p12'] },
      body: { done: 1e12, cur: pp('body', 1) }, fortune: { done: -3, cur: allP('fortune') },
      spirit: { done: '4', cur: 'spirit_p1' }, wind: 5 } },
  'prestige-deep': { v: 5, chartRefund: 0, tree: FULL, heroes: [{ level: 50, stars: 5 }],
    prestige: { blade: { done: 10, cur: allP('blade').slice(0, 13) }, body: { done: 10, cur: [] },
      fortune: { done: 9, cur: pp('fortune', 1, 2, 3, 10, 11, 14) }, spirit: { done: 21, cur: [] } } },
  'prestige-unowned': { v: 5, chartRefund: 0, tree: branchIds('blade').slice(1), prestige: { blade: { done: 3, cur: [] } } },
  'prestige-empty': { v: 5, chartRefund: 0, tree: FULL, prestige: {} },
  'prestige-text': { v: 5, chartRefund: 0, tree: FULL, prestige: 'all' },
  'prestige-list': { v: 5, chartRefund: 0, tree: FULL, prestige: [{ done: 1 }] },
})

// The save step 4->5 (SaveClean.reset_v2_chart): port saves of versions 2 to 4 holding the second chart's points
// (godot/data/account/chart_v2.json) and prestige layers, paid back at its prices: whole branches with layers done
// and under way, odd values, a branch not all owned, an id of the third chart (nothing), and a JavaScript save with a
// prestige field (refunded once, by old_chart, at the first chart's prices).
const V2 = JSON.parse(fs.readFileSync(path.join(ROOT, 'godot', 'data', 'account', 'chart_v2.json'), 'utf8'))
const v2Ids = b => V2.nodes.filter(n => n.branch === V2.branches.findIndex(x => x.id === b)).map(n => n.id)
const FULL_V2 = ['blade', 'fortune', 'body', 'spirit', 'wind'].flatMap(v2Ids)
Object.assign(ODD, {
  'reset-v4-layers': { v: 4, fame: 300000, chartRefund: 0, jade: 50, refund: 7, tree: [...FULL_V2, 'blade_t1', 'root', 'nowhere', 'shared_blade_wind'],
    prestige: { blade: { done: 2, cur: pp('blade', 1, 2, 3, 10) }, body: { done: 3, cur: pp('body', 1) },
      fortune: { done: 6, cur: [] }, spirit: { done: 0, cur: pp('spirit', 1, 9, 2) }, sect: { done: 4, cur: pp('sect', 1) },
      wind: { done: 2 }, bogus: { done: 1 } } },
  'reset-v4-odd': { v: 4, chartRefund: 0, jade: '9', tree: FULL_V2,
    prestige: { blade: { done: 2.7, cur: ['blade_p1', 'blade_p1', 7, 'nowhere', 'body_p1', 'blade_p2', 'blade_p12'] },
      body: { done: 1e12, cur: pp('body', 1) }, fortune: { done: -3, cur: allP('fortune') },
      spirit: { done: '4', cur: 'spirit_p1' }, wind: 5 } },
  'reset-v3-unowned': { v: 3, chartRefund: 0, jade: 1, tree: v2Ids('blade').slice(1), prestige: { blade: { done: 3, cur: [] } } },
  'reset-v4-prestige-only': { v: 4, chartRefund: 0, tree: [], prestige: { blade: { done: 1 } } },
  'reset-v4-text': { v: 4, chartRefund: 0, tree: 'all', prestige: 'all' },
  'reset-js-prestige': { v: 1, jade: 3, tree: ['blade_t1', 'blade_t2'], prestige: { blade: { done: 2, cur: [] } } },
  // The heroes' reset (save step 5->6, account_ref.cjs PORT_STEPS[5], SaveClean.reset_heroes): a port save with a
  // level 50 five-star hero, one at level 27 and three stars, one at level 1 and one star, and odd records (text,
  // levels past the cap, a list, null; a record's text counts as nothing); a save of the JavaScript game (version 1) with levelled heroes; a save already
  // at version 6 with levels (bought after the reset: kept, nothing paid twice); and one whose heroes never grew.
  'hero-v5-max': { v: 5, chartRefund: 0, jade: 100, pills: 4, heroes: [
    { level: 50, xp: 3, stars: 5, shards: 7, recruited: true }, { level: 27, xp: 10, stars: 3, shards: 0, recruited: true },
    { level: 1, stars: 1, shards: 3 }, { level: '12', stars: '2', shards: '5' }, { level: 99, stars: 1 }, [3], null] },
  'hero-js-v1': { v: 1, jade: 9, heroes: [{ level: 14, xp: 507, stars: 2, shards: 60 }, { level: 30, stars: 4, shards: 1 }] },
  'hero-v6-kept': { v: 6, chartRefund: 0, jade: 5, pills: 2, heroes: [{ level: 20, stars: 3, shards: 4, start: 'spirit' },
    { level: 7, stars: 1, start: 'needle' }, { level: 3, stars: 2, start: 7 }] },
  'hero-v5-none': { v: 5, chartRefund: 0, jade: 1, heroes: [{ level: 1, stars: 1, shards: 9 }] },
  // The shards' conversion (save step 6->7, PORT_STEPS[6], SaveClean.convert_shards) on a save the beta build made at
  // version 6 (its heroes already reset), with odd records, and on one whose heroes hold no shard (no notice).
  'shard-v6': { v: 6, chartRefund: 0, pills: 3, heroes: [{ level: 4, stars: 1, shards: 187 }, { shards: 9 }, { shards: '40' },
    { shards: -5 }, { shards: 1e300 }, 'x', null] },
  'shard-v6-none': { v: 6, chartRefund: 0, pills: 3, heroes: [{ level: 4, stars: 1, shards: 0 }, { level: 1 }] },
})

function fixtureNames() {
  return fs.readdirSync(FIX).filter(f => f.endsWith('.json') && f !== 'order.json').map(f => f.slice(0, -5)).sort()
}

function units(game) {
  return JSON.parse(game.run(`(()=>{
    const set=s=>[...s]
    const hero=i=>{const p=buildHero(i);return Object.assign({},p,{flags:set(p.flags),uniques:set(p.uniques),power:power(p)})}
    const g=gearTotals()
    return JSON.stringify({
      rank:rankIndex(),
      stages:[...Array(stages.length+6).keys()].map(stageUnlocked),
      unlocked:heroes.map((h,i)=>isUnlocked(i)),
      levelCap:account.heroes.map(levelCap),
      xpNeed:account.heroes.map(h=>xpNeed(h.level)),
      starCost:account.heroes.map(h=>h.stars<5?starCost(h.stars):null),
      learned:['iron','lotus','knives','palm','eye','shield'].map(learned),
      items:account.bag.map(itemStats),
      gear:{t:g.t,u:set(g.u)},
      tree:treeTotals(),
      spent:treeSpent(),
      states:treeNodes.map(n=>treeState(n.id)),
      heroes:heroes.map((h,i)=>hero(i)),
      perks:Object.keys(rankDefaults).map(k=>[k,rankPerk(k)]),
      bare:heroes.map((h,i)=>{const p=buildHero(i,['stars','talents','gear','chart']);return Object.assign({},p,{flags:set(p.flags),uniques:set(p.uniques),power:power(p)})}),
      vowsOpen:vowIds.filter(__portVowOpen),
      ascentOpen:stages.map((s,i)=>i<rankPerk('ascentMaps')),
      prestige:__pr.ids.map(b=>__pr.pts(b).map(p=>__pr.state(account,b,p.id)))})})()`))
}

// x in [-1, 1000] of the kinds the chart and the gear make (sums of two-decimal numbers), plus halves and odd ends
function fixedInputs() {
  let rs = 2024
  const u = () => { rs = rs + 0x6D2B79F5 | 0; let t = Math.imul(rs ^ rs >>> 15, 1 | rs); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0 }
  const unit = () => u() / 4294967296
  const xs = [0, -0, 1.005, 1.145, 2.675, 0.125, -0.125, -0.001, -0.005, 0.005, 1e21, 2e21, -1e21, 1e-7, 123456.785,
    0.1 + 0.2, 4.35, 8.575, NaN, Infinity, -Infinity, Number.MAX_VALUE, Number.MIN_VALUE]
  while (xs.length < FIXED_N) {
    switch (u() % 6) {
      case 0: xs.push(Math.round(unit() * 200000) / 100 + Math.round(unit() * 2000) / 100); break
      case 1: xs.push((Math.floor(unit() * 100000) + 0.5) / 100); break   // the halves: x.xx5
      case 2: xs.push((unit() - 0.5) * 2000); break
      case 3: xs.push(Math.round(unit() * 1000) / 1000 * (u() % 2 ? 1 : -1)); break
      case 4: xs.push(fromWords(0x3f000000 + u() % 0x01800000, u())); break   // 2^-15 .. 2^9, any bits
      default: xs.push(+((unit() * 50).toFixed(2)) + +((unit() * 50).toFixed(2)))
    }
  }
  return xs
}

exports.prepare = dir => {
  const game = require('../ref/account_ref.cjs').load(ROOT)
  fs.rmSync(dir, { recursive: true, force: true })
  for (const d of ['in', 'want', 'got']) fs.mkdirSync(path.join(dir, d), { recursive: true })
  const saves = []
  for (const n of fixtureNames()) saves.push([n, fs.readFileSync(path.join(FIX, n + '.json'), 'utf8')])
  for (const [n, o] of Object.entries(ODD)) saves.push([n, JSON.stringify(o)])
  for (const [n, text] of saves) {
    fs.writeFileSync(path.join(dir, 'in', n + '.json'), text)
    game.ctx.__text = text
    const want = game.run('JSON.stringify(account=metaRestore(JSON.parse(__text)))')
    fs.writeFileSync(path.join(dir, 'want', n + '.json'), want)
    const u = units(game)
    u.newer = game.run('metaVer(JSON.parse(__text))>__portV')
    fs.writeFileSync(path.join(dir, 'want', n + '.units.json'), JSON.stringify(hexed(u)))
  }
  fs.writeFileSync(path.join(dir, 'list.json'), JSON.stringify(saves.map(s => s[0])))
  const xs = fixedInputs()
  fs.writeFileSync(path.join(dir, 'fixed2.json'), JSON.stringify(xs.map(x => [bitsHex(x), bitsHex(+x.toFixed(2))])))
}

// The numbers docs/port/inventory/account.md section K measured, read again from the JavaScript game now.
exports.expect = () => {
  const game = require('../ref/account_ref.cjs').load(ROOT)
  const out = { saves: String(fixtureNames().length + Object.keys(ODD).length), fixed2: String(FIXED_N) }
  // The port's chart and the frozen old one (godot/tests/account/test_chart.gd), counted here from the files.
  const data = f => JSON.parse(fs.readFileSync(path.join(ROOT, 'godot', 'data', 'account', f), 'utf8')).nodes
  const chart = data('chart.json'), old = data('chart_v1.json')
  // The points that were the ranks' bonuses (ids rank_...) are counted apart: chart_cost is the old chart's points.
  const ranked = n => n.id.startsWith('rank_'), own = chart.filter(n => !ranked(n))
  const kind = k => String(own.filter(n => n.kind === k).length)
  Object.assign(out, { chart_points: String(chart.length), chart_cost: String(own.reduce((s, n) => s + n.cost, 0)),
    chart_rank_cost: String(chart.filter(ranked).reduce((s, n) => s + n.cost, 0)),
    chart_minor: kind('minor'), chart_major: kind('major'), chart_keystones: kind('keystone'),
    old_chart_points: String(old.length), old_chart_cost: String(old.reduce((s, n) => s + n.cost, 0)) })
  if (out.old_chart_cost !== '99390' || out.old_chart_points !== '79') throw new Error('account: chart_v1.json was changed; it is frozen')
  // The heroes' reset pays back 30% of the new cost of each hero's levels and 30% of the stars' Jade; of the stars'
  // shards a fifth comes back as shards and the rest as pills (hand sums: level 50 is 74,725 Jade and 735 pills).
  game.ctx.__text = JSON.stringify(ODD['hero-v5-max'])
  const hr = JSON.parse(game.run('JSON.stringify(account=metaRestore(JSON.parse(__text)))'))
  const lv = (n, f) => { let s = 0; for (let L = 1; L < n; L++) s += f(L); return s }
  const lj = n => lv(n, L => 57 * L + 100), lp = n => lv(n, L => 7 + Math.floor(L / 3))
  if (lj(50) !== 74725 || lp(50) !== 735) throw new Error('account: the level costs to 50 are ' + lj(50) + ' Jade and ' + lp(50) + ' pills')
  const wantJade = Math.floor(lj(50) * 0.3) + 1710 + Math.floor(lj(27) * 0.3) + 60 + Math.floor(lj(10) * 0.3)
  const wantPills = Math.floor(lp(50) * 0.3) + 120 + Math.floor(lp(27) * 0.3) + 24 + Math.floor(lp(10) * 0.3)
  if (hr.heroRefund.jade !== wantJade || hr.heroRefund.pills !== wantPills || hr.heroRefund.shards !== 30 + 6
      || hr.jade !== 100 + wantJade || hr.pills !== 4 + wantPills + 17 || hr.heroes[0].level !== 1 || hr.heroes[0].stars !== 1
      || hr.heroes[0].shards !== 3 || hr.heroes[0].recruited !== true || hr.heroNotice !== 1)
    throw new Error('account: the heroes\' reset paid ' + JSON.stringify(hr.heroRefund) + ' jade ' + hr.jade + ' pills ' + hr.pills)
  // Then step 6->7 converts the shards the heroes hold (the owner, 23 December 2026): a tenth kept, two fifths as
  // pills. Hero 0 holds 7 + 30 from its stars, hero 1 the 6 from its stars, hero 2 its 3 (hero 3's text counts as
  // nothing): 46 shards, of which 3 + 0 + 0 are kept and 14 + 2 + 1 become pills.
  if (JSON.stringify(hr.shardRefund) !== JSON.stringify({ from: 46, shards: 3, pills: 17 }) || hr.shardNotice !== 1)
    throw new Error('account: the shards\' conversion gave ' + JSON.stringify(hr.shardRefund))
  // A reload of the reset account pays nothing again.
  game.ctx.__text = JSON.stringify(hr)
  const again = JSON.parse(game.run('JSON.stringify(metaRestore(JSON.parse(__text)))'))
  if (again.jade !== hr.jade || again.pills !== hr.pills || again.heroes[0].shards !== 3)
    throw new Error('account: a reload of the reset account paid again')
  const want = {}
  game.ctx.__text = fs.readFileSync(path.join(FIX, 'empty.json'), 'utf8')
  game.run('account=metaRestore(JSON.parse(__text))')
  const fresh = JSON.parse(game.run('JSON.stringify(buildHero(0))'))
  want.fresh_max = [fresh.max, 100]; want.fresh_damage = [fresh.damage, 13]; want.fresh_speed = [fresh.speed, 195]
  want.fresh_dash_cd = [fresh.dashCd, 1.82]
  const powers = JSON.parse(game.run('JSON.stringify(heroes.map((h,i)=>power(buildHero(i))))'))
  ;[448, 435, 493, 455, 448, 452, 476].forEach((v, i) => { want['fresh_power_' + i] = [powers[i], v] })
  game.ctx.__text = fs.readFileSync(path.join(FIX, 'now.json'), 'utf8')
  game.run('account=metaRestore(JSON.parse(__text))')
  const now = JSON.parse(game.run('JSON.stringify(buildHero(0))'))
  // The inventory measured 2.6105283536938093 with now.json's chart points; the port's save step 1->2 refunds them,
  // so the damage is the hero's and the gear's alone (its max health never had a chart bonus).
  // The gear rules of 21 December 2026 convert now.json's items, never to less (gear.json old.about): the inventory
  // measured 2.4694723536938086 damage, 283 health and item 0's dmg 22.043865883128113 before; its substats stay. The main stat
  // grows with rarity (gear.json rarity_main, the owner, 21 December 2026): item 0 is Epic (x1.15).
  // The port's save step 5->6 (the owner, 22 December 2026) set every hero back to level 1 and one star, paying
  // back Jade and pills, so hero 0 (level 27, three stars in now.json) is weaker than with its old levels; before it
  // the build gave 2.6253378791924935 damage and 344 health. The gear check below is on the item alone.
  want.now_dmg_mul = [now.dmgMul, 1.4889620458215143]; want.now_max = [now.max, 244]
  const st = JSON.parse(game.run('JSON.stringify(itemStats(account.bag[0]))'))
  const k = { dmg: 30.8837890625, pickup: 39.70300644332129, crit: 6.132603488686241, dash: 12.60909128514928 }
  if (!(st.dmg >= 22.043865883128113)) throw new Error('account: converted gear gives less than before')
  if (Object.keys(st).join() !== Object.keys(k).join()) throw new Error('itemStats(now bag[0]) keys are ' + Object.keys(st))
  for (const key of Object.keys(k)) want['now_item0_' + key] = [st[key], k[key]]
  for (const [name, [js, measured]] of Object.entries(want)) {
    if (js !== measured) throw new Error(`account: the JavaScript game gives ${name} = ${js}; the inventory measured ${measured}`)
    out[name] = bitsHex(js)
  }
  return out
}

// What Godot wrote to got/ (the cleaned text of every save), and whether godot/data/account/account.json still says
// what the JavaScript game says (tests/godot/ref/account_data.cjs --check).
exports.verify = dir => {
  const reasons = []
  const data = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tests', 'godot', 'ref', 'account_data.cjs'), '--check'], { encoding: 'utf8' })
  if (data.status !== 0) reasons.push('account: godot/data/account/account.json is out of date: ' + (data.stdout + data.stderr).trim())
  const chart = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools', 'chart', 'make_chart.cjs'), '--check'], { encoding: 'utf8' })
  if (chart.status !== 0) reasons.push('account: godot/data/account/chart.json is out of date: ' + (chart.stdout + chart.stderr).trim())
  const list = JSON.parse(fs.readFileSync(path.join(dir, 'list.json'), 'utf8'))
  for (const n of list) {
    const got = path.join(dir, 'got', n + '.json')
    if (!fs.existsSync(got)) { reasons.push(`account: Godot wrote no cleaned save for ${n}`); continue }
    const want = fs.readFileSync(path.join(dir, 'want', n + '.json'), 'utf8')
    if (fs.readFileSync(got, 'utf8') !== want) reasons.push(`account: ${n} cleaned by Godot differs from metaRestore's text`)
  }
  return reasons
}
