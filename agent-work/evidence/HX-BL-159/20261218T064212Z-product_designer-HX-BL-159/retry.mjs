import {setup} from './setup.mjs'
for (const width of [320,1280]){
 const {page:p,close}=await setup(width,width===320?640:844)
 const name=(process.env.VTT_DIST_DIR?'prior':'retry')+width
 const snap=async n=>{await p.waitForTimeout(220);console.log(name,n,await p.evaluate(()=>[document.activeElement.outerHTML.slice(0,100),document.querySelector('[aria-selected=true]')?.textContent,document.querySelector('[aria-label=Кубики]')?.getAttribute('aria-expanded')]));await p.screenshot({path:'../critic/'+name+n+'.png'})}
 const key=k=>p.keyboard.press(k)
 const hit=async l=>width===320?l.tap():l.click()
 const role=(role,name)=>p.getByRole(role,{name,exact:true})
 try{
 await snap('initial')
 await hit(role('tab','Чат'))
 await snap('idle')
 const msg=p.locator('input[placeholder*=Сообщение]')
 await hit(msg);await p.keyboard.insertText('WASD. К мельнице через лес? '.repeat(12))
 await key('Escape');await snap('draft')
 await hit(role('button','Кубики'));await key('Tab');await snap('active')
 if(width===320){await p.setViewportSize({width:640,height:320});await snap('turn');await p.setViewportSize({width:320,height:640});await snap('back')}
 await key('Escape');await snap('grip');await key('Shift+Tab');await snap('button');await key('Escape');await snap('returned')
 await key('Shift+Tab');await key('ArrowRight');await snap('next')
 await key('ArrowLeft');await snap('restored')
 console.log(name,'same draft',(await msg.inputValue())==='WASD. К мельнице через лес? '.repeat(12));await key('ArrowRight');for(let i=0;i<3;i++)await key('Tab');await key('Enter');await snap('hero')
 }catch(e){console.log(e.message);await snap('error')}finally{await close()}
}
