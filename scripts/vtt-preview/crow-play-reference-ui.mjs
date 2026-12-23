import {crowPlayReferences} from './crow-play-reference.mjs';
const elt=(tag,text,className)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(className)e.className=className;return e;};
export function createCrowPlayReferenceUI(host,ru,{canSend,send}){
 const tr=(r,e)=>ru?r:e,lang=ru?'ru':'en';
 let selected,actor,last='',profile,busy=false,message='';
 const render=()=>{
  const refs=crowPlayReferences(profile);
  host.hidden=!refs.length;
  if(!refs.some(ref=>ref.id===selected)){selected=undefined;message='';}
  const fingerprint=JSON.stringify([actor,refs,selected,canSend(),busy,message]);
  if(fingerprint===last)return;last=fingerprint;host.replaceChildren();
  for(const [kind,title] of [['trait',tr('Черты','Traits')],['benefit',tr('Связь','Connection')]]){
   const entries=refs.filter(ref=>ref.kind===kind);if(!entries.length)continue;
   const group=elt('div',null,'crow-play-reference-group');
   group.append(elt('strong',title,'crow-play-reference-heading'));
   const chips=elt('div',null,'crow-play-reference-chips');
   for(const ref of entries){
    const button=elt('button',ref.label[lang]);button.type='button';button.dataset.crowPlayReference=ref.id;
    button.setAttribute('aria-expanded',String(selected===ref.id));button.onclick=()=>{
     selected=selected===ref.id?undefined:ref.id;message='';render();
     [...host.querySelectorAll('button[data-crow-play-reference]')].find(item=>item.dataset.crowPlayReference===ref.id)?.focus({preventScroll:true});
    };chips.append(button);
   }
   group.append(chips);host.append(group);
   const detail=entries.find(ref=>ref.id===selected);if(!detail)continue;
   const panel=elt('div',null,'crow-play-reference-detail');
   panel.dataset.crowPlayReferenceDetail=detail.id;
   panel.append(elt('p',detail.description[lang]));
   const announce=elt('button',tr('В чат','To chat'),'crow-play-reference-send');announce.type='button';
   announce.setAttribute('aria-label',tr('Отправить в чат: ','Send to chat: ')+detail.label[lang]);
   announce.disabled=!canSend()||busy;
   announce.onclick=async()=>{
    if(busy||!canSend())return;
    const previousActor=actor;busy=true;message='';render();let ok=false;
    try{ok=Boolean(await send(detail.id));}catch{}
    busy=false;
    if(actor===previousActor&&selected===detail.id)message=ok?tr('Отправлено','Sent'):tr('Не отправлено. Повторите.','Not sent. Try again.');
    render();
   };
   panel.append(announce);
   if(message){const status=elt('small',message);status.setAttribute('role','status');panel.append(status);}
   group.append(panel);
  }
 };
 return {update(next,visible,id){
  if(actor!==id){actor=id;selected=undefined;message='';}
  profile=visible?next:undefined;render();
 }};
}
