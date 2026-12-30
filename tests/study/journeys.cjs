const fs=require('fs'),vm=require('vm'),{JSDOM,VirtualConsole}=require('jsdom'),dir='server/private/v24/',read=x=>fs.readFileSync(dir+x,'utf8'),html=read('index.html').replace(/<script src="(.*?)"><\/script>/g,(_,s)=>'<script>'+read(s.split('?')[0]).replace(/<\/script>/gi,'<\\/script>')+'</script>')
let w,errors=[],log=console.log,el=s=>w.document.querySelector(s),els=s=>[...w.document.querySelectorAll(s)],val=s=>el(s)?.textContent.trim().replace(/\s+/g,' '),key='prepp20v4',state=()=>JSON.stringify(w.localStorage),tick=ms=>new Promise(r=>setTimeout(r,ms)),go=async h=>{w.location.hash=h;await tick(100);await tick(10)},click=async s=>{let e=typeof s=='string'?el(s):s;if(!e)throw Error('missing '+s+' '+w.location.hash);e.click();await tick(100);await tick(10)},press=t=>click(els('button').find(x=>x.textContent.trim()==t)),fill=(s,v,event='input')=>{el(s).value=v;el(s).dispatchEvent(new w.Event(event,{bubbles:true}))}
function open(h='',saved=''){
 w?.close();let vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message))
 w=new JSDOM(html,{url:'https://test.invalid/#'+h,runScripts:'dangerously',virtualConsole:vc,beforeParse(x){x.scrollTo=()=>{};x.HTMLElement.prototype.scrollIntoView=()=>{};if(saved)Object.assign(x.localStorage,JSON.parse(saved))}}).window
}
const assert=require('node:assert/strict')
open()
w.lucide.createIcons=()=>{}
const show=h=>{w.history.replaceState({},'','#'+h);w.render()}
function follow(sel){const a=el(sel);assert(a,sel);show(a.hash.slice(1))}
function fresh(h,s=''){open(h,s);w.lucide.createIcons=()=>{}}
function grade(i){els('.choice')[i].click();el('button[onclick="grade(this)"]').click()}
follow('.banner a')
assert(val('h1').includes('database'));assert(el('table'))
el('#watch input').click()
fill('#notes','Three rows. Status tells me who has an interview.')
fresh('today',state())
follow('.banner a')
assert(el('#watch input').checked)
assert(el('#notes').value.includes('Three rows'))
w.toggleSession(31);show('lesson/1')
assert(el('a[href*="sqlbolt"]'))
log('First-time student · resumed notes, video and SQL practice')
fresh('course/2')
follow('.phase[open] a.row')
assert(val('h1').includes('population'));assert(val('main').includes('Starting here?'))
fill('#notes','Students x phone ownership x iPhone share')
fresh('today',state());assert(el('.banner a').hash.startsWith('#lesson/11/'));follow('.banner a');assert(el('#notes').value.startsWith('Students'));log('Phase 2 resume passed')
show('lesson/11');w.toggleSession(11);assert.equal(w.location.hash,'#lesson/12')
show('lesson/12');assert(el('#practice'));assert(!el('#watch'))
for(const n of [13,14,15]){show('lesson/'+n);assert(el('.resources'));assert(el('#review'))}
fresh('course/3')
for(const n of [20,21,22,23,25,45,34,36,26]){
 show('lesson/'+n);assert(el('#review'));assert(el('#notes'));assert(val('main').includes('Compare your approach'))
}
show('lesson/30');w.toggleSession(30);assert.equal(w.location.hash,'#oa')
show('course/3');follow('.phase[open] a[href="#oa"]')
assert.equal(w.eval('oaIds.length'),175)
assert.equal(w.eval('new Set(oaIds.map(x=>get(x).prompt)).size'),175)
log('Topic counts',w.eval('oaTopics.map(t=>[t,oaIds.filter(x=>oaTopic(x)===t).length])'))
assert.equal(els('.oaQuestion').length,10)
follow('.oaQuestion')
assert.equal(w.location.hash,'#task/q0/oa')
el('button[onclick="toggleMark(this)"]').click()
grade(0)
assert(el('#result .notice:not(.ok)'))
show('saved');assert(el('a[href="#task/q0"]'))
show('retry');assert(el('a[href="#task/q0"]'))
show('oa');fill('[aria-label="Question status"]','retry','change')
assert.equal(els('.oaQuestion').length,1)
follow('.oaQuestion');grade(3);assert(el('#result .ok'))
follow('#result a');assert(el('#oaResults button'))
w.oaReset()
fill('[aria-label="Quant topic"]','Partnership','change')
assert(val('#oaResults').includes('of 20 questions'))
w.oaPage(1);follow('.oaQuestion');assert(w.location.hash.includes('/h'))
grade(w.eval('q.correct_option_index'));follow('#result a')
assert(val('#oaResults').includes('11–20'))
for(const x of w.eval('oaIds')){
 show('task/'+x+'/oa')
 assert.equal(els('.choice').length,4,x)
 assert(w.eval('q.hint&&q.solution&&q.options[q.correct_option_index]'),x)
 grade(w.eval('q.correct_option_index'))
 assert(el('#result .ok'),x)
}
fresh('oa',state())
assert(val('main').includes('175 / 175 solved'))
assert.deepEqual(errors,[])
log('All 175 quant questions graded and restored');w.close()
