const path=require('path');const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
;(async()=>{const b=await launch()
const pg=await b.newPage({viewport:{width:1280,height:760}});const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
await pg.goto(T.pageUrl())
await pg.waitForFunction(()=>typeof terRefresh==='function');await pg.waitForTimeout(400)
const r=await pg.evaluate(()=>{r3SetGfx({mode:'2d'});const out={}
 const calm=()=>{run.spawnIn=1e9;run.bossAt=Infinity;run.nextElite=1e9;run.nextStorm=1e9;p.goal=1e9;run.slots=[];p.hp=p.max}
 let evs={};gameOn('terrain',w=>evs[w]=(evs[w]||0)+1)
 // walk-touch: walk the hero over every breakable of a long field, count breaks and drops
 stage=1;chosen=0;ter.testSeed=5;start();calm();foes=[];tick(1/60)
 let broke=0,dropsMade=0;const d0=drops.length
 for(let k=0;k<40;k++){const bb=ter.breaks.find(b=>!b.deadT);if(!bb)break;p.x=bb.x;p.y=bb.y+bb.r+10;calm();tick(1/60);if(bb.deadT)broke++}
 out.touch={broke,drops:drops.length-d0,evs:{...evs}}
 // steel buff: break a weapon rack, check heroDmg, then after 10 s
 const rack=ter.breaks.find(b=>!b.deadT&&b.def.effect==='steel')||(()=>{const o=ter.breaks.find(b=>!b.deadT);return o})()
 if(rack){rack.def=terTypes[1].breaks[2];terBreak(rack);out.steel=[runTune.heroDmg];for(let t=0;t<660;t++){calm();tick(1/60)};out.steel.push(runTune.heroDmg)}
 // hit event: a foe next to a jar is hit -> the jar takes damage
 const jar=ter.breaks.find(b=>!b.deadT);if(jar){p.x=jar.x+300;p.y=jar.y;ter.ci=NaN;tick(1/60);const e=spawn('bandit',{x:jar.x+30,y:jar.y});e.hp=e.max=1e6;const hp0=jar.hp;time+=1;hit(e,5,{src:'test',crit:false});out.hitEvent={before:hp0,after:jar.hp,dead:!!jar.deadT}}
 // shot: a projectile crossing a crate
 const cr=ter.breaks.find(b=>!b.deadT);if(cr){const s={x:cr.x-40,y:cr.y,a:0,v:600,life:1,r:10,dmg:4,src:'test'};artShoot(s);const hp0=cr.hp;for(let t=0;t<20;t++){calm();artStepShot(s,1/60)};out.shot={before:hp0,after:cr.hp}}
 // fire pool damages foes over time
 const ls=ter.breaks.find(b=>!b.deadT);if(ls){ls.def=terTypes[0].breaks[2];const e=spawn('bandit',{x:ls.x+20,y:ls.y});e.hp=e.max=1e6;terBreak(ls);for(let t=0;t<120;t++){calm();tick(1/60)};out.pool={dmg:1e6-e.hp}}
 out.evs=evs;return out})
console.log(JSON.stringify(r),'errors',errs.slice(0,4));await b.close()})()
