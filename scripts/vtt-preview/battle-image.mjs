// Resource safety bounds, independent of the previously tiny room-JSON limit.
export const maxAssetBytes=12*1024*1024;
export const maxBattleInputBytes=100*1024*1024;
export const maxDimension=8192;
export const maxAssetPixels=32*1024*1024;
export const maxBattleUploadBytes=Math.ceil(maxAssetBytes/3)*4+4096;
export const maxBattleWorkspaceAssetBytes=96*1024*1024;
// Portable backups embed images and Base64 expands their byte size by 4/3.
export const maxBattleBackupDocumentBytes=160*1024*1024;
export function decodeBattleImage(data) {
  const values=atob(data), result=new Uint8Array(values.length);
  for(let i=0;i<values.length;i++)result[i]=values.charCodeAt(i);
  return result;
}
export function encodeBattleImage(bytes) {
  const segments=[];
  for(let i=0;i<bytes.length;i+=32768)segments.push(String.fromCharCode(...bytes.subarray(i,i+32768)));
  return btoa(segments.join(''));
}
const code = (b, i, s) => [...s].every((c,j) => b[i+j] === c.charCodeAt(0));

export function battleImageDimensions(bytes,mime) {
  const b = bytes, d = new DataView(b.buffer,b.byteOffset,b.byteLength);
  if (mime === 'image/png' && b.length >= 33 && b[0] === 137 && code(b,1,'PNG\r\n\x1a\n') &&
      d.getUint32(8) === 13 && code(b,12,'IHDR')) return [d.getUint32(16),d.getUint32(20)];
  if (mime === 'image/webp' && b.length >= 26 && code(b,0,'RIFF') && code(b,8,'WEBP') && d.getUint32(4,true) + 8 === b.length) {
    if (b.length >= 30 && code(b,12,'VP8X')) return [1+b[24]+(b[25]<<8)+(b[26]<<16),1+b[27]+(b[28]<<8)+(b[29]<<16)];
    if (code(b,12,'VP8L') && b[20] === 47) return [1+b[21]+((b[22]&63)<<8),1+(b[22]>>6)+(b[23]<<2)+((b[24]&15)<<10)];
    if (b.length >= 30 && code(b,12,'VP8 ') && b[23] === 157 && b[24] === 1 && b[25] === 42)
      return [d.getUint16(26,true)&16383,d.getUint16(28,true)&16383];
  }
  if (mime === 'image/jpeg' && b.length >= 11 && b[0] === 255 && b[1] === 216 && b.at(-2) === 255 && b.at(-1) === 217) {
    for (let i=2;i+4<b.length;) {
      if (b[i++] !== 255) return;
      while (b[i] === 255) i++;
      const marker=b[i++];
      if (marker === 218 || i+2 > b.length) return;
      const len=d.getUint16(i);
      if (len < 2 || i+len>b.length) return;
      if ([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker) && len >= 8) return [d.getUint16(i+5),d.getUint16(i+3)];
      i+=len;
    }
  }
}
