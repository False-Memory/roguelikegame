// Runtime adapter for the textured hero GLBs, the only hero bodies. Until one loads (and when it cannot: file:// play,
// a network failure) r3hModel returns an empty placeholder and the lobby keeps the portrait.
const r3ClipNames=['lin-yue','mei-lan','shen-wu','gu-feng','su-wanqing','lu-mo','yan-zhaoxue']
const r3ClipHands=[29,24,28,8,16,10,28]
const r3ClipCache=new Map()
const r3ClipModes={idle:'Idle',run:'Steady Run',dash:'Dash',victory:'Victory',defeat:'Defeat',hurt:'Knocked Back'}
function r3ClipReady(i){
 return !!r3ClipCache.get(i)?.asset
}
function r3ClipRequest(i){
 if(r3ClipCache.has(i)||!r3ClipNames[i]||!window.THREE?.GLTFLoader||location.protocol==='file:')return
 const record={}
 r3ClipCache.set(i,record)
 new THREE.GLTFLoader().load('assets/heroes/'+r3ClipNames[i]+'.glb?v=2',asset=>{
  const clips=new Set(asset.animations.map(clip=>clip.name))
  if(Object.values(r3ClipModes).every(name=>clips.has(name))&&clips.has('Attacking')&&clips.has('Running Attack'))record.asset=asset
  else console.warn('Sworn to the End hero model is missing animations',r3ClipNames[i])
  if(record.asset&&typeof r3lMount==='function')try{r3lMount()}catch(err){console.error('r3lobby: mount after model load',err)}
 },undefined,error=>console.warn('Mistbound hero model could not load',r3ClipNames[i],error))
}
// Frees the graphics-memory copies of hero i's shared geometry and textures in every renderer that uploaded them.
// The data itself stays in r3ClipCache: three.js uploads it again the next time a renderer draws that hero, so this
// is safe to call for a hero that is still on show somewhere (it only costs that renderer one re-upload).
function r3ClipRest(i){
 const asset=r3ClipCache.get(i)?.asset
 if(!asset)return
 const done=new Set()
 asset.scene.traverse(node=>{
  if(!node.isMesh)return
  if(!done.has(node.geometry)){done.add(node.geometry);node.geometry.dispose()}
  for(const mat of [].concat(node.material)){
   for(const key in mat){
    const tex=mat[key]
    if(tex&&tex.isTexture&&!done.has(tex)){done.add(tex);tex.dispose()}
   }
  }
 })
}
function r3ClipClone(source){
 const copy=source.clone(true),copies=new Map(),sourceNodes=[],copyNodes=[]
 source.traverse(node=>sourceNodes.push(node))
 copy.traverse(node=>copyNodes.push(node))
 sourceNodes.forEach((node,i)=>copies.set(node,copyNodes[i]))
 for(const node of sourceNodes){
  if(!node.isSkinnedMesh)continue
  const mesh=copies.get(node),skeleton=node.skeleton.clone()
  skeleton.bones=node.skeleton.bones.map(bone=>copies.get(bone))
  mesh.bind(skeleton,node.bindMatrix)
  mesh.frustumCulled=false
 }
 return {copy,sourceNodes,copyNodes}
}
function r3ClipModel(i,opts){
 r3ClipRequest(i)
 const asset=r3ClipCache.get(i)?.asset
 if(!asset)return null
 const root=new THREE.Group(),model=r3ClipClone(asset.scene).copy,mixer=new THREE.AnimationMixer(model)
 root.add(model)
 const materials=new Map()
 model.traverse(obj=>{
  if(!obj.isMesh)return
  const clone=original=>{
   if(!materials.has(original)){
    const copy=original.clone()
    if(opts.dark)copy.color.multiply(new THREE.Color('#a96665'))
    materials.set(original,copy)
   }
   return materials.get(original)
  }
  obj.material=Array.isArray(obj.material)?obj.material.map(clone):clone(obj.material)
  obj.castShadow=true
 })
 const bounds=new THREE.Box3().setFromObject(model)
 const height=bounds.max.y-bounds.min.y
 if(!(height>0&&Number.isFinite(height)))throw Error('Invalid hero bounds')
 const scale=70/height
 model.scale.multiplyScalar(scale)
 model.position.y-=bounds.min.y*scale
 const actions=new Map(asset.animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
 let action=null,active=''
 const variants={'Attacking':0,'Running Attack':0}
 function play(name,duration){
  const next=actions.get(name)
  if(!next)return
  if(!duration&&next===action)return
  if(action)action.stop()
  action=next
  active=name
  const loop=name==='Idle'||name==='Steady Run'
  next.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1)
  next.clampWhenFinished=!loop
  if(duration)next.setDuration(duration)
  next.play()
 }
 const ud=root.userData
 ud.clipHero=true
 ud.hand=model.getObjectByName('bone_'+r3ClipHands[i])
 ud.pose=function(t,mode,dt){
  const strike=active.startsWith('Attacking')||active.startsWith('Running Attack')
  const reacting=active==='Knocked Back'
  const uninterrupted=mode==='idle'||mode==='run'
  if(!(uninterrupted&&(strike||reacting)&&action.isRunning()))play(r3ClipModes[mode]||'Idle',mode==='dash'&&active!=='Dash'?.17:0)
  mixer.update(dt||0)
 }
 ud.strike=function(duration,moving){
  const base=moving?'Running Attack':'Attacking'
  const n=variants[base]++%4+1
  play(n===1?base:base+' '+n,duration)
 }
 ud.hurt=()=>play('Knocked Back',.25)
 ud.fx=(flash,shim)=>{
  for(const [source,mat] of materials){
   if(mat.emissive){mat.emissive.copy(source.emissive).lerp(new THREE.Color('#ff6146'),flash*.42);mat.emissiveIntensity=1+shim*.35}
  }
 }
 ud.makeGhost=()=>{
  const {copy,sourceNodes,copyNodes}=r3ClipClone(model)
  const g=new THREE.Group(),mat=new THREE.MeshBasicMaterial({transparent:true,depthWrite:false})
  g.add(copy)
  copy.traverse(node=>{if(node.isMesh){node.material=mat;node.castShadow=false}})
  return {g,mat,sourceNodes,copyNodes,dispose:()=>{mat.dispose();copy.traverse(node=>{if(node.isSkinnedMesh)node.skeleton.dispose()})}}
 }
 ud.syncGhost=ghost=>{
  ghost.sourceNodes.forEach((source,j)=>{
   const copy=ghost.copyNodes[j]
   copy.position.copy(source.position);copy.quaternion.copy(source.quaternion);copy.scale.copy(source.scale)
  })
 }
 ud.dispose=()=>{
  mixer.stopAllAction();mixer.uncacheRoot(model)
  for(const mat of materials.values())mat.dispose()
  model.traverse(node=>{if(node.isSkinnedMesh)node.skeleton.dispose()})
 }
 return root
}
