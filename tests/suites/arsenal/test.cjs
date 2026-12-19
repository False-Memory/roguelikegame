// Self-test for arts.js: node test.cjs
const {load,run}=require('./harness.cjs')
const ctx=load()
const R=code=>run(ctx,code)
let failures=0
const check=(ok,msg)=>{if(!ok){failures++;console.log('  FAIL',msg)}}

const res=R(`(()=>{
 const out={weapons:[],fusions:[],errors:[]}
 const sigOf=h=>Object.values(arts).find(a=>a.signature&&a.hero===h).id
 // Isolate one weapon: drop the signature, grant the weapon to level L (and the catalyst when awake).
 function weaponRun(id,L,awake,extra={}){
  const a=arts[id],hero=a.hero??0
  startRun(hero,extra)
  const sig=sigOf(hero)
  delete p.weapons[sig];delete artRun.ws[sig]
  for(let i=0;i<L;i++)if(!artGrant(id))throw new Error('grant '+id+' failed at '+i)
  if(awake&&!artGrant(a.awaken.needs))throw new Error('catalyst grant failed '+id)
  ring(30)
  simulate(20)
  draws()
  return {dps:(run.dmg[id]||0)/20,awake:!!p.awake[id],level:p.weapons[id]}
 }
 for(const id of Object.keys(arts).filter(k=>arts[k].kind==='weapon')){
  try{
   const l1=weaponRun(id,1,false),l5=weaponRun(id,5,false),aw=weaponRun(id,5,true)
   out.weapons.push({id,l1:l1.dps,l5:l5.dps,aw:aw.dps,awake:aw.awake,notAwakeBefore:!l5.awake,level:aw.level})
  }catch(err){out.errors.push(id+': '+err.stack)}
 }
 for(const f of fusions){
  try{
   const hero=f.hero??0
   startRun(hero,{weaponSlots:4})
   const sig=sigOf(hero)
   if(!f.needs.includes(sig)){delete p.weapons[sig];delete artRun.ws[sig]}
   for(const w of f.needs){while(artGrant(w));artGrant(arts[w].awaken.needs)}
   const awake=f.needs.every(w=>p.awake[w])
   const hand=artChoices(3),card=hand.find(c=>c.kind==='fusion'&&c.id===f.id)
   const first=hand[0]&&hand[0].id===f.id
   if(card)card.apply()
   const left=f.needs.filter(w=>p.weapons[w])
   ring(30);simulate(20);draws()
   const slotsAfter=Object.keys(p.weapons).length+Object.keys(p.fused).length
   out.fusions.push({id:f.id,awake,offered:!!card,first,fused:!!p.fused[f.id],left,dps:(run.dmg[f.id]||0)/20,
    seen:!!T.seen['fus:'+f.id],slotsAfter,reoffer:artChoices(3).some(c=>f.needs.includes(c.id))})
  }catch(err){out.errors.push(f.id+': '+err.stack)}
 }
 out.violations=T.violations.slice(0,10)
 return JSON.stringify(out)
})()`)
const r=JSON.parse(res)
for(const e of r.errors){failures++;console.log('ERROR',e)}
console.log('\nWeapon DPS vs 30 walking dummies (damage 13):')
console.log('id         L1      L5      awake   L5/L1  aw/L1')
const sigL1={0:0,1:0,2:0,3:0}
for(const w of r.weapons){
 console.log(w.id.padEnd(10),w.l1.toFixed(1).padStart(6),w.l5.toFixed(1).padStart(7),w.aw.toFixed(1).padStart(7),(w.l5/w.l1).toFixed(2).padStart(6),(w.aw/w.l1).toFixed(2).padStart(6))
 check(w.l1>0,w.id+' level 1 deals damage')
 check(w.l5>0,w.id+' level 5 deals damage')
 check(w.awake,w.id+' awakens with its catalyst')
 check(w.notAwakeBefore,w.id+' is not awake before its catalyst')
 check(w.aw>w.l5,w.id+' awakened deals more than level 5')
}
console.log('\nFusions:')
const byId=Object.fromEntries(r.weapons.map(w=>[w.id,w]))
for(const f of r.fusions){
 const parts=R(`fusions.find(f=>f.id==='${f.id}').needs`)
 const sum=parts.reduce((s,id)=>s+byId[id].aw,0)
 console.log(f.id.padEnd(12),'dps',f.dps.toFixed(1).padStart(7),' parts awake',sum.toFixed(1).padStart(7),' ratio',(f.dps/sum).toFixed(2),JSON.stringify({offered:f.offered,first:f.first,left:f.left,slots:f.slotsAfter}))
 check(f.awake,f.id+' parts awaken')
 check(f.offered,f.id+' is offered')
 check(f.first,f.id+' card comes first')
 check(f.fused,f.id+' is forged')
 check(f.left.length===0,f.id+' consumes its parts')
 check(f.dps>0,f.id+' deals damage')
 check(f.seen,f.id+' marked seen')
 check(!f.reoffer,f.id+' parts are not offered again')
}
for(const v of r.violations){failures++;console.log('VIOLATION',v)}
module.exports={ctx,R,check,get failures(){return failures},add(n){failures+=n}}
if(require.main===module){
 try{require('./test2.cjs')}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
 console.log(failures?'\nFAILED: '+failures:'\nALL PASSED')
}
