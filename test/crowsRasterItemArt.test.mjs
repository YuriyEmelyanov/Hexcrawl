import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {crowPT3BaseItems} from '../scripts/vtt-preview/crow-pt3-base-items.mjs';
import {crowKnownItemKeys,crowManualIcons,crowItemView,crowItemArtSource,isCrowRasterArtId} from '../scripts/vtt-preview/crow-item-catalogue.mjs';
import {startPreview} from '../scripts/vtt-preview/server.mjs';

const canonical=crowPT3BaseItems.map(item=>crowItemArtSource(crowItemView({gear:{itemId:item.id}},false)));
const legacy=crowKnownItemKeys.map(catalogue=>crowItemArtSource(crowItemView({catalogue},false)));
const manual=Object.keys(crowManualIcons).map(iconId=>crowItemArtSource(crowItemView({gear:{iconId}},false)));
const all=[...new Set([...canonical,...legacy,...manual,'/crows/items/manual-crate.webp'])];

test('every one of 207 canonical items, including 81 spellbooks, has unique local raster artwork',()=>{
  assert.equal(canonical.length,207);
  assert.equal(new Set(canonical).size,207);
  assert.equal(all.length,215);
  const hashes=new Set();
  for(const path of all){
    assert.match(path,/^\/crows\/items\/[a-z0-9-]+\.webp$/);
    const file=readFileSync(new URL('../public'+path,import.meta.url));
    assert.equal(file.toString('ascii',0,4),'RIFF',path);
    assert.equal(file.toString('ascii',8,12),'WEBP',path);
    const digest=createHash('sha256').update(file).digest('hex');
    assert.ok(!hashes.has(digest),'identical duplicate artwork '+path);
    hashes.add(digest);
  }
  for(const item of crowPT3BaseItems)assert.equal(crowItemArtSource(crowItemView({gear:{itemId:item.id}},true)), '/crows/items/'+item.id+'.webp');
  assert.equal(crowItemArtSource({id:'https://outside.invalid/x',kind:'item',icon:'__proto__'}),'/crows/items/manual-crate.webp');
  assert.equal(isCrowRasterArtId('../private'),false);
});
test('raw master and guest origins serve only allowed item artwork',async()=>{
  const preview=await startPreview({playerPort:0});
  try {
    for(const base of [preview.base,preview.playerBase]){
      for(const path of all){
        const res=await fetch(new URL(path,base));
        assert.equal(res.status,200,path);
        assert.equal(res.headers.get('content-type'),'image/webp');
        assert.equal(Buffer.from(await res.arrayBuffer()).toString('ascii',8,12),'WEBP');
      }
      assert.equal((await fetch(new URL('/crows/items/arbitrary-unknown.webp',base))).status,404);
    }
  }finally{await preview.close();}
});
