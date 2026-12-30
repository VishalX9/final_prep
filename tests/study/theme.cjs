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
show('today')
assert.equal(el('.pie').style.getPropertyValue('--fill'),'0deg')
el('[data-theme-switch]').click()
assert.equal(el('html').dataset.theme,'dark')
for(let n=1;n<=49;n++){
 show('lesson/'+n);assert(val('h1'),n+' title');assert(el('[data-theme-switch]'))
}
show('lesson/31');w.toggleSession(31);show('today')
assert.equal(el('.pie').style.getPropertyValue('--fill'),(360/49)+"deg")
open('today',state());w.lucide.createIcons=()=>{};show('today')
assert.equal(el('html').dataset.theme,'dark')
assert.equal(val('.pie'),'2%')
w.toggleSession(31);show('today');assert.equal(val('.pie'),'0%')
w.eval("for(const x of track)p.steps['session-'+x.session]=true;save()")
show('today');assert.equal(val('.pie'),'100%')
el('[data-theme-switch]').click()
assert.equal(el('html').dataset.theme,'light')
assert.deepEqual(errors,[])
w.close();log('PASS theme')
