import fs from 'node:fs'
import {TraceMap,originalPositionFor} from '@jridgewell/trace-mapping'
const map=new TraceMap(JSON.parse(fs.readFileSync('dist-prof/assets/editor-BNAGJIaF.js.map')))
for(const file of process.argv.slice(2)){
const d=JSON.parse(fs.readFileSync(file+'.trace')),q=d.find(x=>x.name==='HXqueued'),end=d.find(x=>x.name==='HXframe')?.ts??Infinity
const events=d.filter(e=>e.pid===q.pid&&e.tid===q.tid)
const chunks=d.filter(e=>e.name==='ProfileChunk'&&e.pid===q.pid&&e.id===events.find(x=>x.name==='Profile').id).sort((a,b)=>a.ts-b.ts)
const nodes=new Map(),samples=[]
let t=events.find(e=>e.name==='Profile').args.data.startTime
for(const e of chunks){
 const {cpuProfile:p,timeDeltas}=e.args.data
 for(const n of p.nodes||[]){
  const f=n.callFrame,loc=f.url?.includes('editor-BNAGJIaF.js')&&originalPositionFor(map,{line:f.lineNumber+1,column:f.columnNumber})
  n.label=loc?.source?loc.source.split('/').pop()+':'+loc.line+':'+loc.column+' '+(loc.name||f.functionName):f.functionName||'?'
  nodes.set(n.id,n)
 }
 for(const [i,id] of (p.samples||[]).entries()){
  t+=timeDeltas[i]
  if(t>=q.ts&&t<=end)samples.push(id)
 }
}
const own=samples.filter(id=>nodes.get(id)?.label.includes("getCandidateBoundaryEdgesForRegion")).length;const m=JSON.parse(fs.readFileSync(file)).map;console.log(file,"regions",m.regions.length,"candidates",m.candidateHexes.length,"boundary self",own,100*own/samples.length)
const counts=new Map()
for(const id of samples)counts.set(id,(counts.get(id)||0)+1)
console.log(file,'doubleRAF ms',(end-q.ts)/1000,'observed ms',(Math.min(t,end)-q.ts)/1000,'samples',samples.length)
for(const name of ['Layout','UpdateLayoutTree','Paint']){
 const list=events.filter(x=>x.name===name&&x.ts>=q.ts&&x.ts<=Math.min(t,end))
 console.log(name,list.length,list.reduce((a,x)=>a+(x.dur||0),0)/1000)
}
for(const [id,count] of [...counts].sort((a,b)=>b[1]-a[1]).slice(0,10)){
 const chain=[]
 for(let n=nodes.get(id);n;n=nodes.get(n.parent))chain.push(n.label)
 console.log(count,chain.slice(0,6).join(' < '),chain.filter(x=>x.startsWith('App.tsx')).slice(0,2))
}
}
