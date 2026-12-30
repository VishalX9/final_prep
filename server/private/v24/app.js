const $=s=>document.querySelector(s), esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),icon=n=>'<i data-lucide="'+n+'"></i>',icons=()=>lucide.createIcons(),link=(r,t,c='')=>'<a class="'+c+'" href="#'+r+'">'+t+'</a>',btn=(t,f,c='primary')=>'<button class="'+c+'" onclick="'+f+'">'+t+'</button>',join=a=>a.join(''),range=n=>Array.from({length:n},(_,i)=>i),date=(delta=0)=>{let d=new Date();d.setDate(d.getDate()+delta);return d},day=d=>d.toLocaleDateString('en-CA'),today=day(date()),now=()=>Date.now()
const db={h:arithmetic,i:extra.stories,a:A,m:M,t:T,r:R,s:S,q:Q,g:G,e:E.questions,c:C.cases,f:F,b:B.stages},names={h:'Arithmetic',i:'Interview experiences',a:'OA concepts',m:'SQL Marathon',r:'Reflection',t:'Database concepts',s:'SQL practice',q:'Quantitative aptitude',g:'Solved guesstimates',e:'Guesstimate drills',c:'Framework walkthroughs',f:'Framework lessons',b:'BlackRock interview'},sym={h:'calculator',i:'messages-square',a:'brain',m:'database',r:'notebook-pen',t:'book-open',s:'database',q:'calculator',g:'lightbulb',e:'target',c:'briefcase-business',f:'workflow',b:'graduation-cap'},minutes={h:4,i:15,a:3,m:20,t:10,r:5,s:15,q:5,g:10,e:15,c:20,f:10,b:10},keys=Object.keys(db),roles=['Data Analyst','Business Analyst','Consulting','Exploring roles'],p={name:'Student',role:0,days:14,time:45,start:today,done:{},logs:[],marks:{},draft:{},errors:{},plans:{},tests:[],scores:{}}
const get=id=>db[id[0]][+id.slice(1)],ids=k=>db[k].map((_,i)=>k+i),all=keys.flatMap(ids),tile=k=>'<span class="tile '+k+'">'+icon(sym[k]||k)+'</span>',bar=(n,d)=>'<div class="line"><div style="width:'+100*n/d+'%"></div></div>',count=a=>a.filter(x=>p.done[x]).length
let courseIndex,route,id,k,q,clock,worker,chosen,stage=0,checked=false
function title(x){return get(x).title}
function row(r,t,sub,k,end=''){return link(r,tile(k)+'<div class="grow"><b>'+esc(t)+'</b><small>'+esc(sub)+'</small></div>'+end+icon('chevron-right'),'row')}
function item(x){return row('task/'+x,['h','q'].includes(x[0])?get(x).prompt:get(x).title||title(x),[get(x).code?get(x).topic+' · '+get(x).code:names[x[0]],get(x).difficulty,p.status[x]].filter(Boolean).join(' · '),x[0],p.errors[x]?'<span class="red">Retry</span>':p.done[x]?icon('circle-check'):p.marks[x]?icon('bookmark'):'')}
function record(x,ok=true,graded=false,mode='practice'){
 const tested=mode==='exam',corrected=p.revealed[x]
 if(!tested){
  if(ok)p.done[x]=today
  if(graded&&!ok&&'qah'.includes(x[0]))p.revealed[x]=true
  p.status[x]=!graded?'Completed':ok?(corrected?'Solved with help':'Solved independently'):'Attempted'
 }
 if(ok)delete p.errors[x];else p.errors[x]=true
 p.logs.push({x,ok,graded,date:day(date()),mode})
 if(!tested)save()
}
function credit(x){
 for(const d of days)if(d.tasks.some(t=>!t.timerMinutes&&t.items.includes(x)))p.steps[d.day+'-'+x]=true
}
function select(a,v){return join(a.map((x,i)=>'<option value="'+i+'" '+(i==v?'selected':'')+'>'+esc(x)+'</option>'))}
function accuracy(a){let g=a.filter(l=>l.graded);return g.length?Math.round(100*g.filter(l=>l.ok).length/g.length)+'%':'—'}
function head(t,desc=''){return '<h1>'+t+'</h1><p>'+desc+'</p>'}
function bank(){
 let list=route=='saved'?Object.keys(p.marks):route=='retry'?Object.keys(p.errors):ids(k)
 list=list.filter(x=>get(x))
 return back('syllabus','Syllabus')+head(({saved:'Saved items',retry:'Retry mistakes'})[route]||names[k],k==='h'?count(ids('h'))+' of 100 solved · 6 topics':list.length+' activities')+''+'<div class="card"><div class="flex wrap"><input class="grow" type=search placeholder="Search topic or question" oninput="filterList()" id=search><select id=level onchange="filterList()"><option value="">'+(k==='h'?'All arithmetic topics':k==='a'?'All OA topics':'All levels')+'</option>'+join([...new Set(list.map(x=>['h','a'].includes(k)?get(x).topic:get(x).difficulty).filter(Boolean))].map(x=>'<option>'+x+'</option>'))+'</select></div>'+(k==='a'?'<div class="flex wrap topics">'+['All topics','ML foundations','Classification metrics','Regression and data quality'].map((t,i)=>btn(t,'topicFilter('+i+')','outline')).join('')+'</div>':'')+'<div id=list>'+join(list.map(item))+'</div><p id=empty '+(list.length?'hidden':'')+'>No matching activities. '+link('syllabus','Browse syllabus')+'</p></div>'
}
function topicFilter(i){
 $('#level').value=''
 $('#search').value=['','ML foundations','Classification metrics','Regression and data quality'][i];filterList()
}
function filterList(){let n=0;document.querySelectorAll('#list a').forEach(a=>{let x=get(a.hash.split('/')[1]);a.style.display=(!$('#level').value||(['h','a'].includes(k)?x.topic:x.difficulty)==$('#level').value)&&[a.textContent,x.prompt,x.topic,x.tag,x.category,x.title,x.code,x.ml?'ML concepts machine learning':''].join(' ').toLowerCase().includes($('#search').value.toLowerCase())?(n++,'flex'):'none'});$('#empty').hidden=n>0}
function table(h,r){return '<div class="scroll"><table><tr>'+join(h.map(v=>'<th>'+esc(v)+'</th>'))+'</tr>'+join(r.map(a=>'<tr>'+join(a.map(v=>'<td>'+esc(v??'NULL')+'</td>'))+'</tr>'))+'</table></div>'}
function fold(t,v){return '<details><summary>'+esc(t)+'</summary>'+v+'</details>'}
function draft(ph,code=false){return '<textarea class="'+(code?'code':'')+'" placeholder="'+ph+'" oninput="writeDraft(this.value)">'+esc(p.draft[id])+'</textarea>'}
function finish(){record(id);$('#finish').innerHTML='<b>✓ Completed</b>'+next();icons()}
function done(){return '<div id=finish class=mt>'+btn('Mark complete','finish()')+'</div>'}
function task(){
 if(k=='f'||k=='c')return '<div class=back>'+taskBack()+'</div>'+learn()
 let h='<div class="between back">'+taskBack()+btn(icon('bookmark')+(p.marks[id]?'Saved':'Save'),'toggleMark(this)','outline')+'</div><div class=card><span class="tag red">'+esc(q.difficulty||q.framework_label||q.category_short||names[k])+' · '+(currentTask?currentTask.minutes+' min set':minutes[k]+' min')+(p.status[id]?' · '+esc(p.status[id]):'')+'</span><h2 style="margin:14px 0">'+esc(q.title)+'</h2><p>'+esc(q.prompt||q.definition||q.subtitle||q.short_prompt||q.description)+'</p>'
 if(q.ask)h=h.slice(0,h.indexOf('<h2 style='))+'<small class=mltopic>'+esc(['h','q'].includes(k)?oaTopic(id):q.topic)+' · '+q.code+'</small><h2 class=mltitle>'+esc(from==='oa'?'Quant practice':k==='h'?'Question '+q.id+' of 100':q.title)+'</h2><p class=mlcontext>'+esc(q.context)+'</p><h3 class=mlask>'+esc(q.ask)+'</h3>'+fold('Need a hint?', '<p>'+esc(q.hint)+'</p>')
 if(k=='s'||k=='m')h+=(id=='s9'?'<p>SELECT chooses a column, FROM chooses the table and AS names the result. Run the starter, then wrap nickname in TRIM() to remove spaces.</p>':'')+fold('Tables and sample data',join(D[q.source_name].tables.map(t=>'<h3 class=mt>'+esc(t.name)+'</h3>'+table(t.columns,t.rows))))+'<small>SQLite · Required output columns in order</small><b>'+esc(q.required.join(', '))+'</b>'+fold('Preview the output','<p>Here are up to two rows from the practice data. Your query should return every matching row.</p>'+table(q.required,q.preview))+draft('Write a SELECT query…',true)+btn(icon('play')+'Run & check','execute(this)')+'<div id=result aria-live=polite></div>'+fold('Hint','<p>'+esc(q.hint||q.schema_hint)+'</p>')+fold('Reference solution','<h3>How it works</h3><p class=walk>'+esc(q.walk)+'</p><pre>'+esc(q.solution)+'</pre>'+'<div id=finish class=mt><small>Review counts as practice. Only a correct query earns a solve.</small>'+btn('I reviewed this correction','correction()','outline')+'</div>')
 if(k=='q'||k=='a'||k=='h'){chosen=p.responses[id];h+=options(q,chosen)+'<div class=mt>'+btn('Check answer','grade(this)')+'</div><div id=result></div>'
 }if(k=='g')h+='<b>'+esc(q.framework_name)+'</b>'+draft('Estimate the answer before checking the breakdown…')+fold('See worked estimate','<div class=notice>'+esc(q.equation)+'</div>'+join(q.steps.map(t=>'<b>'+esc(t.label)+'</b><p>'+esc(t.detail)+'</p>'))+'<h3>'+esc(q.final_estimate)+'</h3><p>'+esc(q.sanity_check)+'</p>'+done())
 if(k=='e')h+=draft('Define the scope, assumptions and calculation…')+'<input id=estimate value="'+esc(p.draft['v'+id])+'" oninput="saveEstimate(this.value)" type=number step=any placeholder="'+esc(q.unit_hint)+'">'+btn('Compare approach','estimateCheck()')+'<div id=result></div>'+fold('Glossary',join(E.glossary.map(t=>'<p>'+esc(t.term)+' · '+esc(t.meaning)+'</p>')))
 if(k=='t')h+='<a class="outline" target="_blank" href="sql-guide.pdf#page='+q.page+'">SQL Master Guide · page '+q.page+'</a><h3 class=mt>'+esc(q.think)+'</h3>'+fold('Reveal explanation',esc(q.answer)+done())
 if(k=='r')h+=draft('Write your takeaway…')+btn('Save reflection',"if(p.draft[id]?.trim()){record(id);render()}else this.textContent='Write a takeaway first'")+(p.done[id]?next():'')
 if(k=='i')h+='<a class="outline" target="_blank" href="'+q.file+'.pdf#page='+q.page+'">'+esc(q.company)+' interview guide '+icon('external-link')+'</a><h3 class=mt>'+esc(q.think)+'</h3>'+draft('Write a few talking points or rehearse aloud…')+fold('Preparation tip',esc(q.answer))+(q.company=='BlackRock'?link('bank/b','BlackRock interview questions','red mt'):'')+done()
 if(k=='b')h+=join(q.items.map(t=>fold(esc(t.question),(t.answer?'<p>'+esc(t.answer)+'</p>':'')+(t.bullets?'<ul>'+t.bullets.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':'')+(t.formula?'<pre>'+esc(t.formula)+'</pre>':'')+(t.table?table(t.table.headers,t.table.rows):''))))+done()
 return h+'</div>'
}
function toggleMark(b){if(p.marks[id])delete p.marks[id];else p.marks[id]=true;save();b.innerHTML=icon('bookmark')+(p.marks[id]?'Saved':'Save');icons()}
function saveEstimate(v){p.draft['v'+id]=v;save()}
function estimateCheck(){
 let a=$('#estimate');if(!a.value||!p.draft[id]?.trim()){ $('#result').textContent='Enter your working and a numeric estimate.';return }
 $('#result').innerHTML='<div class=notice>'+(+a.value>=q.benchmark_low&&+a.value<=q.benchmark_high?'Inside':'Outside')+' the benchmark of '+esc(q.benchmark_label)+' · '+esc(q.answer_label)+'</div>'+(q.table?table(q.table.headers,q.table.rows):'')+join(q.steps.map(s=>'<p>'+esc(s)+'</p>'))+'<p>'+esc(q.note)+' '+esc(q.reality_check)+'</p>'+(lessonReturn()?'<small>Compare your assumptions and units. This walkthrough is ungraded.</small>':'<h2>Score your reasoning</h2>'+join(E.rubric.map((r,i)=>'<div class="between mt"><div class=grow>'+esc(r.label)+'</div><select aria-label="Rubric points" class=score onchange="score()">'+select(range(r.max_marks+1),p.rubrics[id]?.[i]||0)+'</select></div>'))+'<h2 class=mt id=total>'+(p.scores[id]||0)+' / 10</h2>')+done()
}
function score(){p.rubrics[id]=[...document.querySelectorAll('.score')].map(x=>+x.value);p.scores[id]=[...document.querySelectorAll('.score')].reduce((s,x)=>s+ +x.value,0);$('#total').textContent=p.scores[id]+' / 10';save()}
function options(u,v){return join(u.options.map((o,i)=>btn(String.fromCharCode(i+65)+'　'+esc(o),'choose('+i+',this)','choice '+(i===v?'chosen':''))))}
function choose(i,b){chosen=i;document.querySelectorAll('.choice').forEach(x=>x.classList.remove('chosen'));b.classList.add('chosen');if(route=='exam'){p.exam.answers[p.exam.i]=i;save()}else{p.responses[id]=i;save()}}
function retryAnswer(){delete p.responses[id];chosen=null;save();render()}
function grade(b){
 if(chosen==null){$('#result').textContent='Select an answer first.';return}
 let ok=chosen===q.correct_option_index;record(id,ok,true);b.hidden=true;b.style.display='none';document.querySelectorAll('.choice').forEach((x,i)=>{x.disabled=true;if(q.ask&&i===q.correct_option_index)x.classList.add('answerKey')})
 $('#result').innerHTML='<div class="notice '+(ok?'ok':'')+'"><b>'+(ok?'Correct':'Review this one')+'</b>'+(q.ask?'<p class=keyText>Correct answer · '+String.fromCharCode(65+q.correct_option_index)+'. '+esc(q.options[q.correct_option_index])+'</p>':'')+'<p>'+esc(q.solution)+'</p></div>'+(!ok?btn('Try again','retryAnswer()','outline'):'')+next();icons()
}
function execute(b){
 if(id==='s9'&&p.draft[id]===undefined)writeDraft($('textarea.code').value)
 if(!p.draft[id]?.trim())return $('#result').textContent='Enter a query to run.'
 b.disabled=true;$('#result').textContent='Running…';worker=new Worker('worker.js?v=3');let owner=worker
 let timer=setTimeout(()=>end({error:'Query timed out. Try a smaller join.'}),10000)
 function end({pass,error,result,count,cols,message}){clearTimeout(timer);if(worker!==owner)return;worker.terminate();b.disabled=false
 if(error){$('#result').textContent=error;return}
 record(id,pass,true);$('#result').innerHTML='<div class="notice '+(pass?'ok':'')+'">'+(pass?'Correct · '+count+' rows matched':esc(message))+'</div>'+table(result.columns,result.values)+(pass?next():'');icons()}
 worker.onmessage=e=>end(e.data);worker.onerror=()=>end({error:'Could not load the SQL engine. Reload and retry.'});worker.postMessage({d:D[q.source_name],q,sql:p.draft[id]})
}
function change(n){p.exam.i+=n;save();render()}
function exam(){
 let m=p.exam;if(!m)return mocks()
 let u=get(m.set[m.i]);clock=setInterval(()=>{let t=Math.ceil((m.end-now())/1000);if(t<=0)return submitTest();$('#clock').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')},250)
 return '<div class=card><div class=between><b>Question '+(m.i+1)+' of '+m.set.length+'</b><b class=red id=clock>Timed test</b></div>'+bar(m.i+1,m.set.length)+'<h2 class=mt>'+(u.ask?'<span class=examContext>'+esc(u.context)+'</span>'+esc(u.ask):esc(u.prompt))+'</h2>'+options(u,m.answers[m.i])+'<div class="between mt">'+(m.i?btn('Previous','change(-1)','outline'):'')+(m.i==m.set.length-1?btn('Submit test','submitTest()'):btn('Next','change(1)'))+'</div></div>'
}
function submitTest(){clearInterval(clock);let m=p.exam;m.seen=m.set.map(x=>p.logs.some(l=>l.x==x));m.date=today;m.score=0;m.set.forEach((x,i)=>{let ok=m.answers[i]===get(x).correct_option_index;if(ok)m.score++;record(x,ok,true,'exam')});m.uid=uid();if(m.day)p.testDone[m.day]=m.uid;p.tests.push(m);delete p.exam;save();location.hash='report/'+m.uid}
function report(){let m=p.tests.find(x=>x.uid===id)||p.tests[+id];if(!m)return mocks();return (m.day?back('day/'+m.day,'Day '+m.day):back('mocks','Assessments'))+head(m.score+' / '+m.set.length,'Submitted · Completion records participation. Open each question to review your answer.')+exposure(m)+'<div class=card>'+join(m.set.map((x,i)=>{let u=get(x);return fold((m.answers[i]===u.correct_option_index?'✓ ':'Retry · ')+u.prompt,'<p>Your answer · '+esc(u.options[m.answers[i]]??'Skipped')+'</p><p>Correct answer · '+esc(u.options[u.correct_option_index])+'</p><p>'+esc(u.solution)+'</p>'+link('task/'+x,'Practise again','red'))}))+'</div>'}

function writeDraft(v){p.draft[id]=v;save()}
