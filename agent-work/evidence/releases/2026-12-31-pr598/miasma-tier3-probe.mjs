import assert from 'node:assert/strict';
import {freshR4,btn,tab,heroBundle} from './crows-r4-fixture.mjs';
import {day,dayBtn,dayText,requestRest,campConditions,setCheckbox,disablePlan} from './crows-day-ui.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada',owner:0,rations:4,traits:{cruelty:2,miasmaMask:3}},{name:'Bram',owner:1,rations:4,traits:{cruelty:0}}],clearWeather:true});
try {
 const own=p=>p.locator('.jr-crows-widget [data-party-cruelty]');
 await own(a).filter({hasText:'Ж 2'}).waitFor();
 assert.equal(await b.locator('.jr-crows-widget [data-party-cruelty="2"]').count(),0);
 await tab(a,'characters');await a.getByRole('button',{name:'Ada',exact:true}).click();
 const panel=a.locator('[data-crow-miasma]');await panel.getByText('Уныние',{exact:true}).waitFor();await panel.getByText('Ненасытность',{exact:true}).waitFor();
 await requestRest(gm);await campConditions(gm);await setCheckbox(gm,'В Миазме',true);await disablePlan(gm,label=>!label.includes('Миазма'));
 await dayText(gm,'Рационы 3');
 await gm.evaluate(()=>{let seq=[.999,.999,.0,.0,.0];window.__restoreMathRandom=Math.random;Math.random=()=>seq.shift()??0;});
 await dayBtn(gm,'Подтвердить отдых').click();
 await dayBtn(gm,'Снять свою жестокость').waitFor();
 const decision=gm.locator('[data-crow-miasma-decision]').filter({hasText:'Ada'});await decision.getByRole('button',{name:'Снять свою жестокость',exact:true}).click();
 await dayText(gm,'Предыдущий отдых: 2');
 await gm.evaluate(()=>{Math.random=window.__restoreMathRandom;delete window.__restoreMathRandom});
 await panel.getByText('Ненасытность',{exact:true}).waitFor();
 await panel.getByText('Уныние',{exact:true}).waitFor({state:'detached'});
 assert.match(await panel.innerText(),/2 рациона/);
 await own(a).filter({hasText:'Ж 0'}).waitFor();
 assert.equal(await b.locator('.jr-crows-widget [data-party-cruelty="2"]').count(),0);
 const checked=await heroBundle(a,'Ada');assert.equal(checked.hero.crow.cruelty,0);assert.equal(checked.hero.crow.miasmaMask,2);
 assert.deepEqual(errors,[]);console.log('PASS explicit Tier III self-clear inside Miasma without reload: own cruelty 2→0, Despair removed, Ravenous remains, 2 rations, other guest private.');
} catch(e){console.error(e.message);console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('OWNER',(await a.locator('body').innerText()).slice(-3000));process.exitCode=1;} finally {await close();}
