// An item has its own storage key. A tab writes only fields it edited.
const profileId=document.body.dataset.profile||'local', prefix=document.body.dataset.audit?'stream-test:'+document.body.dataset.audit+':':'prep3:'+profileId+':'
const syncKey='sync:'+profileId,importKey='legacy:'+profileId
const buckets=['done','marks','draft','errors','scores','rubrics','status','steps','story','sim','started','testDone','revealed','responses']
for(const b of buckets)p[b]??={}
const uid=()=>crypto.randomUUID()
let localProblem=false,busy=false,syncTimer,refreshTimer,cloudMessage='',lastStamp=0
function storageAlert(){
 localProblem=true
 if(!$('#storeWarning'))document.body.insertAdjacentHTML('afterbegin','<div class=notice role=alert id=storeWarning>Storage unavailable. Keep this tab open and copy your work before leaving.</div>')
}
function pack(){
 const data={name:p.name,exam:p.exam}
 for(const b of buckets)for(const [key,value] of Object.entries(p[b]))data[b+'_'+key]=value
 for(const b of ['tests','logs'])for(const entry of p[b]){entry.uid??=uid();data[b+'_'+entry.uid]=entry}
 return Object.fromEntries(Object.entries(data).filter(([,v])=>v!==undefined).map(([k,v])=>[k,JSON.stringify(v)]))
}
function applyField(field,payload){
 if(field==='steps_undefined'){if(p.steps['watch-31-0']!==undefined)return;field='steps_watch-31-0'}
 const v=JSON.parse(payload)
 if(field==='name'){p.name=v||'Student';return}
 if(field==='exam'){p.exam=v;return}
 const j=field.indexOf('_'),b=field.slice(0,j),key=field.slice(j+1)
 if(b==='tests'||b==='logs'){
  if(v&&!p[b].some(x=>x.uid===key))p[b].push(v)
 }else if(buckets.includes(b)&&/^[a-z0-9_-]+$/i.test(key)){
  if(v==null)delete p[b][key];else p[b][key]=v
 }
}
function readRows(){
 let rows=[]
 for(let i=0;i<localStorage.length;i++){let k=localStorage.key(i);if(k?.startsWith(prefix))rows.push(JSON.parse(localStorage.getItem(k)))}
 return rows
}
try{
 const rows=readRows().sort((a,b)=>a.stamp.localeCompare(b.stamp))
 for(const r of rows){lastStamp=Math.max(lastStamp,Number(r.stamp.slice(0,13)));applyField(r.field,r.payload)}
}catch{storageAlert()}
let baseline=pack()
function save(browsing=false){
 // Browsing a different day must not replace the last lesson the student worked on.
 if(!browsing&&route==='lesson'&&bySession(id)&&!reviewed(bySession(id)))p.started.resume=Number(id)
 const data=pack()
 try{
  for(const field of new Set([...Object.keys(baseline),...Object.keys(data)])){
   if(data[field]===baseline[field])continue
   lastStamp=Math.max(Date.now(),lastStamp+1)
   const r={field,pending:field!=='exam',stamp:lastStamp+'-'+uid(),payload:data[field]??'null'}
   localStorage.setItem(prefix+field,JSON.stringify(r))
  }
  baseline=data
  if(enabled())syncLabel('Saving…')
  queueSync()
 }catch{storageAlert()}
}
function receive(row){
 lastStamp=Math.max(lastStamp,+row.stamp.slice(0,13))
 applyField(row.field,row.payload)
 if(row.payload==='null')delete baseline[row.field];else baseline[row.field]=row.payload
 clearTimeout(refreshTimer)
 refreshTimer=setTimeout(()=>{
  if(!$('dialog').open&&['today','course','day','saved','retry','exam'].includes(route))render()
 },80)
}
window.addEventListener('storage',e=>{
 if(e.key?.startsWith(prefix)&&e.newValue&&localStorage.getItem(e.key)===e.newValue)receive(JSON.parse(e.newValue))
})
let cursor=-1,retries=0,retryTimer,ready=false
function enabled(){return !localProblem&&profileId!=='local'&&profileId!=='guest'&&localStorage.getItem(syncKey)!=='off'}
function queueSync(){
 if(!enabled())return
 clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,450)
}
function syncLabel(message){
 cloudMessage=message
 for(const id of ['#cloudLabel','#syncStatus'])if($(id))$(id).textContent=message
}
const syncHeaders={'X-Prepp-Profile':profileId,'Content-Type':'application/json'}
const pendingRows=()=>readRows().filter(r=>r.field!=='exam'&&r.pending)
async function syncRequest(path,opts={}){
 const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),15000)
 try{
  const response=await fetch(path,{cache:'no-store',headers:syncHeaders,signal:abort.signal,...opts})
  if(!response.ok)throw Object.assign(Error(),{status:response.status})
  return await response.json()
 }finally{clearTimeout(timeout)}
}
function markSaved(row){
 const key=prefix+row.field,local=JSON.parse(localStorage.getItem(key)||'null')
 if(local?.stamp===row.stamp&&local.pending){
  delete local.pending
  localStorage.setItem(key,JSON.stringify(local))
 }
}
async function syncNow(){
 if(!enabled())return
 if(busy){queueSync();return}
 busy=true;clearTimeout(retryTimer)
 try{
  syncLabel('Syncing…')
  const remote=await syncRequest('/api/study-sync?since='+cursor)
  if(!enabled())return
  const index=new Map(remote.map(r=>[r.field,r]))
  for(const row of remote){
   const old=JSON.parse(localStorage.getItem(prefix+row.field)||'null')
   if(!old||old.stamp<row.stamp){
    if(old?.pending&&old.payload!==row.payload){
     // Preserve an unsent edit when a newer copy wins across devices.
     localStorage.setItem('recovery:'+profileId+':'+old.stamp,JSON.stringify(old))
    }
    localStorage.setItem(prefix+row.field,JSON.stringify(row));receive(row)
   }else if(old.stamp===row.stamp)markSaved(old)
  }
  if(!ready){
   // Upgrade legacy unsent rows after comparing with the full account snapshot.
   for(const r of readRows()){
    if(r.field!=='exam'&&(!index.has(r.field)||index.get(r.field).stamp<r.stamp)){
     r.pending=true;localStorage.setItem(prefix+r.field,JSON.stringify(r))
    }
   }
   ready=true
  }
  for(const r of remote)cursor=Math.max(cursor,r.revision??0)
  cursor=Math.max(0,cursor)
  const changed=pendingRows()
  while(changed.length&&enabled()){
   const batch=changed.splice(0,10)
   const result=await syncRequest('/api/study-sync',{method:'POST',body:JSON.stringify(batch)})
   if(!result.saved)throw Error()
   if(result.unchanged){cursor=-1;queueSync();break}
   for(const r of batch)markSaved(r)
  }
  retries=0
  if(enabled()&&pendingRows().length){syncLabel('Saving…');queueSync()}
  else syncLabel(enabled()?'Saved to account':'Sync paused')
 }catch(e){
  if(!enabled())return
  if([401,403,409].includes(e.status)){
   syncLabel('Saved here · Sign in again to sync')
   return
  }
  syncLabel('Saved here · Retrying sync')
  retryTimer=setTimeout(syncNow,Math.min(60000,1500*2**Math.min(6,retries++))+Math.random()*500)
 }finally{busy=false}
}
function toggleCloud(){
 localStorage.setItem(syncKey,enabled()?'off':'on')
 if(enabled()){cursor=-1;syncNow()}else syncLabel('Sync paused')
 $('#toggleCloud').textContent=enabled()?'Pause sync':'Enable sync'
}
window.addEventListener('online',queueSync)
window.addEventListener('focus',queueSync)
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)return queueSync()
 if(!enabled())return
 const batch=pendingRows().slice(0,50)
 if(!batch.length)return
 const body=JSON.stringify(batch)
 if(new Blob([body]).size<60000)fetch('/api/study-sync',{method:'POST',headers:syncHeaders,body,keepalive:true}).catch(()=>{})
})
function downloadRecovery(){
 const entries=Object.keys(localStorage).filter(k=>k.startsWith('recovery:'+profileId+':')).map(k=>JSON.parse(localStorage[k]))
 const el=document.createElement('a')
 el.href=URL.createObjectURL(new Blob([JSON.stringify(entries,null,2)],{type:'application/json'}))
 el.download='prepp-recovered-edits.json';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),5000)
}
function hasGuest(){return profileId!=='guest'&&Object.keys(localStorage).some(k=>k.startsWith('prep3:guest:'))}
function legacyAvailable(){return !localProblem&&(localStorage.prepp20v4||hasGuest())&&!localStorage.getItem(importKey)}
function importLegacy(){
 if(hasGuest()){
  for(const key of Object.keys(localStorage).filter(k=>k.startsWith('prep3:guest:'))){
   const r=JSON.parse(localStorage[key])
   if(r.field!=='exam'&&!localStorage.getItem(prefix+r.field))applyField(r.field,r.payload)
  }
 }
 const old=JSON.parse(localStorage.prepp20v4||'{}')
 for(let b of buckets)for(let [key,value] of Object.entries(old[b]||{}))if(key!=='vestimate'&&p[b][key]===undefined)p[b][key]=value
 if(old.name&&old.name!=='Nikunj'&&p.name==='Student')p.name=old.name
 for(let t of old.tests||[]){t.uid??=uid();if(t.day)p.testDone[t.day]=t.uid;p.tests.push(t)}
 p.logs.push(...(old.logs||[]))
 for(let x of Object.keys(old.done||{}))if(!p.status[x])p.status[x]='Completed'
 for(let d of days)for(let t of d.tasks)if(!t.timerMinutes)for(let x of t.items)if(old.done?.[x]||old.steps?.[d.day+'-'+x])p.steps[d.day+'-'+x]=true
 save();if(!localProblem)localStorage.setItem(importKey,'yes')
 $('dialog').close();render()
}
function legacyControls(){return legacyAvailable()?'<div class=notice>Older study records found in this browser. Import only if they belong to you. '+btn('Import my progress','importLegacy()','outline')+'</div>':''}
function cloudControls(){
 if(profileId==='guest')return '<hr><small>Guest progress stays on this browser. After sign-in, import your guest work from Profile.</small><a class="outline mt" target="_top" href="/?access=signin">Sign in to Prepp</a>'

 const recovered=!localProblem&&Object.keys(localStorage).some(k=>k.startsWith('recovery:'+profileId+':'))
 return profileId==='local'?'':(recovered?'<button class=outline onclick="downloadRecovery()">Download conflicting edits</button>':'')+'<hr><a class=red target=_top href="/">Manage account</a><br><b>Account sync</b><small id=cloudLabel aria-live=polite>'+esc(cloudMessage||(enabled()?'Sync enabled':'Device only'))+'</small><div class="flex wrap mt"><button type=button id=toggleCloud class=outline onclick="toggleCloud()">'+(enabled()?'Pause sync':'Enable sync')+'</button><button class=red onclick="if(enabled())syncNow();else syncLabel(\'Enable sync first\')">Sync now</button></div>'
}
function insights(){
 const stats=new Map()
 for(const l of p.logs.filter(x=>x.graded)){
  let key=get(l.x)?.topic||names[l.x[0]],v=stats.get(key)||{ok:0,n:0}
  v.ok+=Number(l.ok);v.n++;stats.set(key,v)
 }
 const missed=Object.keys(p.errors)
 return '<hr><h3>Topic accuracy</h3><small>Correct attempts / all graded attempts</small>'+([...stats].sort((a,b)=>a[1].ok/a[1].n-b[1].ok/b[1].n).map(([topic,s])=>'<div class=between><small>'+esc(topic)+'</small><b>'+s.ok+'/'+s.n+'</b></div>').join('')||'<p>Complete a graded question to see details.</p>')+(missed.length?'<hr><h3>Review next</h3>'+missed.slice(0,3).map(x=>'<a class=row href="#task/'+x+'" onclick="this.closest(\'dialog\').close()">'+esc(title(x))+'</a>').join(''):'')
}
