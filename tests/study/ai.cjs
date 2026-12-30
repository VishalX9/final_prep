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
const ids=[32,33,34,35,36,26]
assert.equal(w.eval('track.filter(x=>x.unit).length'),6)
for(let [i,n] of [1,2,0,1,2,0].entries()){
 show('lesson/26/part'+i)
 assert(el('#ai-'+i))
 assert.equal(els('.aiUnit').length,1)
 assert(el('#notes'))
 assert.equal(els('#watch>.sourceRow').length,[1,2,1,1,1,2][i])
 let opts=els('.aiChoices button')
 opts[(n+1)%3].click();assert(val('#ai-'+i+' [role=status]').includes('Try again'))
 opts[n].click();assert(val('#ai-'+i+' [role=status]').includes('Correct'))
 show('lesson/'+ids[i])
 assert.equal(val('#aiCount'),'Check passed')
 if(i)assert(el('a[href*="t='+[0,6022,9455,5246,7330,12090][i]+'s"]'))
}
show('syllabus');fill('.lookup','agentic RAG');assert(el('#matches a[href="#lesson/36"]'))
fill('.lookup','sheryians');assert.equal(els('#matches a').length,5)
assert.deepEqual(errors,[]);log('AI checks passed');w.close()
