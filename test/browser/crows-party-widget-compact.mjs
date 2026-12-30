import assert from 'node:assert/strict';
import {freshR4,tab,party,recordFrame} from './crows-r4-fixture.mjs';
const {gm,guests:[a,b],errors,close}=await freshR4({heroSpecs:[{name:'Ada'},{name:'Bram'},{name:'Slow',traits:{speed:3}}],guestCount:2,clearWeather:true});
const open=async p=>{await p.locator('[data-party-widget]').click();await party(p).waitFor()};
const shut=async p=>party(p).getByRole('button',{name:'Закрыть',exact:true}).click();
const grip=p=>p.locator('.jr-widget-grip');
try{
 await open(gm);
 assert.equal(await party(gm).locator('.jr-group:not(.jr-base) h4').count(),0);
 assert.equal(await party(gm).locator('.jr-crows-group:not(.jr-base) .jr-token').count(),3);
 assert.equal(await party(gm).locator('.cr-limiter').textContent(),'Темп ограничивает: Slow');
 await party(gm).getByRole('button',{name:'Slow на базу',exact:true}).click();
 await party(gm).getByRole('button',{name:'Slow в отряд',exact:true}).waitFor();
 assert.equal(await party(gm).locator('.cr-limiter').count(),0);
 for(const name of ['Bram']){await party(gm).getByRole('button',{name:name+' на базу',exact:true}).click();await party(gm).getByRole('button',{name:name+' в отряд',exact:true}).waitFor()}
 assert.equal(await party(gm).locator('.jr-crows-group:not(.jr-base) .jr-token').count(),1);
 assert.equal(await party(gm).locator('.cr-limiter').count(),0);
 await party(gm).getByRole('button',{name:'Ada на базу',exact:true}).click();await party(gm).getByRole('button',{name:'Ada в отряд',exact:true}).waitFor();
 assert.equal(await party(gm).locator('.jr-crows-group:not(.jr-base) .jr-token').count(),0);
 for(const name of ['Ada','Bram','Slow']){await party(gm).getByRole('button',{name:name+' в отряд',exact:true}).click();await party(gm).getByRole('button',{name:name+' на базу',exact:true}).waitFor()}
 assert.equal(await party(gm).locator('.jr-crows-group:not(.jr-base) .jr-token').count(),3);
 assert.equal(await party(gm).locator('.jr-base h4').textContent(),'На базе');
 assert.equal(await party(gm).getByRole('button',{name:/Назначьте персонажа игроку/}).count(),1);
 await party(gm).getByRole('button',{name:/Назначьте персонажа игроку/}).click();await gm.locator('[data-vtt-tab=characters][aria-selected=true]').waitFor();
 const assignments=gm.locator('details.vtt-hero-card[open]').filter({has:gm.getByText('Назначения игрокам',{exact:true})});await assignments.waitFor();assert.ok(await assignments.locator(':scope > label select').inputValue(),'specific missing player selected');
 await tab(gm,'hexcrawl');await open(gm);
 await b.locator('[data-vtt-tab=hexcrawl]').click();await open(b);await party(b).getByRole('button',{name:'Добавьте персонажа',exact:true}).click();
 await b.locator('[data-vtt-tab=characters][aria-selected=true]').waitFor();
 await b.locator('#assigned-hero-form:not([hidden])').waitFor();assert.ok(await b.locator('#assigned-hero-name').isVisible());
 // No guest can see the other guests' own unassigned-player prompts.
 await open(a);assert.equal(await party(a).getByRole('button',{name:/Назначьте персонажа игроку|Добавьте персонажа/}).count(),0);
 await shut(a);
 await party(gm).getByRole('button',{name:'Настроить переход',exact:true}).click();
 for(let i=0;i<20;i++)await party(gm).getByRole('button',{name:'Гексов на день +',exact:true}).click();
 await party(gm).getByRole('button',{name:'Применить',exact:true}).click();
 await party(gm).locator('.cr-trail small').getByText('…').waitFor();
 assert.ok(await party(gm).locator('.cr-trail i').count()<=10);
 await gm.setViewportSize({width:320,height:568});await recordFrame(gm,'party-compact-320');
 assert.ok(await party(gm).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'dialog horizontal fit');
 await shut(gm);await gm.setViewportSize({width:1363,height:936});
 // Touch drag on the grip, no modal open; position not shared with GM.
 const gs=await grip(gm).boundingBox(), before=await grip(a).boundingBox();
 const cdp=await a.context().newCDPSession(a),x=before.x+before.width/2,y=before.y+before.height/2;
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-55,y:y+15}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 const after=await grip(a).boundingBox();
 assert.ok(Math.abs(after.x-before.x)>20,'touch moved widget');
 assert.equal(await party(a).isVisible(),false,'drag does not open modal');
 assert.equal((await grip(gm).boundingBox()).x,gs.x);
 await a.reload();await grip(a).waitFor();assert.ok(Math.abs((await grip(a).boundingBox()).x-after.x)<2,'touch position persisted');
 await grip(a).press('Home');await a.locator('[data-party-widget]').tap();await party(a).waitFor();await a.keyboard.press('Escape');
 assert.equal(await party(a).isVisible(),false);
 await recordFrame(a,'party-compact-phone');
 assert.deepEqual(errors,[]);
 console.log('PASS compact roster 0/1/3, equal/slow speed, base shifts, own/GM missing-character workflow, bounded passage and individual touch relocation');
}finally{await close()}
