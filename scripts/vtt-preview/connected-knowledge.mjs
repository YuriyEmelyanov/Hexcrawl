// Knowledge is metadata on the existing map and observation history, not a
// second map. Every identity is stable within the master room. Only the host
// can see this structure; a guest must receive a filtered projection.
export function emptyKnowledge() {
  return {version:1, next:1, active:null, local:null, elements:{}, anchors:{}};
}
const validId = n => Number.isSafeInteger(n) && n > 0;
const validKey = key => typeof key === 'string' && key.length > 0 && key.length <= 192 && !['__proto__','constructor','prototype'].includes(key);
const unique = xs => [...new Set(xs.filter(validKey))];
const own = (map,key) => Object.hasOwn(map,key) ? map[key] : undefined;
const components = (map,key) => own(map,key)??[];
const associate = (map,key,id) => {map[key]=[...new Set([...components(map,key),id])];};
export function readKnowledge(value) {
  if(!value||value.version!==1||!validId(value.next)||![value.active,value.local].every(n=>n===null||validId(n)&&n<value.next))return undefined;
  const maps=['elements','anchors'];
  for(const name of maps)if(!value[name]||typeof value[name]!=='object'||Array.isArray(value[name])||!Object.entries(value[name]).every(([k,ids])=>validKey(k)&&Array.isArray(ids)&&ids.length>0&&ids.every(n=>validId(n)&&n<value.next)))return undefined;
  return {version:1,next:value.next,active:value.active,local:value.local,elements:{...value.elements},anchors:{...value.anchors}};
}

// State transitions happen only at confirmed movement, initialization, or the
// host's explicit disclosure. Known anchors are checked against the previous
// state, before registering newly encountered identities. An ordinary glimpse
// of terrain is never itself a recognizable anchor.
// linked: verified continuity along an actual road/trail/water route, or other
// explicit connection. oriented: a local route/recognizable reference exists;
// it need not yet connect to the world known before the party reached it.
export function observeKnowledge(previous,{linked=false,oriented=false,recognized=[],newAnchors=[],observed=[]}={}) {
  const prior=readKnowledge(previous)??emptyKnowledge();
  const result={...prior,elements:{...prior.elements},anchors:{...prior.anchors}};
  const matches=unique(recognized).flatMap(anchor=>components(prior.anchors,anchor));
  const connected=new Set(matches);
  if(linked&&prior.local!==null)connected.add(prior.local);
  const hasConnection=connected.size>0;
  // Oldest ID as representative is deterministic independent of encounter order.
  const local=hasConnection?Math.min(...connected):result.next++;
  if(hasConnection){
    for(const map of [result.elements,result.anchors])for(const [id,ids] of Object.entries(map))map[id]=[...new Set(ids.map(component=>connected.has(component)?local:component))];
  }
  result.local=local;
  result.active=matches.length||oriented||(linked&&prior.active!==null)?local:null;
  for(const id of unique(observed))associate(result.elements,id,local);
  for(const id of unique(newAnchors))associate(result.anchors,id,local);
  return result;
}

// A disclosure made in the current context is attached to that component,
// never made globally visible. It may name a later recognizable anchor.
export function discloseKnowledge(previous,{elements=[],anchors=[]}={}) {
  const prior=readKnowledge(previous)??emptyKnowledge();
  const local=prior.local??prior.next;
  const result={...prior,next:prior.local===null?prior.next+1:prior.next,local,elements:{...prior.elements},anchors:{...prior.anchors}};
  // Re-disclosing a known item does not itself prove a connection between two
  // previously disconnected areas. The actively disclosed identity becomes a
  // recognizable anchor for this component; a real meeting merges components.
  for(const id of unique(elements))associate(result.elements,id,local);
  for(const id of unique(anchors))associate(result.anchors,id,local);
  return result;
}
export function isRememberedHere(state,id) {
  return state?.active!==null&&state?.active!==undefined&&components(state.elements,id).includes(state.active);
}
export function contextualDisclosureHere(state,id) {
  return state?.local!==null&&state?.local!==undefined&&components(state.elements,id).includes(state.local);
}
