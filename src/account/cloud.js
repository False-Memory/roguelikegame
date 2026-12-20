// Optional cloud saves. Keep guest play independent of Clerk and of network availability.
const cloud = {
 ready:false, session:null, number:null, revision:null, syncing:false, dirty:false,
 message:'', pending:null, promptTimer:0, welcomePending:false, welcomeTimer:0, welcomeOpen:false,
 cloudOnly:false, memCache:null, legacyBridge:null, bridgeFrame:null, bridgeReady:false, fileCtx:null
}
const cloudResumeKey='mistbound.cloud.tab.v1'
const cloudJustLoadedKey='mistbound.cloud.justLoaded.v1'
const cloudGuestKey='mistbound.cloud.guest.v1'
const cloudOnlyKey='mistbound.cloud.only.v1'
const cloudOrigStore=typeof metaStore==='object'?{get:metaStore.get,set:metaStore.set}:null

function cloudTitle(){
 return Number.isInteger(cloud.number)&&cloud.number>=0?'Player #'+String(cloud.number).padStart(6,'0'):'Cloud save'
}
function cloudPanel(){
 if(!cloud.ready&&!cloud.message)return ''
 const button=(text,action,primary=false)=>hallBtn(text,action,'',primary?'btn primary':'btn')
 let actions=''
 if(cloud.session){
  actions=button('Compare saves','cloudCompare',true)+button('Account','cloudAccount')+button('Sign out','cloudOut')
 }else if(cloud.ready)actions=button('Sign in','cloudIn',true)+button('Sign up','cloudUp')
 return '<div class="panel"><h3>'+cloudTitle()+'</h3><p role="status">'+hallEsc(cloud.message)+'</p>'+
  '<div class="sav-row">'+actions+'</div></div>'
}
function cloudRefreshUi(){
 if(!savBusy()&&(hallUi.page==='saves'||hallUi.page==='court'))hallRefresh()
}
function cloudStatus(message){
 cloud.message=message
 cloudRefreshUi()
}
function cloudSyncedMessage(){
 return cloud.cloudOnly
  ?'Cloud sync is on. Local browser save was removed so older copies will not be re-imported.'
  :'Cloud sync is on for this tab. Signing out keeps local progress.'
}
function cloudIsCloudOnlyStored(){
 try{return localStorage.getItem(cloudOnlyKey)==='1'}catch{return false}
}
function cloudDeleteLocalKeys(){
 for(const k of [savKeyAcc,savUndoKey,savKeyBad,savKeyAcc+'.v0'])try{localStorage.removeItem(k)}catch{}
}
function cloudEnableCloudOnly(acc){
 cloudDeleteLocalKeys()
 cloud.cloudOnly=true
 try{localStorage.setItem(cloudOnlyKey,'1')}catch{}
 cloud.memCache=JSON.stringify(acc)
 metaLast=cloud.memCache
 if(cloudOrigStore){
  metaStore.get=()=>cloud.memCache
  metaStore.set=text=>{cloud.memCache=text==null?null:String(text);metaLast=cloud.memCache;return true}
 }
}
function cloudDisableCloudOnly(){
 cloud.cloudOnly=false
 cloud.memCache=null
 try{localStorage.removeItem(cloudOnlyKey)}catch{}
 if(cloudOrigStore){
  metaStore.get=cloudOrigStore.get
  metaStore.set=cloudOrigStore.set
  metaLast=metaStore.get()
 }
}
function cloudPause(){
 cloud.revision=null
 cloud.dirty=false
 cloud.pending=null
 clearTimeout(cloud.promptTimer)
 cloud.promptTimer=0
 try{sessionStorage.removeItem(cloudResumeKey)}catch{}
}
function cloudRemember(session,revision){
 if(session!==cloud.session)return
 cloud.revision=revision
 cloud.pending=null
 try{sessionStorage.setItem(cloudResumeKey,JSON.stringify({id:session.id,revision}))}catch{}
}
function cloudMarkJustLoaded(session){
 try{sessionStorage.setItem(cloudJustLoadedKey,session.id)}catch{}
}
function cloudConsumeJustLoaded(session){
 try{
  const hit=sessionStorage.getItem(cloudJustLoadedKey)===session.id
  if(hit)sessionStorage.removeItem(cloudJustLoadedKey)
  return hit
 }catch{return false}
}
function cloudGuestChosen(){
 try{return sessionStorage.getItem(cloudGuestKey)==='1'}catch{return false}
}
function cloudMarkGuest(){
 cloud.welcomePending=false
 clearTimeout(cloud.welcomeTimer)
 cloud.welcomeTimer=0
 try{sessionStorage.setItem(cloudGuestKey,'1')}catch{}
}
function cloudClearGuest(){
 try{sessionStorage.removeItem(cloudGuestKey)}catch{}
}
async function cloudRequest(session,body){
 const token=await session.getToken()
 if(!token||session!==cloud.session)throw Error('Session changed')
 const response=await fetch('/api/save',{
  method:body?'PUT':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)
 })
 if(!response.ok)throw Error(String(response.status))
 return response.json()
}
function cloudError(session,error){
 if(session!==cloud.session)return
 cloudPause()
 if(error.message==='409'){
  cloudStatus('Another device updated your cloud save. Compare saves to continue.')
  return
 }
 cloudStatus(cloud.cloudOnly
  ?'Could not reach cloud save. Your progress is still open here — compare saves to retry, or Save to a file.'
  :'Cloud sync paused. Your local progress stays here. Compare saves to try again.')
}
// Only follow writes from this tab after the player explicitly chooses a save.
function cloudSaved(data){
 if(data!==account||cloud.revision===null)return
 cloud.dirty=true
 queueMicrotask(cloudFlush)
}
async function cloudFlush(){
 const session=cloud.session
 if(!session||cloud.syncing||!cloud.dirty||cloud.revision===null)return
 if(metaHold||metaStore.get()!==metaLast){
  cloudPause()
  cloudStatus('Sync paused. Check the local save before continuing.')
  return
 }
 cloud.syncing=true
 cloud.dirty=false
 try{
  const revision=cloud.revision
  const result=await cloudRequest(session,{revision,progress:account})
  if(cloud.session!==session||cloud.revision!==revision)return
  cloudRemember(session,result.revision)
  cloudStatus(cloudSyncedMessage())
 }catch(error){cloudError(session,error)}
 finally{cloud.syncing=false;if(cloud.dirty)queueMicrotask(cloudFlush)}
}

