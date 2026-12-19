// Writes future.json once, from now.json: the rich current save changed as a NEWER version of the game might write it.
// Each change is listed here so the fixture can be read and checked by hand. usage: node future.cjs
const fs=require('fs'),path=require('path')
const now=JSON.parse(fs.readFileSync(path.join(__dirname,'now.json'),'utf8'))
const f=Object.assign({v:99},now)                                     // a version number far above this code's
f.guild={name:'Cloud Hall',since:1797000000000,rank:3,tags:['east']}  // an unknown top-level key holding an object
f.heroes=now.heroes.map(h=>({...h}))
Object.assign(f.heroes[0],{stars:6,level:60,xp:120})                  // a sixth star and the level cap that goes with it
f.heroes.push({level:12,xp:40,stars:2,shards:10,recruited:true})       // an 8th hero record
const ring={id:now.nextId,slot:'ring',rarity:3,tier:5,plus:2,spent:40,affixes:[['crit',1.1],['luck',.9]],name:'Jade Ring',fresh:true}
f.bag=now.bag.concat([ring]);f.nextId=now.nextId+1                    // a bag item in an unknown slot
f.equip=Object.assign({},now.equip,{ring:ring.id})                    // ... and worn in that slot
f.peril=now.peril.concat([2])                                         // a 7th stage
f.vows={...now.vows,on:{...now.vows.on,ember:2},best:now.vows.best.concat([4])}  // an unknown vow switched on; a 7th stage record
f.ascent={...now.ascent,best:now.ascent.best.concat([3]),hero:now.ascent.hero.concat([6])}  // records for the 7th stage, 8th hero
fs.writeFileSync(path.join(__dirname,'future.json'),JSON.stringify(f))
console.log('future.json',JSON.stringify(f).length,'bytes')
