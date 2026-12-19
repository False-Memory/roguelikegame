// webtest.cjs - part 4: does a Godot web build served from the SAME address as today's game read and write the
// game's localStorage save? One server on 127.0.0.1:<port> serves today's game (read-only, from the game folder) at "/"
// and the Godot export at "/godot/" (build A) or "/godot-b/" (build B). Headless Edge with a persistent profile in
// trials/godot/out/saves/edge-profile (deleted at the start), so storage lasts across page loads like a player's browser.
// The two Godot builds must first be exported to trials/godot/out/saves/web/A and .../B (see trials/godot/README.md).
// The browser is the one tests/lib/browser.cjs picks (TEST_BROWSER); the game folder is the one tests/lib/paths.cjs finds.
// For each fixture: put it in localStorage, open the Godot build, read its console lines, compare what Godot
// restored with today's JS metaRestore output (refjs/), then open today's game and check it accepts what Godot wrote.
// node webtest.cjs [port]
const http=require('http'),fs=require('fs'),path=require('path')
const LIB=path.join(__dirname,'..','..','..','tests','lib')
const {chromium,pick}=require(path.join(LIB,'browser.cjs'))
const GAME=require(path.join(LIB,'paths.cjs')).GAME
const HERE=path.join(__dirname,'..','out','saves'),FIX=path.join(__dirname,'fixtures')
const KEY='mistbound.survival.v1'
const PORT=+(process.argv[2]||18765)
const MIME={'.html':'text/html','.js':'text/javascript','.wasm':'application/wasm','.pck':'application/octet-stream','.png':'image/png','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.ico':'image/x-icon'}
const server=http.createServer((req,res)=>{
 let rel=decodeURIComponent(req.url.split('?')[0])
 let root=GAME
 if(rel==='/seed'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<!doctype html><title>seed</title>');return}
 if(rel.startsWith('/godot-b/')){root=path.join(HERE,'web','B');rel=rel.slice(8)}
 else if(rel.startsWith('/godot/')){root=path.join(HERE,'web','A');rel=rel.slice(6)}
 rel=rel.replace(/^\/+/,'')||'index.html'
 const file=path.resolve(root,rel)
 if(!file.startsWith(path.resolve(root))){res.writeHead(403);res.end();return}
 fs.readFile(file,(err,buf)=>{
  if(err){res.writeHead(404);res.end('not found');return}
  res.writeHead(200,{'Content-Type':MIME[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'})
  res.end(buf)
 })
})
const diff=(a,b,p='',out=[])=>{
 if(a===b)return out
 const t=x=>Array.isArray(x)?'array':x===null?'null':typeof x
 if(t(a)!==t(b)||t(a)!=='object'&&t(a)!=='array'){out.push((p||'.')+': '+JSON.stringify(a)+' -> '+JSON.stringify(b));return out}
 if(t(a)==='array'){for(let i=0;i<Math.max(a.length,b.length);i++)diff(a[i],b[i],p+'['+i+']',out);return out}
 for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],p+'.'+k,out)
 return out
}
let fails=0
const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++}
async function godot(page,dir,lines){
 lines.length=0
 const t0=Date.now()
 await page.goto('http://127.0.0.1:'+PORT+'/'+dir+'/index.html')
 for(let i=0;i<600&&!lines.some(l=>l.includes('SAVE WEB DONE'));i++)await page.waitForTimeout(100)
 await page.waitForTimeout(1500)   // let the user:// write reach IndexedDB
 const get=p=>{const l=lines.find(x=>x.startsWith(p));return l===undefined?null:l.slice(p.length)}
 return {ms:Date.now()-t0,get,done:lines.some(l=>l.includes('SAVE WEB DONE'))}
}
async function game(page){
 await page.goto('http://127.0.0.1:'+PORT+'/index.html')
 await page.waitForFunction(()=>typeof account==='object'&&account&&typeof metaHold==='string',null,{timeout:60000})
 await page.waitForTimeout(2500)
 return await page.evaluate(k=>({hold:metaHold,acc:JSON.stringify(account),stored:localStorage.getItem(k),keys:Object.keys(localStorage)}),KEY)
}
server.listen(PORT,'127.0.0.1',async()=>{
 const prof=path.join(HERE,'edge-profile')
 fs.rmSync(prof,{recursive:true,force:true})
 const ctx=await chromium.launchPersistentContext(prof,{...pick(),headless:true,viewport:{width:1280,height:720}})
 const page=ctx.pages()[0]||await ctx.newPage()
 const lines=[],perr=[]
 page.on('console',m=>lines.push(m.text()))
 page.on('pageerror',e=>perr.push(e.message))
 const names=process.env.WT_NAMES?process.env.WT_NAMES.split(','):['old-v1','old-v2','old-v3pre','old-v3final','old-v4pre','old-v5pre','now','empty','future']
 let first=true
 for(const n of names){
  console.log('== '+n)
  const text=fs.readFileSync(path.join(FIX,n+'.json'),'utf8')
  await page.goto('http://127.0.0.1:'+PORT+'/seed')
  await page.evaluate(([k,t])=>{localStorage.clear();localStorage.setItem(k,t)},[KEY,text])
  const r=await godot(page,'godot',lines)
  ok(r.done,n+': Godot web build ran to the end in '+r.ms+' ms')
  if(first){console.log('   '+lines.filter(l=>l.startsWith('SAVE WEB START')||l.startsWith('USERFS')).join('\n   '));first=false}
  console.log('   '+r.get('GODOT_HOLD ')+' | '+r.get('GODOT_SUMMARY ')+' | save: '+r.get('GODOT_SAVE '))
  ok(+r.get('LS_RAW_LEN ')===text.length,n+': Godot read the localStorage key through JavaScriptBridge ('+r.get('LS_RAW_LEN ')+' chars, file '+text.length+')')
  const stored=await page.evaluate(k=>({acc:localStorage.getItem(k),v0:localStorage.getItem(k+'.v0'),keys:Object.keys(localStorage)}),KEY)
  if(n==='future'){
   ok(r.get('GODOT_HOLD ').startsWith('newer'),'future: Godot holds newer')
   ok(stored.acc===text,'future: localStorage text byte-identical after the Godot build ran')
   ok(stored.keys.length===1,'future: no other key written '+JSON.stringify(stored.keys))
   const g=await game(page)
   ok(g.hold==='newer'&&g.stored===text,"future: today's game also holds newer, text unchanged ("+g.hold+')')
   continue
  }
  const ref=fs.readFileSync(path.join(__dirname,'refjs',n+'.json'),'utf8')
  // old-v1/v2 carry the old `ranks`: meta.js writes them back at load (stamping sav), so sav is left out there
  const dr=diff(JSON.parse(ref),JSON.parse(r.get('GODOT_RESTORED ')||'{}')).filter(x=>!(n==='old-v1'||n==='old-v2')||!x.startsWith('.sav.'))
  ok(r.get('GODOT_RESTORED ')===ref||(n==='old-v1'||n==='old-v2')&&!dr.length,n+": what Godot restored in the browser = today's JS metaRestore output ("+(r.get('GODOT_RESTORED ')===ref?'byte-identical':dr.length+' diffs besides the sav stamp')+')')
  const wrote=r.get('GODOT_WROTE ')
  ok(wrote!==null&&stored.acc===wrote,n+': Godot wrote the account back to the same key ('+(wrote||'').length+' chars)')
  ok(stored.v0===text,n+': the version-0 text kept under .v0 exactly, as meta.js metaKeepOld does')
  const w=JSON.parse(wrote),d0=diff(JSON.parse(ref),w).filter(x=>!x.startsWith('.sav.'))
  ok(!d0.length,n+': written = restored except the save stamp (sav.id/n/at) '+d0.slice(0,3).join('; '))
  // today's game opens the same address and reads what Godot wrote
  const g=await game(page)
  const d=diff(w,JSON.parse(g.acc))
  ok(g.hold==='',n+": today's game loads it with no hold ("+g.hold+')')
  if(!d.length){
   ok(true,n+": today's game account = what Godot wrote (0 diffs)")
   ok(g.stored===wrote,n+": today's game left the stored text byte-identical at load")
  }else console.log('info '+n+": today's game changed the account itself after loading ("+d.length+' diffs: '+d.slice(0,3).join('; ')+') - checked against the control below')
  if(d.length){
   // control: the same fixture opened by today's game directly (no Godot): does the game make the same changes?
   await page.goto('http://127.0.0.1:'+PORT+'/seed')
   await page.evaluate(([k,t])=>{localStorage.clear();localStorage.setItem(k,t)},[KEY,text])
   const c=await game(page)
   const dc=diff(JSON.parse(c.acc),JSON.parse(g.acc)).filter(x=>!x.startsWith('.sav.'))
   ok(!dc.length,n+": control - today's game alone on the original fixture ends with the same account as after Godot (sav stamp aside) "+dc.slice(0,3).join('; '))
  }
 }
 // user:// across an update: build B at the same address and profile reads what build A left
 const r=await godot(page,'godot-b',lines)
 console.log('== update A -> B (same address, same browser profile)\n   '+lines.filter(l=>l.startsWith('SAVE WEB START')||l.startsWith('USERFS')).join('\n   '))
 ok(lines.some(l=>l.startsWith('USERFS_FOUND written by build A')),'user:// file written by build A is read by build B after the update')
 const idb=await page.evaluate(async()=>(await indexedDB.databases()).map(d=>d.name))
 console.log('   IndexedDB databases at this address: '+JSON.stringify(idb))
 if(perr.length)console.log('page errors: '+perr.slice(0,5).join(' | '))
 await ctx.close();server.close()
 console.log(fails?'WEB CHECKS FAILED ('+fails+')':'ALL WEB CHECKS PASSED')
 process.exit(fails?1:0)
})
