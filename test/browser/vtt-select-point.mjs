// World is the direct map-selection tab; the old Select objects button is hidden.
export async function selectVttPoint(page,key){
 const tab=page.locator('[role=tab][data-vtt-tab=world]');
 if(await tab.getAttribute('aria-selected')!=='true')await tab.click();
 // A room may display its previous party while changed geography synchronizes.
 // A real enabled hex visibility action proves the room is ready for inspection.
 const hex=page.locator('[data-vtt-map-detail=hex]');
 if(await hex.getAttribute('aria-selected')!=='true')await hex.click();
 await page.locator('[data-vtt-area-visibility=hex]:visible [data-vtt-area-mode=auto]:enabled').waitFor();
 const detail=page.locator('[data-vtt-map-detail=poi]');
 if(await detail.getAttribute('aria-selected')!=='true')await detail.click();
 const marker=page.locator(`[data-engraved-poi="${key}"] circle`).first();
 await marker.waitFor();await marker.scrollIntoViewIfNeeded();
 const coordinate=await marker.evaluate((node,key)=>{const r=node.getBoundingClientRect();for(const fy of [.5,.3,.7])for(const fx of [.5,.3,.7]){const x=r.x+r.width*fx,y=r.y+r.height*fy;const hits=document.elementsFromPoint(x,y);if(hits.some(n=>n.matches(`polygon.hex[data-hex-key="${key}"]`))&&hits[0].closest('.map-viewport'))return {x,y};}return null;},key);
 if(!coordinate)throw Error('World point has no physical map hit area: '+key);
 await page.mouse.click(coordinate.x,coordinate.y);
 const fields=page.locator('[data-vtt-point-fields]:visible');
 try{await fields.waitFor();}catch(e){console.error('POINT_SELECTION_FAILED',key,await page.locator('[data-vtt-map-inspector]').innerText().catch(()=>''),await page.evaluate(({x,y,key})=>({selected:[...document.querySelectorAll('[data-selected-hex]')].map(e=>e.getAttribute('data-selected-hex')),hits:document.elementsFromPoint(x,y).slice(0,8).map(e=>[e.tagName,e.getAttribute('data-hex-key'),e.className.baseVal??e.className]),markers:[...document.querySelectorAll('[data-engraved-poi]')].filter(e=>e.getAttribute('data-engraved-poi')===key||e.getAttribute('data-engraved-poi')==='2,0').map(e=>[e.getAttribute('data-engraved-poi'),e.getAttribute('data-vtt-poi-target'),e.getAttribute('data-vtt-object-visibility')])}),{...coordinate,key}));throw e;}
 return fields;
}
export async function revealVttPoint(page){
 const reveal=page.locator('[data-vtt-area-visibility=poi]:visible [data-vtt-area-mode=show]');
 await reveal.click();await reveal.and(page.locator('[aria-pressed=true]')).waitFor();
}
