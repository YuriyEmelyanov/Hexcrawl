import assert from 'node:assert/strict';
import {applyReferenceAction,emptyReferenceLibrary,importReferenceTables,readReferenceLibrary} from '/tmp/hx79/scripts/vtt-static/reference-library.mjs';
let id=0;
const opts={makeId:()=>`assigned-${++id}`};
const makeFile=text=>({
 schema:'hexcrawl-reference-tables',version:1,
 tables:[{id:'ext-ford',public:false,method:'uniform',title:'Встречи у брода',rows:[
   {id:'row-1',text},
   {id:'row-2',text:'Пропущенный проводник',tableLink:{title:'Таблица проводников'}}
 ]}],cards:[]
});
const first=importReferenceTables(emptyReferenceLibrary(),makeFile('Первый выпуск'),opts);
const local=applyReferenceAction(first,{kind:'reference-save-table',table:{...first.tables[0],rows:[
 {...first.tables[0].rows[0],text:'Локальная правка'},first.tables[0].rows[1]
]}}).library;
const updated=importReferenceTables(local,makeFile('Автор версии изменил ту же строку'),opts);
const replay=importReferenceTables(updated,makeFile('Автор версии изменил ту же строку'),opts);
assert.equal(updated.tables.length,2);
assert.equal(replay.tables.length,3);
assert.equal(replay.tables[0].rows[0].text,'Локальная правка');
assert.equal(new Set(replay.tables.map(x=>x.id)).size,3);
assert.ok(replay.tables.every(t=>t.rows[1].tableLink.title==='Таблица проводников'&&!t.rows[1].tableLink.id));
assert.deepEqual(readReferenceLibrary(structuredClone(replay)),replay);
console.log(JSON.stringify({initialTables:1,afterExternalChange:2,afterReplay:3,localEdit:replay.tables[0].rows[0].text,incomingChange:replay.tables[1].rows[0].text,referenceRemainsUnresolved:replay.tables[2].rows[1].tableLink,recovered:true}));
