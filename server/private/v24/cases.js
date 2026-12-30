let caseClock,caseState,fwFilter=0,firmFilter=0
const subjects=['Profitability','Market Entry','Growth']
function estimates(){return head('Guesstimates')+row('bank/g','Playbook','25 worked examples','g')+row('bank/e','Quiz','15 drills','e')}
function overview(){return '<div class="caseui hub">'+caseHub+'</div>'}
function simulations(){return '<div class="caseui hub">'+simHub.replace('0 / 5',count(ids('c'))+' / 5')+'</div>'}
function caseSetup(){
 if(route=='simulations'){
 let groups=['All','Profitability','Growth','Market Entry'],firms=['All','Bain','BCG']
 function filter(){
 document.querySelectorAll('.orig-cs-card').forEach((el,i)=>{
 let c=C.cases[i];el.hidden=!!((fwFilter&&c.framework_group!=groups[fwFilter])||(firmFilter&&c.firm!=firms[firmFilter]))
 if(p.done['c'+i])el.querySelector('.orig-cs-done-badge').textContent='✓ Complete'
 })
 for(let [type,num] of [['filter',fwFilter],['firm',firmFilter]])document.querySelectorAll('.orig-cs-'+type).forEach((b,i)=>{b.setAttribute('aria-pressed',i==num);b.onclick=()=>{if(type=='firm')firmFilter=i;else fwFilter=i;filter()}})
 }
 filter()
 }
}
function learn(){
 if(k=='c')return simulation()
 let i=+id.slice(1),d=guides[i],a=Math.min(p.story?.[id]||0,d.length-1),[title,body,nextLabel]=d[a]
 return '<div class="caseui board"><div class="between">'+link('cases','← All Case Study Frameworks','ruby')+'<div class="flex wrap">'+join(subjects.map((name,j)=>link('task/f'+j,name,'caseBtn '+(i==j?'picked':''))))+'</div></div><div class="between metadata"><b>'+esc(title)+'</b><span>Card '+(a+1)+' of '+d.length+'</span></div><div class=meter><div style="width:'+((a+1)*100/d.length)+'%"></div></div><div class=dashrow>'+join(d.map(([t],j)=>'<button title="'+esc(t)+'" aria-label="Go to card '+(j+1)+'" class="'+(j==a?'present':j<a?'past':'')+'" onclick="jump('+j+')"></button>'))+'</div>'+body+'<div class="between controls"><button class=caseBtn onclick="jump('+(a-1)+')" '+(!a?'disabled':'')+'>← Back</button><small>Use ← and → arrow keys or click the bars above</small>'+btn(a==d.length-3?['Solution →','Decision →','Full Plan →'][i]:a==d.length-2?'Next →':courseIndex!=null&&a==d.length-1?'Complete lesson →':nextLabel,'jump('+(a+1)+')','caseBtn solid')+'</div><div class="between mt"><a href="strategy.pdf" target=_blank class=ruby>Full strategy guide ↗</a>'+link('simulations','Browse all 5 simulations →','ruby')+'</div></div>'
}
function jump(j){
 if(j<0)return
 let i=+id.slice(1)
 p.story??={}
 if(j>=guides[i].length){p.story[id]=0;record(id);save();location.hash=lessonReturn()||(i==2?'cases':'task/f'+(i+1));return}
 p.story[id]=j;save();render();$('.board').scrollIntoView({block:'start'})
}
window.addEventListener('keydown',e=>{if(route=='task'&&k=='f'&&!$('dialog').open&&['ArrowLeft','ArrowRight'].includes(e.key)&&!e.altKey&&!e.ctrlKey){e.preventDefault();jump((p.story?.[id]||0)+(e.key=='ArrowLeft'?-1:1))}})
function simulation(){
 let i=+id.slice(1),j=F.findIndex(f=>f.slug==q.framework_slug),next=C.cases[i+1]
 p.sim??={};caseState=p.sim[id]??={phase:0,n:1,full:false,left:1200}
 let m=caseState;caseClock=setInterval(tickCase,500)
 return '<div class="caseui simulation">'+link('simulations','← Back to All 5 Case Simulations','ruby')+'<div class="between mt"><div class="flex wrap"><span class="pill ruby">'+q.id+' · '+q.firm+'</span><span class=pill>'+esc(q.framework_label)+'</span><span class=pill>'+q.duration+'</span></div><div class="flex timerBox"><b id=caseTime>'+timeText()+'</b>'+btn(m.until?'Pause':'Start','switchTime()','caseBtn solid')+btn('Reset','switchTime(true)','plain')+'</div></div><h1>'+esc(q.title)+'</h1><div class="between phaseHead"><b>Phase '+(m.phase+1)+' of 4</b><div class="flex wrap">'+link('task/f'+j,'Review '+subjects[j]+' Tree ↗','ruby')+btn('Mode: '+(m.full?'Show full phase':'Reveal 1 turn at a time'),'modeChange()','plain')+'</div></div><div class=stageBox>'+stageBody()+'</div><div class="between mt">'+(m.phase?btn('← Back','goPhase(-1)','caseBtn'):'<button disabled class=caseBtn>← Back</button>')+'<div class="flex wrap">'+''+(m.phase<3?btn('Next Phase →','goPhase(1)','caseBtn solid'):btn('Finish case','markCase()','caseBtn solid'))+'</div></div>'+(next?'<div class="between mt nextcase"><div><small>Up Next in Case Simulations</small><b>'+next.id+' ('+next.firm+') — '+esc(next.title)+'</b></div>'+link('task/c'+(i+1),'Open Next Case →','caseBtn')+'</div>':link('cases','← Back to Case Study Frameworks','ruby mt'))+'</div>'
}
function stageBody(){
 let m=caseState,s=q.stages[m.phase]
 if(!s)return '<span class=ruby>Phase 4 · Synthesis</span><h2>Final recommendation</h2><p>'+esc(q.synthesis.recommendation)+'</p><h3>Action plan</h3><ol>'+join(q.synthesis.actions.map(x=>'<li>'+esc(x)+'</li>'))+'</ol>'
 let n=m.full?s.turns.length:m.n,e=s.exhibit
 return '<span class="tag ruby">'+esc(s.time)+'</span><h2>'+esc(s.heading)+'</h2>'+join(s.turns.slice(0,n).map(t=>'<div class="bubble '+(t.role=='Interviewer'?'ask':'answer')+'"><b>'+esc(t.role)+'</b><p>'+esc(t.text)+'</p></div>'))+(n<s.turns.length?'<div class="between wrap"><small>What would you say next?</small>'+btn('Reveal '+esc(s.turns[n].role)+' →','revealTurn()','caseBtn solid')+'</div>':e?'<div class=exhibit><b>'+esc(e.label)+'</b>'+table(e.headers,e.rows)+'<small>'+esc(e.note)+'</small></div>':'')+(m.phase==2?fold('Review exhibit',table(q.stages[1].exhibit.headers,q.stages[1].exhibit.rows)):'')
}
function revealTurn(){caseState.n++;save();$('.stageBox').innerHTML=stageBody();$('.stageBox .bubble:last-of-type')?.scrollIntoView({block:'nearest'})}
function modeChange(){caseState.full=!caseState.full;caseState.n=1;save();render()}
function markCase(){record(id);location.hash=lessonReturn()||'bank/c'}
function goPhase(diff){caseState.phase+=diff;caseState.n=1;save();render()}
function remaining(){return caseState.until?Math.max(0,Math.ceil((caseState.until-now())/1000)):caseState.left}
function timeText(){let t=remaining();return String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')}
function tickCase(){if(!$('#caseTime'))return;$('#caseTime').textContent=timeText();if(caseState.until&&!remaining())switchTime()}
function switchTime(reset=false){let m=caseState;if(reset){m.left=1200;delete m.until}else if(m.until){m.left=remaining();delete m.until}else m.until=now()+(m.left||1200)*1000;save();render()}
