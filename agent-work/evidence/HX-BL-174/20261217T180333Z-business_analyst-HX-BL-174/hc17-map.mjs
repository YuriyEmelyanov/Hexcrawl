import fs from 'node:fs'
import {TraceMap,originalPositionFor} from '@jridgewell/trace-mapping'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const name='assets/editor-BNAGJIaF.js'
const raw=fs.readFileSync('dist/'+name)
assert.deepEqual(raw,fs.readFileSync('dist-prof/'+name))
console.log('normal = vite build --sourcemap hidden',createHash('sha256').update(raw).digest('hex'))
const map=new TraceMap(JSON.parse(fs.readFileSync('dist-prof/'+name+'.map')))
const s=raw.toString(),i=s.indexOf('ka(_a(Z),!0),await vb()')
assert.ok(i>=0)
for(const pos of [i,i+3,i+13]){
const head=s.slice(0,pos).split('\n'),loc={line:head.length,column:head.at(-1).length}
const v=originalPositionFor(map,loc)
console.log(loc,v)
assert.ok(v.source.endsWith('App.tsx'))
}
