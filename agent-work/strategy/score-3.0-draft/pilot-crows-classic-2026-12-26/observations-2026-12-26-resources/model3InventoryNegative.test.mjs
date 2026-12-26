import test from 'node:test';
import assert from 'node:assert/strict';
import {applyInventoryAction} from '../scripts/vtt-preview/inventory.mjs';
for(const crows of [true,false])test('Model3 inventory exact negative: '+(crows?'Crows':'Classic'),()=>{
 const a=crypto.randomUUID(),b=crypto.randomUUID(),actor=crypto.randomUUID(),id=crypto.randomUUID();
 const cards=[{id:a},{id:b}],stock={version:1,entries:[{id,holder:a,name:'Common rope',quantity:2}],receipts:[]};
 const command={kind:'inventory-spend',entryId:id,requestId:crypto.randomUUID(),revision:0,quantity:1};
 const op=(cmd,own,from=stock)=>applyInventoryAction(from,cmd,actor,cards,h=>h===own,0,undefined,crows);
 const before=structuredClone(stock);
 for(const quantity of [-1,0,0.5,3])assert.equal(op({...command,quantity},a),null);
 assert.equal(op(command,b),null);
 assert.deepEqual(stock,before);
 const result=op(command,a);
 assert.equal(result.entries.length,1);assert.equal(result.entries[0].quantity,1);assert.equal(result.entries[0].holder,a);
 assert.equal(result.receipts.length,1);assert.equal(op(command,a,result),result);
});
