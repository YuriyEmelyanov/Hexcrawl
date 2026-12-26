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
 await gm.locator('[data-author-workspace][aria-busy=false]').waitFor({state:'attached'});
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
    speed:5,handEntry1:knife}},
  items:[{id:knife,name:'Knife',quantity:1,gear:{width:1,stack:1,catalogue:'Knife'}}],pets:[],cargo:[]};
 await picker.setFiles({name:'quick-actions.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
 await guest.getByRole('button',{name:'Мира',exact:true}).waitFor();
 await guest.locator('[data-section=sheet]').click();
 await guest.locator('[data-crow-place="hand:1"]').locator('..').getByRole('button',{name:/^Бросок атаки в чат/}).first().waitFor();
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

 const toolbar=p=>p.locator('[data-battle-condition-picker]');
 const box=p=>p.locator('.battle-condition-dialog');
 const toggle=(p,id)=>box(p).locator('[data-battle-toggle-condition="'+id+'"]');
 const badge=(p,id)=>field(p).locator('[data-battle-conditions="'+heroID+'"] [data-battle-condition="'+id+'"]');
 // Two clicks when the token is already selected, three from an
 // unselected board: keep the owner's approved condition-picker sequence.
 await heroToken.click();await gm.locator('[data-battle-share]').click();await token(guest,heroID).waitFor();
 await token(guest,heroID).tap();const quick=guest.locator('.battle-field-quick [data-battle-selected]');
 await quick.getByRole('button',{name:'Рукопашная атака',exact:true}).waitFor();
 assert.ok(await quick.getByRole('button',{name:/Атака: Нож/}).count());
 await toolbar(gm).click();await toggle(gm,'Unconscious').click();
 await badge(gm,'Unconscious').waitFor();await badge(guest,'Unconscious').waitFor();
 const {tokenBox,badgeBox}=await guest.waitForFunction(([id,condition])=>{
  const t=document.querySelector('[data-battle-token="'+CSS.escape(id)+'"]'), b=document.querySelector('[data-battle-conditions="'+CSS.escape(id)+'"] [data-battle-condition="'+CSS.escape(condition)+'"]');
  if(!t?.getClientRects().length||!b?.getClientRects().length||getComputedStyle(t).visibility!=='visible'||getComputedStyle(b).visibility!=='visible')return false;
  return {tokenBox:t.getBoundingClientRect().toJSON(),badgeBox:b.getBoundingClientRect().toJSON()};
 },[heroID,'Unconscious']).then(h=>h.jsonValue());
 assert.ok(badgeBox.y>=tokenBox.y+tokenBox.height-1);
 assert.equal(await quick.getByRole('button',{name:'Рукопашная атака',exact:true}).count(),0);
 assert.equal(await quick.getByRole('button',{name:/Атака: Нож/}).count(),0);
 assert.equal(await quick.getByRole('button',{name:'Действия',exact:true}).count(),0);
 await toggle(gm,'Unconscious').click();await badge(guest,'Unconscious').waitFor({state:'detached'});
 await quick.getByRole('button',{name:'Рукопашная атака',exact:true}).waitFor();
 assert.equal(await quick.getByRole('button',{name:'Рукопашная атака',exact:true}).isEnabled(),true);
 await quick.getByRole('button',{name:/Атака: Нож/}).first().waitFor();
 // Reconnect as each original guest. State and permission survive reload.
 await Promise.all([guest.reload(),other.reload()]);
 await Promise.all([tab(guest,'battle'),tab(other,'battle')]);
 await Promise.all([token(guest,heroID).waitFor(),token(other,heroID).waitFor()]);
 await token(guest,heroID).tap();
 await quick.getByRole('button',{name:'Рукопашная атака',exact:true}).waitFor();
 assert.equal(await badge(guest,'Unconscious').count(),0);
 await token(other,heroID).tap();
 assert.equal(await toolbar(other).isEnabled(),false);
 assert.equal(await other.getByText('Private card fixture',{exact:true}).count(),0);
 console.log('H03: selected token → picker → condition (2 clicks after selection); unavailable attacks and action menu absent while unconscious, restored on removal. Badge below token.');
} finally {await browser.close();await new Promise(r=>server.httpServer.close(r));}
