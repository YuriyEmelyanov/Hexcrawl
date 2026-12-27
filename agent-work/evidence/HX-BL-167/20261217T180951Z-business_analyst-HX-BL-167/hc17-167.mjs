import {readWorkspacePanel} from './src/workspacePanel.ts'
import assert from 'node:assert/strict'
const store=new Map(), prefix='hexcrawl:workspace-panel:v1:'
Object.defineProperty(globalThis,'localStorage',{value:{getItem:k=>store.get(k)??null,removeItem:k=>store.delete(k)}})
const accepted={side:'right',collapsed:true,width:555,height:350}
store.set(prefix+'A',JSON.stringify(accepted))
for(const width of [0,-5,2.1,'555',9007199254740992,50000]){
store.set(prefix+'B',JSON.stringify({...accepted,width,draft:'test note',room:'test id'}))
const b=readWorkspacePanel('B')
assert.deepEqual(readWorkspacePanel('A'),accepted)
assert.deepEqual(b,width===50000?{...accepted,width}:{side:'left',collapsed:false})
console.log(width,typeof width,JSON.stringify(b),'B remains',store.has(prefix+'B'),'A unchanged')
}
