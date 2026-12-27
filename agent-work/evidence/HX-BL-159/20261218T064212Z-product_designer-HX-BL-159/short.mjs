import {setup} from './setup.mjs'
for(const w of [320,1280]){
const {page:p,close}=await setup(w,w===320?640:844)
const old=!!process.env.VTT_DIST_DIR, label=(old?'base':'head')+w, key=k=>p.keyboard.press(k)
const see=async tag=>{await p.waitForTimeout(240);console.log(label,tag,await p.evaluate(()=>[document.querySelector('[role=tab][aria-selected=true]')?.title,document.querySelector('[aria-label=Кубики]')?.getAttribute('aria-expanded'),document.activeElement.ariaLabel||document.activeElement.textContent.slice(0,14)]));await p.screenshot({path:'../critic/'+label+tag+'.png'})}
try{
await see('start')
for(const name of ['Чат','Кубики']){const b=p.getByRole(name==='Чат'?'tab':'button',{name,exact:true});if(w===320)await b.tap();else await b.click();await see(name==='Чат'?'chat':'dice')}
await key(old?'Space':'Escape');await see('esc')
await key('Shift+Tab');await key('ArrowRight');await see('people')
for(let i=0;i<3;i++)await key('Tab')
await key('Enter');await see('hero')
}finally{await close()}
}
