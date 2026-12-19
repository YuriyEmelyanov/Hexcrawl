import assert from 'node:assert/strict';
import test from 'node:test';
import {crowPT3BackgroundForDice, crowPT3ReferenceLibrary, crowPT3TableIds, crowPT3TableSources, crowPT3LookupRows}
  from '../scripts/vtt-preview/crow-reference-catalog.mjs';
import {backgrounds,crowExpertises,crowNpcBenefits} from '../scripts/vtt-preview/crow-pt3.mjs';
import {localCrowProfile} from '../scripts/vtt-preview/crow-profile-locale.mjs';
import {rollCrow} from '../src/crowsHero.ts';
import {applyReferenceAction, projectReferenceTableLookup, readReferenceLibrary}
  from '../scripts/vtt-static/reference-library.mjs';

test('36 ordered PT3 pairs in both languages share row identity with lookup and the current generator', () => {
  const keys=[];
  for(const lang of ['en','ru']) {
    const library=readReferenceLibrary(crowPT3ReferenceLibrary(lang));
    const backgroundsTable=library.tables.find(table=>table.id===crowPT3TableIds.backgrounds);
    const lookup=projectReferenceTableLookup(library,'player').find(table=>table.id===backgroundsTable.id);
    assert.deepEqual(backgroundsTable.sides,[6,6]);
    assert.equal(backgroundsTable.usage,'dual');
    keys.push(lookup.rows.map(({id})=>id));
    for(let i=0;i<36;i++) {
      const first=1+Math.floor(i/6), second=1+i%6;
      const random=[(first-.5)/6,(second-.5)/6];
      const generated=rollCrow(lang==='ru',()=>random.shift()??0).card.crow;
      const viaDice=crowPT3BackgroundForDice(first,second,lang);
      assert.deepEqual(viaDice.definition,backgrounds[i]);
      assert.notEqual(viaDice.definition,backgrounds[i]);
      assert.ok(Object.isFrozen(viaDice.definition.kit[0]));
      assert.equal(viaDice.text,localCrowProfile(generated,'background',lang==='ru'));
      assert.deepEqual(lookup.rows[i],{id:viaDice.id,text:viaDice.text});
      const dice=[first-1,second-1];
      const draw=applyReferenceAction(library,{kind:'reference-roll',tableId:backgroundsTable.id,
        requestId:'synthetic-'+i},{random:()=>dice.shift()}).result;
      assert.deepEqual(draw.faces,[first,second]);
      assert.equal(draw.rowId,viaDice.id);
    }
    assert.deepEqual(library.results,[]);
  }
  assert.deepEqual(keys[0],keys[1]);
  assert.equal(new Set(keys[0]).size,36);
  for(const [a,b] of [[6,7],[1,0],[1,1.1],['1',2]]) assert.equal(crowPT3BackgroundForDice(a,b),undefined);
});

test('expertises, relationships and verified starter traits use safe pick-only rows', () => {
  for(const lang of ['en','ru']) {
    const source=readReferenceLibrary(crowPT3ReferenceLibrary(lang));
    const tables=projectReferenceTableLookup(source,'player');
    for(const table of tables) assert.deepEqual(crowPT3LookupRows(table.id,lang),table.rows);
    assert.deepEqual(crowPT3LookupRows(tables[0].title,lang),[]);
    const locate=id=>tables.find(table=>table.id===id);
    assert.deepEqual(locate(crowPT3TableIds.expertises).rows,crowExpertises.map(entry=>({id:entry.id,text:entry.label[lang]})));
    assert.deepEqual(locate(crowPT3TableIds.benefits).rows,crowNpcBenefits.map(entry=>({id:entry.id,text:entry.label[lang]})));
    assert.equal(locate(crowPT3TableIds.starterTraits).rows.length,36);
    assert.equal(new Set(locate(crowPT3TableIds.starterTraits).rows.map(row=>row.id)).size,36);
    assert.deepEqual(crowPT3TableSources[crowPT3TableIds.starterTraits],{edition:'PT3',book:'characters',firstPage:1,lastPage:6});
    assert.throws(()=>applyReferenceAction(source,{kind:'reference-roll',tableId:crowPT3TableIds.expertises,requestId:'blocked'}),
      {code:'lookup-only'});
    source.tables[0].rows[0].text='Changed local object';
    assert.notEqual(crowPT3ReferenceLibrary(lang).tables[0].rows[0].text,'Changed local object');
    const sameNameOtherId={...source.tables[1],id:'other',usage:undefined,method:'uniform',lookupAudience:undefined};
    assert.ok(!projectReferenceTableLookup({tables:[sameNameOtherId]},'player').length);
  }
});
