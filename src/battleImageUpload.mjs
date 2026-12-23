import {battleImageDimensions,encodeBattleImage,maxAssetBytes,maxAssetPixels,maxBattleInputBytes,maxDimension}
  from '../scripts/vtt-preview/battle-image.mjs';
const types=new Set(['image/png','image/jpeg','image/webp']);
const toBlob=(canvas,quality)=>new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));

// Preserve originals, dimensions and detail whenever the safe storage budget allows.
// Large images are optimized locally before a single upload, not rejected at 2MB.
export async function prepareBattleImage(file) {
  const mime=file.type||({png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'})[file.name.split('.').at(-1).toLowerCase()];
  if(!file.size||file.size>maxBattleInputBytes||!types.has(mime))throw new Error('Unsupported map');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const [width,height]=battleImageDimensions(bytes,mime)??[];
  if(!width||!height||width*height>256*1024*1024)throw new Error('Map dimensions unsupported');
  const ratio=Math.min(1,maxDimension/width,maxDimension/height,Math.sqrt(maxAssetPixels/(width*height)));
  const w=Math.max(1,Math.floor(width*ratio)),h=Math.max(1,Math.floor(height*ratio));
  let bitmap;
  try {
    bitmap=await createImageBitmap(file,{imageOrientation:'none',...(ratio<1&&{resizeWidth:w,resizeHeight:h,resizeQuality:'high'})});
    if(ratio===1&&bitmap.width===width&&bitmap.height===height&&bytes.length<=maxAssetBytes)
      return {mime,width,height,data:encodeBattleImage(bytes)};
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{alpha:true});
    if(!ctx)throw new Error('Map optimization unavailable');
    for(let scale=1;scale>=.2;scale*=.8) {
      canvas.width=Math.max(1,Math.floor(w*scale)); canvas.height=Math.max(1,Math.floor(h*scale));
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
      for(const quality of [.94,.88,.80]) {
        const blob=await toBlob(canvas,quality);
        if(blob?.type==='image/webp'&&blob.size>0&&blob.size<=maxAssetBytes){
          return {mime:blob.type,width:canvas.width,height:canvas.height,data:encodeBattleImage(new Uint8Array(await blob.arrayBuffer()))};
        }
      }
    }
    throw new Error('Map optimization failed');
  } finally {bitmap?.close();}
}
