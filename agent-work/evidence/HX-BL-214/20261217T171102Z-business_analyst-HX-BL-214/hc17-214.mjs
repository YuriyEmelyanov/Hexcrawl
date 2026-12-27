import {readFileSync, writeFileSync, unlinkSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {historyPage,historyPlaceSuggestions} from './scripts/vtt-preview/game-history.mjs'
import assert from 'node:assert/strict'
const rows=[0,10].map((q,i)=>({kind:'movement',id:'event-'+i,at:i,places:[{q,r:1,names:['Переправа']}]}))
for(const term of ['Переправа','(0,1)','10,1','event-0']){
 console.log(term,historyPage(rows,null,'all','any',term).rows.map(r=>r.id))
}
console.log('suggestions',historyPlaceSuggestions(rows))
const test=readFileSync('test/vttStaticRoomService.test.mjs','utf8')
const source=test.slice(0,test.indexOf('  const shared = await read(guest);',test.indexOf("test('game history orders")))+`
  await action({kind:'set-calendar',calendar:{...calendar,date:{...calendar.date,day:16}}});
  const fresh = await send('/state?view=chat',master,{kind:'roll',formula:'1d8',requestId:crypto.randomUUID()});
  const backup = await (await request('/open?backup=1',master)).json();
  const recovered=service(memoryRoomStore(),undefined,new Set([icon]));
  const response=await recovered('/open?recover=1',{method:'POST',key,body:{save:input.save,snapshot:backup,deferActivation:true}});
  assert.equal(response.status,200);
  const restoredKey=(await response.json()).masterPath.slice('/master#'.length);
  assert.equal((await recovered('/activate',{method:'POST',key:restoredKey})).status,204);
  for(const [query,expected] of [['Старая мельница',[turn,first.eventId]],['15.12.0093',[last.eventId,turn,first.eventId]],['16.12.0093',[fresh.eventId]],['Игрок 1',[last.eventId,turn,first.eventId]],['Ведущий',[fresh.eventId]],['Следопыт',[]]]){
    const hits=(await read({key:restoredKey},{lang:'ru',field:'any',query},recovered)).rows.map(x=>x.id);
    console.log(query,hits.length);
    assert.deepEqual(hits,expected);
  }
});
`
const file='test/hc17-214-probe.mjs'
writeFileSync(file,source,{flag:'wx'})
try{execFileSync(process.execPath,['--test','--test-name-pattern=game history orders',file],{stdio:'inherit'})}finally{unlinkSync(file)}
