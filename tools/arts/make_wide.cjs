// Writes godot/data/fight/arts_wide.json, the wider arsenal (ten universal weapons, seven passives, five
// inscriptions and their unions), from the lists below. The JSON is what the game reads;
// this script is how it was made, so change the lists here and run it again rather than editing the JSON by hand.
//
//   node tools/arts/make_wide.cjs           writes the file
//   node tools/arts/make_wide.cjs --check   writes nothing; fails when the file differs from what this makes
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'godot', 'data', 'fight', 'arts_wide.json');
const ARTS = path.join(ROOT, 'godot', 'data', 'fight', 'arts.json');
const check = process.argv.includes('--check');
const W = (id, name, glyph, color, snd, desc, levels, awaken, extra) =>
  Object.assign({id, kind: 'weapon', name, glyph, color, max: 5, desc, levels, awaken, snd, wide: true}, extra || {});
const P = (id, name, glyph, color, desc, levels, extra) =>
  Object.assign({id, kind: 'passive', name, glyph, color, max: 5, desc, levels, wide: true}, extra || {});
const I = (id, name, glyph, color, desc, levels, extra) =>
  Object.assign({id, kind: 'inscription', name, glyph, color, max: 3, desc, levels, wide: true}, extra || {});
const arts = [
  W('whip', 'Nine-Section Whip', '鞭', '#e0b070', 'blade', 'Lashes a wide arc the way you face.',
    ['Lash a wide arc the way you face every 1.1s', '+20% damage', 'The whip reaches 20% farther', '+20% damage', 'Lash 15% faster'],
    {name: 'Coiled Dragon Lash', desc: 'Lashes behind you as well, and the lash slows what it cuts.', needs: 'swift'}),
  W('ropedart', 'Rope Dart', '镖', '#d08a5a', 'blade', 'Hooks the farthest foe and drags it back through the crowd.',
    ['Throw a dart on a cord at the farthest foe every 1.6s; it cuts all in its line and drags the foe back', '+20% damage', 'Hook one more foe', '+20% damage', 'Throw 15% faster'],
    {name: 'Snake-Tongue Cord', desc: 'Hooks one more foe, and the drag stuns.', needs: 'oxsinew'}, {manual: true}),
  W('crane', 'Crane-Feather Volley', '羽', '#f4f0e6', 'paper', 'Arrows rain on the thickest crowd.',
    ['Every 2.4s six arrows rain on the thickest crowd', '+20% damage', 'Two more arrows', '+20% damage', 'Loose 15% faster'],
    {name: 'Hundred-Crane Rain', desc: 'Three more arrows, each striking 30% harder.', needs: 'eye'}),
  W('cymbals', 'Spinning Cymbals', '钹', '#f2c94c', 'bell', 'Two bronze discs bounce from foe to foe.',
    ['Throw two cymbals every 1.8s; each strikes a foe and bounces to three more', '+20% damage', 'Cymbals bounce twice more', '+20% damage', 'Throw 15% faster'],
    {name: 'Temple Gong Storm', desc: 'One more cymbal, two more bounces and 25% more damage.', needs: 'thunder'}),
  W('censer', 'Incense Censer', '炉', '#b9a7d8', 'wind', 'Sets down a ring of smoke that slows and hurts.',
    ['Every 3s set down smoke that slows and hurts the foes in it', '+20% damage', 'Smoke spreads 20% wider', '+20% damage', 'Set down 15% faster'],
    {name: 'Sandalwood Pyre', desc: 'The smoke burns and lingers two seconds longer.', needs: 'mist'}),
  W('hooks', 'Twin Hook Swords', '钩', '#9fd3e6', 'blade', 'Hooked blades sweep in front, then behind.',
    ['Sweep in front of you, then behind, every 0.8s', '+20% damage', 'Sweeps reach 20% farther', '+20% damage', 'Sweep 15% faster'],
    {name: 'Crossed Moon Hooks', desc: 'Both sweeps at once, 20% harder.', needs: 'fang'}),
  W('sealstamp', 'Mountain Seal', '印', '#c98d5b', 'blunt', 'A giant seal stamps down on the thickest crowd and stuns.',
    ['Every 3.2s a great seal falls on the thickest crowd and stuns', '+20% damage', 'The seal is 25% wider', '+20% damage', 'Stamp 15% faster'],
    {name: 'Five-Peak Seal', desc: 'Where it lands, the ground keeps shaking, hurting and slowing foes.', needs: 'giant'}, {manual: true}),
  W('kite', 'Paper Kite', '鸢', '#ff9f7a', 'paper', 'A kite circles far out and drops embers.',
    ['A paper kite circles far around you, cutting foes and dropping embers every 0.7s', '+20% damage', 'Drops embers every 0.5s', '+20% damage', 'Circles and drops embers 15% faster'],
    {name: 'Twin Phoenix Kites', desc: 'A second kite flies opposite the first.', needs: 'rain'}),
  W('drum', 'War Drum', '鼓', '#d9544f', 'blunt', 'Each beat pulses around you; every fourth beat booms ahead.',
    ['Beat a pulse around you every 0.9s; every fourth beat blasts a cone ahead', '+20% damage', 'Pulses reach 20% farther', '+20% damage', 'Beat 15% faster'],
    {name: 'Thunder Drum Charge', desc: 'Every third beat booms, and the boom stuns.', needs: 'wolf'}),
  W('needles', 'Plum-Frost Needles', '梅', '#bfe6ff', 'blade', 'Fine needles chill foes; frozen foes shatter.',
    ['Flick three needles at the nearest foe every 0.7s; they chill, pierce one foe, and hit frozen foes for 50% more', '+20% damage', 'One more needle', '+20% damage', 'Flick 15% faster'],
    {name: 'Winter Plum Blossom', desc: 'Needles pierce two more foes and can freeze them.', needs: 'tortoise'}),
  P('tortoise', 'Tortoise Breath', '龟', '#8fcf9a', 'Heal over time while you go unhurt.',
    ['After 3s unhurt, heal 0.6 health a second', 'After 3s unhurt, heal 1.2 health a second', 'After 3s unhurt, heal 1.8 health a second', 'After 3s unhurt, heal 2.4 health a second', 'After 3s unhurt, heal 3 health a second'], {manual: true}),
  P('pineroot', 'Pine Root', '松', '#9bb07a', 'Standing still hardens you.',
    ['After 0.5s standing still, take 4% less damage', 'After 0.5s standing still, take 8% less damage', 'After 0.5s standing still, take 12% less damage', 'After 0.5s standing still, take 16% less damage', 'After 0.5s standing still, take 20% less damage'], {manual: true}),
  P('oxsinew', 'Ox Sinew', '牛', '#c9a37a', '+15 max health and +5% area.',
    ['+15 max health, +5% area', '+15 max health, +5% area', '+15 max health, +5% area', '+15 max health, +5% area', '+15 max health, +5% area']),
  P('wolf', 'Wolf Hunger', '狼', '#a0a8b8', 'Kills quicken your attacks for a while.',
    ['Each kill gives +1% attack speed for 4s, up to 10 stacks', 'Each kill gives +2% attack speed for 4s, up to 10 stacks', 'Each kill gives +3% attack speed for 4s, up to 10 stacks', 'Each kill gives +4% attack speed for 4s, up to 10 stacks', 'Each kill gives +5% attack speed for 4s, up to 10 stacks']),
  P('meridian', 'Burning Meridian', '焚', '#ff6a4a', 'Strike harder when badly hurt.',
    ['+6% damage below half health', '+12% damage below half health', '+18% damage below half health', '+24% damage below half health', '+30% damage below half health']),
  P('cranestep', 'Crane Step', '鹤', '#e8eef2', 'Wind Step leaves a burst of cutting feathers.',
    ['Wind Step bursts feathers where you started for 120% of your base damage · 4% quicker Wind Step', 'Wind Step bursts feathers where you started for 160% of your base damage · 4% quicker Wind Step', 'Wind Step bursts feathers where you started for 200% of your base damage · 4% quicker Wind Step', 'Wind Step bursts feathers where you started for 240% of your base damage · 4% quicker Wind Step', 'Wind Step bursts feathers where you started for 280% of your base damage · 4% quicker Wind Step']),
  P('steps', 'Ten Thousand Steps', '步', '#7fd0c0', 'Move faster; at rank 3, one more Wind Step.',
    ['+8 move speed', '+8 move speed', '+8 move speed and one more Wind Step charge', '+8 move speed', '+8 move speed']),
  I('blood', 'Blood Scripture', '血', '#d23a4a', 'Hits make foes bleed; a bleeding foe that falls heals you.',
    ['Hits bleed 15% of their damage a second for 2s; bleeding kills heal 1', 'Hits bleed 22% of their damage a second for 2s; bleeding kills heal 1', 'Hits bleed 30% of their damage a second for 2s; bleeding kills heal 2']),
  I('earth', 'Earth Canon', '地', '#b08a5a', 'Hits can root foes to the ground.',
    ['5% chance a hit roots a foe for 0.7s', '8% chance a hit roots a foe for 0.7s', '12% chance a hit roots a foe for 0.7s'], {manual: true}),
  I('moon', 'Moon Sutra', '月', '#dfe6ff', 'Critical hits call moonlight on a second foe.',
    ['A critical hit strikes another foe nearby for 40% of its damage', 'A critical hit strikes another foe nearby for 60% of its damage', 'A critical hit strikes another foe nearby for 80% of its damage']),
  I('spiritchant', 'Spirit Chant', '魂', '#9fe8ff', 'Hits can loose a seeking ghost blade.',
    ['6% chance a hit looses a ghost blade at another foe for 60% of its damage', '9% chance a hit looses a ghost blade at another foe for 60% of its damage', '12% chance a hit looses a ghost blade at another foe for 60% of its damage']),
  I('shadow', 'Shadow Mantra', '影', '#8a7ab8', 'Foes you hit burst in shadow when they fall.',
    ['A foe hit in the last 3s bursts for 80% of your base damage when it falls', 'A foe hit in the last 3s bursts for 120% of your base damage when it falls', 'A foe hit in the last 3s bursts for 160% of your base damage when it falls']),
];
const passives = {
  tortoise: {each: [], wait: 3, per: 0.6},
  pineroot: {each: [], still: 0.5, per: 4},
  oxsinew: {each: [['max', '+', 15], ['area', '+', 0.05]]},
  wolf: {each: [], per: 0.01, most: 10, secs: 4},
  meridian: {each: [], per: 0.06, below: 0.5},
  cranestep: {each: [['dash_cd', '*', 0.96], ['dash_cd', 'max', 0.4]], r: 90, mul: 0.8, per: 0.4},
  steps: {levels: [[['speed', '+', 8]], [['speed', '+', 8]], [['speed', '+', 8], ['dash_charges', '+', 1]], [['speed', '+', 8]], [['speed', '+', 8]]]},
};
const weapons = {
  whip: {cd: 1.1, reach: 150, reach3: 1.2, half: 0.9, mul: 1.5, slow: 1, back_mul: 1},
  ropedart: {cd: 1.6, range: 380, width: 26, mul: 2.2, pull: 60, n: 1, n3: 2, awake_n: 1, stun: 0.6},
  crane: {cd: 2.4, range: 420, samples: 4, near: 90, n: 6, n3: 2, awake_n: 3, awake_mul: 1.3, delay: 0.45, spread: 70, r: 34, mul: 1.1},
  cymbals: {cd: 1.8, range: 420, n: 2, awake_n: 1, v: 420, life: 1.6, r: 14, mul: 1, bounce: 3, bounce3: 2, awake_bounce: 2, awake_mul: 1.25},
  censer: {cd: 3, r: 90, r3: 1.2, life: 4, awake_life: 2, every: 0.5, mul: 0.5, slow: 0.6, burn_mul: 0.4},
  hooks: {cd: 0.8, reach: 115, reach3: 1.2, half: 1.2, mul: 1.1, awake_mul: 1.2},
  sealstamp: {cd: 3.2, range: 360, samples: 4, near: 90, delay: 0.6, r: 110, r3: 1.25, mul: 3, stun: 0.8, after_r: 0.8, after_life: 2.5, after_every: 0.5, after_mul: 0.4, after_stun: 0.4},
  kite: {orbit: 230, spin: 0.9, touch_r: 26, touch_mul: 0.8, touch_cd: 0.6, every: 0.7, every3: 0.7, pool_r: 45, pool_life: 2, pool_every: 0.5, pool_mul: 0.45, mul: 1},
  drum: {cd: 0.9, r: 100, r3: 1.2, mul: 0.5, boom_every: 4, awake_every: 3, reach: 230, half: 0.7, boom_mul: 2, push: 60, stun: 0.5},
  needles: {cd: 0.7, range: 420, n: 3, gap: 0.08, v: 620, life: 0.7, r: 7, mul: 0.7, pierce: 1, awake_pierce: 2, chill: 0.8, shatter: 0.5, freeze: 0.06, ice_secs: 1},
  wide: {blood: [0, 0.15, 0.22, 0.3], blood_secs: 2, blood_heal: [0, 1, 1, 2], earth: [0, 0.05, 0.08, 0.12], earth_secs: 0.7, earth_cd: 3,
    moon: [0, 0.4, 0.6, 0.8], moon_reach: 200, chant: [0, 0.06, 0.09, 0.12], chant_mul: 0.6, chant_v: 380, chant_life: 1.2, chant_r: 9, chant_turn: 6,
    shadow: [0, 0.8, 1.2, 1.6], shadow_secs: 3, shadow_r: 70, bond_range: 360, bond_wait: 1.5},
};
// Unions: both parts keep firing, awake, at part_mul, and every `every` fires of the first part a bond strike lands.
const U = (id, name, glyph, color, needs, desc, bond, hero) => {
  const u = {id, name, glyph, color, needs, desc, wide: true, part_mul: 1.15, bond};
  if (hero !== undefined) u.hero = hero;
  return u;
};
const B = (type, every, mul, more) => Object.assign({type, every, mul}, more || {});
const unions = [
  U('bindcord', 'Dragon-Binding Cord', '缚', '#e0a060', ['whip', 'ropedart'], 'Whip and dart fight as one, 15% harder; every third lash drags a ring of foes in and crushes them.', B('pull', 3, 2.2, {r: 160, look: 'stomp'})),
  U('hundredcranes', 'Hundred Cranes Sky', '鹤', '#f4f0e6', ['crane', 'kite'], 'Arrows and kite fight as one, 15% harder; every volley also looses a ring of feathers.', B('ring', 1, 0.9, {n: 10, look: 'feather'})),
  U('templethunder', 'Temple Thunder Procession', '雷', '#f2c94c', ['cymbals', 'drum'], 'Cymbals and drum fight as one, 15% harder; every second throw calls lightning that leaps to six more foes.', B('chain', 2, 1.2, {n: 6})),
  U('ashseal', 'Ash Seal Sanctum', '灰', '#c9a37a', ['censer', 'sealstamp'], 'Censer and seal fight as one, 15% harder; every seal leaves a wide burning ash field.', B('zone', 1, 0.6, {r: 140, life: 4, every: 0.5, burn: 0.5, look: 'scorch'})),
  U('hookwhirl', 'Hook-and-Blade Whirl', '旋', '#c9d3e0', ['hooks', 'knives'], 'Hooks and daggers fight as one, 15% harder; every fourth sweep flings a ring of blades.', B('ring', 4, 1.0, {n: 12, look: 'knife'})),
  U('frozenbolt', 'Frozen Lightning', '霆', '#bfe6ff', ['needles', 'palm'], 'Needles and palm fight as one, 15% harder; every fourth flick calls lightning that chills what it strikes.', B('chain', 4, 1.1, {n: 5, slow: 1.2})),
];
// The starting-weapon unions (the owner, 22 December 2026: one or two per hero): the signature and the 3-star weapon
// each join one universal weapon. The other rows are kept here for a later patch and not written.
const H = [
  [0, 'sword', 'crane', 'Crane-Wing Swordfall', 'ring', '#b8fff0'],
  [0, 'spirit', 'kite', 'Spirit Kites Ascending', 'blast', '#b8fff0'], [0, 'spirit', 'hooks', 'Hooked Spirit Wheel', 'ring', '#b8fff0'],
  [0, 'needle', 'needles', 'Thousand Plum Stitches', 'chainslow', '#b8fff0'], [0, 'needle', 'ropedart', 'Threaded Rope Snare', 'pull', '#b8fff0'], [0, 'needle', 'cymbals', 'Bronze Needle Chime', 'blast', '#b8fff0'],
  [1, 'fan', 'kite', 'Kite and Fan Dance', 'ring', '#ffac92'],
  [1, 'ribbon', 'whip', 'Silk and Chain Coil', 'pull', '#ffac92'], [1, 'ribbon', 'censer', 'Incense Ribbon Veil', 'zone', '#ffac92'],
  [1, 'parasol', 'crane', 'Crane Under Parasol', 'ring', '#ffac92'], [1, 'parasol', 'kite', 'Paper Sky Festival', 'blast', '#ffac92'], [1, 'parasol', 'talisman', 'Charmed Canopy', 'zone', '#ffac92'],
  [2, 'staff', 'drum', 'Temple Staff Drumroll', 'stun', '#ffda79'],
  [2, 'quake', 'sealstamp', 'Mountain-Moving Seal', 'stun', '#ffda79'], [2, 'quake', 'hammer', 'Earth-Splitting Meteor', 'blast', '#ffda79'],
  [2, 'lantern', 'censer', 'Lantern Incense Vigil', 'zone', '#ffda79'], [2, 'lantern', 'bell', 'Dawn Bell Lantern', 'ring', '#ffda79'], [2, 'lantern', 'palm', 'Thunder Lantern Night', 'chain', '#ffda79'],
  [3, 'daggers', 'hooks', 'Hook-Fang Twin Shadows', 'ring', '#c7a6ff'],
  [3, 'shade', 'knives', 'Shadow Knife Swarm', 'ring', '#c7a6ff'], [3, 'shade', 'ropedart', 'Shadow Rope Ambush', 'pull', '#c7a6ff'],
  [3, 'thorn', 'needles', 'Frost Thorn Thicket', 'chainslow', '#c7a6ff'], [3, 'thorn', 'crane', 'Briar Feather Rain', 'blast', '#c7a6ff'], [3, 'thorn', 'spear', 'Thorned Dragon Lance', 'blast', '#c7a6ff'],
  [4, 'guqin', 'drum', 'Qin and Drum Accord', 'blast', '#9cc4ff'],
  [4, 'chord', 'cymbals', 'Cymbal Chord Resonance', 'chain', '#9cc4ff'], [4, 'chord', 'bell', 'Bell-Chord Harmony', 'ring', '#9cc4ff'],
  [4, 'hush', 'censer', 'Hushed Incense Hall', 'zone', '#9cc4ff'], [4, 'hush', 'kite', 'Silent Kite Wind', 'pull', '#9cc4ff'], [4, 'hush', 'palm', 'Quiet Thunder Verse', 'chain', '#9cc4ff'],
  [5, 'brush', 'talisman', 'Inked Talisman Script', 'zone', '#efe2c0'],
  [5, 'loop', 'sealstamp', 'Sealed Ink Circle', 'stun', '#efe2c0'], [5, 'loop', 'gourd', 'Wine-Ink Loop', 'zone', '#efe2c0'],
  [5, 'writ', 'sealstamp', 'Seal of Final Verdict', 'stun', '#efe2c0'], [5, 'writ', 'crane', 'Crane-Quill Decree', 'ring', '#efe2c0'], [5, 'writ', 'ropedart', 'Summons by Rope', 'pull', '#efe2c0'],
  [6, 'ringdao', 'drum', 'Nine Rings War Drum', 'stun', '#c3e070'],
  [6, 'ram', 'spear', 'Charging Dragon Ram', 'blast', '#c3e070'], [6, 'ram', 'hammer', 'Iron Ram Meteor', 'blast', '#c3e070'],
  [6, 'parry', 'hooks', 'Hooked Riposte', 'ring', '#c3e070'], [6, 'parry', 'whip', 'Whip-Lash Counter', 'pull', '#c3e070'], [6, 'parry', 'bell', 'Bell Guard Stance', 'ring', '#c3e070'],
];
const BOND = {
  ring: [B('ring', 3, 0.9, {n: 8, look: 'blade'}), 'every third %s strike also looses a ring of eight blades'],
  blast: [B('blast', 3, 2.4, {r: 110, look: 'meteor'}), 'every third %s strike also brings a heavy blast down on the nearest foe'],
  chain: [B('chain', 3, 1.0, {n: 5}), 'every third %s strike also calls lightning that leaps to five more foes'],
  chainslow: [B('chain', 3, 0.9, {n: 5, slow: 1.2}), 'every third %s strike also calls chilling lightning that leaps to five more foes'],
  pull: [B('pull', 4, 2.0, {r: 150, look: 'stomp'}), 'every fourth %s strike also drags the foes around the nearest one together and crushes them'],
  zone: [B('zone', 3, 0.5, {r: 110, life: 3, every: 0.5, burn: 0.4, look: 'embers'}), 'every third %s strike also leaves burning ground'],
  stun: [B('blast', 3, 1.8, {r: 120, stun: 0.8, look: 'stomp'}), 'every third %s strike also stuns the foes around the nearest one'],
};
const artName = (id) => {
  const a = require(ARTS).arts.find((x) => x.id === id) || arts.find((x) => x.id === id);
  return a.name;
};
const glyphs = '合璧双鸣连环同心';
const seen = new Set();
const FIVE = new Set(['needle', 'parasol', 'lantern', 'thorn', 'hush', 'writ', 'parry']);
H.filter(([h, mine]) => !FIVE.has(mine) && !seen.has(mine) && seen.add(mine)).forEach(([hero, mine, partner, name, kind, color], i) => {
  const [bond, text] = BOND[kind];
  const id = 'u_' + mine + '_' + partner;
  const desc = artName(mine) + ' and ' + artName(partner) + ' fight as one, 15% harder; ' + text.replace('%s', artName(mine)) + '.';
  unions.push(U(id, name, glyphs[i % glyphs.length], color, [mine, partner], desc, JSON.parse(JSON.stringify(bond)), hero));
});
// The starting weapons themselves (which of a hero's three opens at which stars, and the ranks) are the account's:
// data/account/account.json rules.start, from tests/godot/ref/account_ref.cjs PORT_START.
const doc = {
  about: 'The wider arsenal (the owner, 22 December 2026): ten universal weapons, seven passives, five inscriptions, six universal unions and the starting-weapon unions (each hero weapon with universal partners). Used only when rules.json wide_arsenal is not 0 (Armory.wide); off, every fight is as before. A union here keeps both its weapons firing, awake, at part_mul, and every bond.every fires of its first weapon a bond strike lands (ArmsWide).',
  arts, unions, passives, weapons,
};
const text = JSON.stringify(doc, null, 1) + '\n';
if (check) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (now !== text) { console.log('arts_wide.json differs from what tools/arts/make_wide.cjs makes: run it'); process.exit(1); }
  console.log('arts_wide.json is up to date');
} else {
  fs.writeFileSync(OUT, text);
}
console.log('arts', arts.length, 'unions', unions.length);
