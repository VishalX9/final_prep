const fs=require('fs'),vm=require('vm'),{JSDOM,VirtualConsole}=require('jsdom'),dir='server/private/v24/',read=x=>fs.readFileSync(dir+x,'utf8'),html=read('index.html').replace(/<script src="(.*?)"><\/script>/g,(_,s)=>'<script>'+read(s.split('?')[0]).replace(/<\/script>/gi,'<\\/script>')+'</script>')
let w,errors=[],log=console.log,el=s=>w.document.querySelector(s),els=s=>[...w.document.querySelectorAll(s)],val=s=>el(s)?.textContent.trim().replace(/\s+/g,' '),key='prepp20v4',state=()=>JSON.stringify(w.localStorage),tick=ms=>new Promise(r=>setTimeout(r,ms)),go=async h=>{w.location.hash=h;await tick(100);await tick(10)},click=async s=>{let e=typeof s=='string'?el(s):s;if(!e)throw Error('missing '+s+' '+w.location.hash);e.click();await tick(100);await tick(10)},press=t=>click(els('button').find(x=>x.textContent.trim()==t)),fill=(s,v,event='input')=>{el(s).value=v;el(s).dispatchEvent(new w.Event(event,{bubbles:true}))}
function open(h='',saved=''){
 w?.close();let vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message))
 w=new JSDOM(html,{url:'https://test.invalid/#'+h,runScripts:'dangerously',virtualConsole:vc,beforeParse(x){x.scrollTo=()=>{};x.HTMLElement.prototype.scrollIntoView=()=>{};if(saved)Object.assign(x.localStorage,JSON.parse(saved))}}).window
}
const assert=require('node:assert/strict')
;(async()=>{
open();await go('lesson/23');await go('task/a3/lesson-23');assert(el('.mlask'));log(val('main').slice(0,630))
await click(els('.choice')[1]);await press('Check answer');log(val('#result'));await press('Try again');assert(!el('.chosen'));await click(els('.choice')[w.eval('q.correct_option_index')]);await press('Check answer');await pressNext()
async function pressNext(){await click('#result .primary');assert.equal(w.location.hash,'#task/a60/lesson-23')}
await go('bank/a');log(els('#list b').slice(0,3).map(x=>x.textContent))
for(let b of els('.topics button').slice(1)){await click(b);let count=els('#list a').filter(x=>x.style.display!='none').length;log(b.textContent,count);assert.equal(count,12)}
await go('task/b1');assert.equal(els('details p').filter(x=>x.textContent).length,4);assert(el('table'));assert(el('pre'))
const expected='DDCDDBCADCCB'+'CCAB CABB CCBA'.replaceAll(' ','')+'BCABABB B ADBC'.replaceAll(' ','')
const bank=JSON.parse(read('content.js').split(/^[^=]*=/)[1])[8]
let n=0
for(const [i,x] of bank.entries()){
 if(!x.ml)continue
 assert.equal(String.fromCharCode(x.correct_option_index+65),expected[n++],x.code)
 w.history.replaceState({},'', '#task/a'+i);w.render()
 assert.equal(val('.mlask'),x.ask);assert.equal(val('.mlcontext'),x.context);assert.equal(els('.choice').length,4);assert.equal(new Set(x.options).size,4);assert(!el('details').open);el('summary').click();assert(el('details').open)
 els('.choice')[x.correct_option_index].click();el('.mt .primary').click();assert(el('.notice.ok'));assert(val('.keyText').includes(x.options[x.correct_option_index]))
}
assert.equal(n,36);log('Passed',n,'questions');assert.equal(errors.length,0);w.close()
})().catch(e=>{console.error(e,errors);process.exit(1)})
