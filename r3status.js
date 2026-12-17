// r3status.js: per-foe status marks from arts.js artDrawStatus, rendered natively as instanced 3D markers.
// Burn (orange flames, wildfire blue), poison (green droplets), ice (frozen: crystal shards + frost disc),
// chill (frost ring at the feet) and Assassin's Mark (purple ticks around elites and bosses).
// Everything is pooled in init; each frame only rewrites instance matrices and colours. Prefix: r3t.
const r3tCap=260
const r3tDropPer=3
const r3tMarkCap=80
const r3tLimit={flame:r3tCap,core:r3tCap,drop:r3tCap*r3tDropPer,hi:r3tCap*r3tDropPer,shard:r3tCap*3,disc:r3tCap,ring:r3tCap,tick:r3tMarkCap*4}
let r3tG=null,r3tMeshes=null
let r3tK=null

function r3tInstanced(geo,mat,cap,colored){
 const m=new THREE.InstancedMesh(geo,mat,cap)
 m.frustumCulled=false
 m.count=0
 m.visible=false
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 if(colored){
  m.setColorAt(0,r3tK.white)
  m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 }
 return m
}
function r3tInit(scene){
 if(r3tG||!window.THREE)return
 r3tK={
  m:new THREE.Matrix4(),p:new THREE.Vector3(),s:new THREE.Vector3(),
  q:new THREE.Quaternion(),q0:new THREE.Quaternion(),axis:new THREE.Vector3(0,1,0),
  white:new THREE.Color('#ffffff'),orange:new THREE.Color('#ff8a3a'),blue:new THREE.Color('#7fe3ff'),
  chill:new THREE.Color('#9fd8ff'),iceRing:new THREE.Color('#eaf8ff'),coreOr:new THREE.Color('#ffe9a8'),coreBl:new THREE.Color('#e6fbff')
 }
 r3tG=new THREE.Group()
 r3tG.name='r3tStatus'
 scene.add(r3tG)
 // Unit geometries, all sized by the instance matrix (1 unit = 1 world unit at scale 1).
 const flameGeo=new THREE.ConeGeometry(.5,1,5,1,true).translate(0,.5,0)
 const dropGeo=new THREE.SphereGeometry(1,12,8)
 const shardGeo=new THREE.ConeGeometry(.3,1,4,1).translate(0,.5,0)
 const discGeo=new THREE.CircleGeometry(1,28).rotateX(-Math.PI/2)
 const ringGeo=new THREE.RingGeometry(.9,1,32).rotateX(-Math.PI/2)
 const tickGeo=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
 const flameMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.9,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending})
 const coreMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false,toneMapped:false,blending:THREE.AdditiveBlending})
 const dropMat=new THREE.MeshBasicMaterial({color:'#8fd14a',transparent:true,opacity:.9,depthWrite:false,toneMapped:false})
 const hiMat=new THREE.MeshBasicMaterial({color:'#e8ff9a',transparent:true,opacity:.95,depthWrite:false,toneMapped:false})
 const shardMat=r3Toon('#dff6ff',{transparent:true,opacity:.92,depthWrite:false})
 const discMat=new THREE.MeshBasicMaterial({color:'#bfe9ff',transparent:true,opacity:.3,depthWrite:false,toneMapped:false})
 const ringMat=new THREE.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.8,depthWrite:false,toneMapped:false})
 const tickMat=new THREE.MeshBasicMaterial({color:'#b98cff',transparent:true,opacity:.85,depthWrite:false,toneMapped:false})
 r3tMeshes={
  flame:r3tInstanced(flameGeo,flameMat,r3tLimit.flame,true),
  core:r3tInstanced(flameGeo,coreMat,r3tLimit.core,true),
  drop:r3tInstanced(dropGeo,dropMat,r3tLimit.drop,false),
  hi:r3tInstanced(dropGeo,hiMat,r3tLimit.hi,false),
  shard:r3tInstanced(shardGeo,shardMat,r3tLimit.shard,false),
  disc:r3tInstanced(discGeo,discMat,r3tLimit.disc,false),
  ring:r3tInstanced(ringGeo,ringMat,r3tLimit.ring,true),
  tick:r3tInstanced(tickGeo,tickMat,r3tLimit.tick,false)
 }
 for(const k in r3tMeshes){r3tMeshes[k].renderOrder=6;r3tG.add(r3tMeshes[k])}
 r3tK.q0.identity()
}
function r3tPut(m,i,x,y,z,sx,sy,sz,q){
 r3tK.p.set(x,y,z)
 r3tK.s.set(sx,sy,sz)
 r3tK.m.compose(r3tK.p,q||r3tK.q0,r3tK.s)
 m.setMatrixAt(i,r3tK.m)
}
function r3tUp(a,n){a.updateRange.offset=0;a.updateRange.count=n*a.itemSize;a.needsUpdate=true}
function r3tCommit(m,n){
 m.count=n
 m.visible=n>0
 if(n>0){
  r3tUp(m.instanceMatrix,n)
  if(m.instanceColor)r3tUp(m.instanceColor,n)
 }
}
function r3tHide(){
 if(!r3tMeshes)return
 for(const k in r3tMeshes)r3tCommit(r3tMeshes[k],0)
}
function r3tBegin(){r3tHide()}
function r3tEnd(){r3tHide()}

