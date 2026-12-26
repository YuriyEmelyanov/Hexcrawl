import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {preview} from 'vite';
import {openEditorDetail,uploadEditorMap} from './editor-tabs.mjs';
import {chooseVttStart,waitVttResume} from './vtt-start.mjs';
import {createVttLoopbackFixture} from './vtt-loopback-fixture.mjs';

const server=await preview({preview:{host:'127.0.0.1',port:0}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const loopback=createVttLoopbackFixture();
const origin=server.resolvedUrls.local[0]+'?lang=en';
const fixture=JSON.parse(await readFile(new URL('../fixtures/classic-six-regions-seed42.json',import.meta.url)));
fixture.ui.selectedHex={q:3,r:-1};
const privateText='GM-only hex note Ω 5491';
const legacyWorldText='Legacy GM-only world note Ω 5492';
fixture.map.gmEntityNotes={world:legacyWorldText};
const tab=(page,key)=>page.locator(`[role=tab][data-vtt-tab="${key}"]`).click();
const party=page=>page.locator('[data-vtt-party="3,-1"]').waitFor({state:'attached'});
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const notes=page=>page.getByRole('textbox',{name:'GM notes',exact:true});
const mapEdit=page=>page.locator('[data-vtt-map-edit]');
const file=(name,buffer)=>({name,mimeType:'application/json',buffer});
async function openWorld(page){
  await mapEdit(page).click();
  await openEditorDetail(page,'world');
  assert.equal(await page.locator('.gm-notes').count(),0,'World notes intentionally hidden');
  await openEditorDetail(page,'hex');
  await page.locator('polygon.hex[data-hex-key="3,-1"]').dispatchEvent('click');
  await page.locator('[data-selected-hex="3,-1"]').waitFor({state:'attached'});
}
async function guestSeesParty(guest){
  await guest.waitForFunction(()=>document.querySelector('#position')?.value==='3,-1');
  assert.equal(await guest.locator('.gm-notes,#gm-notes-text').count(),0);
  assert.equal(await guest.getByText(privateText,{exact:true}).count(),0);
  assert.equal(await guest.getByText(legacyWorldText,{exact:true}).count(),0);
}
try{
  const ownerContext=await browser.newContext({viewport:{width:1363,height:930},acceptDownloads:true});
  const guestContext=await browser.newContext({viewport:{width:390,height:844},hasTouch:true});
  const importedContext=await browser.newContext({viewport:{width:1363,height:930}});
  await Promise.all([ownerContext,guestContext,importedContext].map(context=>loopback.attach(context)));
  const owner=await ownerContext.newPage(),guest=await guestContext.newPage(),imported=await importedContext.newPage();
  for(const page of [owner,guest,imported])page.setDefaultTimeout(12000);
  await owner.goto(origin);
  await uploadEditorMap(owner,file('map.json',Buffer.from(JSON.stringify(fixture))));
  await owner.locator('[data-selected-hex="3,-1"]').waitFor({state:'attached'});
  await button(owner,'Play').click();await chooseVttStart(owner);await party(owner);
  const calendar=await owner.locator('[data-vtt-calendar]').innerText();
  await tab(owner,'settings');
  const invite=owner.getByRole('link',{name:'Player link',exact:true});
  const originalInvitation=await invite.getAttribute('href');
  assert.ok(originalInvitation);

  await openWorld(owner);
  await button(owner,'Add note').click();
  await notes(owner).fill(privateText);
  await notes(owner).press('Escape');
  await button(owner,'Play').click();
  await mapEdit(owner).waitFor();await party(owner);
  assert.equal(await owner.locator('[data-vtt-calendar]').innerText(),calendar);
  await tab(owner,'settings');
  assert.equal(await invite.getAttribute('href'),originalInvitation);
  // Connect using the already-issued invitation. Guest registration itself is
  // a room write and should not race this test's revision-checked author edit.
  const guestUrl=new URL(originalInvitation);guestUrl.searchParams.set('lang','en');
  await guest.goto(guestUrl.href);await guestSeesParty(guest);
  await tab(guest,'characters');
  await guest.locator('#hero-player-name').filter({hasText:'You:'}).waitFor({state:'attached'});

  await owner.reload();await waitVttResume(owner,'settings');await party(owner);
  assert.equal(await invite.getAttribute('href'),originalInvitation);
  await guest.reload();await guestSeesParty(guest);
  await openWorld(owner);
  await button(owner,privateText).waitFor();
  await button(owner,'Play').click();
  await mapEdit(owner).waitFor();
  await tab(owner,'settings');
  const files=owner.locator('[data-vtt-game-files]');

  const [backup]=await Promise.all([owner.waitForEvent('download'),files.getByRole('button',{name:'Master game JSON',exact:true}).click()]);
  const bytes=await readFile(await backup.path());
  const saved=JSON.parse(bytes);
  assert.equal(saved.map.gmEntityNotes['hex:3,-1'],privateText);
  assert.equal(saved.map.gmEntityNotes.world,legacyWorldText,'legacy hidden world note remains intact');
  assert.deepEqual(saved.vttMaster.snapshot.position,{q:3,r:-1});

  await imported.goto(origin);
  await uploadEditorMap(imported,file('private-room-backup.json',bytes));
  await mapEdit(imported).waitFor();await party(imported);
  await openWorld(imported);
  await button(imported,privateText).waitFor();
  console.log('Private Hex note reenters the same live room, survives owner F5 and authenticated backup, and adds no guest access.');
}finally{
  await browser.close();
  await new Promise(resolve=>server.httpServer.close(resolve));
}
