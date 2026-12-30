function group(rows,input){
const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const alias={"Mutant Genlab Alpha":"Mutant: Genlab Alpha","Elite Dangerous":"Elite Dangerous RPG","Werewolf 20th":"Werewolf: The Apocalypse","Traveller Aslan":"Traveller","Mutant Crawl Classics bestiary":"Mutant Crawl Classics","The Game of the North":"Game of the North"};
const canonical=f=>alias[f]||f;const audit=new Map(input.audit.map(x=>[String(x[0]),x]));
const pats=input.patterns.map(x=>({...x,t:new RegExp(x.title,"iu"),p:new RegExp(x.publisher,"iu")}));
const anchors=new Map(input.anchor.map(x=>[x.family,x.publishers.map(norm)]));
const roles=new Set(["core","game_named","quickstart","srd"]);
const keyed=new Map(),add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
const prefixCandidates=r=>{
 if(!r[2]||!r[3])return [];
 let raw=r[1].normalize("NFKC").trim(),t=norm(raw),parts=t.split(" "),stop=/^(?:the|a|an|rpg|game|roleplaying|role|core|basic|rules|quickstart|starter|edition|volume|book|class|characters?|adventure|chapter|issue|bundle|pack|solo|fantasy|dungeon|campaign|guide|manual|pdf|print|official|free|new|mini|module|supplement)$/i;
 let out=[],good=x=>x.length>=6&&x.split(" ").some(w=>!stop.test(w)&&/\p{L}{3}/u.test(w));
 let split=raw.split(/\s*[:|–—]\s*|\s+-\s+/)[0],p=norm(split);if(split!==raw&&good(p)&&(p.split(" ").length>=2||p.length>=8))out.push(p);
 let n=parts.length;for(let i=2;i<=Math.min(5,n);i++){let p=parts.slice(0,i).join(" ");if(good(p)&&!stop.test(parts[0])&&!/^\d+$/.test(parts[i-1]))out.push(p)}return [...new Set(out)];
};
for(let r of rows)for(let p of prefixCandidates(r))add(keyed,r[2]+"|"+p,r[0]);
const eligible=new Map([...keyed].filter(([k,ids])=>ids.length>=2));
const output=[],g=new Map(),stats={};const bump=(x,k)=>x[k]=(x[k]||0)+1;
for(let r of rows){
 let id=r[0],pub=r[2],pn=norm(r[3]),known=r[14],auditRow=audit.get(id),cand=[],reason=[],keys=[];
 for(let p of pats)if(p.t.test(r[1])&&p.p.test(r[3]))cand.push({family:canonical(p.family),source:"pattern:"+p.family});
 if(known!=="unknown"&&!r[15].startsWith("title_prefix:"))for(let f of known.split("|"))if((anchors.get(f)||[]).some(a=>pn&&pn.includes(a)))cand.push({family:canonical(f),source:"canonical publisher title match"});
 let unique=[...new Set(cand.map(x=>x.family))],state="unknown",family="unknown",key="",basis="",conf="none";
 if(auditRow&&auditRow[2]&&auditRow[2]!=="unknown"&&auditRow[2]!=="system-agnostic"){
  family=canonical(auditRow[2]);state="observed_listing_family";key="observed:"+norm(family);if(unique.some(x=>x!==family))basis="listing review; alternate candidates "+unique.join("|");else basis="listing review";conf="observed";
  if(input.anchor.some(x=>x.family===family)||input.patterns.some(x=>canonical(x.family)===family))key="family:"+norm(family);
 }else if(unique.length>1){state="collision";basis="conflicting title+publisher candidates";conf="none";
 }else if(unique.length===1){family=unique[0];key="family:"+norm(family);state="proposed_crosswalk";basis=cand.map(x=>x.source).join("|");conf="candidate";
 }else if(pub&&pn&&known!=="unknown"&&known.split("|").length===1&&!r[15].startsWith("title_prefix:")){family=known;key="publisher_candidate:"+pub+":"+norm(family);state="publisher_scoped_title_signal";basis="title family signal scoped to exact publisher ID; may indicate compatibility";conf="low";
 }else{let recurring=prefixCandidates(r).map(p=>[p,eligible.get(pub+"|"+p)]).filter(x=>x[1]).sort((a,b)=>b[0].split(" ").length-a[0].split(" ").length||b[1].length-a[1].length||a[0].localeCompare(b[0]));if(recurring.length){family=recurring[0][0];key="series:"+pub+":"+family;state="proposed_series";basis="same publisher ID and repeated exact normalized title prefix, not system equivalence";conf="low"}else if(known!=="unknown"&&pub&&pn&&r[15].startsWith("title_prefix:")){family=known;key="publisher_candidate:"+pub+":"+norm(family);state="single_title_candidate";basis="publisher-scoped title/name candidate, not confirmed";conf="low"}}
 let role=auditRow?.[1]||r[8],edition=auditRow?.[3]||r[17],language=r[11],proof=auditRow?.[7]||"not_reviewed",badge=auditRow?.[4]||"not_observed",collision=unique.length>1||((auditRow&&state==="observed_listing_family")&&unique.some(x=>x!==family));
 const item=[id,key,family,state,conf,basis,unique.join("|"),collision?"yes":"no",edition,edition==="unknown"?"unknown":auditRow?"listing_observed":"title_candidate",language,r[13],role,auditRow?"listing_observed":r[10],proof,badge];
 output.push(item);bump(stats,state);if(key){let z=g.get(key)||{key,family,state,ids:[],publishers:new Set(),role_counts:{},observed:0,hex_confirmed_ids:[],visible_badge_ids:[],core_or_named_ids:[],potential_core_ids:[]};z.ids.push(id);z.publishers.add(pub);bump(z.role_counts,role);if(auditRow)z.observed++;if(["verified_rule_source","verified_publisher_procedure"].includes(proof))z.hex_confirmed_ids.push(id);if(badge!=="not_observed"&&badge!=="none_visible")z.visible_badge_ids.push(id);if(roles.has(r[8])||/core|standalone|rulebook|solo RPG/i.test(role))z.core_or_named_ids.push(id);if(!auditRow&&(roles.has(r[8])||r[8]==="unknown"&&r[19]!=="unknown"))z.potential_core_ids.push(id);g.set(key,z)}
}
let groups=[...g.values()].map(z=>({...z,publishers:[...z.publishers],size:z.ids.length})).sort((a,b)=>b.size-a.size||a.key.localeCompare(b.key));
let queue=groups.filter(z=>z.potential_core_ids.length).sort((a,b)=>Number(b.hex_confirmed_ids.length>0)-Number(a.hex_confirmed_ids.length>0)||Number(b.key.startsWith("family:"))-Number(a.key.startsWith("family:"))||b.potential_core_ids.length-a.potential_core_ids.length||b.size-a.size||a.key.localeCompare(b.key)).map((z,i)=>({rank:i+1,key:z.key,family:z.family,size:z.size,observed:z.observed,verified_hex_listing_ids:z.hex_confirmed_ids,visible_badge_ids:z.visible_badge_ids,verify_candidate_ids:z.potential_core_ids,scope:"verify individual canonical edition and role; no mechanism inherited"}));
if(output.length!==24129||new Set(output.map(x=>x[0])).size!==24129)throw Error("coverage/id mismatch");
return {output,groups,queue,stats}
}

export {group};
