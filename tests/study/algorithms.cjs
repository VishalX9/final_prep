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
assert.equal(w.eval('track.filter(x=>x.check&&x.subphase_name==="Machine learning").length'),8)
for(let n=41;n<=48;n++){
 show('lesson/'+n)
 const correct=w.eval('bySession('+n+').check.correct')
 assert.equal(els('#watch .sourceRow').length,[41,45].includes(n)?2:1)
 els('#mlCheck button')[1-correct].click()
 assert(val('#mlAnswer').startsWith('Try again'))
 els('#mlCheck button')[correct].click()
 show('today');show('lesson/'+n)
 assert(val('#mlAnswer').startsWith('Correct'))
 assert(el('#practice textarea'))
 assert(el('#review'))
}
for(const [term,n] of [['knn',41],['decision trees',42],['random forest',43],['xgboost',45],['clustering',48]]){
 show('syllabus');fill('.lookup',term);assert(el('#matches a[href="#lesson/'+n+'"]'))
}
assert.deepEqual(errors,[]);w.close()
console.log('All eight ML lessons, quiz feedback, saved choices, scheduling and search passed')
