const builds=()=>track.filter(t=>t.project).sort((a,b)=>Number(b.ai===4)-Number(a.ai===4))
const projectSteps=['I built a working prototype and kept the code or demo.','I tested normal and missing-information cases and recorded the results.','I can explain one failure, my fix and the result.']
const projectReady=()=>builds().some(t=>String(t.session)===p.draft.build)&&projectSteps.every((_,i)=>p.steps['proof-'+i])&&!!p.draft['lesson-37']?.trim()
function selectBuild(value){
 if(value===p.draft.build)return
 if(p.steps['session-37'])p.steps['session-37']=false
 p.draft.build=value
 projectSteps.forEach((_,i)=>p.steps['proof-'+i]=false)
 save();render()
}
function careerLesson(x){
 const pdf='<a class="outline" target="_blank" rel="noopener" href="'+x.guide+'.pdf">'+(x.session===37?'View sample résumé':'Read the original PDF')+icon('external-link')+'</a>'
 if(x.session!==37)return '<section class="card part"><small class="overline">Experience '+(x.session-37)+' of 3</small><h2>Read the interview account</h2><p>'+esc(x.skip)+'</p>'+pdf+'</section>'
 const selected=builds().find(t=>String(t.session)===p.draft.build)
 const choice=selected?.project
 return '<section class="card part career"><small class="overline">Portfolio · Complete one build</small><h2>Choose your AI project</h2><p>'+esc(x.skip)+'</p>'+
 '<label for="build">Project</label><select id="build" onchange="selectBuild(this.value)"><option value="">Select one project</option>'+builds().map(t=>'<option value="'+t.session+'" '+(t===selected?'selected':'')+'>'+esc(t.ai===4?'Placement PDF chatbot · Recommended':t.project.focus)+'</option>').join('')+'</select>'+
 (!selected||selected.ai===4?'<h3>Placement PDF chatbot</h3><ol><li>Download the starter and run the local search baseline on the three fictional PDFs. Ask about skills, eligibility and the application deadline.</li><li>Follow the Sheryians chapter to add embeddings and an answer model. Show the document and page for each answer. If the evidence is missing, say so.</li><li>Test ten questions, including two with missing answers. Add a revised deadline. Record mistakes, correct one and test again.</li></ol><div class="flex wrap"><a class="outline" href="placement-starter.zip" download>Download Python starter</a></div>'+projectVideo(bySession(36).project)+'<small>Python and pypdf for the starter. The full tutorial may require an API key. Use fictional or approved public data only.</small>':
 '<h3>'+esc(choice.focus)+'</h3><p>'+esc(choice.goal)+'</p><a class="outline" target="_blank" rel="noopener" href="'+esc(choice.url)+'">Sheryians · '+esc(choice.display)+' ↗</a>')+
 '<h3>Project checklist</h3><small>Self-assessment · Keep your demo and test log. No upload required.</small>'+projectSteps.map((step,i)=>'<label class="proof"><input type="checkbox" '+(!selected?'disabled ':'')+(p.steps['proof-'+i]?'checked ':'')+'onchange="p.steps[&quot;proof-'+i+'&quot;]=this.checked;if(!this.checked)p.steps[&quot;session-37&quot;]=false;save()"> '+step+'</label>').join('')+
 '<p role="status" id="projectNotice"></p></section><section class="card part career"><small class="overline">One-page reference</small><h2>Write about your project</h2><p>The sample uses fictional details. Replace the numbers with your own test results. Be ready to explain one mistake and what changed.</p>'+pdf+'</section>'
}
