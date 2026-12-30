const fs=require('fs'),vm=require('vm'),{JSDOM,VirtualConsole}=require('jsdom'),dir='server/private/v24/',read=x=>fs.readFileSync(dir+x,'utf8'),html=read('index.html').replace(/<script src="(.*?)"><\/script>/g,(_,s)=>'<script>'+read(s.split('?')[0]).replace(/<\/script>/gi,'<\\/script>')+'</script>')
let w,errors=[],log=console.log,el=s=>w.document.querySelector(s),els=s=>[...w.document.querySelectorAll(s)],val=s=>el(s)?.textContent.trim().replace(/\s+/g,' '),key='prepp20v4',state=()=>JSON.stringify(w.localStorage),tick=ms=>new Promise(r=>setTimeout(r,ms)),go=async h=>{w.location.hash=h;await tick(100);await tick(10)},click=async s=>{let e=typeof s=='string'?el(s):s;if(!e)throw Error('missing '+s+' '+w.location.hash);e.click();await tick(100);await tick(10)},press=t=>click(els('button').find(x=>x.textContent.trim()==t)),fill=(s,v,event='input')=>{el(s).value=v;el(s).dispatchEvent(new w.Event(event,{bubbles:true}))}
function open(h='',saved=''){
 w?.close();let vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message))
 w=new JSDOM(html,{url:'https://test.invalid/#'+h,runScripts:'dangerously',virtualConsole:vc,beforeParse(x){x.scrollTo=()=>{};x.HTMLElement.prototype.scrollIntoView=()=>{};if(saved)Object.assign(x.localStorage,JSON.parse(saved))}}).window
}
const assert=require('node:assert/strict')
open()
const goTo=h=>{w.history.replaceState({},'','#'+h);w.render()}
assert(el('.banner'),JSON.stringify(errors))
w.lucide.createIcons=()=>{}
log(val('main').slice(0,450))
assert.equal(els('.tabs a').length,3)
assert(!el('.pace'));assert(val('.eyebrow').includes('Lesson 01'))
goTo('course');assert.equal(els('.phase').length,4);assert.equal(els('.stepNo').length,49)
goTo('syllabus');fill('.lookup','python');assert(el('#matches a'));fill('.lookup','')
let videos=0,external=new Set(),active=0
for(let n=1;n<=49;n++){
 goTo('lesson/'+n)
 for(let e of els('a[href*="youtube.com"]')){
 const u=new URL(e.href);assert(u.searchParams.has('t'));assert.equal(u.host,'www.youtube.com');videos++
 }
 for(const a of els('#practice .sourceRow a'))if(!a.href.includes('youtube.com'))external.add(a.href)
 assert(el('#notes'));assert(el('#review'))
 const links=els('.resources a').map(a=>a.hash.slice(1))
 for(let l of links){goTo('lesson/'+n);goTo(l);assert(el('main a[href="#lesson/'+n+'/practice"]'),l);active++}
}
log({videos,external:external.size,active});assert.equal(videos,93);assert.equal(external.size,25);assert.equal(active,73)
goTo('lesson/1');el('.sourceRow input').click();fill('#notes','My idea')
goTo('today');goTo('lesson/1');assert(el('.sourceRow input').checked);assert.equal(el('#notes').value,'My idea')
goTo('bank/h');assert.equal(els('#list a').length,100);assert.equal(els('#level option').length,7)
fill('#level','Partnership','change');assert.equal(els('#list a').filter(a=>a.style.display!='none').length,15)
for(let i=0;i<100;i++){
 goTo('task/h'+i)
 const q=w.eval('q')
 assert.equal(els('.choice').length,4);assert.equal(q.answer,q.options[q.correct_option_index]);assert(q.solution.length>50)
 els('.choice')[(q.correct_option_index+1)%4].click();el('.mt .primary').click();assert(el('.keyText'));assert(!el('.notice.ok'))
 el('#result button').click();els('.choice')[q.correct_option_index].click();el('.mt .primary').click();assert(el('.notice.ok'));assert(val('#result').includes(q.answer))
}
goTo('bank/h');log(val('main').slice(0,65))
goTo('mocks');w.begin(0);goTo('exam');assert(w.eval("p.exam.set.every(x=>x.startsWith('h'))"));el('.choice').click();w.submitTest();goTo(w.location.hash.slice(1));assert(el('details'))
assert.deepEqual(errors,[]);log('Curated checks passed');w.close()
