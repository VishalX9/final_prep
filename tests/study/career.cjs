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
show('course/4')
assert.equal(els('.phase[open] .stepNo').length,4)
show('syllabus');assert.equal(els('.subject').length>=4,true)
show('lesson/37')
assert(el('a[href="sample-resume.pdf"]'))
assert(el('a[href="placement-starter.zip"]'))
w.toggleSession(37);assert(val('#projectNotice'))
w.selectBuild('36')
for(const box of els('.proof input'))box.click()
fill('#notes','Built and evaluated a placement chatbot.')
assert(w.eval('projectReady()'))
w.toggleSession(37)
assert.equal(w.location.hash,'#lesson/38')
for(const [i,name] of ['blackrock','ey','zs'].entries()){
 show('lesson/'+(38+i));assert(el('a[href="'+name+'.pdf"]'))
}
assert.deepEqual(errors,[]);w.close()
console.log('Career checks passed')
