'use strict'
// The JavaScript game's terrain (src/fight/terrain.js, the simulation part above the Classic 2D drawing) run in node,
// for the Godot port's terrain tests and data.
//   node tests/godot/ref/terrain_ref.cjs --gd [root]     prints godot/tests/fight/support_terrain_ref.gd (hash values
//                                                        and windows of solids and breakables, every number as its
//                                                        64 bits in hex)
//   node tests/godot/ref/terrain_ref.cjs --check [root]  compares the type tables in godot/data/fight/terrain.json
//                                                        with terTypes; exit 1 when they drift apart
const vm=require('vm'),fs=require('fs'),path=require('path')
const mode=process.argv[2]||'--gd'
const root=path.resolve(process.argv[3]||path.join(__dirname,'../../..'))

function load(){
 const src=fs.readFileSync(path.join(root,'src/fight/terrain.js'),'utf8')
 const cut=src.indexOf('// ---------- Classic 2D drawing')
 if(cut<0)throw new Error('terrain.js: drawing marker not found')
 const ctx={console,Math,Object,Array,Set,Map,NaN,Infinity}
 ctx.window=ctx;vm.createContext(ctx)
 vm.runInContext('var time=0,p=null,foes=[],hazards=[],drops=[],runSolids=null;function gameEmit(){};function gameOn(){}',ctx)
 vm.runInContext(src.slice(0,cut),ctx)
 return ctx
}
function hex(x){const b=Buffer.alloc(8);b.writeDoubleBE(x);return b.toString('hex')}

const ctx=load()
const types=vm.runInContext('terTypes',ctx)
const bshare=vm.runInContext('terBShare',ctx)

if(mode==='--check'){
 const j=JSON.parse(fs.readFileSync(path.join(root,'godot/data/fight/terrain.json'),'utf8'))
 const bad=[]
 if(j.break_share!==bshare)bad.push('break_share')
 if(j.stages.length!==types.length)bad.push('stage count')
 types.forEach((T,i)=>{
  const g=j.stages[i]||{}
  if(g.share!==T.share)bad.push(`stage ${i} share`)
  T.solids.forEach((d,k)=>{
   const s=(g.solids||[])[k]||{}
   const want=d.shape?[d.type,d.name,1,d.w,d.d,d.h,d.weight]:[d.type,d.name,0,d.r,0,d.h,d.weight]
   const got=[s.type,s.name,s.shape,s.a,s.b,s.h,s.weight]
   if(JSON.stringify(want)!==JSON.stringify(got))bad.push(`stage ${i} solid ${k}: ${JSON.stringify(got)} != ${JSON.stringify(want)}`)
  })
  T.breaks.forEach((d,k)=>{
   const b=(g.breaks||[])[k]||{}
   const want=[d.type,d.name,d.size,d.effect],got=[b.type,b.name,b.size,b.effect||'']
   if(JSON.stringify(want)!==JSON.stringify(got))bad.push(`stage ${i} breakable ${k}: ${JSON.stringify(got)} != ${JSON.stringify(want)}`)
   const sz=j.sizes[d.size]
   if(sz.r!==d.r||sz.h!==d.h||sz.hp!==d.hp)bad.push(`size ${d.size}`)
  })
 })
 if(bad.length){console.log('TERRAIN DATA DRIFT\n'+bad.join('\n'));process.exit(1)}
 console.log('TERRAIN DATA MATCHES')
 process.exit(0)
}

// The hash at cells and seeds of every sign and size.
const hashIn=[]
for(const i of [0,1,-1,2,-2,5,-5,17,-33,240,-240,1000,-1000,32767,-32768])
 for(const j of [0,3,-7,99,-4096])
  for(const s of [0,1,7,13,7919,39595,999999,1039594])hashIn.push([i,j,s])
const hashes=hashIn.map(([i,j,s])=>`[${i}, ${j}, ${s}, "${hex(vm.runInContext(`terHash(${i},${j},${s})`,ctx))}"]`)

// Windows: terReset(stage) with ter.testSeed, the hero at (x, y), terRefresh at the hero's cell.
const cases=[[1,0,0,0],[12345,3,2000,-1500],[999999,5,-5000,7000],[42,2,300,100],[7,1,-130,290],[2024,4,9000,9000]]
const layouts=cases.map(([seed,stage,x,y])=>{
 vm.runInContext(`ter.testSeed=${seed};terReset(${stage});time=1;p={x:${x},y:${y}};
  terRefresh(Math.floor((p.x+terCell/2)/terCell),Math.floor((p.y+terCell/2)/terCell))`,ctx)
 const ter=vm.runInContext('ter',ctx)
 const S=ter.solids.map(o=>`"${o.id} ${o.type} ${o.shape} ${hex(o.x)} ${hex(o.y)} ${hex(o.r)} ${hex(o.hw)} ${hex(o.hh)} ${hex(o.rot)} ${hex(o.yaw)}"`)
 const B=ter.breaks.map(o=>`"${o.id} ${o.type} ${o.size} ${hex(o.x)} ${hex(o.y)} ${hex(o.r)} ${hex(o.hp)}"`)
 return `\t{"seed": ${seed}, "stage": ${stage}, "x": ${x}.0, "y": ${y}.0, "terrain_seed": ${ter.seed},\n\t\t"solids": [\n\t\t\t${S.join(',\n\t\t\t')}],\n\t\t"breaks": [\n\t\t\t${B.join(',\n\t\t\t')}]}`
})

const out=[]
out.push('extends RefCounted')
out.push('## Made by `node tests/godot/ref/terrain_ref.cjs --gd`: the JavaScript game\'s src/fight/terrain.js run in node. Do')
out.push('## not edit by hand. Numbers are their 64 bits in hex (PortTest.bits_hex).')
out.push('')
out.push('## [i, j, s, terHash(i, j, s)]')
out.push('const HASH: Array = [')
for(let k=0;k<hashes.length;k+=3)out.push('\t'+hashes.slice(k,k+3).join(', ')+',')
out.push(']')
out.push('')
out.push('## ter.testSeed = seed, terReset(stage), the hero at (x, y), terRefresh at its cell. A solid: "id type shape x y r hw')
out.push('## hh rot yaw"; a breakable: "id type size x y r hp", in the order of ter.solids and ter.breaks (nearest first).')
out.push('const LAYOUTS: Array = [')
out.push(layouts.join(',\n')+',')
out.push(']')
process.stdout.write(out.join('\n')+'\n')