// ---- save summaries & comparisons for login import pop-ups ----
function cloudSummaryTable(acc,savedMs,heading){
 const s=savSummary(acc)
 const row=(name,val)=>'<tr><th scope="row">'+name+'</th><td>'+hallEsc(val)+'</td></tr>'
 return '<table class="sav-cmp"><thead><tr><th></th><th scope="col">'+hallEsc(heading)+'</th></tr></thead><tbody>'+
  row('Saved',savWhen(savedMs))+row('Rank',s.rank)+row('Renown',savNum(s.renown))+
  row('Jade',savNum(s.jade))+row('Heroes',s.heroes)+row('Runs',savNum(s.runs))+
  row('Play time (since saves were added)',savPlay(s.play))+'</tbody></table>'
}
function cloudCompareTable(aAcc,aSaved,aLabel,bAcc,bSaved,bLabel){
 const a=savSummary(aAcc),b=savSummary(bAcc)
 const row=(name,x,y)=>'<tr><th scope="row">'+name+'</th><td>'+hallEsc(x)+'</td><td>'+hallEsc(y)+'</td></tr>'
 const ahead=savCompare(aAcc,bAcc)
 return '<table class="sav-cmp"><thead><tr><th></th><th scope="col">'+hallEsc(aLabel)+'</th><th scope="col">'+hallEsc(bLabel)+'</th></tr></thead><tbody>'+
  row('Saved',savWhen(aSaved),savWhen(bSaved))+row('Rank',a.rank,b.rank)+row('Renown',savNum(a.renown),savNum(b.renown))+
  row('Jade',savNum(a.jade),savNum(b.jade))+row('Heroes',a.heroes,b.heroes)+row('Runs',savNum(a.runs),savNum(b.runs))+
  row('Play time (since saves were added)',savPlay(a.play),savPlay(b.play))+'</tbody></table>'+
  '<p class="sav-verdict">'+(ahead>0?hallEsc(aLabel)+' is ahead of '+hallEsc(bLabel)+'.':
   ahead<0?'<b>'+hallEsc(bLabel)+' is ahead of '+hallEsc(aLabel)+'.</b> Importing goes back.':
   JSON.stringify(a)===JSON.stringify(b)?'They hold the same progress.':'They are close: check the rows above.')+'</p>'
}
function cloudStampAcc(r){
 if(!r.acc.sav||typeof r.acc.sav!=='object')r.acc.sav={id:'',n:0,at:0,play:0}
 if(!r.acc.sav.id)r.acc.sav.id=Math.random().toString(36).slice(2,12)
 r.acc.sav.n=(r.acc.sav.n|0)+1
 r.acc.sav.at=metaNow()
 r.data[savKeyAcc]=JSON.stringify(r.acc)
}
async function cloudLegacyCall(type){
 if(!cloud.legacyBridge)return null
 let bridgeOrigin
 try{bridgeOrigin=new URL(cloud.legacyBridge).origin}catch{return null}
 return new Promise(resolve=>{
  const id='b'+Math.random().toString(36).slice(2)
  let done=false
  const finish=val=>{
   if(done)return
   done=true
   clearTimeout(timer)
   removeEventListener('message',onMsg)
   resolve(val)
  }
  const send=()=>{
   try{cloud.bridgeFrame?.contentWindow?.postMessage({type,id},bridgeOrigin)}catch{finish(null)}
  }
  const onMsg=e=>{
   if(e.origin!==bridgeOrigin||!e.data||typeof e.data!=='object')return
   if(e.data.type==='sworn-bridge-ready'){
    cloud.bridgeReady=true
    send()
    return
   }
   if(e.data.id===id&&(e.data.type==='sworn-save-data'||e.data.type==='sworn-save-deleted'))finish(e.data)
  }
  const timer=setTimeout(()=>finish(null),2500)
  addEventListener('message',onMsg)
  if(cloud.bridgeFrame&&cloud.bridgeReady){send();return}
  if(!cloud.bridgeFrame){
   const f=document.createElement('iframe')
   f.src=cloud.legacyBridge
   f.hidden=true
   f.tabIndex=-1
   f.setAttribute('aria-hidden','true')
   f.onerror=()=>finish(null)
   cloud.bridgeFrame=f
   document.body.appendChild(f)
  }
 })
}
async function cloudDetectLegacy(){
 const resp=await cloudLegacyCall('sworn-save-read')
 if(!resp?.data||typeof resp.data!=='object'||!resp.data[savKeyAcc])return null
 const r=savCheck(JSON.stringify({app:savApp,format:savFormat,data:resp.data}))
 if(!r.ok||savEmpty(r.acc))return null
 let host='previous site'
 try{host=new URL(resp.origin||cloud.legacyBridge).host}catch{}
 return {origin:resp.origin||cloud.legacyBridge,host,res:r}
}
async function cloudDeleteLegacy(){
 const resp=await cloudLegacyCall('sworn-save-delete')
 return !!resp?.ok
}
async function cloudDetectLinked(){
 if(!savCanLink||typeof savStore?.get!=='function')return null
 let h=savLink.handle||null
 if(!h)try{h=await savStore.get('link')}catch{}
 if(!h||typeof h.queryPermission!=='function')return null
 const name=h.name||'save file'
 let perm='prompt'
 try{perm=await h.queryPermission({mode:'read'})}catch{}
 if(perm==='granted'){
  try{
   const cur=await savLinkRead(h)
   if(cur?.ok&&!savEmpty(cur.acc))return {handle:h,name,res:cur,needsPerm:false}
  }catch{}
  return null
 }
 if(perm==='prompt')return {handle:h,name,res:null,needsPerm:true}
 return null
}
function cloudSameSave(progress){
 if(!progress||metaHold)return false
 return !!(account.sav?.id&&account.sav.id===progress.sav?.id&&
  (account.sav.n|0)===(progress.sav.n|0)&&savCompare(progress,account)===0)
}
function cloudAskKeepOrDelete(session,opts,onKeep){
 if(session!==cloud.session||savBusy())return
 const hasLinked=!!opts?.hasLinked,linkedName=opts?.linkedName,legacy=opts?.legacy||null
 const extraNotes=[]
 if(legacy)extraNotes.push('remove the old browser save on <b>'+hallEsc(legacy.host)+'</b>')
 if(hasLinked)extraNotes.push('unlink <b>'+hallEsc(linkedName||'the linked save file')+'</b>')
 const delLabel=legacy&&hasLinked?'Delete old saves & unlink file':
  legacy?'Delete old save ('+legacy.host+')':
  hasLinked?'Delete local save & unlink file':'Delete local save'
 const note=extraNotes.length?' This will also '+extraNotes.join(' and ')+'.':''
 hallDialog(cloudTitle(),'Save imported to cloud',
  '<p>Your progress is now safely stored in your cloud account, and automatic cloud sync is on.</p>'+
  '<p>Would you like to delete the browser save so you don’t accidentally re-import an older version later, or keep it?'+note+'</p>',[
   [delLabel,async ()=>{
    if(session!==cloud.session)return
    cloudEnableCloudOnly(account)
    cloudStatus(cloudSyncedMessage())
    hallFlash('Old browser save removed')
    if(legacy)try{await cloudDeleteLegacy()}catch{}
    if(typeof savUnlink==='function'&&savLink.handle)try{await savUnlink()}catch{}
    else if(savCanLink&&typeof savStore?.del==='function')try{await savStore.del('link')}catch{}
   },'primary'],
   ['Keep local save',()=>{
    if(session!==cloud.session)return
    cloudDisableCloudOnly()
    if(typeof onKeep==='function')onKeep()
    cloudStatus(cloudSyncedMessage())
    hallFlash('Cloud sync is on · local save kept')
   },'ghost']
  ])
}
async function cloudUploadLocal(session,revision,askDelete,linked,legacy){
 if(session!==cloud.session||savBusy()||metaHold||cloud.syncing)return
 if(!account.sav?.id){
  if(!account.sav||typeof account.sav!=='object')account.sav={id:'',n:0,at:0,play:0}
  account.sav.id=Math.random().toString(36).slice(2,12)
  account.sav.n=(account.sav.n|0)+1
  account.sav.at=metaNow()
  if(!cloud.cloudOnly)try{metaStore.set(JSON.stringify(account))}catch{}
 }
 cloud.syncing=true
 cloudStatus('Importing local save to cloud…')
 try{
  const result=await cloudRequest(session,{revision,progress:account})
  if(cloud.session!==session)return
  cloudRemember(session,result.revision)
  cloudStatus(cloudSyncedMessage())
  if(askDelete){
   const hasLinked=!!(linked||savLink.handle)
   cloudAskKeepOrDelete(session,{hasLinked,linkedName:linked?.name||savLink.name,legacy})
  }
 }catch(error){
  cloudError(session,error)
  if(askDelete){
   savRefuse(error.message==='409'
    ?'Another device updated your cloud save. Compare saves to try again.'
    :'Could not upload your local save to the cloud. Nothing was changed.')
  }
 }finally{
  cloud.syncing=false
  if(cloud.dirty)queueMicrotask(cloudFlush)
 }
}
async function cloudCommitImport(session,revision,r,fromLinked,linked,legacy){
 if(session!==cloud.session||savBusy()||metaHold||cloud.syncing)return
 cloudStampAcc(r)
 cloud.syncing=true
 cloudStatus('Importing save to cloud…')
 try{
  const res=await cloudRequest(session,{revision,progress:r.acc})
  if(session!==cloud.session)return
  // Apply graphics/audio settings if present in the imported file.
  for(const k in r.data)if(k!==savKeyAcc)try{localStorage.setItem(k,r.data[k])}catch{}
  account=r.acc
  if(typeof rankUi==='object'&&Array.isArray(rankUi.pending))rankUi.pending=[]
  if(cloud.cloudOnly)cloudEnableCloudOnly(account)
  else try{metaStore.set(r.data[savKeyAcc])}catch{}
  cloudRemember(session,res.revision)
  hallChanged()
  cloudStatus(cloudSyncedMessage())
  const hasLinked=!!(fromLinked||linked||savLink.handle)
  cloudAskKeepOrDelete(session,{hasLinked,linkedName:linked?.name||savLink.name,legacy},()=>{
   try{metaStore.set(JSON.stringify(account))}catch{}
  })
 }catch(error){
  cloudError(session,error)
  savRefuse(error.message==='409'?'Another device updated your cloud save. Compare saves to try again.':
   'Could not upload the imported save to the cloud. Nothing was changed.')
 }finally{
  cloud.syncing=false
  if(cloud.dirty)queueMicrotask(cloudFlush)
 }
}
function cloudConfirmImport(r,label,ctx,fromLinked=false){
 const {session,revision,cloudRes,linked,legacy}=ctx
 if(session!==cloud.session||savBusy())return
 const hasCloud=!!(cloudRes&&cloudRes.ok)
 const body=hasCloud
  ?cloudCompareTable(r.acc,r.saved,label,cloudRes.acc,cloudRes.saved,'Cloud save')+
   '<p>Importing loads this save onto this device and replaces your cloud save.</p>'
  :cloudSummaryTable(r.acc,r.saved,label)+
   '<p>Import this save onto this device and sync it to your cloud account?</p>'
 hallDialog(cloudTitle(),'Import save to cloud?',body,[
  [hasCloud?'Import & replace cloud save':'Import & sync to cloud',()=>cloudCommitImport(session,revision,r,fromLinked,linked,legacy),hasCloud?'danger':'primary',!!metaHold],
  ['Cancel',null,'ghost']
 ])
}
function cloudEnsureFileInput(){
 let input=$('#cloudFile')
 if(!input){
  input=document.createElement('input')
  input.type='file'
  input.id='cloudFile'
  input.accept='.json,application/json'
  input.hidden=true
  input.tabIndex=-1
  document.body.appendChild(input)
 }
 return input
}
function cloudPickFile(ctx){
 if(savBusy())return
 cloud.fileCtx=ctx
 const input=cloudEnsureFileInput()
 input.value=''
 input.click()
}
async function cloudHandlePickedFile(file){
 const ctx=cloud.fileCtx
 cloud.fileCtx=null
 if(!file||!ctx||ctx.session!==cloud.session)return
 if(file.size>savMaxBytes){savRefuse('The file is too large to be a save file.');return}
 let text=''
 try{text=await file.text()}catch{savRefuse('The file could not be read.');return}
 const r=savCheck(text)
 if(!r.ok){savRefuse(r.err);return}
 cloudConfirmImport(r,file.name||'This file',ctx,false)
}
async function cloudImportLinked(linked,ctx){
 if(!linked?.handle||ctx.session!==cloud.session||savBusy())return
 try{
  if(linked.needsPerm){
   if(await linked.handle.requestPermission({mode:'read'})!=='granted'){
    savRefuse('Permission was not given to read the linked save file.')
    return
   }
  }
  const cur=linked.res&&!linked.needsPerm?linked.res:await savLinkRead(linked.handle)
  if(!cur||cur.empty){savRefuse('The linked save file is empty.');return}
  if(!cur.ok){savRefuse(cur.err);return}
  cloudConfirmImport(cur,linked.name||'Linked save file',ctx,true)
 }catch{
  savRefuse('Could not read the linked save file. It may have been moved or deleted.')
 }
}
function cloudPasteCode(ctx){
 if(savBusy()||ctx.session!==cloud.session)return
 hallDialog(cloudTitle(),'Paste a save code',
  '<label class="kicker" for="cloudCodeIn">Save code</label><textarea id="cloudCodeIn" class="sav-code" rows="5" spellcheck="false"></textarea>',
  [['Import',null,'primary'],['Cancel',null,'ghost']])
 const d=$('#hallDialog'),btn=d&&d.querySelector('footer .btn.primary'),ta=$('#cloudCodeIn')
 if(btn)btn.addEventListener('click',async e=>{
  const v=ta?ta.value:''
  e.stopPropagation();hallCloseDialog()
  let text=''
  try{text=await savUncode(v)}catch{savRefuse('That is not a save code from this game.');return}
  const r=savCheck(text)
  if(!r.ok){savRefuse(r.err);return}
  cloudConfirmImport(r,'This save code',ctx,false)
 },{once:true})
 if(ta)ta.focus()
}
function cloudShowDialog(ctx,manual){
 const {session,revision,cloudRes,linked,legacy}=ctx
 if(session!==cloud.session||savBusy())return
 const hasCloud=!!(cloudRes&&cloudRes.ok)
 const hasLocal=!savEmpty(account)
 const kicker=cloudTitle()
 const uploadLocal=()=>cloudUploadLocal(session,revision,hasLocal||!!legacy,linked,legacy)
 const importLegacy=()=>cloudCommitImport(session,revision,legacy.res,false,linked,legacy)
 const loadCloud=()=>{
  if(session!==cloud.session)return
  if(cloud.cloudOnly){
   account=cloudRes.acc
   if(typeof rankUi==='object'&&Array.isArray(rankUi.pending))rankUi.pending=[]
   cloudEnableCloudOnly(account)
   cloudRemember(session,revision)
   hallChanged()
   cloudStatus(cloudSyncedMessage())
   return
  }
  savApply(cloudRes,()=>{cloudRemember(session,revision);cloudMarkJustLoaded(session)})
 }
 const pickFile=()=>cloudPickFile(ctx)
 const pasteCode=()=>cloudPasteCode(ctx)
 const importLinked=()=>cloudImportLinked(linked,ctx)

 let title,body,actions=[]
 if(!hasCloud&&!hasLocal&&legacy){
  title='Existing save detected'
  body=cloudSummaryTable(legacy.res.acc,legacy.res.saved,legacy.host+' save')+
   (linked?'<p>A linked save file (<b>'+hallEsc(linked.name)+'</b>) was also found in this browser.</p>':'')+
   '<p>Found your existing browser save from <b>'+hallEsc(legacy.host)+'</b>. Import it to your cloud account?</p>'
  actions.push(['Import save from '+legacy.host,importLegacy,'primary',!!metaHold])
  if(linked)actions.push(['Import linked file',importLinked,''])
  if(manual)actions.push(['Import save file (.json)',pickFile,''])
  actions.push(['Not now',null,'ghost'])
 }else if(hasCloud&&!hasLocal&&legacy){
  title='Existing save detected'
  const cmp=savCompare(cloudRes.acc,legacy.res.acc)
  body=cloudCompareTable(legacy.res.acc,legacy.res.saved,legacy.host+' save',cloudRes.acc,cloudRes.saved,'Cloud save')+
   (linked?'<p>A linked save file (<b>'+hallEsc(linked.name)+'</b>) was also found in this browser.</p>':'')+
   '<p>Choose which save to use. After importing, you can choose whether to keep or remove the old browser save.</p>'
  if(cmp<0){
   actions.push(['Import save from '+legacy.host,importLegacy,'primary',!!metaHold],
    ['Load cloud save',loadCloud,''])
  }else{
   actions.push(['Load cloud save',loadCloud,'primary'],
    ['Import save from '+legacy.host,importLegacy,'danger',!!metaHold])
  }
  if(linked)actions.push(['Import linked file',importLinked,''])
  if(manual)actions.push(['Import save file (.json)',pickFile,''])
  actions.push(['Not now',null,'ghost'])
 }else if(!hasCloud&&hasLocal){
  title='Existing local save detected'
  body=cloudSummaryTable(account,account.sav?.at,'Your local save')+
   (legacy?'<p>An earlier browser save from <b>'+hallEsc(legacy.host)+'</b> was also detected.</p>':'')+
   (linked?'<p>A linked save file (<b>'+hallEsc(linked.name)+'</b>) was also found on this browser.</p>':'')+
   '<p>Your cloud account does not have a save yet. Import your existing browser save to the cloud?</p>'
  actions.push(['Import local save to cloud',uploadLocal,'primary',!!metaHold])
  if(legacy)actions.push(['Import save from '+legacy.host,importLegacy,''])
  if(linked)actions.push(['Import linked file',importLinked,''])
  if(manual)actions.push(['Import save file (.json)',pickFile,''])
  actions.push(['Not now',null,'ghost'])
 }else if(!hasCloud&&!hasLocal){
  if(linked){
   title='Existing save file detected'
   body=(linked.res?cloudSummaryTable(linked.res.acc,linked.res.saved,linked.name):
    '<p>Found your linked save file: <b>'+hallEsc(linked.name)+'</b>.</p>')+
    '<p>Your cloud account does not have a save yet. Import this save file into your cloud account?</p>'
   actions.push(['Import linked file',importLinked,'primary',!!metaHold])
   if(manual)actions.push(['Import another file (.json)',pickFile,''])
   actions.push(['Not now',null,'ghost'])
  }else{
   // Manual Compare saves only (automatic login skips this when no browser save exists).
   title='Sync this tab?'
   body='<p>No cloud save yet. Cloud sync will save your progress automatically as you play, or you can import an exported save file or save code.</p>'
   actions.push(['Start sync',uploadLocal,'primary',!!metaHold],
    ['Import save file (.json)',pickFile,''],
    ['Paste save code',pasteCode,''],
    ['Cancel',null,'ghost'])
  }
 }else if(hasCloud&&hasLocal){
  title=manual?'Sync this tab?':'Existing local save detected'
  const cmp=savCompare(cloudRes.acc,account)
  body=savCompareHtml(cloudRes,'Cloud save')+
   (legacy?'<p>An earlier browser save from <b>'+hallEsc(legacy.host)+'</b> was also detected.</p>':'')+
   (linked?'<p>A linked save file (<b>'+hallEsc(linked.name)+'</b>) is also remembered in this browser.</p>':'')+
   '<p>Choose which progress to keep and sync. After importing a local save, you can choose whether to keep or remove the local browser copy.</p>'
  if(cmp<0){
   actions.push(['Import local save to cloud',uploadLocal,'primary',!!metaHold],
    ['Load cloud save',loadCloud,''])
  }else{
   actions.push(['Load cloud save',loadCloud,'primary'],
    ['Import local save to cloud',uploadLocal,'danger',!!metaHold])
  }
  if(legacy)actions.push(['Import save from '+legacy.host,importLegacy,''])
  if(linked)actions.push(['Import linked file',importLinked,''])
  if(manual)actions.push(['Import save file (.json)',pickFile,''])
  actions.push(['Not now',null,'ghost'])
 }else{
  title='Cloud save found'
  body=cloudSummaryTable(cloudRes.acc,cloudRes.saved,'Cloud save')+
   (linked?'<p>A linked save file (<b>'+hallEsc(linked.name)+'</b>) was also detected in this browser.</p>':'')+
   '<p>Load your cloud save onto this device and turn on automatic sync?</p>'
  actions.push(['Load cloud save',loadCloud,'primary'])
  if(linked)actions.push(['Import linked file',importLinked,''])
  if(manual)actions.push(['Import save file (.json)',pickFile,''])
  actions.push(['Not now',null,'ghost'])
 }
 hallDialog(kicker,title,body,actions)
}
function cloudSchedulePrompt(){
 const ctx=cloud.pending
 if(!ctx||ctx.session!==cloud.session||metaHold||cloud.promptTimer)return
 cloud.promptTimer=setTimeout(()=>{
  cloud.promptTimer=0
  const cur=cloud.pending
  const d=$('#hallDialog')
  if(!cur||cur.session!==cloud.session||metaHold||savBusy()||(d&&d.open))return
  cloud.pending=null
  cloudShowDialog(cur,false)
 },80)
}
async function cloudRead(compare){
 const session=cloud.session
 if(!session||cloud.syncing)return
 if(compare)cloudPause()
 try{
  const [{number,progress,revision},linked,legacy]=await Promise.all([cloudRequest(session),cloudDetectLinked(),cloudDetectLegacy()])
  if(cloud.session!==session)return
  cloud.number=number
  const cloudRes=progress?savCheck(JSON.stringify({app:savApp,format:savFormat,data:{[savKeyAcc]:progress}})):null
  if(cloudRes&&!cloudRes.ok){
   cloudStatus(cloudRes.err)
   if(compare)savRefuse(cloudRes.err)
   return
  }
  const hasCloud=!!(cloudRes&&cloudRes.ok)
  const hasLocal=!savEmpty(account)
  const linkedAhead=!!(linked?.res&&savCompare(linked.res.acc,account)>0&&(!cloudRes||savCompare(linked.res.acc,cloudRes.acc)>0))

  // Cloud-only mode (user previously deleted local browser save): seamlessly restore cloud save into memory.
  if(!compare&&!metaHold&&!hasLocal&&!linked&&!legacy&&cloudIsCloudOnlyStored()){
   if(hasCloud){
    account=cloudRes.acc
    if(typeof rankUi==='object'&&Array.isArray(rankUi.pending))rankUi.pending=[]
    cloudEnableCloudOnly(account)
    cloudRemember(session,revision)
    hallChanged()
    cloudStatus(cloudSyncedMessage())
    return
   }
   cloudEnableCloudOnly(account)
   cloudRemember(session,revision)
   cloudStatus(cloudSyncedMessage())
   return
  }

  // No existing browser save, legacy save, or linked file, and no cloud save yet: no import popup needed; enable sync quietly.
  if(!compare&&!metaHold&&!hasCloud&&!hasLocal&&!linked&&!legacy){
   cloudRemember(session,revision)
   cloudStatus(cloudSyncedMessage())
   return
  }

  // Only skip the pop-up on the single reload triggered by clicking "Load cloud save".
  if(!compare&&!linkedAhead&&!legacy&&cloudConsumeJustLoaded(session)){
   let remembered
   try{remembered=JSON.parse(sessionStorage.getItem(cloudResumeKey))}catch{}
   const sameId=!!progress&&(account.sav?.id?account.sav.id===progress.sav?.id:(!progress.sav?.id&&savCompare(progress,account)===0))
   const resumed=remembered?.id===session.id&&remembered.revision===revision&&sameId&&!metaHold
   if(resumed||cloudSameSave(progress)){
    cloudRemember(session,revision)
    cloudStatus(cloudSyncedMessage())
    return
   }
  }
  cloudStatus('Sync is off. Choose which progress to keep.')
  const ctx={session,revision,cloudRes,linked,legacy}
  if(compare){
   if(!savBusy())cloudShowDialog(ctx,true)
   return
  }
  // Show every time the page is opened while an existing browser save, legacy save, or linked file is present (even if already logged in).
  cloud.pending=ctx
  cloudSchedulePrompt()
 }catch(error){cloudError(session,error)}
}

