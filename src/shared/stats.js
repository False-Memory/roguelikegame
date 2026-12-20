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
