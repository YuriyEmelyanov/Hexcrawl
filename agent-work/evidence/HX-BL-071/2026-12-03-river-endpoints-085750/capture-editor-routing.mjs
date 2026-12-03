import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root=process.cwd(), target=process.argv[2], profile=process.argv[3];
const helper=path.join(root,'test/helpers');
let text=await fs.readFile(path.join(helper,'generation-harness.mjs'),'utf8');
const old="const generateRiverForRegion = __profiled('generateRiverForRegion', generateRiverForRegionImpl);";
const revised='const generateRiverForRegion = createRegionRiverGenerator(generationLog, __profiled);';
const key=profile==='before'?old:revised;
const hook=`const witnessRiverRuns = [];
const generateRiverForRegionReal = ${key.split(' = ')[1].slice(0,-1)};
const generateRiverForRegion: typeof generateRiverForRegionReal = (region, regions, rivers, candidates, terrain, rng = fallbackRandomStreams) => {
  const input = JSON.parse(JSON.stringify({region, regions, rivers, candidates, terrain:[...(terrain ?? new Map())]}));
  const geography: number[] = [], poi: number[] = [];
  const probe = {geography:()=>{ const n=rng.geography(); geography.push(n); return n; },poi:()=>{ const n=rng.poi(); poi.push(n); return n; }};
  const result = generateRiverForRegionReal(region, regions, rivers, candidates, terrain, probe);
  witnessRiverRuns.push(JSON.parse(JSON.stringify({input,result,after:[...(terrain ?? new Map())],geography,poi})));
  return result;
};`;
text=text.replace("const source =", "let source =");
const a=text.indexOf("const ast =");
text=text.slice(0,a)+`if(!source.includes(${JSON.stringify(key)}))throw Error('Cannot instrument exact phase boundary');\nsource=source.replace(${JSON.stringify(key)}, ${JSON.stringify(hook)});\n`+text.slice(a);
text=text.replace('export const testGeometry = {','export const testGeometry = { witnessRiverRuns,');
const mod=path.join(helper,'hx071-river-boundary-diagnostic-085750.mjs');
await fs.writeFile(mod,text);
try{
  const {createGenerationHarness}=await import(pathToFileURL(mod).href);
  const file=await fs.readFile('test/fixtures/classic-six-regions-seed42.json','utf8');
  const presets=[
    {name:'continuation',size:'auto',coast:'mainland',coords:[{q:-1,r:0},{q:1,r:3}],seed:42},
    {name:'lake',size:'locality',coast:'auto',coords:[{q:4,r:-6}],seed:42},
    {name:'initial',size:'small_region',coast:'mainland',coords:[{q:0,r:0}],seed:42,initial:true},
    {name:'coastal-initial',size:'region',coast:'coast',coords:[{q:0,r:0}],seed:103,initial:true}
  ];
  const report=[];
  const hDigest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
  for(const {name,size,coast,coords,seed,initial} of presets){
    const h=createGenerationHarness(seed);h.render();
    h.guardRandom();
    h.setWindow({alert:m=>{throw Error(m)},matchMedia:()=>({matches:false})});
    h.injectFunction('readTextFile',async f=>f.text);
    if(!initial)await h.render().handleImportJson({target:{files:[{text:file}],value:'x'}});
    h.render().setGenSizeCategory(size);
    h.render().setGenCoastal(coast);
    const chain=[];
    for(const hex of coords){
      h.render().generateAt(hex);
      const {savedAt,...s}=h.render().createSaveData();
      chain.push({input:hex,digest:hDigest(s),regions:s.map.regions.length,rivers:s.map.rivers.length,rng:s.generation.streams,sec:s.map.rivers[0]?.sectors.length,head:s.map.rivers[0]?.vertexPath.at(-1)?.key});
    }
    report.push({name,chain,witnesses:h.geometry.witnessRiverRuns});
  }
  assert.equal(report[0].chain.at(-1).regions,8);
  assert.ok(report[1].chain[0].sec>=9);
  await fs.writeFile(target,JSON.stringify(report));
  console.log(JSON.stringify(report.map(x=>({name:x.name,chain:x.chain,calls:x.witnesses.length,geographyDraws:x.witnesses.reduce((n,y)=>n+y.geography.length,0)}))));
}finally{await fs.rm(mod);}
