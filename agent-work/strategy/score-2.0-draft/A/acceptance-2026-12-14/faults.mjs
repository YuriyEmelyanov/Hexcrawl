import {createLocalVttRoomStore} from '../scripts/vtt-static/room-store.mjs';
import assert from 'node:assert/strict';
// Exercise the production transaction wrapper. Model only abort scheduling, not disk durability.
let phase,committed;
const db={
 transaction(names,mode){
  assert.equal(names.length,2);
  if(phase===0)throw new DOMException('closed','InvalidStateError');
  const staged=structuredClone(committed);
  const tx={objectStore(name){
   const headers=name===names[0];
   return {
    get(k){
     const result={result:staged[headers?'header':'snapshot']};
     queueMicrotask(()=>result.onsuccess());return result;
    },
    put(v){
     if(phase===1 && !headers){queueMicrotask(()=>{tx.error=new DOMException('abort','AbortError');tx.onabort()});return;}
     staged[headers?'header':'snapshot']=structuredClone(v);
     if(!headers)queueMicrotask(()=>{
      if(phase!==3){tx.error=new DOMException('abort','AbortError');tx.onabort()}
      else{committed=staged;tx.oncomplete()}
     });
    }
   };
  }};
  return tx;
 }
};
globalThis.indexedDB={open(){const req={result:db};queueMicrotask(()=>req.onsuccess());return req;}};
for(phase of [0,1,2,3]){
 committed={header:{masterKey:'sample',writeId:'A'},snapshot:{revision:1,items:3}};
 const store=createLocalVttRoomStore();
 const result=store.update(committed.header,{masterKey:'sample',revision:2,items:2,retiredPlayerKeys:[]});
 if(phase!==3)await assert.rejects(result);else assert.equal(await result,true);
 assert.equal(committed.snapshot.items,phase===3?2:3);
 assert.equal(committed.header.writeId==='A',phase!==3);
 console.log('phase',phase,'item balance',committed.snapshot.items,'old header',committed.header.writeId==='A');
}
