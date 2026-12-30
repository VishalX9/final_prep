// Keep original question IDs so earlier answers and saved items still belong to the learner.
const oaTopics=['Percentage','Ratio & Proportion','Profit & Loss','Partnership','Time & Work','Pipes & Cisterns']
function oaTopic(x){
 if(x[0]==='h')return get(x).topic
 const n=Number(x.slice(1))
 if(n<15)return oaTopics[0]
 if(n<30)return oaTopics[1]
 if(n<45)return oaTopics[[31,34,36,39,43].includes(n)?3:2]
 return oaTopics[n<60?5:4]
}
const oaIds=[...ids('q'),...ids('h')].sort((a,b)=>oaTopics.indexOf(oaTopic(a))-oaTopics.indexOf(oaTopic(b)))
const oaState={topic:'',status:'',search:'',page:0}
const oaSolved=x=>!!p.done[x]&&!p.errors[x]
const oaCount=()=>oaIds.filter(oaSolved).length
function oaRow(){return row('oa','OA Prep · Quantitative aptitude',oaCount()+' / '+oaIds.length+' solved · 6 topics · Self-paced','h')}
function oaFilter(){
 const {topic,status,search}=oaState
 return oaIds.filter(x=>(!topic||oaTopic(x)===topic)&&(!status||(status==='new'?!p.status[x]&&!p.errors[x]:status==='saved'?p.marks[x]:status==='retry'?p.errors[x]:oaSolved(x)))&&[get(x).code,get(x).prompt,get(x).title,oaTopic(x)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
}
let oaOrder=[]
function oaList(){
 const xs=oaFilter(),size=10
 oaState.page=Math.max(0,Math.min(oaState.page,Math.ceil(xs.length/size)-1))
 const start=oaState.page*size
 const rows=xs.slice(start,start+size).map(x=>{
  const o=get(x)
  return '<a class="row oaQuestion" href="#task/'+x+'/oa"><div class="grow"><small>'+esc([o.code,oaTopic(x),o.difficulty,p.marks[x]?'Saved':''].filter(Boolean).join(' · '))+'</small><b>'+esc(o.prompt)+'</b></div><span>'+(p.errors[x]?'Retry':oaSolved(x)?'Solved':'→')+'</span></a>'
 }).join('')
 return xs.length?'<div class="between wrap mt"><small>'+(start+1)+'–'+Math.min(start+size,xs.length)+' of '+xs.length+' questions</small><div class="flex">'+(start?btn('Previous','oaPage(-1)','outline'):'')+(start+size<xs.length?btn('Next 10','oaPage(1)','outline'):'')+'</div></div>'+rows:'<p class="mt">No questions match these filters. '+btn('Show all','oaReset()','outline')+'</p>'
}
function oaPage(step){oaState.page+=step;$('#oaResults').innerHTML=oaList();$('#oaResults').scrollIntoView({block:'start'})}
function oaChange(key,value){oaState[key]=value;oaState.page=0;$('#oaResults').innerHTML=oaList()}
function oaReset(){Object.assign(oaState,{topic:'',status:'',search:'',page:0});render()}
function oaPrep(){
 const n=oaCount(),first=oaIds.find(x=>p.errors[x])||oaIds.find(x=>!oaSolved(x))||oaIds[0]
 return back('course/3','Phase 3')+'<small class="overline">Online assessment · Quantitative aptitude</small><h1>OA Prep</h1><p class="muted">Practise in sets of ten. Open a hint if you get stuck, then check the worked solution. You can return here throughout your preparation.</p>'+
 '<section class="card part"><div class="between wrap"><h2>'+n+' / '+oaIds.length+' solved</h2>'+link('task/'+first+'/oa-all',p.errors[first]?'Retry a mistake':n===oaIds.length?'Practise again':n?'Continue practice':'Start practising','primary')+'</div>'+bar(n,oaIds.length)+
 '<div class="oaFilters"><input aria-label="Search questions" type="search" placeholder="Search by keyword or ID" value="'+esc(oaState.search)+'" oninput="oaChange(\'search\',this.value)"><select aria-label="Quant topic" onchange="oaChange(\'topic\',this.value)"><option value="">All topics</option>'+oaTopics.map(t=>'<option value="'+esc(t)+'" '+(t===oaState.topic?'selected':'')+'>'+esc(t)+' ('+oaIds.filter(x=>oaTopic(x)===t).length+')</option>').join('')+'</select><select aria-label="Question status" onchange="oaChange(\'status\',this.value)">'+Object.entries({'':'All questions',new:'Unattempted',retry:'Retry mistakes',saved:'Saved',solved:'Solved'}).map(([v,t])=>'<option value="'+v+'" '+(oaState.status===v?'selected':'')+'>'+t+'</option>').join('')+'</select></div><div id="oaResults">'+oaList()+'</div></section>'+
 '<div class="between wrap">'+link('mocks','Timed assessments','outline')+link('course/4','Phase 4 · Résumé & interviews','outline')+'</div>'
}
function oaNext(){
 const i=oaOrder.indexOf(id),n=i<0?null:oaOrder[i+1]
 return '<div class="flex wrap mt">'+link('oa','Return to OA Prep','outline')+(n?link('task/'+n+'/oa','Next question','primary'):'')+'</div>'
}

// Keep the main path approachable. Experienced learners can explain decisions under constraints.
const interviewPrompts={
 20:['A stream contains millions of IDs. You only need to detect repeats within the last 500 events. How would you bound memory?','Use a queue of the last 500 events and a map of counts. Check membership before inserting. Decrement the evicted ID and remove zero counts. A plain set loses track of duplicates on eviction. Expected work per event is constant and space is bounded by the window.'],
 21:['Two Sum now needs every unique pair of values. For [3, 3, 3, 1, 5] and target 6, which pairs survive?','Return (1, 5) and (3, 3) once each. Track frequencies and only emit a pair when its smaller value is processed. Equal values need at least two occurrences. Include the cost of storing the result.'],
 22:['Move zeros to the end without changing nonzero order. State what stays true after each read and show why the algorithm uses constant extra space.','Before the next read, the prefix ending just before the write pointer contains exactly the nonzero items seen so far, in order. The write pointer never passes the read pointer. Fill the tail once. Time is O(n) and extra space is O(1).'],
 23:['A delivery-time model uses actual arrival time as an input. Its test error looks excellent. Should it ship?','Arrival time is unavailable when the forecast is made. Remove it and any derived features. Rebuild features as of order time and evaluate on later orders against a simple baseline.'],
 25:['Only one in 100 transactions is fraudulent. The review team can check 50 of 10,000 transactions each day. What would you optimise?','Rank by risk and evaluate precision among the top 50, recall at that capacity and the value of missed fraud. Compare against a baseline on later days. Even a perfect ranking catches at most half the frauds if there are 100.'],
 45:['A boosted model beats a forest on a random split but fails next month. Describe the next experiment.','Use identical time-based folds and features available at prediction time. Check drift and leakage. Tune on earlier folds, compare performance by segment, then use the untouched final month once.'],
 48:['A dense customer segment swallows a smaller group when you increase the radius. How would you diagnose it without labels?','Scale the inputs, inspect nearest-neighbour distances and vary the radius and minimum sample count. Compare membership stability and noise rates. Check whether one global density threshold is plausible.'],
 34:['The chatbot gives the wrong date. How can you isolate retrieval quality from generation quality?','Label a small set of questions with correct source passages. Measure how often the right passage appears in the top results. Compare answers using retrieved passages and known-good passages. Check citations and include questions without an answer.'],
 36:['An agent repeatedly retrieves the same stale notice. What state and stopping rules would you add?','Track source IDs, dates and attempts. Stop on repeated evidence or at a fixed budget, then abstain or ask for clarification. Compare cost, latency and supported answers against one fixed retrieval step.'],
 26:['A placement workflow pauses for human approval before sending a reminder. A retry resumes the same node twice. How do you avoid duplicate reminders?','Persist approval and a unique reminder ID in state. Use the ID to deduplicate delivery at the sending service. Test retries after a successful send but before the workflow records the result.']
}
function studyBridge(x){
 if(x.session===31)return '<section class="card part"><h2>Read your first table</h2><p>One row is one application. Read across to see what happened. Read down a column to compare applications.</p>'+table(['Student','Company','Status'],[['Asha','EY','Interview'],['Asha','ZS','Applied'],['Ravi','EY','Applied']])+'</section>'
 if(x.session===11)return '<section class="card part"><h2>Starting here?</h2><p>A guesstimate is an estimate you can defend. For example, in a class of 100 students, suppose 90 own a smartphone and one in five of those owns an iPhone. That gives 90 × 0.2 = 18 iPhone users. The assumptions are yours to explain.</p><small>Try the campus version below. No SQL is required.</small></section>'
 const a=interviewPrompts[x.session]
 return a?'<section class="card part"><small class="overline">Optional · Interview challenge</small><h2>Explain your reasoning</h2><p>'+esc(a[0])+'</p>'+fold('Compare your approach','<p>'+esc(a[1])+'</p>')+'</section>':''
}
