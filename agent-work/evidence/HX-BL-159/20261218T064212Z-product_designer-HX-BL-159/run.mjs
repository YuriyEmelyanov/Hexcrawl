import {setup} from './setup.mjs'; const {page,close}=await setup(390,844); const snap=async name=>{await page.waitForTimeout(360);await page.screenshot({path:'../critic/'+name+'.png'})}, click=async(x,y)=>{await page.mouse.click(x,y);await page.waitForTimeout(240)},key=async k=>{await page.keyboard.press(k);await page.waitForTimeout(220)};

await snap('mobile-start')
import readline from 'node:readline';for await(const line of readline.createInterface({input:process.stdin})){if(line==='end')break;try{await eval('(async()=>{'+line+'})()');await snap('last');console.log('ready')}catch(e){console.log(e.message)}}await close()