function r3tFrame(dt,t){
 if(!r3tMeshes)return
 const sick=(typeof artRun!=='undefined'&&artRun)?artRun.sick:null
 const M=r3tMeshes,K=r3tK
 const low=r3Gfx.quality==='low'
 const dropMax=low?2:r3tDropPer
 const markOn=!!(typeof p!=='undefined'&&p&&p.passives&&p.passives.mark)
 let nFlame=0,nDrop=0,nShard=0,nDisc=0,nRing=0,nTick=0
 if(sick)for(const e of sick){
  if(!(e.hp>0)||!artVisible(e.x,e.y,40))continue
  const fx=e.fx,R=e.r,X=e.x,Z=e.y
  // Foe height (boss ~3.8 r, others ~3.2 r at 0.85), used for everything that floats over the body.
  const H=(e.boss?3.42:2.72)*R
  // Frozen: frost disc under the foe, a white ring, and three crystal shards around the body.
  // Chilled (not frozen): a frost ring at the feet, offset as in the 2D art.
  if(fx.iceT>0){
   if(nDisc<r3tLimit.disc){r3tPut(M.disc,nDisc,X,.7,Z,1.1*R,1,1.1*R);nDisc++}
   if(nRing<r3tLimit.ring){
    r3tPut(M.ring,nRing,X,.8,Z,1.1*R,1,1.1*R)
    M.ring.setColorAt(nRing,K.iceRing);nRing++
   }
   for(let i=0;i<(nDisc>40?1:3)&&nShard<r3tLimit.shard;i++){
    const a=i*2.094+X*.01,rr=.62*R
    const h=(.36+.1*(i&1))*H
    const sh=.95*R*(.85+.15*Math.sin(t*2+i))
    r3tPut(M.shard,nShard,X+Math.cos(a)*rr,h,Z+Math.sin(a)*rr,.22*R,sh,.22*R,null)
    nShard++
   }
  }else if(fx.chillT>0&&nRing<r3tLimit.ring){
   r3tPut(M.ring,nRing,X,.75,Z+.6*R,.9*R,1,.9*R)
   M.ring.setColorAt(nRing,K.chill);nRing++
  }
  // Burning: flames flicker above the head. Wildfire burn is blue.
  if(fx.burnT>0&&nFlame<r3tLimit.flame){
   const flick=1+.22*Math.sin(t*10+X)+.08*Math.sin(t*17+Z)
   const sway=Math.sin(t*7+X)*.08*R
   const sy=1.15*R*flick
   r3tPut(M.flame,nFlame,X+sway,H*.9,Z,.62*R,sy,.62*R)
   const wild=fx.burnSrc==='wildfire'
   M.flame.setColorAt(nFlame,wild?K.blue:K.orange)
   r3tPut(M.core,nFlame,X+sway,H*.9,Z,.32*R,sy*.7,.32*R)
   M.core.setColorAt(nFlame,wild?K.coreBl:K.coreOr)
   nFlame++
  }
  // Poison: green droplets rising above the head, one per 4 stacks (max 3).
  if(fx.psnT>0){
   const n=Math.min(dropMax,1+Math.floor((fx.psn||0)/4))
   for(let i=0;i<n&&nDrop<r3tLimit.drop;i++){
    const frac=(((t*20+i*7+X)%10)+10)%10/10
    const y=H+.2*R+frac*.6*R
    const d=.27*R,bx=X+(i-1)*.42*R
    r3tPut(M.drop,nDrop,bx,y,Z,d,d*1.15,d)
    r3tPut(M.hi,nDrop,bx-d*.3,y+d*.35,Z+d*.5,d*.32,d*.32,d*.32)
    nDrop++
   }
  }
  // Assassin's Mark: four rotating ticks around elites and bosses (ground level, like the 2D reticle).
  if(markOn&&(e.elite||e.boss)&&nTick+4<=r3tLimit.tick){
   const a=t*2,w=.2*R,len=.65*R,rad=R+14
   for(let i=0;i<4;i++){
    const b=a+i*Math.PI/2
    K.q.setFromAxisAngle(K.axis,Math.PI/2-b)
    r3tPut(M.tick,nTick,X+Math.cos(b)*rad,.9,Z+Math.sin(b)*rad,w,1,len,K.q)
    nTick++
   }
  }
 }
 r3tCommit(M.flame,nFlame)
 r3tCommit(M.core,nFlame)
 r3tCommit(M.drop,nDrop)
 r3tCommit(M.hi,nDrop)
 r3tCommit(M.shard,nShard)
 r3tCommit(M.disc,nDisc)
 r3tCommit(M.ring,nRing)
 r3tCommit(M.tick,nTick)
}

// Every arts.js status look now has a native 3D version (see r3tFrame), so game.js stops painting them in 2D.
r3Native.status=true
r3Layer({name:'status',order:60,init:r3tInit,begin:r3tBegin,frame:r3tFrame,end:r3tEnd})