function cloudShowWelcome(){
 if(!cloud.ready||cloud.session||(typeof Clerk!=='undefined'&&Clerk.session)||metaHold||savBusy())return
 const hasLocal=!savEmpty(account)
 const body=hasLocal
  ?'<p>Sign in with Google or email to back up your progress to the cloud and play across devices.</p>'+
   '<p>You already have local progress in this browser — you can import it right after signing in, or keep playing as a guest locally.</p>'
  :'<p>Sign in with Google or email to save your progress to the cloud and play across devices.</p>'+
   '<p>Or play as a guest — your progress will be saved locally in this browser, and you can sign in to sync anytime.</p>'
 cloudMarkGuest()
 cloud.welcomeOpen=true
 hallDialog('Sworn to the End','Sign in or play as guest',body,[
  ['Sign in',()=>Clerk.openSignIn(),'primary'],
  ['Create account',()=>Clerk.openSignUp(),''],
  ['Play as guest (save locally)',null,'ghost']
 ])
}
function cloudScheduleWelcome(){
 if(!cloud.welcomePending||!cloud.ready||cloud.session||(typeof Clerk!=='undefined'&&Clerk.session)||metaHold||cloud.welcomeTimer)return
 cloud.welcomeTimer=setTimeout(()=>{
  cloud.welcomeTimer=0
  const d=$('#hallDialog')
  if(!cloud.welcomePending||!cloud.ready||cloud.session||(typeof Clerk!=='undefined'&&Clerk.session)||metaHold||savBusy()||(d&&d.open))return
  cloudShowWelcome()
 },80)
}

