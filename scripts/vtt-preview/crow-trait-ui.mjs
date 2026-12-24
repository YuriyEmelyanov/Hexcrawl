import {crowTraitTrees,crowTrait,crowTraitTree,crowOwnedTraits,crowStarterTrait,crowTraitSpend,crowTraitEligibility} from './crow-traits.mjs';
const element=(tag,className,text)=>{
 const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;
};
const button=(text,fn)=>{const b=element('button','',text);b.type='button';b.onclick=fn;return b;};
const svg=(name)=>document.createElementNS('http://www.w3.org/2000/svg',name);
export function createCrowTraitUI(host,ru,{getProfile,canEdit,purchase}) {
 const tr=(r,e)=>ru?r:e,lang=ru?'ru':'en',fmt=n=>new Intl.NumberFormat(ru?'ru':'en').format(n);
 const dialog=element('dialog','crow-trait-dialog');
 const title=element('h3','',tr('Деревья черт','Trait trees'));
 const close=button('×',()=>dialog.close());close.setAttribute('aria-label',tr('Закрыть','Close'));
 const header=element('div','crow-trait-dialog-heading');header.append(title,close);
 const balances=element('p','crow-trait-balances');
 const picker=element('select','crow-trait-tree-select');picker.setAttribute('aria-label',tr('Дерево черт','Trait tree'));
 const board=element('div','crow-trait-grid');
 const description=element('section','crow-trait-detail');description.setAttribute('aria-live','polite');
 const legend=element('div','crow-trait-key',tr('✓ Изучена · + Доступна · ○ Закрыта','✓ Known · + Available · ○ Locked'));
 const message=element('p','crow-trait-message');message.setAttribute('role','status');
 dialog.append(header,balances,picker,legend,board,description,message);
 host.append(dialog);
 const owned=element('section','crow-trait-owned');owned.hidden=true;owned.dataset.crowKnownTraits='';
 let treeId,selected,busy=false,error='',lastProfile='',lastOwned='',ownedDisclosure=new Map();
 function open(id,traitId){
  const profile=getProfile(),starter=crowStarterTrait(profile);
  if(!profile)return;
  treeId=id??treeId??starter?.tree??crowTraitTrees[0].id;
  selected=traitId??crowTraitTree(treeId)?.traits.find(t=>crowTraitEligibility(profile,t.id)==='available')?.id??crowTraitTree(treeId)?.traits[0]?.id;
  error='';lastProfile='';renderDialog();if(!dialog.open)dialog.showModal();
 }
 picker.onchange=()=>{treeId=picker.value;selected=crowTraitTree(treeId)?.traits[0]?.id;error='';renderDialog();};
 function statusText(status,trait,profile){
  if(status==='owned')return tr('Изучена','Known');
  if(status==='available')return tr('Доступна','Available');
  if(status==='connection')return tr('Нужна любая связанная изученная черта','Learn any linked trait first');
  if(status==='xp')return tr('Не хватает XP','Not enough XP');
  if(status==='rest')return tr('Заверши отдых после получения XP','Finish a rest after earning XP');
  return tr('Недоступна','Unavailable');
 }
 function drawDetail(tree,profile){
  description.replaceChildren();
  const trait=crowTrait(selected)??tree.traits[0],status=crowTraitEligibility(profile,trait.id);
  const title=element('h4','',trait.label[lang]+' · '+fmt(trait.cost)+' XP');
  const body=element('p','',trait.description[lang]);
  const eligibility=element('p','crow-trait-eligibility',statusText(status,trait,profile));
  eligibility.dataset.traitStatus=status;
  description.append(title,body,eligibility);
  if(status==='connection'){
   const names=trait.connected.map(id=>crowTrait(id).label[lang]);
   description.append(element('p','crow-trait-links',tr('Связи: ','Linked: ')+names.join(' · ')));
  }
  if(status!=='owned'){
   const buy=button(tr('Изучить','Learn')+' · '+fmt(trait.cost)+' XP',async()=>{
    if(busy||!canEdit()||crowTraitEligibility(getProfile(),trait.id)!=='available')return;
    busy=true;error='';renderDialog();let ok=false;
    try{ok=Boolean(await purchase(trait.id));}catch{}
    busy=false;if(!ok)error=tr('Не куплено. Проверьте опыт и связь.','Not purchased. Check experience and prerequisites.');
    lastProfile='';renderDialog();
   });
   buy.dataset.crowTraitBuy=trait.id;buy.disabled=busy||!canEdit()||status!=='available';description.append(buy);
  }
  for(const node of board.querySelectorAll('button[data-crow-trait]'))node.setAttribute('aria-pressed',String(node.dataset.crowTrait===trait.id));
 }
 function renderDialog(){
  const profile=getProfile();if(!profile)return;
  const tree=crowTraitTree(treeId)??crowTraitTrees[0];treeId=tree.id;
  const ownedIds=new Set(crowOwnedTraits(profile).map(t=>t.id)),xp=crowTraitSpend(profile);
  balances.textContent=tr('Общий ','Total ')+fmt(xp.total)+' XP · '+tr('Потрачено ','Spent ')+fmt(xp.spent)+' · '+tr('Доступно ','Available ')+fmt(xp.available);
  picker.replaceChildren(...crowTraitTrees.map(t=>new Option(t.label[lang]+' · '+t.traits.filter(x=>ownedIds.has(x.id)).length+'/12',t.id)));
  picker.value=treeId;
  board.replaceChildren();
  const lines=svg('svg');lines.setAttribute('viewBox','0 0 360 440');lines.setAttribute('preserveAspectRatio','none');lines.setAttribute('aria-hidden','true');
  for(const [x1,y1,x2,y2] of tree.lines){
   const line=svg('line');for(const [attr,v] of Object.entries({x1,y1,x2,y2}))line.setAttribute(attr,String(v));lines.append(line);
  }
  board.append(lines);
  for(const trait of tree.traits){
   const status=crowTraitEligibility(profile,trait.id);
   const item=button('',()=>{selected=trait.id;drawDetail(tree,getProfile());});item.className='crow-trait-node';
   item.dataset.crowTrait=trait.id;item.dataset.traitStatus=status;
   item.append(element('span','crow-trait-node-name',trait.label[lang]),
     element('span','crow-trait-node-meta',(status==='owned'?'✓ ':status==='available'?'+ ':'○ ')+fmt(trait.cost)));
   item.title=statusText(status,trait,profile);item.setAttribute('aria-label',trait.label[lang]+' · '+fmt(trait.cost)+' XP · '+statusText(status,trait,profile));
   board.append(item);
  }
  drawDetail(tree,profile);message.textContent=error;
 }
 function renderOwned(profile,visible){
  owned.hidden=!visible;
  if(!visible)return;
  const traits=crowOwnedTraits(profile);
  const key=JSON.stringify([traits.map(t=>t.id),canEdit()]);
  if(key===lastOwned)return;lastOwned=key;
  for(const detail of owned.querySelectorAll('details[data-tree]'))ownedDisclosure.set(detail.dataset.tree,detail.open);
  owned.replaceChildren();
  const heading=element('div','crow-trait-owned-heading');heading.append(element('strong','',tr('Черты','Traits')+' · '+traits.length),
   button(tr('Деревья','Trees'),()=>open()));
  owned.append(heading);
  const starter=crowStarterTrait(profile);
  for(const tree of crowTraitTrees){
   const subset=traits.filter(t=>t.tree===tree.id);
   if(!subset.length)continue;
   const details=element('details','crow-trait-owned-tree');details.dataset.tree=tree.id;details.open=ownedDisclosure.get(tree.id)??false;
   details.append(element('summary','',tree.label[lang]+' · '+subset.length+'/12'));
   for(const trait of subset){
    const row=element('details','crow-trait-owned-row');
    row.append(element('summary','',trait.label[lang]+(starter?.id===trait.id?tr(' · стартовая',' · starter'):'')),
      element('p','',trait.description[lang]));details.append(row);
   }
   owned.append(details);
  }
 }
 return {owned,open,update(profile,visible){
  renderOwned(profile,visible);
  if(dialog.open){
   if(!profile){dialog.close();return;}
   const fingerprint=JSON.stringify([profile.xp,profile.restedXP,profile.spentXP,profile.trait,profile.rules?.trait,profile.purchasedTraits,canEdit(),busy,error]);
   if(lastProfile!==fingerprint){lastProfile=fingerprint;renderDialog();}
  }
 }};
}
