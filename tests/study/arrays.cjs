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
const path=[19,49,20,21,22,23]
show('course/3')
const ids=els('.phase[open] a[href^="#lesson/"]').map(a=>Number(a.hash.split('/')[1]))
assert.deepEqual(ids.slice(ids.indexOf(19),ids.indexOf(23)+1),path)
show('lesson/49')
assert.deepEqual(els('#watch a').map(a=>new URL(a.href).searchParams.get('v')),['gDqQf4Ekr2A','H52p90uVUGA','_T4Tr2Y6yd4'])
assert.equal(val('#watch .counter'),'3 videos')
el('#watch input').click();show('today')
assert.equal(el('.banner a').hash,'#lesson/49/watch')
assert(val('.tasks').includes('1 of 3 watched'))
open('lesson/49',state());w.lucide.createIcons=()=>{};show('lesson/49')
assert(el('#watch input').checked)
els('#watch input').slice(1).forEach(e=>e.click());show('today')
assert.equal(el('.banner a').hash,'#lesson/49/practice')
show('syllabus');w.findTopics('array');assert(el('#matches a[href="#lesson/49"]'))
for(let n of path.slice(1,-1)){
 show('lesson/'+n)
 assert(els('#watch a').length>=2)
 assert(el('#practice .aiChoices'))
 let i=w.eval('bySession('+n+').check.correct')
 els('#mlCheck button')[1-i].click();assert(val('#mlAnswer').includes('Try again'))
 els('#mlCheck button')[i].click();show('lesson/'+n);assert(val('#mlAnswer').includes('Correct'))
 if(n!==49){assert(!el('#practice details').open);assert(el('#practice details a[href*="youtube"]'))}
 w.toggleSession(n);assert.equal(w.location.hash,'#lesson/'+path[path.indexOf(n)+1])
}
for(const x of w.eval("track.filter(x=>x.phase===3)"))assert(x.videos.some(v=>!v.after&&!v.optional),x.title+" lacks a pre-practice video")
let clips=w.eval('track.flatMap(x=>x.videos)')
assert.equal(new Set(clips.map(x=>x.key)).size,clips.length)
for(let v of clips){
 assert.equal(new URL(v.url).searchParams.get('t'),v.start_seconds+'s',v.focus)
 assert(v.stop_seconds>v.start_seconds||v.suggested_limit_minutes>0||v.display==='Full video',v.focus)
}
assert.deepEqual(errors,[]);w.close();log('DSA progression, video metadata, saved answers, search and resume passed')
