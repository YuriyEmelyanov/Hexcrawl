// Node 24. Arguments: checkout 1007b2c3dcff40160b3f7d537fb368db49d5aac5 and checkout c775f2c20337f07f743a1e4138669656499270e6.
// Test-only rule binding uses existing App modules in the VM; the actual command is imported directly.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const [base, work] = process.argv.slice(2);
const baseHarness = await import(pathToFileURL(base+'/test/helpers/generation-harness.mjs'));
const {createGenerationHarness} = await import(pathToFileURL(work+'/test/helpers/generation-harness.mjs'));
const {createRegionCommand} = await import(pathToFileURL(work+'/src/regionConstruction.ts'));
const {createRegionTrialProgress} = await import(pathToFileURL(work+'/src/regionTrials.ts'));
const {createGenerationLogger} = await import(pathToFileURL(work+'/src/generationDiagnostics.ts'));
const sha = value => createHash('sha256').update(value).digest('hex');
const encode = value => JSON.stringify(value, (_name, entry)=> (entry instanceof Map ? [...entry] : entry instanceof Set ? [...entry] : entry));
const exportSave = h => {
  const {savedAt,...save} = h.render().createSaveData();
  return JSON.stringify(save);
};
const fields=['regions','rivers','roads','crossings','hexTerrainByKey','waterPoiByKey','biomeOverrideByHexKey','generation','toponyms','nextRoadId','nextRiverId','nextLakeId','candidateHexes','gmNotesByHexKey'];
const canonicalGeography = map => encode(Object.fromEntries(fields.map(f=>[f,map[f]])));
const consoleSink={log(){},warn(){},error(){}};
const make = (h, progress = createRegionTrialProgress()) =>
  createRegionCommand(h.geometry.regionAttemptRules(), progress, createGenerationLogger('',consoleSink));

function first(h) {
  h.render().setSeedInput('42');
  h.render().setGenCoastal('mainland');
}

const geo = createGenerationHarness(42), old = baseHarness.createGenerationHarness(42);
first(geo);first(old);
const empty = geo.render().captureDocument().map, input = encode(empty);
const options = {coastalPreference:'mainland'};
const command = make(geo);
const begin = command.buildRegion({accepted:empty,anchorHex:{q:0,r:0},options});
assert.equal(begin.success,true);
assert.equal(encode(empty),input,'command keeps accepted input');
geo.render().generateAt({q:0,r:0});
old.render().generateAt({q:0,r:0});
assert.equal(sha(canonicalGeography(geo.render().captureDocument().map)),sha(canonicalGeography(begin.proposal.map)));
assert.equal(sha(exportSave(geo)),sha(exportSave(old)),'full first editor result matches prior head');
console.log('first region native command and editor geographic result identical; editor full snapshot baseline',sha(exportSave(geo)));

async function openFixture(h) {
  const payload = readFileSync(work+'/test/fixtures/classic-six-regions-seed42.json','utf8');
  h.render();
  h.injectFunction('readTextFile', async f=>f.text);
  h.setWindow({alert:err=>assert.fail(err)});
  await h.render().handleImportJson({target:{files:[{text:payload}],value:'fixture'}});
  h.render().setGenCoastal('mainland');
  const note = h.render().regions[0].hexes.at(-1);
  h.render().setSelectedHex(note);
  h.render().changeNotesText(h.geometry.hexKey(note),'Authored checkpoint note');
  h.render().finishNotesGroup();
  assert.equal(h.render().captureDocument().map.gmNotesByHexKey[h.geometry.hexKey(note)],'Authored checkpoint note');
}
const a = createGenerationHarness(42), b = baseHarness.createGenerationHarness(42);
await openFixture(a);await openFixture(b);
const saves = [];
for(const anchorHex of [{q:-1,r:0},{q:1,r:3}]) {
  const accepted = a.render().captureDocument().map, before=encode(accepted);
  const result = make(a).buildRegion({accepted, anchorHex,options});
  assert.equal(result.success,true);
  assert.equal(encode(accepted),before);
  a.render().generateAt(anchorHex);
  b.render().generateAt(anchorHex);
  assert.equal(sha(canonicalGeography(a.render().captureDocument().map)),sha(canonicalGeography(result.proposal.map)));
  assert.equal(sha(exportSave(a)),sha(exportSave(b)),'full editor save matches prior head');
  saves.push(exportSave(a));
}
assert.equal(a.render().regions.length,8);
a.render().undoMap();
assert.equal(sha(exportSave(a)),sha(saves[0]));
const blocked = a.render().captureDocument().map, blockedSave=encode(blocked);
const occupied = make(a).buildRegion({accepted:blocked,anchorHex:{q:-1,r:0},options});
assert.deepEqual(occupied,{success:false,reason:'occupied_anchor'});
assert.equal(encode(blocked),blockedSave);
a.render().generateAt({q:-1,r:0});
assert.equal(sha(exportSave(a)),sha(saves[0]));
a.render().redoMap();
assert.equal(sha(exportSave(a)),sha(saves[1]));
console.log('continuation 6→7→8 with authored note, exact rollback, redo and occupied anchor refusal',sha(saves[1]));

const tractNode=createGenerationHarness(103), tractUI=createGenerationHarness(103);
for(const h of [tractNode,tractUI]) {
  h.render().setGenCoastal('mainland');
  h.injectFunction('exports.generateConnectedRegionFromAnchor',anchor=>[anchor]);
}
const p=createRegionTrialProgress();
const proposed=make(tractNode,p).buildRegion({accepted:tractNode.render().captureDocument().map,anchorHex:{q:0,r:0},options});
assert.equal(proposed.success,true);
assert.equal(proposed.proposal.kind,'tract');
assert.equal(p.attempt,30);
tractUI.render().generateAt({q:0,r:0});
assert.equal(sha(canonicalGeography(proposed.proposal.map)),sha(canonicalGeography(tractUI.render().captureDocument().map)));
console.log('30 forced small-region attempts fall back to the same actual tract and RNG in Node and editor',sha(canonicalGeography(proposed.proposal.map)));

await a.render().handleImportJson({target:{files:[{text:saves[1]}],value:'reopen'}});
assert.equal(sha(exportSave(a)),sha(saves[1]));
const reloaded=a.render().captureDocument().map;
const candidate=a.render().candidateHexes.at(0);
const follow = make(a).buildRegion({accepted:reloaded,anchorHex:candidate,options});
if(follow.success) {
  a.render().generateAt(candidate);
  assert.equal(sha(canonicalGeography(a.render().captureDocument().map)),sha(canonicalGeography(follow.proposal.map)));
}
console.log('reopened exact full document and compared the next accepted geographic proposal',follow.success);
