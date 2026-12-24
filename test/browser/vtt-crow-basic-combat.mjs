import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {regionFixture} from '../helpers/region-fixture.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';
import {chooseVttStart} from './vtt-start.mjs';

const server=await preview({...(process.env.VTT_DIST_DIR&&{build:{outDir:process.env.VTT_DIST_DIR}}),preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true});
const loopback=createVttLoopbackFixture();
const gmContext=await browser.newContext({viewport:{width:1363,height:936}});
const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
const otherContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
await Promise.all([gmContext,guestContext,otherContext].map(context=>loopback.attach(context)));
const [gm,guest,other]=await Promise.all([gmContext,guestContext,otherContext].map(context=>context.newPage()));
for(const page of [gm,guest,other])page.setDefaultTimeout(20000);
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const battle=p=>p.locator('#vtt-panel-battle .battle-scene-panel');
const field=p=>p.locator('.battle-scene-board .battle-scene-stage');
const allAttackRows=p=>p.locator('#vtt-panel-chat .vtt-chat li').filter({hasText:/Мира атакует ножом/i});
const privateRows=p=>allAttackRows(p).filter({hasText:'Только мне'});
const token=(p,id)=>field(p).locator(`[data-battle-token="${id}"]`);
const key=async(p,x,y)=>{
 const stage=field(p);
 await stage.waitFor();
 const box=await stage.boundingBox();
 return {x:Math.round(box.width*x),y:Math.round(box.height*y)};
};
async function dropCell(p,source,x,y){
 await source.dragTo(field(p),{targetPosition:await key(p,x,y)});
}
try {
 const origin=server.resolvedUrls.local[0],file=regionFixture();
 file.ui.crowsEnabled=true;
 await gm.goto(new URL('/?lang=ru',origin).href);
 await gm.locator('.controls--transfer > button:not([disabled])').waitFor({state:'attached'});
 await gm.locator('input[type=file]').first().setInputFiles({name:'battle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 await gm.locator('[data-selected-hex="2,0"]').waitFor({state:'attached'});
 await gm.getByRole('button',{name:/^(В игру|Play|Гекскроул|Hexcrawl)$/}).click();
 await chooseVttStart(gm);
 await tab(gm,'settings');
 const invite=new URL(await gm.getByRole('link',{name:/^(Ссылка игроков|Player link)$/}).getAttribute('href'));
 invite.searchParams.set('lang','ru');
 await Promise.all([guest.goto(invite.href),other.goto(invite.href)]);
 await Promise.all([tab(guest,'characters'),tab(other,'characters')]);
 for(const p of [guest,other])await p.locator('#hero-player-name').filter({hasText:/Вы:|You:/}).waitFor({state:'attached'});
 const menu=guest.locator('.crow-create-menu');
 await menu.locator('.crow-create-toggle').click();
 const [picker]=await Promise.all([guest.waitForEvent('filechooser'),guest.getByRole('button',{name:'Загрузить',exact:true}).click()]);
 const knife=crypto.randomUUID();
 const bundle={schema:'hexcrawl-crows-hero',version:1,edition:'PT3',
  hero:{name:'Мира',description:'Private card fixture',crow:{edition:'PT3',version:1,stamina:2,maxStamina:7,mind:1,strength:1,agility:2,
    speed:5}},
  items:[],pets:[],cargo:[]};
 let ownerAccess;
 const imported=loopback.holdNextResponse(fields=>{
  if(fields.view!=='heroes'||!fields.body||JSON.parse(fields.body).kind!=='import-crow-hero')return false;
  ownerAccess=fields.heroAccess;return true;
 });
 await picker.setFiles({name:'quick-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 assert.equal(await imported.arrived,200);assert.ok(ownerAccess);imported.release();
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();

 await tab(gm,'battle');

 await battle(gm).locator('[data-battle-new-scene]').click();
 const name=battle(gm).getByLabel('Название боя',{exact:true});if(await name.isVisible())await name.fill('Брод');
 await battle(gm).locator('[data-battle-board-source=blank]').click();
 await battle(gm).getByLabel('Клеток по горизонтали',{exact:true}).fill('8');
 await battle(gm).getByLabel('Клеток по вертикали',{exact:true}).fill('24');
 await battle(gm).getByRole('button',{name:/^(Создать поле|Создать)$/}).click();
 await field(gm).waitFor();
 const heroSource=gm.locator('[data-battle-hero-source]').getByRole('button',{name:'Мира',exact:true});
 await dropCell(gm,heroSource,0.4,0.3);
 const heroToken=field(gm).locator('[data-battle-token][aria-label=Мира]');await heroToken.waitFor();
 const heroID=await heroToken.getAttribute('data-battle-token');
 await Promise.all([tab(guest,'battle'),tab(other,'battle')]);
 assert.equal(await gm.locator('.battle-field-toolbar [data-battle-share]').getAttribute('aria-pressed'),'false');
 assert.equal(await field(guest).isVisible(),false,'private board not shown on creation');
 assert.equal(await field(other).isVisible(),false);
 // A GM can rehearse her own placed hero's action, privately, before sharing.

 const quick=p=>p.locator('.battle-field-quick [data-battle-selected]');
 const unarmed=p=>quick(p).getByRole('button',{name:'Рукопашная атака',exact:true});
 const group=p=>quick(p).getByRole('button',{name:'Действия',exact:true});
 const chatRows=p=>p.locator('#vtt-panel-chat .vtt-chat li');
 await gm.locator('.side-panel-toggle').click();
 await heroToken.click();
 await unarmed(gm).click();
 await gm.locator('.side-panel-toggle').click();
 await tab(gm,'chat');
 await chatRows(gm).filter({hasText:'Рукопашная атака'}).waitFor();
 assert.match(await chatRows(gm).filter({hasText:'Рукопашная атака'}).innerText(),/Только мне/);
 for(const p of [guest,other]){await tab(p,'chat');assert.equal(await chatRows(p).filter({hasText:'Рукопашная атака'}).count(),0);}
 await tab(gm,'battle');
 // Keep this player's already mounted hero projection at the pre-share
 // revision while the actual battle view becomes public. The next click must
 // safely recover the explicitly rejected revision without duplicate rolls.
 const staleHero=loopback.holdNextResponse(fields=>fields.view==='heroes'&&!fields.body&&fields.heroAccess===ownerAccess);
 assert.equal(await staleHero.arrived,200);
 await gm.locator('[data-battle-share]').click();
 await gm.locator('[data-battle-share][aria-pressed=true]').waitFor();
 for(const p of [guest,other]){await tab(p,'battle');await token(p,heroID).waitFor();await p.locator('.side-panel-toggle').click();await token(p,heroID).tap();}
 assert.equal(await unarmed(other).count(),0);
 await unarmed(guest).tap();
 await guest.locator('[data-battle-status]').filter({hasText:'Результат действия в чате.'}).first().waitFor({state:'attached'});
 staleHero.release();
 await group(guest).tap();
 const dialog=guest.locator('.battle-ability-dialog');
 await dialog.waitFor();
 await dialog.getByRole('button',{name:'Захват',exact:true}).tap();
 await group(guest).tap();
 await dialog.getByRole('button',{name:'Спровоцировать',exact:true}).tap();
 await group(guest).tap();
 assert.equal(await dialog.getByRole('button',{name:/Контратака/}).count(),0,'no held weapon required for base actions, weapon reactions withheld');
 await dialog.getByRole('button',{name:'Закрыть'}).tap();
 for(const p of [guest,other]){assert.equal(await p.locator('.map-card.is-panel-collapsed').count(),1);await p.locator('.side-panel-toggle').click();}
 for(const p of [gm,guest,other]){await tab(p,'chat');const publicRows=chatRows(p).filter({hasNotText:'Только мне'});
  await publicRows.filter({hasText:'Спровоцировать'}).waitFor();
  assert.equal(await publicRows.filter({hasText:'Рукопашная атака'}).count(),1,'one click produces exactly one public roll after a stale revision');
  assert.match(await publicRows.filter({hasText:'Рукопашная атака'}).innerText(),/2d10\+2/);
  assert.match(await publicRows.filter({hasText:'Захват'}).innerText(),/2d10\+1/);
  assert.doesNotMatch(await publicRows.filter({hasText:'Спровоцировать'}).innerText(),/2d10/);
 }
 console.log('No-equipment GM private and mobile guest public baseline actions, unauthorized observer controls, no-roll taunt chat verified.');
} finally {await browser.close();await new Promise(resolve=>server.httpServer.close(resolve));}
