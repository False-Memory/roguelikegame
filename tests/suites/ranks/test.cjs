// ranks test: thresholds, perks, one-time gifts (exactly once over reloads), Echoes, run perks, results, screenshots.
// node test.cjs [shots]
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const P=T.pageUrl()
const OUT=T.out('ranks')+'/'
const KEY='mistbound.survival.v1'
let fails=0,passes=0
const ok=(c,m)=>{if(c)passes++;else{fails++;console.log('FAIL',m)}}
;(async()=>{
 const b=await launch()
 const ctx=await b.newContext({viewport:{width:1280,height:760}})
 const pg=await ctx.newPage()
 const errs=[];pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())})
 const save=async obj=>{await pg.evaluate(([k,o])=>localStorage.setItem(k,JSON.stringify(o)),[KEY,obj]);await pg.reload();await pg.waitForTimeout(500)}
 await pg.goto(P);await pg.waitForTimeout(600)
 // thresholds
 const th=await pg.evaluate(()=>{const bad=[];for(let k=0;k<realms.length;k++){account.fame=realms[k][0];if(rankIndex()!==k)bad.push(k);if(k){account.fame=realms[k][0]-1;if(rankIndex()!==k-1)bad.push(-k)}}account.fame=0;return {n:realms.length,bad,top:realms[29][0],r7:realms[6].join('|')}})
 ok(th.n===30&&!th.bad.length&&th.top===1e6&&th.r7==='7000|Sect Elder|Jade Gate Frontier · +10% Jade from every run','thresholds '+JSON.stringify(th))
 const pk=await pg.evaluate(()=>{const o={};for(const f of [0,9999,10000,13500,22000,27500,64000,78000,140000,250000,370000,675000,1e6]){account.fame=f;o[f]=[rankPerk('ascent'),rankPerk('vows'),rankVowSets(),rankVowPoints(),rankPerk('restHeal'),rankPerk('gifts'),rankPerk('startGift'),rankPerk('fallKeep'),rankPerk('ascLife')].join(',')}account.fame=0;return o})
 ok(pk[0]==='false,false,0,0,0.25,3,false,0.5,false','perks at 0 '+pk[0])
 ok(pk[10000]==='true,false,0,0,0.25,3,false,0.5,false','perks at 10000 '+pk[10000])
 ok(pk[13500].startsWith('true,true,1,8'),'perks 13500 '+pk[13500])
 ok(pk[27500]==='true,true,2,12,0.4,3,false,0.5,false','perks 27500 '+pk[27500])
 ok(pk[78000]==='true,true,4,20,0.4,4,false,0.5,false','perks 78000 '+pk[78000])
 ok(pk[1e6]==='true,true,4,30,0.4,4,true,0.6,true','perks 1e6 '+pk[1e6])
 // old save at 7,000: nothing paid, no error
 await save({jade:100,stones:10,fame:7000,wins:1,heroes:[{level:5,stars:1}],bag:[],equip:{},pages:{},nextId:3,peril:[1,1,1,1,1,0]})
 const s7=await pg.evaluate(()=>({paid:account.renown.paid,echo:account.renown.echo,jade:account.jade,stones:account.stones,dlg:document.getElementById('hallDialog').open,chip:document.querySelector('.rank-chip')?.textContent}))
 ok(s7.paid===6&&s7.echo===0&&s7.jade===100&&s7.stones===10&&!s7.dlg,'7000 save '+JSON.stringify(s7))
 // save at 60,000: ranks 8-15 paid once
 const base={jade:100,stones:10,fame:60000,wins:5,heroes:[{level:5,stars:1,shards:0},{shards:0},{shards:0},{shards:0,recruited:true},{shards:0}],bag:[],equip:{},pages:{},nextId:3,peril:[2,1,1,1,0,0]}
 await save(base)
 const g=()=>pg.evaluate(()=>({paid:account.renown.paid,jade:account.jade,stones:account.stones,bag:account.bag.length,rar:account.bag.map(i=>i.rarity).join(),sh:account.heroes.map(h=>h.shards).join(),dlg:document.getElementById('hallDialog').open,n:document.querySelectorAll('#hallDialog .rank-notes li').length}))
 const a=await g()
 // The gifted item is at least Epic (3). Its rarity is rolled (meta.js rollRarity), so 2 or 3 times in 100 it comes out
 // Legendary (4), and this check then failed.
 ok(a.paid===14&&a.jade===2600&&a.stones===310&&a.bag===1&&(a.rar==='3'||a.rar==='4')&&a.sh==='10,10,10,10,0,0,0'&&a.dlg&&a.n===8,'60000 first load '+JSON.stringify(a))
 await pg.screenshot({path:OUT+'dlg.png'})
 await pg.reload();await pg.waitForTimeout(500)
 const a2=await g();await pg.reload();await pg.waitForTimeout(500)
 const a3=await g()
 ok(a2.jade===2600&&a3.jade===2600&&a3.stones===310&&a3.bag===1&&a3.sh===a.sh&&!a3.dlg,'60000 reload x2 '+JSON.stringify(a3))
 // Echoes at 1,250,000
 await save({...base,fame:1250000,renown:{paid:29,echo:0}})
 const e=await pg.evaluate(()=>({echo:account.renown.echo,jade:account.jade,stones:account.stones,e:rankEchoes(),t:rankTitle()}))
 ok(e.echo===2&&e.e===2&&e.jade===3100&&e.stones===310&&e.t==='Rank 30 · Mistbound Immortal · Echo 2','echoes '+JSON.stringify(e))
 // tampered save: paid higher than fame allows is clamped
 await save({...base,fame:100,renown:{paid:29,echo:7}})
 const tz=await pg.evaluate(()=>account.renown)
 ok(tz.paid===6&&tz.echo===0,'clamp '+JSON.stringify(tz))
 // run perks at 1,000,000 vs a build without ranks
 await save({...base,fame:1000000,renown:{paid:29,echo:0}})
 await pg.evaluate(()=>hallCloseDialog?.())
 const rp=await pg.evaluate(()=>{chosen=0;stage=0;peril=0;const q=buildHero(0);start();
  const o={rr:p.rerolls-q.rerolls,bn:p.banishes-q.banishes,sl:p.startLevel-q.startLevel,mx:p.max-q.max,dm:+(p.dmgMul/q.dmgMul).toFixed(4),dc:+(p.dashCd/q.dashCd).toFixed(4),
   ward:p.ward,jade:+runTune.jade.toFixed(4),fame:+runTune.fame.toFixed(4),xp:+runTune.heroXp.toFixed(4),loot:+runTune.loot.toFixed(4)}
  account.fame=33990;account.renown.paid=11;const j=account.jade;kills=20;end(false)
  const r=window.__lastRes||null;return {o,j0:j,j1:account.jade,paid:account.renown.paid}})
 ok(rp.o.rr===1&&rp.o.bn===1&&rp.o.sl===1&&rp.o.mx===15&&rp.o.dm===1.03&&rp.o.dc===0.92&&rp.o.ward===true,'run perks p '+JSON.stringify(rp.o))
 ok(rp.o.jade===+(1.05*1.1).toFixed(4)&&rp.o.fame===+(1.05*1.1).toFixed(4)&&rp.o.xp===+(1.1*1.1).toFixed(4)&&rp.o.loot===1.08,'run perks tune '+JSON.stringify(rp.o))
 await pg.waitForTimeout(600)
 const res=await pg.evaluate(()=>({txt:[...document.querySelectorAll('.rank-notes li')].map(l=>l.textContent).join(' | ').slice(0,300)}))
 ok(rp.paid>=12&&/Lantern Bearer/.test(res.txt)&&/2,500 Jade/.test(res.txt),'results rank-up '+JSON.stringify(rp)+' '+res.txt)
 await pg.screenshot({path:OUT+'results.png'})
 if(process.argv[2]==='shots'){
  await save({...base,fame:60000,renown:{paid:14,echo:0}})
  const shot=async(name)=>{await pg.screenshot({path:OUT+name})}
  await shot('lobby-d.png')
  await pg.evaluate(()=>hallOpen('records'));await pg.waitForTimeout(200);await shot('records-d.png')
  await pg.evaluate(()=>hallOpen('ranks'));await pg.waitForTimeout(200);await shot('ranks-d.png')
  await pg.setViewportSize({width:390,height:844});await pg.reload();await pg.waitForTimeout(600)
  await shot('lobby-p.png')
  await pg.evaluate(()=>hallOpen('records'));await pg.waitForTimeout(200);await shot('records-p.png')
  await pg.evaluate(()=>hallOpen('ranks'));await pg.waitForTimeout(200);await shot('ranks-p.png')
 }
 console.log('errors',errs.slice(0,5))
 ok(!errs.length,'no page errors')
 console.log(passes+' passed, '+fails+' failed')
 await b.close()
})()
