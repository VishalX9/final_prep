function exposure(m){return m.seen?'<p>'+[false,true].map(v=>{let n=m.seen.filter(x=>x===v).length;return n?(v?'Previously seen':'New questions')+' · '+m.set.filter((x,i)=>m.seen[i]===v&&m.answers[i]===get(x).correct_option_index).length+' / '+n:''}).filter(Boolean).join(' &nbsp; | &nbsp; ')+'</p>':''}
function correction(){
 if(!p.done[id]){credit(id);p.errors[id]=true;p.status[id]='Reviewed';p.revealed[id]=true}
 save();$('#finish').innerHTML=(p.done[id]?'Already solved':'Reviewed · saved for revision')+next()
}
function profile(){
 let el=$('dialog');el.innerHTML='<a href=/ class=back>← Prepp home &amp; pass</a><div class=between><h2>Student profile</h2>'+btn(icon('x'),'this.closest("dialog").close()'.replaceAll('"',"'"),'')+'</div><form onsubmit="event.preventDefault();p.name=this.elements[0].value.trim()||p.name;save();this.closest(\'dialog\').close();render()"><label>First name<input required maxlength=20 value="'+esc(p.name==='Student'?'':p.name)+'"></label><small>Account sync saves your work across devices unless paused. Active timed assessments stay on this device.</small><button class="primary mt">Save changes</button></form>'+cloudControls()+legacyControls()+insights();icons();el.showModal()
}
function guidesPage(){
 return back('syllabus','Syllabus')+head('Interview guides','These accounts describe individual interviews. Your rounds may vary.')+join(['BlackRock','EY','ZS'].map((name,i)=>'<section class=card><div class=between><h2>'+name+'</h2><a class=outline target=_blank href="'+name.toLowerCase()+'.pdf">Open guide</a></div>'+item('i'+(i*2))+item('i'+(i*2+1))+'</section>'))
}
function mocks(){
 let t=route=='checkpoint'?days[id-1]?.tasks.find(x=>x.timerMinutes):null
 return back(t?'day/'+id:'syllabus',t?'Back to lesson':'Syllabus')+head(t?t.label:'Timed assessments','The timer keeps running if you leave. Skipped questions count as missed.')+'<div class=card>'+(p.exam?link('exam','Resume active test','primary'):t?'<p>'+t.items.length+' questions · '+t.timerMinutes+' minutes'+'</p>'+btn('Start timed test','begin(0,'+id+')'):join([5,15,30,100,...extra.mockTests].map((v,i)=>btn(tile('timer')+'<div class=grow>'+(i<4?'Arithmetic':esc(v.title)+' · Analytics')+'<small>'+(v.questionIds?.length||v)+' questions · '+([7,20,40,135][i]||v.durationSeconds/60)+' min</small></div>Start','begin('+i+')','row'))))+'</div>'+join(p.tests.map((t,i)=>row('report/'+t.uid,t.date,t.score+' / '+t.set.length,'timer')))
}
function begin(i,d){
 if(p.exam)return
 let t=d&&days[d-1].tasks.find(x=>x.timerMinutes),mock=extra.mockTests[i-4],set=t?t.items:mock?mock.questionIds.map(x=>'a'+(Number(x.slice(1))-1)):ids('h').sort(()=>Math.random()-.5).slice(0,[5,15,30,100][i])
 p.exam={set,day:d,i:0,answers:{},end:now()+1000*(t?t.timerMinutes*60:mock?mock.durationSeconds:[7,20,40,135][i]*60)}
 save();location.hash='exam'
}
let from='',prev='',searchText='',filterLevel=''
let currentTask=null
const back=(h,s)=>link(h,icon('chevron-left')+esc(s),'back'),num=n=>String(n).padStart(2,'0')
const phaseNames=['SQL','Guesstimates & cases','Python, DSA, ML, AI & statistics','Résumé & interviews']
// Keep saved session IDs and bookmarks stable when inserting new lessons.
const bySession=n=>track.find(x=>x.session===Number(n)),position=x=>track.indexOf(x)+1
// A completed legacy AI session covers the six lessons until individually revisited.
const reviewed=x=>!!(p.steps['session-'+x.session]??(x.unit&&p.steps['session-26']&&!p.steps.aiSeparate)),pending=()=>{const last=bySession(p.started.resume);return last&&!reviewed(last)?last:track.find(x=>!reviewed(x))},progress=xs=>xs.filter(reviewed).length
const beforePractice=x=>x.videos.filter(c=>!c.after)
const watchMins=x=>Math.round(beforePractice(x).filter(c=>!c.optional).reduce((m,c)=>m+(c.suggested_limit_minutes||(c.stop_seconds-c.start_seconds)/60),0))
const watchLabel=x=>beforePractice(x).some(v=>v.display==='Full video')?beforePractice(x).length+' videos':watchMins(x)+' min of video'
const resumeAt=x=>x.phase===4?'':beforePractice(x).some(c=>p.steps[c.key])&&beforePractice(x).some(c=>!c.optional&&!p.steps[c.key])?'/watch':x.external_practice.some(c=>p.steps[c.key])||p.draft['lesson-'+x.session]||beforePractice(x).some(c=>p.steps[c.key])?'/practice':''
function studyClip(c){
 const label=esc(c.focus),key=esc(c.key),seen=!!p.steps[c.key]
 return '<div data-stop="'+(c.stop_seconds||'')+'" class="sourceRow clipRow '+(seen?'viewed':'')+'"><div class="clipInfo"><b>'+label+'</b><small>'+esc(c.source)+' · '+esc(c.display)+'</small></div><div class="clipActions"><button class="playClip" aria-expanded="false" aria-label="Play here · '+label+'" onclick="openClip(this)">'+icon('circle-play')+'Play here</button><a href="'+esc(c.url)+'" target="_blank" rel="noopener noreferrer" aria-label="Open on YouTube · '+label+'">YouTube '+icon('external-link')+'</a><label><input type=checkbox aria-label="Mark '+label+' reviewed" data-key="'+key+'" onchange="tick(this)" '+(seen?'checked':'')+'>Watched</label></div></div>'
}
let ytLoad,stopStream
function ytReady(){
 if(window.YT?.Player)return Promise.resolve(window.YT)
 if(!ytLoad)ytLoad=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src='https://www.youtube.com/iframe_api'
  script.onerror=()=>{ytLoad=null;script.remove();reject(Error('Could not load YouTube'))}
  window.onYouTubeIframeAPIReady=()=>resolve(window.YT)
  document.head.append(script)
 })
 return ytLoad
}
function monitorClip(frame,start){
 const row=frame.parentElement
 const box=document.createElement('div')
 box.className='streamInfo'
 const msg=document.createElement('span')
 msg.setAttribute('role','status')
 msg.textContent='Connecting to YouTube…'
 const replay=document.createElement('button')
 replay.className='outline'
 replay.textContent='Retry from start'
 replay.onclick=()=>{const button=row.querySelector('.playClip');closeClip();openClip(button)}
 box.append(msg,replay)
 const audit=document.body.dataset.audit
 const report=document.createElement('output')
 if(audit)box.append(report)
 row.append(box)
 let player,stopped=false,first=null,last=null,timer,playing=false,problem='',state='Connecting'
 const expected=new URL(frame.src).pathname.split('/').pop()
 function update(){
  if(stopped)return
  if(!frame.isConnected){dispose();return}
  if(player?.getCurrentTime&&player.getPlayerState()===1){
   const t=player.getCurrentTime()
   if(Number.isFinite(t)){
    const resource=row.querySelector('[data-key]')?.dataset.key
    if(resource && route==='lesson' && Math.floor(t/15)!==row.lastSaved){
     row.lastSaved=Math.floor(t/15)
     const seconds=Math.floor(t)
     p.started['video-'+resource]=seconds
     save(true)
     fetch('/api/me/activity',{method:'POST',headers:{'Content-Type':'application/json','X-Prepp-User':profileId},body:JSON.stringify({lesson:'session-'+id,resource,seconds})}).catch(()=>{})
    }
    first??=t
    last=t
    if(!playing&&last-first>=2){
     playing=true
     msg.textContent=Math.abs(first-start)>2?'Playback started away from the requested point. Retry to return to the chapter.':'Playing from the selected chapter.'
    }
   }
  }
  if(audit)report.textContent=JSON.stringify({guest:audit,video:expected,start,first,last,state,problem})
 }
 function issue(message){problem=message;msg.textContent=message;update()}
 const deadline=setTimeout(()=>{
  if(!playing&&!problem&&state!=='Paused')issue('Video has not started. Press play in the player, retry, or open YouTube above at the same timestamp.')
 },15000)
 function dispose(){
  if(stopped)return
  stopped=true;clearTimeout(deadline);clearInterval(timer);box.remove()
  if(player?.destroy)player.destroy()
 }
 stopStream=dispose
 timer=setInterval(update,250)
 ytReady().then(YT=>{
  if(!frame.isConnected||stopped)return
  player=new YT.Player(frame,{events:{
   onReady:e=>{if(stopped)return;state='Ready';if(audit)e.target.mute();update()},
   onStateChange:e=>{
    if(stopped)return
    state=({'-1':'Waiting',0:'Ended',1:'Playing',2:'Paused',3:'Buffering',5:'Ready'})[e.data]||'Waiting'
    if(e.data===1){problem='';msg.textContent='Playing';update()}
    else if(!problem)msg.textContent=state==='Waiting'?'Press play in the YouTube player.':state
   },
   onAutoplayBlocked:()=>issue('Automatic playback was blocked. Press play inside the video.'),
   onError:e=>{
    const reason=({2:'Invalid video ID',5:'Browser playback error',100:'Video removed or private',101:'Embedding disabled',150:'Embedding disabled',153:'YouTube could not identify this page'})[e.data]||'Playback error'
    issue(reason+' ('+e.data+'). Open YouTube above or retry.')
   }
  }})
 }).catch(()=>{if(!stopped)issue('Player controls unavailable. Press play inside the video or open YouTube above.')})
 update()
}

