// Run before first paint. Keep the display preference separate from student data.
(function(){
 const key='prepp-theme',root=document.documentElement
 const system=window.matchMedia?.('(prefers-color-scheme: dark)')
 const preference=()=>{try{return localStorage.getItem(key)}catch{return null}}
 function apply(value){
  const dark=value==='dark'||(!value&&system?.matches)
  root.dataset.theme=dark?'dark':'light'
  document.querySelectorAll('[data-theme-switch]').forEach(b=>{
   b.title=dark?'Switch to light mode':'Switch to dark mode'
   b.setAttribute('aria-label',b.title)
  })
 }
 window.themeButton=()=>{
  const title=root.dataset.theme==='dark'?'Switch to light mode':'Switch to dark mode'
  return '<button type="button" data-theme-switch title="'+title+'" aria-label="'+title+'"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path class="moon" d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/></g></svg></button>'
 }
 apply(preference())
 document.addEventListener('DOMContentLoaded',()=>{
  const buttons=document.querySelector('header nav .actions')
  if(buttons)buttons.insertAdjacentHTML('afterbegin',themeButton())
 })
 document.addEventListener('click',event=>{
  if(!event.target.closest('[data-theme-switch]'))return
  apply(root.dataset.theme==='dark'?'light':'dark')
  try{localStorage.setItem(key,root.dataset.theme)}catch{}
 })
 window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue)})
 system?.addEventListener('change',()=>{if(!preference())apply()})
})()
