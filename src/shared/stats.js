// Stat changes of the hero, and statuses of foes: one way to make each.

// ---- Stat changes: one way for every source ----
// A hero's numbers (damage, haste, area, armor, Wind Step recharge...) start from buildHero (meta.js: level, stars,
// gear and the Meridian Chart). Everything that changes them afterwards (talents, passives, spirit boons, Renown
// perks, Vows, Ascent gifts) describes the change as data, a list of modifiers, and hands it to statApply, which
// applies it and keeps a record of it in p.mods (stat, op, value, source), so that every number can be traced back
// to what changed it.
// A modifier is [stat, op, value]:
//   '+'    p[stat] += value              '*'    p[stat] *= value          '/'    p[stat] /= value
//   '='    p[stat]  = value              'min'  p[stat] = min(p[stat], value): a cap
//   'max'  p[stat] = max(p[stat], value): a floor (Wind Step never recharges in under 0.4s)
//   'copy' p[stat]  = p[value]           (['hp','copy','max'] is a full heal)
//   'flag' p.flags.add(value)            (a rule switch, read with p.flags.has; stat is ignored, write it as 'flags')
// The order of a list is the order of the maths, so a list gives exactly the numbers the old hand-written code gave.
// Changes that are not numbers (a heal through heal(), a timer reset) stay in code beside the list.
function statOp(p,stat,op,value){
 switch(op){
  case '+':p[stat]=(p[stat]||0)+value;break
  case '*':p[stat]*=value;break
  case '/':p[stat]/=value;break
  case '=':p[stat]=value;break
  case 'min':p[stat]=Math.min(p[stat],value);break
  case 'max':p[stat]=Math.max(p[stat],value);break
  case 'copy':p[stat]=p[value];break
  case 'flag':p.flags.add(value);break
  default:throw new Error('statApply: unknown op '+op)
 }
}
// Apply a list of modifiers to hero p and record them under source (e.g. 'talent:Wind Blade', 'passive:fang').
function statApply(p,mods,source){
 if(!mods)return p
 for(const [stat,op,value] of mods){
  statOp(p,stat,op,value)
  if(p.mods)p.mods.push({stat,op,value,source})
 }
 return p
}
// Everything recorded as changing one stat: statTrace(p,'haste') -> [{op,value,source}, ...]
function statTrace(p,stat){
 return (p.mods||[]).filter(m=>m.stat===stat).map(({op,value,source})=>({op,value,source}))
}

// ---- Foe statuses ----
// Every status a foe can carry, in one list: what it does and where it lives. The core part for the Godot build is
// one status list per foe; here stun and slow are seconds left on the foe itself, and the arts' statuses are in e.fx.
// Apply stun and slow with foeAfflict (a status never gets shorter: the longer one wins), ask with foeHas.
const foeStatusKinds={
 stun:'e.stun seconds: cannot move or hurt by touch; masters are immune (foeStatusTick)',
 slow:'e.slow seconds: moves at 65%; masters shake it off twice as fast (foeStatusTick)',
 burn:'e.fx.burnT seconds at e.fx.burn damage a second, may spread (artIgnite, arts.js)',
 venom:'e.fx.psnT seconds, e.fx.psn stacks: damage over time and more damage taken (artInscribe, artVuln)',
 daggers:'e.fx.vipT seconds at e.fx.vip damage a second (Viper daggers)',
 chill:'e.fx.chillT seconds: shown as frost, comes with a slow (Frost inscription)',
 ice:'e.fx.iceT seconds: frozen, comes with a stun, takes more damage (Frost inscription level 3); e.fx.thaw blocks refreezing',
 exposed:'e.fx.openT until a time: every direct hit is critical (thorns)',
 lit:'e.fx.lit sparks, e.fx.litT last spark time (Thunder lantern chains)',
 pinned:'e.fx.pinT until a time, e.fx.pinNo blocks re-pinning (pinning thorn)'
}
function foeAfflict(e,kind,secs){e[kind]=Math.max(e[kind]||0,secs)}
function foeHas(e,kind){return e[kind]>0}
// Count stun and slow down. Masters lose any stun at once and their slow at double speed.
function foeStatusTick(e,dt){
 if(e.boss){e.stun=0;e.slow-=dt}
 e.slow-=dt;e.stun-=dt
}