function closeClip(){
 const frame=document.querySelector('.clipFrame')
 if(!frame)return
 const button=frame.parentElement.querySelector('.playClip')
 button.setAttribute('aria-expanded','false')
 button.innerHTML=icon('circle-play')+'Play here'
 button.setAttribute('aria-label','Play here · '+frame.title)
 stopStream?.();stopStream=null;frame.remove()
}
function openClip(button){
 const row=button.closest('.clipRow'),wasOpen=!!row.querySelector('iframe')
 closeClip()
 if(!wasOpen){
  document.querySelector('.arrayDemo video')?.pause()
  const link=new URL(row.querySelector('a').href)
  const frame=document.createElement('iframe')
  frame.className='clipFrame'
  frame.title=row.querySelector('b').textContent
  const u=new URL('https://www.youtube.com/embed/'+link.searchParams.get('v'))
  u.searchParams.set('start',parseInt(link.searchParams.get('t'),10)||0)
  const key=row.querySelector('[data-key]')?.dataset.key
  const resume=p.started['video-'+key]
  if(key && Number.isFinite(resume) && !p.steps[key] && resume>Number(u.searchParams.get('start')) && (!row.dataset.stop || resume+5<Number(row.dataset.stop)))u.searchParams.set('start',resume)
  if(row.dataset.stop)u.searchParams.set('end',row.dataset.stop)
  u.searchParams.set('enablejsapi','1')
  u.searchParams.set('origin',location.origin)
  if(document.body.dataset.audit)u.searchParams.set('mute','1')
  u.searchParams.set('playsinline','1')
  u.searchParams.set('autoplay','1')
  frame.allow='autoplay; encrypted-media; picture-in-picture; fullscreen'
  frame.allowFullscreen=true
  frame.referrerPolicy='strict-origin-when-cross-origin'
  frame.src=u.href
  row.append(frame)
  monitorClip(frame,Number(u.searchParams.get("start")))
  button.setAttribute('aria-expanded','true')
  button.setAttribute('aria-label','Close player · '+frame.title)
  button.innerHTML=icon('x')+'Close player'
  row.scrollIntoView({block:'nearest'})
 }
 icons()
}
const demoLabels=['Indexing','Largest value','Sorted order']
function arrayMovie(n){
 return '<video controls playsinline preload="auto" onplay="closeClip();icons()" aria-label="Prepp walkthrough · '+demoLabels[n-1]+'"><source src="scan-'+n+'.mp4" type="video/mp4"><source src="scan-'+n+'.webm" type="video/webm"></video>'
}
function arrayDemo(){
 return '<section class="card part arrayDemo"><div class="between wrap"><h2>Arrays in 3 short videos</h2><span class="counter">Prepp · 24s each</span></div><small>Silent walkthroughs. Select a topic, then press play. The full YouTube lessons follow below.</small><div class="demoTabs">'+demoLabels.map((t,i)=>'<button aria-pressed="'+(i===0)+'" onclick="selectDemo('+(i+1)+')">'+(i+1)+' · '+t+'</button>').join('')+'</div><div class="demoScreen">'+arrayMovie(1)+'</div></section>'
}
function selectDemo(n){
 closeClip()
 document.querySelectorAll('.demoTabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i+1===n)))
 const screen=document.querySelector('.demoScreen')
 screen.innerHTML=arrayMovie(n)
 screen.querySelector('video').play().catch(()=>{})
}

function lessonReturn(){return /^lesson\/\d+/.test(from)?'lesson/'+from.split('/')[1]+'/practice':''}
function taskBack(){if(from==='oa')return back('oa','OA Prep');return lessonReturn()?back(lessonReturn(),'Back to lesson'):back(from||'bank/'+k,from==='syllabus'?'Syllabus':from==='saved'?'Saved items':from==='retry'?'Retry mistakes':names[k])}
function next(){
 if(from==='oa')return oaNext()
 let xs=lessonReturn()?bySession(from.split('/')[1]).existing_activities.map(x=>x.id):k==='h'?ids('h').filter(x=>!filterLevel||from!=='bank/h'||get(x).topic===filterLevel):[]
 let i=xs.indexOf(id),n=i>=0?xs[i+1]:null
 return '<div class="flex wrap mt">'+link(lessonReturn()||from||'bank/'+k,lessonReturn()?'Return to lesson':'Return to practice',n?'outline':'primary')+(n?link('task/'+n+(lessonReturn()?'/lesson-'+from.split('/')[1]:''),'Next '+(k==='h'?'question':'activity')+icon('arrow-right'),'primary'):'')+'</div>'
}
const lessonLink=x=>'lesson/'+x.session
function sessionRow(x){
 let ok=reviewed(x)
 return link(lessonLink(x),'<span class="stepNo '+(ok?'passed':pending()===x?'live':'')+'">'+(ok?icon('check'):num(position(x)))+'</span><div class=grow><b>'+esc(x.title)+'</b><small>'+esc(x.subphase_name)+' · '+(ok?'Completed':'Lesson '+position(x))+(x.session===49?' · 3 short videos + 3 YouTube lessons':x.videos.length?' · '+x.videos.length+(x.videos.length===1?' video':' videos'):'')+'</small></div>'+icon('chevron-right'),'row')
}
function lessonChart(){
 const total=track.length,done=progress(track),percent=Math.round(done*100/total)
 return '<div class="completion"><div class="pie" role="img" aria-label="'+done+' of '+total+' lessons complete, '+percent+' percent" style="--fill:'+done*360/total+'deg"><strong>'+percent+'%</strong></div><div><b>'+done+' of '+total+' lessons</b><small>'+(done===total?'All lessons complete':(total-done)+' left to complete')+'</small></div></div>'
}
function home(){
 const x=pending(),list=x?[x]:[]
 const action=x&&p.started['path-'+x.session]?'Continue lesson':'Start lesson'
 const greeting=p.name==='Student'?'Your dashboard':'Welcome, '+esc(p.name)
 const headLine='<div class="between welcome"><h1>'+greeting+'</h1></div>'
 const banner='<section class=banner><img src="stairs.svg" alt=""><div><div class=eyebrow><strong>'+(x?'Lesson '+num(position(x))+' of '+track.length:'All lessons complete')+'</strong><span>'+(x?'Phase '+x.phase+' · '+phaseNames[x.phase-1]:'All four phases')+'</span></div><h1>'+(x?esc(x.title):'Roadmap complete')+'</h1><div class=meta>'+(x?esc(x.subphase_name):'Ready for revision')+'</div>'+link(x?lessonLink(x)+resumeAt(x):'course',icon(x?'play':'trophy')+(x?action:'Review roadmap'),'primary')+'</div></section>'
 let focus='<section class="card tasks"><h2>'+(x?'In this lesson':'Keep practising')+'</h2>'+(x?'':oaRow()+row('retry','Retry mistakes','Review questions you missed','rotate-ccw'))
 for(let t of list){
  if(t===x){
   if(list.length>1)focus+='<h4 class=groupTitle>'+esc(t.title)+'</h4>'
   const root=lessonLink(t)+'/'
   const clips=beforePractice(t).filter(c=>!c.optional)
   if(t.phase===4)focus+=row(lessonLink(t),t.title,t.session===37?'Choose a build and open the sample résumé':'Read the original interview PDF','briefcase-business')
   else if(t.unit)focus+=row(root+'watch',t.title,'AI '+(t.ai+1)+' of 6 · '+watchMins(t)+' min of video · One quick check','circle-play')
   else if(clips.length)focus+=row(root+'watch',clips.length===1?'Watch the clip':'Watch selected clips',clips.filter(c=>p.steps[c.key]).length+' of '+clips.length+' watched · '+watchLabel(t),'circle-play')
   focus+=row(root+'practice',t.session===31?'Explore an example':'Try the exercise',t.external_practice.length?t.external_practice.filter(c=>p.steps[c.key]).length+' of '+t.external_practice.length+' attempted · External practice':t.phase===2?'Guided practice · Ungraded':'Apply what you learned','pencil-line')
   focus+=row(root+'review','Check your understanding','Explain your answer and finish the lesson','list-checks')
  }else focus+=sessionRow(t)
 }
 let side='<aside class="card journey"><h2>Lesson progress</h2>'+lessonChart()+phaseNames.map((title,i)=>{let xs=track.filter(t=>t.phase===i+1);return link('course/'+(i+1),'<span>'+esc(title)+'</span><b>'+progress(xs)+' / '+xs.length+'</b>','phaseLine')}).join('')+'</aside>'
 return headLine+banner+'<div class=grid>'+focus+'</section>'+side+'</div><div class=shortcuts>'+link('oa',icon('calculator')+'OA Prep')+link('retry',icon('rotate-ccw')+'Retry mistakes')+link('course/4',icon('briefcase-business')+'Résumé & interviews')+'</div>'
}
function course(){
 const cur=Number(id)||pending()?.phase||1
 return '<h1>Roadmap</h1><p class=muted>Study at your own pace. Mark each lesson complete to update your progress.</p>'+phaseNames.map((name,i)=>{
  const xs=track.filter(x=>x.phase===i+1)
  const topics=[...new Set(xs.map(x=>x.subphase))]
  return '<details class="card phase" '+(cur===i+1?'open':'')+'><summary><span class="phaseNum">0'+(i+1)+'</span><div class=grow><h2>'+esc(name)+'</h2><small>'+progress(xs)+' of '+xs.length+' lessons complete</small></div>'+icon('chevron-down')+'</summary>'+topics.map(key=>{
   const group=xs.filter(x=>x.subphase===key)
   return '<h3 class=groupTitle>'+esc(group[0].subphase_name)+'</h3>'+group.map(sessionRow).join('')
  }).join('')+(i===2?oaRow():'')+'</details>'
 }).join('')
}
function toggleSession(n){
 if(n===37&&!reviewed(bySession(37))&&!projectReady()){
  const notice=$('#projectNotice')
  notice.textContent='Choose one project, confirm the three steps and write your résumé bullet before marking this lesson reviewed.'
  notice.scrollIntoView({block:'center'});return
 }
 let key='session-'+n
 const target=bySession(n),was=reviewed(target)
 if(target.unit&&!p.steps.aiSeparate){
  if(p.steps['session-26'])for(const a of aiLessons)p.steps['session-'+a.session]??=true
  p.steps.aiSeparate=true
 }
 p.steps[key]=!was;save()
 if(!p.steps[key])return render()
 let x=track.slice(position(bySession(n))).find(x=>!reviewed(x))||pending()
 if(n===30)location.hash='oa'
 else if(x)location.hash=lessonLink(x)
 else location.hash='today'
}
function tick(box){p.steps[box.dataset.key]=box.checked;save();box.closest('.sourceRow').classList.toggle('viewed',box.checked)}
function external(s,t,key){
 let marked=!!p.steps[key],url=s.url
 return '<div class="sourceRow '+(marked?'viewed':'')+'"><input aria-label="Mark '+esc(s.focus||s.label)+' reviewed" type=checkbox data-key="'+key+'" onchange="tick(this)" '+(marked?'checked':'')+'><a target="_blank" rel="noopener noreferrer" href="'+esc(url)+'"><div class=grow><b>'+esc(s.focus||s.label)+'</b><small>'+esc(t)+'</small></div>'+(s.display?'<span class=stamp>'+esc(s.display)+'</span>':'')+icon('external-link')+'</a></div>'
}
const aiChoice=i=>p.draft['ai26-answer-'+i]
const aiDone=(part,i)=>String(part.correct)===aiChoice(i)
const aiLessons=track.filter(a=>a.unit)
function aiFeedback(part,i){
 if(aiChoice(i)==null)return ''
 return '<b>'+(aiDone(part,i)?'Correct. ':'Try again. ')+'</b>'+esc(part.why)
}
function chooseAI(i,j){
 const part=aiLessons[i].unit,box=document.getElementById('ai-'+i)
 p.draft['ai26-answer-'+i]=String(j);save()
 box.querySelectorAll('.aiChoices button').forEach((b,k)=>b.setAttribute('aria-pressed',String(k===j)))
 box.querySelector('[role=status]').innerHTML=aiFeedback(part,i)
 box.querySelector('.aiNumber').textContent=aiDone(part,i)?'✓':num(i+1)
 document.getElementById('aiCount').textContent=aiDone(part,i)?'Check passed':'Try the check'
}
function aiCourse(x){
 const part=x.unit,i=x.ai,extra=x.videos.filter(c=>c.optional)
 return '<section class="card part" id=watch><div class="between wrap"><h2>AI lesson '+(i+1)+' of 6</h2><span class=counter>'+watchMins(x)+' min of video</span></div>'+
 '<small>CampusX · Watch just the time range shown, then try the question.</small>'+x.videos.filter(c=>!c.optional).map(studyClip).join('')+
 '<div class="aiUnit" id=ai-'+i+'><dl>'+part.items.map(([name,desc])=>'<dt>'+esc(name)+'</dt><dd>'+esc(desc)+'</dd>').join('')+'</dl>'+
 '<div class="between wrap"><b><span class=aiNumber>'+(aiDone(part,i)?'✓':num(i+1))+'</span> Quick check</b><small id=aiCount>'+(aiDone(part,i)?'Check passed':'Try the check')+'</small></div>'+
 '<div class=aiChoices><b>'+esc(part.question)+'</b>'+part.choices.map((c,j)=>'<button aria-pressed="'+(aiChoice(i)===String(j))+'" onclick="chooseAI('+i+','+j+')">'+esc(c)+'</button>').join('')+'<div role=status>'+aiFeedback(part,i)+'</div></div></div>'+
 (extra.length?fold('Optional CampusX deep dive',extra.map(studyClip).join('')):'')+'</section>'
}
function projectVideo(a){
 const end=a.display.split('–').pop().trim().split(':').reduce((n,x)=>60*n+Number(x),0)
 return studyClip({...a,source:'Sheryians AI School',stop_seconds:end})
}
function projectCard(x){
 const a=x.project
 return '<section class="card part"><small class=overline>Project option · Sheryians AI School</small><h2>'+esc(a.focus)+'</h2><p>'+esc(a.goal)+'</p>'+
 projectVideo(a)+
 '<small>Complete one project for your Phase 4 résumé. The link opens a chapter inside a longer build. Start at 0:00 for setup. Coding along may require Python, LangChain and an API key. Project time is separate.</small>'+link('lesson/37','Open project checklist','outline')+'</section>'
}
function markML(n,i){
 const check=bySession(n).check
 p.draft['ml-choice-'+n]=String(i);save()
 document.querySelectorAll('#mlCheck button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 $('#mlAnswer').textContent=(i===check.correct?'Correct. ':'Try again. ')+check.why
}
function mlCheck(x){
 const c=x.check,choice=p.draft['ml-choice-'+x.session]
 return '<div class="aiChoices" id="mlCheck"><b>'+esc(c.question)+'</b>'+c.options.map((o,i)=>'<button aria-pressed="'+(choice===String(i))+'" onclick="markML('+x.session+','+i+')">'+esc(o)+'</button>').join('')+'<div id="mlAnswer" role="status">'+(choice==null?'':(choice===String(c.correct)?'Correct. ':'Try again. ')+esc(c.why))+'</div></div>'
}
function lesson(){
 const x=bySession(id),n=x.session,v=beforePractice(x),ok=reviewed(x)
 if(!p.started['path-'+n]){p.started['path-'+n]=true;save(true)}
 let out=back('course/'+x.phase,'Roadmap')+'<div class=overline>Lesson '+position(x)+' / '+track.length+' · '+esc(x.subphase_name)+'</div><h1>'+esc(x.title)+'</h1><p class=muted>'+esc(x.primer)+'</p>'
 if(n===49)out+=arrayDemo()
 if(n===20)out+=link('lesson/49','Start with array basics · 3 short videos and 2 worked examples '+icon('arrow-right'),'outline')
 if(n===30)out+=oaRow()
 if(x.phase===4)out+=careerLesson(x)
 else if(!v.length)out+='<p class=tip>'+esc(x.skip)+'</p>'
 if(x.unit)out+=aiCourse(x)
 else if(v.length)out+='<section class="card part" id=watch><div class=between><h2>Video lessons</h2><span class=counter>'+watchLabel(x)+'</span></div><small>Play here or open YouTube directly if the player stalls. Tick Watched when you finish.</small>'+v.map(studyClip).join('')+'<p class=tip>'+esc(x.skip)+'</p></section>'
 if(n===31||n===11)out+=studyBridge(x)
 if(x.check&&x.subphase!=='3.2')out+=mlCheck(x)
 out+='<section class="card part" id=practice>'+(x.subphase==='3.2'&&x.check?'<h2>Quick check</h2>'+mlCheck(x):'')+'<h2>'+(x.ai===5?'Interview case':n===31?'A placement example':x.phase===2?'Guided practice':'Try it yourself')+'</h2><p>'+esc(x.practice)+'</p>'+(x.starter?'<pre class=starter>'+esc(x.starter)+'</pre><a class=outline target=_blank rel="noopener noreferrer" href="https://www.programiz.com/python-programming/online-compiler/">Open Python editor '+icon('external-link')+'</a><small>Paste the starter into the editor and select Run. Your notes below are saved separately.</small>':'')+x.external_practice.map(s=>external(s,s.stretch?'Optional challenge':n>=20?'Choose Python 3 · Tick after trying':'Open exercise · Tick after trying',s.key)).join('')+(x.videos.some(c=>c.after)?fold('After your attempt · Video walkthrough',x.videos.filter(c=>c.after).map(studyClip).join('')):'')+'<label class=notelabel for=notes>Your working notes</label><textarea id=notes placeholder="'+(n===31?'Write your answer in your own words…':'Write your approach, assumptions or code…')+'" oninput="p.draft[\'lesson-'+n+'\']=this.value;save()">'+esc(p.draft['lesson-'+n])+'</textarea>'
 if(x.existing_activities.length)out+='<details class=resources '+(x.phase===2?'open':'')+'><summary>Prepp examples & practice ('+x.existing_activities.length+')</summary><p>'+esc(x.prepp_mapping)+'</p>'+x.existing_activities.map(t=>row('task/'+t.id+'/lesson-'+n,t.label,p.status[t.id]||names[t.id[0]],t.id[0])).join('')+'</details>'
 out+='</section>'+(interviewPrompts[n]?studyBridge(x):'')+(x.project?projectCard(x):'')+'<section class="card part" id=review><h2>Check your understanding</h2>'+fold('Reveal the self-check','<p>'+esc(x.self_check)+'</p>')+'<small>'+(ok?'Lesson complete. You can revisit any exercise.':'Mark this lesson complete when you can explain the result in your own words.')+'</small><div class="between wrap mt">'+(position(x)>1?link(lessonLink(track[position(x)-2]),icon('arrow-left')+'Previous','outline'):'')+btn(ok?'Undo completion':(position(x)===track.length?'Mark complete':'Mark complete & continue')+icon('arrow-right'),'toggleSession('+n+')',ok?'outline':'primary')+(ok&&position(x)<track.length?link(lessonLink(track[position(x)]),'Next lesson','primary'):'')+'</div></section>'
 return out
}
function syllabusPage(){
 let library=[['bank/a','OA concepts','144 questions · ML, statistics and business applications','a'],['mocks','Timed assessments','Arithmetic and OA practice','timer'],['companies','Interview guides','BlackRock, EY and ZS','i']]
 const bankSets=[['s','m','t'],['f','c','g','e'],[],['i']]
 return head('Syllabus','Browse by topic or find a specific lesson.')+'<input type=search class=lookup aria-label="Search syllabus" placeholder="Search SQL, Python, percentages…" oninput="findTopics(this.value)"><div id=matches></div><div id=subjects>'+phaseNames.map((name,i)=>{
 let xs=track.filter(x=>x.phase===i+1)
 return '<section class="card subject"><small class=overline>Phase 0'+(i+1)+'</small><h2>'+esc(name)+'</h2>'+[...new Set(xs.map(x=>x.subphase))].map(sub=>{
  let list=xs.filter(t=>t.subphase===sub)
  return '<details><summary>'+esc(sub+'  '+list[0].subphase_name)+'<small>'+list.length+' session'+(list.length>1?'s':'')+'</small></summary>'+list.map(sessionRow).join('')+'</details>'
 }).join('')+'<div class=bankLinks>'+bankSets[i].map(k=>link('bank/'+k,names[k]+' · '+db[k].length)).join('')+(i<2?'<a target=_blank href="'+(i?'strategy':'sql-guide')+'.pdf">'+(i?'Strategy guide':'SQL guide')+icon('external-link')+'</a>':'')+'</div>'+(i===2?oaRow():'')+'</section>'
 }).join('')+'<section class="card subject"><small class=overline>Optional revision</small><h2>Practice library</h2>'+library.map(v=>row(...v)).join('')+'</section></div>'
}
function findTopics(value){
 let term=value.trim().toLowerCase().replace(/^percentages$/,'percentage').replace(/^machine learning$/,'ml')
 $('#subjects').hidden=!!term
 if(!term){$('#matches').innerHTML='';return}
 let matches=t=>t.toLowerCase().includes(term)
 let res=track.filter(x=>matches([x.title,x.subphase_name,x.phase===4?'resume interview experiences':'',x.session===23?'simple linear regression ML':x.subphase_name==='Machine learning'?'ml':x.subphase_name==='DSA essentials'?'data structures algorithms arrays':'',x.primer,x.practice,x.project?.focus,x.project?'Sheryians AI School projects':'',...(x.unit?.items.flat()||[]),...x.videos.map(v=>v.focus),...x.external_practice.map(v=>v.label),...x.videos.map(v=>v.source),x.subphase].join(' '))).map(sessionRow)
 if(matches('blackrock ey zs interview guides'))res.push(row('companies','Company guides','BlackRock, EY and ZS','i'))
 if(matches('oa prep online assessment arithmetic quants quantitative aptitude '+oaTopics.join(' ')))res.unshift(oaRow())
 if(matches('mock timed assessments'))res.push(row('mocks','Timed assessments','Arithmetic and OA','timer'))
 for(let x of all.filter(x=>x[0]!=='r')){let u=get(x);if(matches([u.topic,u.title,u.prompt,u.code,names[x[0]],u.ml?'ML concepts machine learning':''].join(' ')))res.push(item(x))}
 $('#matches').innerHTML='<div class="card mt">'+(res.join('')||'No matches. Try a shorter topic name.')+'</div>';icons()
}
let resourceLoading=false
function loadPracticeResource(file){
 $('main').innerHTML='<p role="status">Loading practice…</p>'
 if(resourceLoading)return
 resourceLoading=true
 const script=document.createElement('script')
 script.src=file
 script.onload=()=>{resourceLoading=false;render()}
 script.onerror=()=>{
  resourceLoading=false
  $('main').innerHTML='<p>Could not load practice. Check your connection or sign in again.</p><button class="outline" onclick="render()">Retry</button> <a href="/?access=signin">Sign in</a>'
 }
 document.head.append(script)
}
function render(){
 closeClip()
 clearInterval(clock);clearInterval(caseClock);worker?.terminate();worker=null;chosen=null
 
 if(p.exam&&p.exam.end<=now()){submitTest();return}
 let old=route,oldId=id,cur=location.hash.slice(1)||'today'
 if(old=='syllabus'&&$('#subjects'))searchText=$('.lookup').value
 if(old=='bank'&&$('#search')){searchText=$('#search').value;filterLevel=$('#level').value}
 ;[route,id,courseIndex]=cur.split('/');k=id?.[0];q=route=='task'&&id&&db[k]?get(id):null

 if(route==='lesson'&&id==='26'&&/^part[0-5]$/.test(courseIndex)){
  id=String(aiLessons[Number(courseIndex.slice(4))].session);courseIndex=null
 }
 if(route==='task'&&q&&['s','m'].includes(k)&&!D[q.source_name])return loadPracticeResource('sql-tables.js')
 if(route==='task'&&q&&k==='f'&&typeof guides==='undefined')return loadPracticeResource('story.js')
 if(route==='checkpoint')route='mocks'
 if(route==='bank'&&id==='q')route='oa'
 if(route==='day'){route='lesson';id=String((track.find(x=>(p.steps.curated30?x.standard_day:x.sprint_day)===Number(id))||track[0]).session)}
 if(route==='lesson'&&!bySession(id))route='course'
 if(route==='bank'&&(!Object.hasOwn(db,k)||id!==k)||route==='task'&&!q){route='syllabus';courseIndex=null}
 if(route==='task'){
   if(['oa','oa-all'].includes(courseIndex)&&oaIds.includes(id)){
    if(old!=='task'||from!=='oa'||!oaOrder.includes(id))oaOrder=courseIndex==='oa-all'?oaIds:oaFilter()
    if(!oaOrder.includes(id))oaOrder=oaIds
    from='oa'
   }else if(/^lesson-\d+$/.test(courseIndex)&&bySession(courseIndex.slice(7))?.existing_activities.some(t=>t.id===id))from='lesson/'+courseIndex.slice(7)
   else if(['bank','syllabus','retry','saved','lesson','companies'].includes(old))from=prev
   else if(old!=='task')from=''
   courseIndex=null
 }
 currentTask=null
 if(route==='task'&&k==='h'&&old!=='task'&&old!=='bank')filterLevel=''
 let page=route==='today'?'today':['course','lesson','oa'].includes(route)||route==='task'&&(from==='oa'||lessonReturn())?'course':'syllabus'
 let nav=(r,label,ic)=>link(r,icon(ic)+label,page===r?'active':'')
 $('header').innerHTML='<nav>'+link('today','<svg viewBox="0 0 36 36" fill="currentColor"><path d="M2 9 18 1 34 9 18 17Z M2 14 18 22 34 14V21L18 29 2 21Z M2 25 18 33 34 25V29L18 37 2 29Z"/></svg>Prepp','logo')+'<div class=tabs>'+nav('today','Dashboard','layout-dashboard')+nav('course','Roadmap','layers')+nav('syllabus','Syllabus','book-open')+'</div><div class=tools>'+themeButton()+'<a aria-label="Saved items" href="#saved">'+icon('bookmark')+'</a><button aria-label="Student profile" onclick="profile()">'+esc(p.name[0].toUpperCase())+'</button></div></nav>'
 let views={oa:oaPrep,today:home,course,lesson:lesson,syllabus:syllabusPage,bank,saved:bank,retry:bank,task,mocks,exam,report,checkpoint:mocks,companies:guidesPage,cases:()=>{k='f';return bank()},simulations:()=>{k='c';return bank()}}
 let content=(views[route]||home)()
 $('main').className=route=='today'||route=='task'&&k=='f'?'':'narrow'
 $('main').innerHTML=(profileId!=='local'&&profileId!=='guest'?'<small id="syncStatus" role="status">'+esc(cloudMessage||(enabled()?'Syncing…':'Sync paused'))+'</small>':'')+(p.exam&&route!='exam'&&(route=='mocks'||route=='syllabus'||route=='today')?link('exam',icon('timer')+'Resume active assessment','outline back'):'')+(currentTask&&currentTask.items.length>1?'<small class=back>Practice '+courseIndex+' · Question '+(currentTask.items.indexOf(id)+1)+' of '+currentTask.items.length+'</small>':'')+content
 if(route=='bank'&&old=='task'&&from==cur){$('#search').value=searchText;$('#level').value=filterLevel;filterList()}
 if(route=='syllabus'&&searchText&&old=='task'){$('input[type=search]').value=searchText;findTopics(searchText)}
 if(route=='task'&&(k=='c'||k=='f')&&lessonReturn()){document.querySelectorAll('.board>.between:first-child,.simulation>.ruby,.nextcase,.board>.between:last-child,.timerBox').forEach(x=>x.remove())}

 document.querySelector('.logo').setAttribute('aria-label','Prepp dashboard')
 document.querySelectorAll('.caseui a,.caseui button').forEach(el=>{for(let n of el.childNodes)if(n.nodeType===3)n.textContent=n.textContent.replace(/[←→↗]/g,'')})
 if(route==='task'&&id==='s9'&&p.draft[id]===undefined)$('textarea.code').value='SELECT nickname AS clean_nickname\nFROM employees;'
 if(route==='task'&&k==='e'&&p.rubrics[id]&&$('#estimate').value&&p.draft[id])estimateCheck()
 if(route==='task'&&['s','m'].includes(k))$('#finish').closest('details').addEventListener('toggle',e=>{
  if(e.target.open&&!p.done[id]){p.revealed[id]=true;save()}
 })
 prev=cur;icons();window.scrollTo(0,0)
 if(route==='lesson'&&courseIndex&&['watch','practice','review'].includes(courseIndex)){
   let target=document.getElementById(courseIndex)
   if(courseIndex==='watch'&&id==='49'&&!target?.querySelector('.viewed'))target=document.querySelector('.arrayDemo')||target
   if(courseIndex==='watch'&&target?.querySelector('.viewed'))target=target.querySelector('.sourceRow:not(.viewed)')||target
   target?.scrollIntoView({block:'start'})
 }
}
window.onhashchange=render;render();queueSync()
window.addEventListener("pageshow",e=>{if(e.persisted)location.reload()})
