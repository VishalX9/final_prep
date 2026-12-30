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
w.HTMLMediaElement.prototype.pause=()=>{}
w.HTMLMediaElement.prototype.play=()=>Promise.resolve()
let count=0
w.applyField("steps_undefined","true");show("lesson/31");assert(el("#watch input").checked);assert.equal(el("#watch input").dataset.key,"watch-31-0")
for(let n=1;n<=49;n++){
 show('lesson/'+n)
 if(n===49)for(const b of els('.demoTabs button')){
  b.click();assert.equal(els('video source').length,2)
  assert.equal(b.getAttribute('aria-pressed'),'true')
 }
 for(const button of els('.playClip')){
  const row=button.closest('.clipRow'),url=new URL(row.querySelector('a').href)
  button.click()
  const frame=row.querySelector('iframe')
  assert(frame,n+' '+url);assert.equal(els('iframe').length,1)
  let u=new URL(frame.src)
  assert.equal(u.pathname,'/embed/'+url.searchParams.get('v'))
  assert.equal(u.searchParams.get('start')+'s',url.searchParams.get('t'))
  count++
 }
 if(el('iframe')){el('[aria-expanded=true].playClip').click();assert(!el('iframe'))}
}
assert.equal(count,93);assert.deepEqual(errors,[]);w.close();log('PASS 93 player controls, destinations, start times and close buttons')
