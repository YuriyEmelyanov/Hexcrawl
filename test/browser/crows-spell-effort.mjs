import assert from 'node:assert/strict';
import {freshR4,tab,heroBundle,recordFrame} from './crows-r4-fixture.mjs';
import {waitVttResume} from './vtt-start.mjs';
const book='crow-pt3-item-spellbook-minor-healing';
const spec=(name,owner,skills,effort)=>{const id=crypto.randomUUID();return {name,owner,rations:2,traits:{mind:1,stamina:1,maxStamina:10,effort,maxEffort:2,skills:skills==='benefaction'?'Benefaction':'Elemental',rules:{skills:[skills]},handEntry1:id},items:[{id,name:'Minor Healing Book',quantity:1,gear:{width:1,stack:1,itemId:book,catalogue:'Spellbook · minor healing'}}]};};
const {gm,guests:[a,b],errors,close,relay}=await freshR4({heroSpecs:[spec('Ada',0,'benefaction',2),spec('Bram',1,'elemental',2),spec('Cleo',1,'benefaction',0)],guestCount:2});
const result=p=>p.locator('.crow-hand-result');
const cast=p=>p.getByRole('button',{name:'Исцелить себя · в чат',exact:true});
const effort=p=>p.locator('[data-crow-cast-decision=effort]');
const keep=p=>p.locator('[data-crow-cast-decision=keep]');
const rows=(p,name)=>p.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:new RegExp(name+' применяет «Малое исцеление»')});
const enabled=async(b,p)=>{await b.and(p.locator('button:enabled')).waitFor();await b.click();};
async function sheet(p,name){await tab(p,'characters');await p.getByRole('button',{name,exact:true}).and(p.locator('[data-crow-hero-tab]')).click();await p.locator('[data-section=sheet]').click();}
// Real authority uses Uint16Array(1) to roll dice. Stub only that primitive,
// never IDs, signatures or network; all commands still traverse real UI/host.
async function dice(...faces){await gm.evaluate(f=>{const old=window.__castingRandom??crypto.getRandomValues.bind(crypto);window.__castingRandom=old;let i=0;crypto.getRandomValues=function(a){if(a instanceof Uint16Array&&a.length===1){a[0]=(f[i++]??6)-1;return a;}return old(a);};},faces);}
const selectToken=async(p)=>{const token=p.locator('.battle-scene-stage [data-battle-token][aria-label=Ada]');await token.waitFor();if(await token.getAttribute('aria-pressed')!=='true')await token.click();};
try{
 await sheet(a,'Ada');await sheet(b,'Bram');await sheet(gm,'Ada');
 await dice(4,5,6);await enabled(cast(a),a);await effort(a).waitFor();await effort(gm).waitFor();
 assert.match(await result(a).innerText(),/Ступень 1/);assert.match(await effort(a).innerText(),/ступень 2/);assert.equal(await effort(b).count(),0);
 const pre=await heroBundle(a,'Ada');assert.equal(pre.hero.crow.effort,2);assert.equal(pre.hero.crow.stamina,1);
 for(const p of [a,b,gm]){await tab(p,'chat');assert.equal(await rows(p,'Ada').count(),0,'no finalized spell in chat before owner choice');}
 await a.reload();await sheet(a,'Ada');await effort(a).waitFor();await recordFrame(a,'spell-effort-owner-pending');
 await gm.reload();await waitVttResume(gm);await sheet(gm,'Ada');await effort(gm).waitFor();
 const lost=relay.dropNextResponse(({view,body})=>view==='heroes'&&Boolean(body)&&JSON.parse(body).kind==='crow-activate-item'&&JSON.parse(body).effort===true);
 await enabled(effort(a),a);await result(a).filter({hasText:/Усилие −1: 1 → 2/}).waitFor({timeout:30000});assert.deepEqual(lost.statuses,[200]);await recordFrame(a,'spell-effort-owner-final');
 const first=await heroBundle(a,'Ada');assert.equal(first.hero.crow.effort,1);assert.equal(first.hero.crow.stamina,4);assert.equal(first.items.find(r=>r.gear.itemId===book).gear.usageDice,undefined);
 for(const p of [a,b,gm]){await tab(p,'chat');await rows(p,'Ada').waitFor();assert.equal(await rows(p,'Ada').count(),1);assert.match(await rows(p,'Ada').innerText(),/Ступень 2.*Усилие −1: 1 → 2/);assert.doesNotMatch(await rows(p,'Ada').innerText(),/1d10:/);}
 // Second actual cast from the battle quick control and the owner's decision
 // on the same board. Non-owner cannot see the personal choice.
 await tab(gm,'battle');const battle=gm.locator('#vtt-panel-battle .battle-scene-panel');await battle.locator('[data-battle-new-scene]').click();
 await battle.locator('[data-battle-board-source=blank]').click();await battle.getByLabel('Клеток по горизонтали',{exact:true}).fill('8');await battle.getByLabel('Клеток по вертикали',{exact:true}).fill('12');await battle.getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 const stage=gm.locator('.battle-scene-stage');await stage.waitFor();const bounds=await stage.boundingBox();await gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Ada',exact:true}).dragTo(stage,{targetPosition:{x:Math.round(bounds.width*.4),y:Math.round(bounds.height*.3)}});
 await gm.locator('.battle-scene-stage [data-battle-token][aria-label=Ada]').waitFor();await gm.locator('[data-battle-share]').click();await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();
 for(const p of [gm,a,b]){await tab(p,'battle');await selectToken(p);}
 const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
 const castQuick=p=>quick(p).getByRole('button',{name:/^Применить:.*Малое исцеление/});
 const effortQuick=p=>quick(p).getByRole('button',{name:/^Усилие −1 · ступень 3$/});
 await dice(6,6,6);await enabled(castQuick(a),a);await effortQuick(a).waitFor();await effortQuick(gm).waitFor();assert.equal(await effortQuick(b).count(),0);
 const choiceGeometry=page=>page.waitForFunction(()=>{const pair=document.querySelector('[data-battle-cast-choices]'),rail=pair?.closest('.battle-selected-actions');if(!rail||pair.children.length!==2)return false;const r=rail.getBoundingClientRect();return [...pair.children].every(button=>{const b=button.getBoundingClientRect();return b.left>=Math.max(0,r.left)-1&&b.right<=Math.min(innerWidth,r.right)+1&&b.top>=r.top-1&&b.bottom<=r.bottom+1&&b.height>=44;});});
 await choiceGeometry(a);assert.equal(await quick(a).getByRole('button',{name:'Действия',exact:true}).count(),1);await recordFrame(a,'spell-effort-battle-pending');
 await a.setViewportSize({width:320,height:680});await choiceGeometry(a);await recordFrame(a,'spell-effort-battle-pending-320');await a.setViewportSize({width:390,height:844});await choiceGeometry(a);
 await enabled(effortQuick(a),a);await effortQuick(a).waitFor({state:'detached'});const second=await heroBundle(a,'Ada');assert.equal(second.hero.crow.effort,0);assert.equal(second.hero.crow.stamina,9);
 // No Effort, unrelated school, and critical/doom resolve without extra UI.
 await sheet(a,'Ada');await dice(6,6,6);await enabled(cast(a),a);await result(a).filter({hasText:/Ступень 2/}).waitFor();assert.equal(await keep(a).count(),0);
 await sheet(b,'Bram');await dice(6,6,6);await enabled(cast(b),b);await result(b).filter({hasText:/Ступень 2/}).waitFor();assert.equal(await keep(b).count(),0);const bram=await heroBundle(b,'Bram');assert.equal(bram.hero.crow.effort,2);
 await sheet(b,'Cleo');await dice(10,9);await enabled(cast(b),b);await result(b).filter({hasText:/Крит/}).waitFor();assert.equal(await keep(b).count(),0);
 await dice(1,2,33,1);await enabled(cast(b),b);await result(b).filter({hasText:/Рок.*Магическая отдача/}).waitFor();assert.equal(await keep(b).count(),0);
 const cleo=await heroBundle(b,'Cleo');assert.equal(cleo.hero.crow.effort,0);assert.equal(cleo.items.find(r=>r.gear.itemId===book).gear.usageDice,0);
 for(const p of [a,b,gm]){await tab(p,'chat');await rows(p,'Ada').nth(2).waitFor();assert.equal(await rows(p,'Ada').count(),3);assert.equal(await rows(p,'Ada').filter({hasText:/Усилие −1/}).count(),2);}
 assert.deepEqual(errors,[]);console.log('PASS actual GM + two mobile guests: matching school Tier I/II choices, owner/GМ private pending, lost response/reload, exact chat once, battle quick choice, no-effort/wrong-school/Crit/Doom.');
}catch(e){console.error('COMMANDS',JSON.stringify(relay.commands.slice(-15)));console.error('GM',(await gm.locator('body').innerText()).slice(-4000));console.error('A',(await a.locator('body').innerText()).slice(-3000));throw e;}finally{await close();}
