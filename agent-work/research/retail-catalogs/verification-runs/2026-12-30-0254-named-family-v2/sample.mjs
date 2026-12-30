// Run with frozen metadata rows (arrays from classifier); reviewed IDs strings from all ledger files.
export const seed="hex-catalogue-2026-12-30-unknown-v1";
export const quota={P4_core_named_srd:20,P4_quickstart:16,P5_explicit_core_quickstart_game_srd:24,P5_untyped:40,P5_other:20};
export function stratum(r){
  if(r[21]==="P4_candidate_family") return ["core","game_named","srd"].includes(r[8])?"P4_core_named_srd":"P4_quickstart";
  if(r[21]!=="P5_unknown_family")return null;
  if(r[8]==="unknown")return "P5_untyped";
  if(["core","quickstart","game_named","srd"].includes(r[8]))return "P5_explicit_core_quickstart_game_srd";
  return "P5_other";
}
export function rank(id){let h=2166136261;for(const c of seed+"|"+id)h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;return h}
export function select(rows,reviewed){let bins=Object.fromEntries(Object.keys(quota).map(k=>[k,[]]));for(let r of rows){let k=stratum(r);if(k&&!reviewed.has(String(r[0])))bins[k].push(r)}
return Object.entries(bins).map(([k,rs])=>{rs.sort((a,b)=>rank(a[0])-rank(b[0])||Number(a[0])-Number(b[0]));let selected=rs.slice(0,quota[k]);return {stratum:k,population:rs.length,planned_n:selected.length,sampling_fraction:selected.length/rs.length,rows:selected.map(r=>({id:r[0],title:r[1],publisher:r[3],url:r[4],preliminary_type:r[8],preliminary_language:r[11],priority:r[21],rank:rank(r[0]),review_status:"not_reviewed"}))}})}
