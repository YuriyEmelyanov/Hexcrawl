import {master as page,server,browser,other,invite} from './setup.mjs'
import {writeFile} from 'node:fs/promises'
await other.goto(invite)
const date=page.getByRole('button',{name:/^Date:/})
const log=[]
async function record(key){
 if(key) await page.keyboard.press(key)
 await page.waitForTimeout(500)
 const active=await page.evaluate(()=>({tag:document.activeElement.tagName,label:document.activeElement.getAttribute('aria-label')}))
 log.push({key,active,expanded:await date.getAttribute('aria-expanded'),sourceFocused:await date.evaluate(el=>el===document.activeElement)})
 if(key==='Tab'||key==='Escape')await page.screenshot({path:'../hc17-cal-audit/calendar'+(key==='Tab'?'Open':'Escape')+'.jpg'})
}
await date.focus()
for(const key of [null,'Enter','Tab','Escape'])await record(key)
console.log(log)
await writeFile('../hc17-cal-audit/focus.json',JSON.stringify(log,null,2))
await browser.close()
server.httpServer.close()
process.exit(log.at(-1).sourceFocused?0:1)
