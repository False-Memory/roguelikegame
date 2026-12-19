// Skinned boss bodies and measured prop sockets. The encounter still owns all
// damage, movement, projectiles and effects. Its clocks drive the attack clips.
const r3BossClipKeys={qing:'qing',chiyan:'chiyan',abbess:'abbess',boss3:'wan',boss4:'huiyan',boss5:'tieshan'}
const r3BossClipModes=['Idle','Charge Windup','Charge','Special Windup','Special Release']
let r3BossClipManifest
function r3BossClipDispose(root){
 const resources=new Set()
 root.traverse(node=>{
  if(node.geometry)resources.add(node.geometry)
  if(node.isSkinnedMesh)resources.add(node.skeleton)
  for(const mat of [].concat(node.material||[])){
   resources.add(mat)
   for(const value of Object.values(mat))if(value?.isTexture)resources.add(value)
  }
 })
 for(const resource of resources)resource.dispose()
 root.removeFromParent()
}
function r3BossClipFree(rig){
 rig.clipDisposed=true
 if(!rig.clips)return
 const {root,mixer,body}=rig.clips
 mixer.stopAllAction();mixer.uncacheRoot(body)
 r3BossClipDispose(root)
 rig.clips=null
}
async function r3BossClipLoad(rig,key){
 const name=r3BossClipKeys[key]
 if(!name||location.protocol==='file:'||window.r3bNoArt||!window.THREE?.GLTFLoader||
   new URLSearchParams(location.search).get('bossModels')==='classic')return
 const base='assets/bosses/', loader=new THREE.GLTFLoader(), root=new THREE.Group()
 const V=THREE.Vector3,Q=THREE.Quaternion,UP=new V(0,1,0),tau=2*Math.PI
 try{
  r3BossClipManifest??=fetch(base+'manifest.json').then(res=>{
   if(!res.ok)throw Error('boss manifest HTTP '+res.status)
   return res.json()
  })
  const entry=(await r3BossClipManifest)[name]
  if(rig.clipDisposed)return
  const results=await Promise.allSettled([entry.body,...entry.props.map(spec=>spec.file)].map(file=>loader.loadAsync(base+file)))
  for(const result of results)if(result.status==='fulfilled')root.add(result.value.scene)
  const failed=results.find(result=>result.status==='rejected')
  if(failed)throw failed.reason
  if(rig.clipDisposed||rig.dying>=0){r3BossClipDispose(root);return}
  const [actor,...gear]=results.map(result=>result.value),body=actor.scene
  const hand=body.getObjectByName(entry.hand),head=body.getObjectByName(entry.head)
  const clips=new Set(actor.animations.map(clip=>clip.name))
  if(!hand||!head||![...r3BossClipModes,'Running','Defeat'].every(clip=>clips.has(clip)))throw Error('Boss clips or sockets missing')
  body.scale.setScalar(entry.scale)
  body.position.y=entry.ground
  const props=[]
  gear.forEach((item,i)=>{
   const spec=entry.props[i],model=item.scene,group=new THREE.Group()
   model.removeFromParent()
   if(spec.role==='weapon'){
    model.quaternion.fromArray(spec.meshToSocket)
    model.scale.setScalar(spec.scale)
    model.position.fromArray(spec.grip).applyQuaternion(model.quaternion).multiplyScalar(-spec.scale)
   }else{
    const box=new THREE.Box3().setFromObject(model),size=box.getSize(new V())
    const scale=spec.scale/Math.max(size.x,size.y,size.z)
    model.position.copy(box.getCenter(new V())).multiplyScalar(-scale)
    model.scale.setScalar(scale)
    if(spec.role==='orbit'&&name==='qing'){
     const axes=new Q().setFromUnitVectors(new V(-.744,-.203,.425).normalize(),UP)
     model.quaternion.copy(axes);model.position.applyQuaternion(axes)
    }
   }
   group.add(model)
   for(let j=0;j<spec.count;j++){
    const obj=j?group.clone(true):group
    if(spec.role==='weapon'){hand.add(obj);obj.scale.setScalar(1/entry.scale)}
    else root.add(obj)
    props.push({role:spec.role,obj,j,n:spec.count})
   }
  })
  const materials=new Set()
  root.traverse(node=>{
   if(!node.isMesh)return
   node.castShadow=true
   for(const mat of [].concat(node.material))materials.add(mat)
   if(!node.isSkinnedMesh)return
   node.frustumCulled=false
   for(const mat of [].concat(node.material)){
    mat.customProgramCacheKey=()=> 'boss-robe-floor'
    mat.onBeforeCompile=shader=>{
     shader.uniforms.deckY={value:-entry.ground/entry.scale}
     shader.vertexShader='uniform float deckY;\n'+shader.vertexShader.replace('#include <skinning_vertex>',`
      #include <skinning_vertex>
      float under=max(0.,deckY-transformed.y);
      transformed.xz+=normalize(transformed.xz+vec2(0.0001))*min(.065,under*.53);
      transformed.y=max(transformed.y,deckY+min(.005,under*.04));`)
    }
   }
  })
  const mixer=new THREE.AnimationMixer(body)
  const actions=new Map(actor.animations.map(clip=>[clip.name,mixer.clipAction(clip)]))
  root.scale.setScalar(rig.height/1.85)
  root.visible=false
  rig.group.add(root)
  rig.clips={root,body,mixer,actions,head,props,materials,name,active:'',action:null}
 }catch(error){
  r3BossClipDispose(root)
  if(!rig.clipDisposed)console.warn('Using procedural boss:',key,error)
 }
}
function r3BossClipTick(rig,dt){
 const a=rig.clips
 if(!a)return
 // A late load self-activates at the next idle interval to avoid changing
 // silhouettes during a telegraph or replacing a dying procedural boss.
 if(!a.root.visible){
  if(rig.mode!==0||rig.dying>=0)return
  a.root.visible=true
  rig.model.visible=false
 }
 const dead=rig.dying>=0
 const selected=dead?'Defeat':rig.mode===0&&rig.speed>.12?'Running':r3BossClipModes[rig.mode]
 const loop=selected==='Idle'||selected==='Running'
 if(selected!==a.active){
  a.action?.stop()
  a.active=selected
  a.action=a.actions.get(selected)
  a.action.reset().setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1)
  a.action.clampWhenFinished=!loop
  a.action.play()
 }
 const clamp=x=>Math.max(0,Math.min(1,x)),smooth=x=>clamp(x)**2*(3-2*clamp(x))
 if(!loop)a.action.time=clamp(dead?rig.dying/rig.dieLen:rig.k)*a.action.getClip().duration
 a.mixer.update(loop?dt:0)
 a.root.rotation.y=rig.yaw
 a.root.updateWorldMatrix(true,true)
 const k=clamp(a.action.time/a.action.getClip().duration)
 const wind=selected==='Special Windup',release=selected==='Special Release'
 const V=THREE.Vector3,Q=THREE.Quaternion,UP=new V(0,1,0),tau=2*Math.PI,boss=a.name
 const top=a.root.worldToLocal(a.head.getWorldPosition(new V()))
 const q=a.root.getWorldQuaternion(new Q()).invert().multiply(a.head.getWorldQuaternion(new Q()))
 for(const {obj,role,j,n} of a.props){
  if(role==='weapon')continue;
  const angle=j*tau/n,fall=dead?smooth((k-.13)/.5):0;
  if(role==='hat'){
   obj.position.copy(top);obj.quaternion.copy(q);
   if(boss==='abbess')obj.rotateX(-.29);
   if(fall){
    obj.position.lerp(new V(boss==='wan'?.84:-.86,.135,.45),fall);
    obj.position.y+=Math.sin(Math.PI*fall)*.48;
    obj.rotateZ(fall*3.3);obj.rotateX(fall*.63);
   }
  }else if(role==='orbit'){
   const sword=boss==='qing',a=angle+(wind||release?0:k*tau);
   const fan=(j-(n-1)/2)*.45, f=release?1:wind?smooth(k*1.4):0;
   const depart=release?clamp((k-.021*j)*1.7):0;
   obj.position.set(Math.sin(a)*1.03,1.21+.2*Math.sin(2*a),Math.cos(a)*.83-.17);
   const target=sword?new V(1.17*Math.sin(fan),1.18+Math.cos(fan)*1.06,-.41):new V(.56*Math.sin(a+5*(release?1:k)),1.24+.54*Math.cos(a+5*(release?1:k)),.25);
   obj.position.lerp(target,f);
   if(release)obj.position.add(new V((sword?fan:Math.sin(a))*depart,0,depart*(sword?3.6:Math.cos(a)*2)));
   obj.quaternion.setFromUnitVectors(UP,new V(.18*Math.sin(a),1-f*.99,.2+f).normalize());
   obj.position.y-=fall*1.22;
   if(release&&k>.76){
    const back=smooth((k-.76)/.24);
    obj.position.set(Math.sin(angle)*1.03,1.21+.2*Math.sin(2*angle),Math.cos(angle)*.83-.17);
    obj.quaternion.setFromUnitVectors(UP,new V(.18*Math.sin(angle),1,.2).normalize());obj.scale.setScalar(back);
   }else obj.scale.setScalar(Math.max(.001,1-Math.max(depart,fall)));
  }else if(role==='bell'){
   obj.position.set(.99*(1-fall),dead?(.79+1.2*smooth(k*3)-1.51*smooth((k-.55)/.23)):wind?.8+k:release?1.8-k:.8,-.54*(1-fall));
   obj.rotation.x=-.26;obj.rotation.z=release?Math.sin(k*35)*.15:0;
   if(dead)obj.scale.setScalar(1+.5*fall);else obj.scale.setScalar(1);
  }else if(role==='banner'){
   obj.visible=wind||release||dead;
   obj.position.set(-1.01,.88,-.58);obj.rotation.y=1.1+.1*Math.sin(k*11);
   obj.scale.setScalar(dead?1-smooth((k-.7)/.3):1);
  }else{
   obj.visible=wind||release;
   obj.position.set(1.1,.43,-.62);
   obj.scale.setScalar(wind?1+.105*Math.exp(-(((k-.50)*32)**2))+.105*Math.exp(-(((k-.85)*32)**2)):1);
  }
 }
 const opacity=dead?1-clamp((k-.4)/.6):1
 for(const mat of a.materials){
  if(mat.emissive)mat.emissive.setScalar(rig.flash*.19)
  if(dead){if(!mat.transparent){mat.transparent=true;mat.needsUpdate=true}mat.opacity=opacity}
 }
}
