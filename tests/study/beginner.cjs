const fs=require('fs'),vm=require('vm'),{JSDOM,VirtualConsole}=require('jsdom'),dir='server/private/v24/',read=x=>fs.readFileSync(dir+x,'utf8'),html=read('index.html').replace(/<script src="(.*?)"><\/script>/g,(_,s)=>'<script>'+read(s.split('?')[0]).replace(/<\/script>/gi,'<\\/script>')+'</script>')
let w,errors=[],log=console.log,el=s=>w.document.querySelector(s),els=s=>[...w.document.querySelectorAll(s)],val=s=>el(s)?.textContent.trim().replace(/\s+/g,' '),key='prepp20v4',state=()=>JSON.stringify(w.localStorage),tick=ms=>new Promise(r=>setTimeout(r,ms)),go=async h=>{w.location.hash=h;await tick(100);await tick(10)},click=async s=>{let e=typeof s=='string'?el(s):s;if(!e)throw Error('missing '+s+' '+w.location.hash);e.click();await tick(100);await tick(10)},press=t=>click(els('button').find(x=>x.textContent.trim()==t)),fill=(s,v,event='input')=>{el(s).value=v;el(s).dispatchEvent(new w.Event(event,{bubbles:true}))}
function open(h='',saved=''){
 w?.close();let vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message))
 w=new JSDOM(html,{url:'https://test.invalid/#'+h,runScripts:'dangerously',virtualConsole:vc,beforeParse(x){x.scrollTo=()=>{};x.HTMLElement.prototype.scrollIntoView=()=>{};if(saved)Object.assign(x.localStorage,JSON.parse(saved))}}).window
}
const assert=require('node:assert/strict')
open();w.lucide.createIcons=()=>{}
const data=JSON.parse(read('content.js').split(/^[^=]*=/)[1])
function show(path){w.history.replaceState({},'','#'+path);w.render()}
let count=0
for(const [kind,bank] of Object.entries({a:data[8],q:data[2],s:data[1],m:data[9],t:data[10]})){
 for(const [i,x] of bank.entries()){
  if(x.ml)continue
  show('task/'+kind+i)
  assert.equal(val('h2'),x.title)
  if(kind=='t'){
   assert(val('main').includes(x.think));assert(val('details').includes(x.answer))
  }else if(x.ask){
   assert.equal(val('.mlask'),x.ask);assert.equal(val('.mlcontext'),x.context)
   assert.equal(new Set(x.options).size,4);assert.equal(els('.choice').length,4)
   assert(!el('details').open);el('summary').click();assert.equal(val('details p'),x.hint)
   el('.mt .primary').click();assert(val('#result').includes('Select an answer'))
   els('.choice')[(x.correct_option_index+1)%4].click();el('.mt .primary').click()
   assert(!el('.notice.ok'));assert(val('#result').includes(x.solution))
   el('#result button').click();assert(!el('.chosen'))
   els('.choice')[x.correct_option_index].click();el('.mt .primary').click()
   assert(el('.notice.ok'));assert(val('.keyText').includes(x.options[x.correct_option_index]))
  }else{
   assert(x.preview.length);assert.equal(val('.walk'),x.walk);assert(val('main').includes(x.hint))
   assert(els('summary').some(x=>x.textContent=='Preview the output'))
   assert(el('textarea.code'));assert(el('#finish'))
  }
  count++
 }
}
assert.equal(count,261)
show('bank/a')
let visible=()=>els('#list a').filter(a=>a.style.display!='none').length
fill('#search','ml concepts');assert.equal(visible(),36)
fill('#search','');fill('#level','Probability and sampling','change');assert.equal(visible(),12)
assert.deepEqual(errors,[]);log(count,'activities and OA filters passed');w.close()
