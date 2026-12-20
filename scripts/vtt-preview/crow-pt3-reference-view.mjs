// Display original local documents without bundling or transmitting them.
export const crowPT3Originals = Object.freeze({
  characters:{name:'Character Booklet', hash:'4400d79d88581fb701c394a95d8207d6f59c5122a81c4c1121b4046e7a4f66c0'},
  inventory:{name:'Inventory Cards',hash:'f036916e14e2ae876a842a78ce39287c62b40041d5114d13dbfe7b768de0fa0a'},
  rules:{name:'Rules Booklet',hash:'be72077ce74f71bb4f4529a730c1a608fb24068ccfc667f6f2f07e67c6357974'}
});
const official='https://www.patreon.com/mcdm/posts/crows-public-3-172281213';
const owned=new Map();
const mounted=new Set();
let readOnce;
function db(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('hexcrawl-crows-official-reference',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('documents');
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function fromDisk(book,file){
  const database=await db();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=database.transaction('documents',file?'readwrite':'readonly');
      const store=tx.objectStore('documents'),req=file?store.put(file,book):store.get(book);
      tx.oncomplete=()=>resolve(req.result);
      tx.onerror=()=>reject(tx.error);
    });
  }finally{database.close();}
}
function bindFile(book,file){
  if(owned.has(book))URL.revokeObjectURL(owned.get(book));
  owned.set(book,URL.createObjectURL(new Blob([file],{type:'application/pdf'})));
  for(const entry of mounted){if(!entry.node.isConnected)mounted.delete(entry);else entry.refresh();}
}
async function restore(){
  await Promise.all(Object.keys(crowPT3Originals).map(async book=>{
    try{const file=await fromDisk(book);if(file&&!owned.has(book))bindFile(book,file);}catch{}
  }));
}
let parser;
const docs=new Map();
const pageText=new Map();
function localModule(name){return new URL(name,import.meta.url).href;}
function originalPage(book,page){
  const url=owned.get(book),key=url+':'+page;
  if(!pageText.has(key))pageText.set(key,(async()=>{
    parser??=(async()=>{
      const bundled=Boolean(import.meta.env?.MODE);
      const raw=localModule('crow-pdf.min.mjs');
      const lib=await (bundled?import('pdfjs-dist/legacy/build/pdf.min.mjs'):import(/* @vite-ignore */ raw));
      lib.GlobalWorkerOptions.workerSrc=bundled?(await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default
        :localModule('crow-pdf.worker.min.mjs');
      return lib;
    })();
    const lib=await parser;
    if(!docs.has(url))docs.set(url,(async()=>{
      const bytes=await (await fetch(url)).arrayBuffer();
      return lib.getDocument({data:bytes,isEvalSupported:false,useSystemFonts:false,disableFontFace:true}).promise;
    })());
    const pdf=await docs.get(url),leaf=await pdf.getPage(page);
    const viewport=leaf.getViewport({scale:1}),data=await leaf.getTextContent();
    return data.items.filter(item=>item.str&&item.transform).map(item=>{
      const [x,y]=viewport.convertToViewportPoint(item.transform[4],item.transform[5]);
      return {x,y,text:item.str.trim()};
    }).filter(row=>row.text);
  })());
  return pageText.get(key);
}
export function readCrowPT3Regions(items,regions){
  return (regions??[]).map(([left,top,right,bottom])=>{
    const rows=[];
    for(const entry of items.filter(({x,y})=>x>=left-1&&x<right&&y>=top&&y<=bottom).sort((a,b)=>a.y-b.y||a.x-b.x)){
      const row=rows.at(-1);
      if(row&&Math.abs(entry.y-row.y)<=2)row.parts.push(entry);
      else rows.push({y:entry.y,parts:[entry]});
    }
    return rows.map(({parts})=>parts.sort((a,b)=>a.x-b.x).map(entry=>entry.text).join(' ')).join(' ');
  }).join(' ').replace(/\s+/gu,' ').trim();
}

export async function crowPT3FileIsExact(book,file,hash=crypto.subtle){
  const expected=crowPT3Originals[book]?.hash;
  if(!expected||!file||file.size<6||file.size>20*1024*1024)return false;
  const bytes=await file.arrayBuffer();
  const actual=Array.from(new Uint8Array(await hash.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  return actual===expected;
}
export function createCrowPT3SourceView(ru,kind){
  const tr=(r,e)=>ru?r:e;
  const node=document.createElement('details');node.className='crow-source-view';node.hidden=true;node.dataset.crowRuleSource=kind;
  const title=document.createElement('summary');title.textContent=tr('Полное правило','Full rules text');
  const label=document.createElement('p');
  const download=document.createElement('a');download.href=official;download.target='_blank';download.rel='noreferrer';
  download.textContent=tr('Оригинал у MCDM','Original from MCDM');
  const open=document.createElement('a');open.target='_blank';open.rel='noreferrer';open.textContent=tr('Открыть страницу PDF','Open PDF page');open.hidden=true;
  const fileLabel=document.createElement('label');
  fileLabel.textContent=tr('Подключить официальный PDF (только в этом браузере)','Load the official PDF (this browser only)');
  const file=document.createElement('input'); file.type='file';file.accept='application/pdf,.pdf';fileLabel.append(file);
  const message=document.createElement('small');message.setAttribute('role','status');
  const sourceText=document.createElement('div');sourceText.className='crow-source-text';sourceText.dataset.crowOriginalText='';sourceText.hidden=true;
  const frame=document.createElement('iframe');frame.title=tr('Страница оригинала Crows PT3','Original Crows PT3 page');frame.hidden=true;
  node.append(title,label,download,fileLabel,message,sourceText,open,frame);
  let link,renderKey;
  const refresh=()=>{
    const page=link&&owned.get(link.book);
    open.hidden=!page;frame.hidden=true;sourceText.hidden=true;fileLabel.hidden=!!page;
    if(page){
      const url=page+'#page='+link.page;
      open.href=url;
      const key=url+'|'+(link.id??'');
      if(node.open&&link.regions?.length){
        sourceText.hidden=false;
        if(renderKey!==key){
          renderKey=key;sourceText.textContent='';
          sourceText.setAttribute('aria-busy','true');
          const source=link;
          originalPage(source.book,source.page).then(items=>{
            if(renderKey!==key||!node.isConnected)return;
            const paragraph=readCrowPT3Regions(items,source.regions);
            sourceText.textContent=paragraph||tr('Текст не извлёкся. Открой страницу PDF.','Text was not available. Open the PDF page.');
            sourceText.removeAttribute('aria-busy');
          },()=>{
            if(renderKey!==key||!node.isConnected)return;
            sourceText.textContent=tr('Не удалось показать текст. Открой страницу PDF.','Could not display the text. Open the PDF page.');
            sourceText.removeAttribute('aria-busy');
          });
        }
      }else if(node.open){
        frame.hidden=false;if(frame.getAttribute('src')!==url)frame.src=url;
      }
    }else{open.removeAttribute('href');frame.removeAttribute('src');}
  };
  const entry={node,refresh};
  node.addEventListener('toggle',refresh);
  file.addEventListener('change',async()=>{
    const source=link;
    const picked=file.files?.[0];file.value='';
    if(!source||!picked)return;
    try{
      if(!await crowPT3FileIsExact(source.book,picked)){
        message.textContent=tr('Нужен PDF из исправленного октябрьского PT3.','Choose the PDF from the corrected October PT3 packet.');
        return;
      }
      bindFile(source.book,picked);
      try{await fromDisk(source.book,picked);}catch{}
      message.textContent='';
    }catch{message.textContent=tr('Не удалось открыть PDF.','Could not open the PDF.');}
  });
  return {node,show(next){
    const same=next&&link&&next.book===link.book&&next.page===link.page&&next.name===link.name&&next.id===link.id;
    if(same)return;
    link=next;renderKey=undefined;
    node.hidden=!link;
    if(!link){node.open=false;refresh();return;}
    for(const existing of mounted){if(!existing.node.isConnected)mounted.delete(existing);}
    mounted.add(entry);
    readOnce??=restore();
    label.textContent=link.name+' · '+crowPT3Originals[link.book].name+' · '+tr('стр. ','p. ')+link.page;
    message.textContent='';
    refresh();
  }};
}
