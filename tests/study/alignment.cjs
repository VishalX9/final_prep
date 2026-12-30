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
show('today');assert.equal(el('.banner a').hash,'#lesson/31')
show('course');assert.equal(els('.stepNo').length,49)
show('day/1');assert(val('h1').includes('database'))
assert.equal(els('#watch .sourceRow').length,1)
assert(el('a[href*="aHZ0Pb9_uMY"]'));assert(!el('#practice .sourceRow'))
show('day/2');assert(val('h1').includes('filter rows'))
show('lesson/31');w.toggleSession(31);assert.equal(w.location.hash,'#lesson/1')
show('lesson/2')
assert.equal(els('#practice .sourceRow').length,2)
assert(!el('a[href*="weather-observation"]'))
el('#practice input').click()
show('lesson/5');assert(!el('#practice input').checked)
assert(el('a[href*="task/s19/"]'))
show('lesson/3');assert(el('a[href*="weather-observation"]'))
assert(!el('a[href*="task/s19/"]'))
show('lesson/6');assert(el('a[href*="duplicate-job-listings"]'))
show('lesson/9');assert(val('#watch').includes('14:18:08'))
show('lesson/11');show('task/e3/lesson-11')
fill('textarea','1000 people with 20 percent ownership');fill('#estimate','200')
w.estimateCheck();assert(!el('#total'));assert(val('#result').includes('ungraded'))
for(let i=16;i<=19;i++){show('lesson/'+i);assert(el('pre.starter'));assert(el('a[href*="programiz"]'))}
for(let i of [21,22]){show('lesson/'+i);assert(!el('#practice details').open);assert(el('#practice details a[href*="youtube"]'))}
show('lesson/1');el('#watch input').click();show('today');assert(val('.tasks').includes('1 of 2 watched'))
assert.equal(el('.banner a').hash,'#lesson/1/watch')
show('lesson/1');els('#watch input')[1].click();show('today')
assert.equal(el('.banner a').hash,'#lesson/1/practice')
assert.deepEqual(errors,[]);log('Prerequisite order, checkboxes, resume, Python starters and walkthrough timing passed');w.close()