if(typeof hallExt==='object'&&Array.isArray(hallExt.court)){
 hallExt.court.push(()=>{
  if(metaHold)return ''
  if(cloud.session&&cloud.revision===null)return hallBtn('<b>云</b> Sync / import save','cloudCompare','','chip sav-chip')
  if(!cloud.session&&cloud.ready)return hallBtn('<b>云</b> Sign in','cloudIn','','chip sav-chip')
  return ''
 })
}
document.addEventListener('change',e=>{
 if(e.target&&e.target.id==='cloudFile'&&e.target.files?.[0])cloudHandlePickedFile(e.target.files[0])
})
document.addEventListener('close',e=>{
 if(e.target&&e.target.id==='hallDialog'){
  cloud.welcomeOpen=false
  cloudSchedulePrompt()
  cloudScheduleWelcome()
 }
},true)
if(typeof gameOn==='function')gameOn('lobby',()=>{cloudSchedulePrompt();cloudScheduleWelcome()})

Object.assign(hallActs,{
 cloudIn:()=>{cloudMarkGuest();Clerk.openSignIn()},
 cloudUp:()=>{cloudMarkGuest();Clerk.openSignUp()},
 cloudAccount:()=>Clerk.openUserProfile(),
 cloudOut:()=>{
  cloudPause()
  cloudMarkGuest()
  Clerk.signOut().catch(()=>cloudStatus('Sign-out failed. Please retry.'))
 },
 cloudCompare:()=>cloudRead(true)
})
function cloudScript(src,key){
 return new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.crossOrigin='anonymous'
  if(key)script.dataset.clerkPublishableKey=key
  script.src=src
  script.onload=resolve
  script.onerror=reject
  document.head.appendChild(script)
 })
}
async function cloudStart(){
 if(!/^https?:$/.test(location.protocol)||!['/','/index.html'].includes(location.pathname))return
 const config=await fetch('/api/config').then(r=>r.ok?r.json():null).catch(()=>null)
 if(!config?.key)return
 cloud.legacyBridge=config.legacyBridge||null
 try{
  await cloudScript(config.issuer+'/npm/@clerk/ui@1/dist/ui.browser.js')
  await cloudScript(config.issuer+'/npm/@clerk/clerk-js@6/dist/clerk.browser.js',config.key)
  await Clerk.load({ui:{ClerkUI:window.__internal_ClerkUICtor}})
  cloud.ready=true
  cloudStatus('Sign in to save across devices, or play as guest locally.')
  Clerk.addListener(({session})=>{
   if(session?.id===cloud.session?.id)return
   if(cloud.session)cloudPause()
   cloud.session=session
   cloud.number=null
   if(session){
    cloud.welcomePending=false
    clearTimeout(cloud.welcomeTimer);cloud.welcomeTimer=0
    cloudClearGuest()
    if(cloud.welcomeOpen){cloud.welcomeOpen=false;hallCloseDialog()}
    cloudStatus('Checking cloud save…')
    cloudRead(false)
   }else{
    if(cloud.cloudOnly||cloudIsCloudOnlyStored()){
     cloudDisableCloudOnly()
     cloudDeleteLocalKeys()
     account=metaFresh()
     if(typeof rankUi==='object'&&Array.isArray(rankUi.pending))rankUi.pending=[]
     hallChanged()
    }
    cloudStatus('Signed out. Local saves are active for guest play.')
   }
  })
  if(!cloud.session&&!Clerk.session){
   if(cloudIsCloudOnlyStored())cloudDisableCloudOnly()
   if(!cloudGuestChosen()){
    cloud.welcomePending=true
    cloudScheduleWelcome()
   }
  }
 }catch{cloudStatus('Sign-in unavailable. You can still play locally. Reload to retry.')}
}
cloudStart()
