import ts from 'typescript';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const dir='../qa/final/';
const index=JSON.parse(readFileSync(dir+'list.json'));
const surfaces=new Set(), marks=[], errors=[];
for(const path of new Set(index.map(r=>r.path))){
 const src=readFileSync(path,'utf8'),code=ts.createSourceFile(path,src,ts.ScriptTarget.Latest,true);
 const defs=new Map(index.filter(x=>x.path===path).map(x=>[x.at.join(':'),x]));
 surfaces.add(path);
 for(const d of defs.values()){
  d.check='binding '+d.mode;
  d.fragment=src.split('\n')[d.at[0]-1].slice(d.at[1]-1,d.at[1]+145).replace(/\s+/g,' ');
 }
 if(!path.endsWith('.tsx'))continue;
 function visit(n){
  if(ts.isJsxSelfClosingElement(n)||ts.isJsxOpeningElement(n)){
   const {line,character}=code.getLineAndCharacterOfPosition(n.getStart(code)),key=(line+1)+':'+(character+1);
   const tag=n.tagName.getText(code),props=n.attributes.getText(code),d=defs.get(key);
   if(/^(input|select|textarea|button|dialog|summary|h[1-6])$/.test(tag)||n.attributes.properties.some(a=>a.name?.getText(code)==='role')){
    if(!d){console.log('unindexed',path,key,tag,props.slice(0,40));ts.forEachChild(n,visit);return}let p=n.parent;
    while(p&&p.openingElement?.tagName.getText(code)!=='label')p=p.parent;
    const label=/aria-label(?:ledby)?=/.test(props)?'aria':p?'label':/\bhidden\b/.test(props)?'hidden':/\bid=/.test(props)?'id':'contents';
    if(['input','select','textarea'].includes(tag)&&label==='contents')errors.push([path,key,tag]);
    d.check=label;
    if(tag==='button'||d.kind==='button'){
      const body=ts.isJsxOpeningElement(n)?n.parent.children.map(x=>x.getText(code)).join(''):'';
      if(!body.trim()&&label==='contents'&&!/title=/.test(props))errors.push([path,key,'empty']);
      if(/<svg\b|<Icon\b|<Figure\b|<Crest\b|<EditIcon\b|<TravelSign\b|[✎×↺↻⇆↔↑↓←→−＋]/u.test(body)){
       marks.push([path,key,label,body.slice(0,125)]);
       for(const [svg] of body.matchAll(/<svg\b[^>]*>/g))if(!svg.includes('aria-hidden'))errors.push([path,key,svg]);
      }
    }
   }
  } ts.forEachChild(n,visit);
 }visit(code);
}
const pages=readFileSync(dir+'ready.log','utf8').trim().split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
const pairs=[];
for(const ru of pages.filter(p=>p.lang==='ru')){
 const en=pages.find(p=>p.lang==='en'&&p.role===ru.role&&p.state===ru.state);
 assert.equal(ru.result.length,en.result.length);
 for(const [i,[kind,id,name,state,icons]] of ru.result.entries()){
  const [k2,id2,other,s2,icons2]=en.result[i];
  assert.deepEqual([kind,id,state,icons],[k2,id2,s2,icons2]);
  if(!name||!other||(['button','tab'].includes(kind)&&icons))errors.push([ru.role,ru.state,kind,id,name,other,icons]);
  pairs.push([ru.role,ru.state,kind,id,name,other,state,icons]);
 }
}
console.log({surfaces:surfaces.size,definitions:index.length,pairs:pairs.length,marks:marks.length,errors});
writeFileSync(dir+'reconciliation.json',JSON.stringify({pairs,marks,index,errors}));
assert.deepEqual(errors,[]);
