import {classicCreatureCatalog,getClassicCreature} from './creature-catalog.mjs';
import {crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowItemView} from './crow-item-catalogue.mjs';
import {classicItemActionText,classicSlotLimit} from './classic-inventory.mjs';
import {crowStoreLabel} from './crow-packing.mjs';
import {paintItemPosition} from './item-position.mjs';

const el=(tag,cls)=>Object.assign(document.createElement(tag),cls?{className:cls}:{});
// Use only the holders already projected to this viewer. In particular, do not
// infer a foreign player's capacity from a recipient name or hidden stash.
export const classicSlotCapacity=holder=>({used:holder.slots.length,free:Math.max(0,holder.slotCount-holder.slots.length),total:holder.slotCount});
export const classicSelectionEntry=(holders,selection)=>selection&&holders?.find(h=>h.id===selection.holder)?.slots.find(({slot,entry})=>slot===selection.slot&&entry.id===selection.id)?.entry;
const vacantPicker=(holders,selection)=>{const h=holders?.find(h=>h.id===selection.holder);return h&&selection.slot>=0&&selection.slot<h.slotCount&&!h.slots.some(s=>s.slot===selection.slot);};

/** Pure presentation of server-projected holders. pick(holder, slot) opens the common catalog. */
export function mountClassicInventory(host, makePicker) {
  let selected,model,busy=false,pickerId,viewKey,expandedEntry,sectionName='play';
  const collapsed=new Set();
  const manage=el('div','crow-places');
  let createKind,lastAction,petDraft={creatureId:'',mountSeats:0};
  host.classList.add('crow-position-pack');
  const ru=()=>model?.language!=='en';
  const msg=(r,e)=>ru()?r:e;
  const status=el('output','crow-move-status');status.hidden=true;
  status.setAttribute('aria-live','polite');
  const grid=el('div','crow-position-grid');
  const picker=el('div','classic-slot-picker');
  picker.hidden=true;
  host.replaceChildren(status,manage,picker,grid);host.hidden=true;
  function closePicker(){picker.hidden=true;picker.replaceChildren();pickerId=undefined;}
  function pick(holder,slot){
    if(model.pick){model.pick(holder,slot);return;}
    if(!makePicker)return;
    const id=pickerId={holder,slot};
    const choose=makePicker(model.language,definitionId=>{
      if(pickerId!==id)return;
      void send({kind:'classic-inventory-add',holder,slot,definitionId});
    });
    const close=button(msg('Закрыть выбор','Close picker'),()=>closePicker());
    const custom=el('details','classic-custom-item');
    const summary=el('summary');summary.textContent=msg('Свой предмет','Custom item');
    const form=el('form');form.dataset.inventoryAction='classic-add-custom';
    const title=el('input');title.required=true;title.maxLength=80;
    const label=el('label');label.append(msg('Название','Name'),title);
    const quantity=el('input');quantity.type='number';quantity.min='1';quantity.step='1';quantity.value='1';quantity.required=true;
    const amount=el('label');amount.append(msg('Количество','Quantity'),quantity);
    const save=button(msg('Сохранить','Save'),()=>{});save.type='submit';
    form.append(label,amount,save);custom.append(summary,form);
    form.onsubmit=event=>{event.preventDefault();if(pickerId===id&&form.reportValidity())
      void send({kind:'classic-inventory-add',holder,slot,name:title.value,quantity:Number(quantity.value)});};
    picker.replaceChildren(choose,custom,close);
    picker.hidden=false;
    choose.open=true;
    picker.querySelector('input')?.focus();
  }
  async function send(action){
    if(busy||model?.disabled)return;
    busy=true;
    const issued=model;
    const outcome=await Promise.resolve().then(()=>model.submit({...action,requestId:crypto.randomUUID(),revision:model.revision}))
      .catch(()=>false);
    busy=false;
    if(outcome===true&&action.kind==='classic-use-item'&&issued.hero===model?.hero){
      const pack=issued.holders.find(h=>h.id===issued.hero);
      const entry=pack?.slots.find(({entry})=>entry.id===action.entryId)?.entry;
      if(entry?.definitionId)lastAction={hero:pack.name,definition:entry.definitionId};
    }
    if(outcome===true) {selected=undefined;expandedEntry=undefined;status.textContent='';closePicker();}
    else if(outcome===false)status.textContent=msg('Изменение не сохранено','Change could not be saved');
    else status.textContent=msg('Сохранение не подтверждено','Save not confirmed');
    status.hidden=!status.textContent;render();
  }
  function move(holder,slot){
    if(!selected)return;
    if(selected.holder===holder&&selected.slot===slot){
      selected=undefined;render();return;
    }
    void send({kind:'classic-inventory-move',entryId:selected.id,holder,slot});
  }
  function button(label,fn,cls){
    const node=el('button',cls); node.type='button';node.textContent=label;
    node.disabled=busy||Boolean(model?.disabled);node.onclick=fn;
    return node;
  }
  function details(label, available, selectLabel, onSubmit, quantity){
    const wrapper=el('details','classic-inventory-menu'),summary=el('summary');summary.textContent=label;
    const form=el('form'),targets=el('select');targets.required=true;targets.setAttribute('aria-label',selectLabel);
    for(const entry of available){
      const option=el('option');option.value=entry.id;option.textContent=entry.name;option.disabled=Boolean(entry.disabled);targets.append(option);
    }
    const save=button(msg('Сохранить','Save'),()=>{});save.type='submit';
    if(!available.some(entry=>!entry.disabled))save.disabled=true;
    const amount=el('input');
    if(quantity>1){
      amount.type='number';amount.required=true;amount.min='1';amount.max=String(quantity);
      amount.value=String(quantity);amount.setAttribute('aria-label',msg('Количество','Quantity'));
    }
    form.append(targets,...(quantity>1?[amount]:[]),save);
    form.onsubmit=event=>{event.preventDefault();if(form.reportValidity()&&available.some(entry=>entry.id===targets.value&&!entry.disabled))onSubmit(targets.value,quantity>1?Number(amount.value):1);};
    wrapper.append(summary,form);return wrapper;
  }
  async function manageHolder(change){
    if(busy||model?.disabled||!model?.expedition)return;
    const hero=model.hero;busy=true;
    for(const input of manage.querySelectorAll('button,input,select'))input.disabled=true;
    const ok=await model.expedition(change).catch(()=>false);
    busy=false;
    if(model?.hero!==hero)return;
    if(ok===true){createKind=undefined;sharedStashDraft=false;petDraft={creatureId:'',mountSeats:0};}
    status.textContent=ok===true?'':msg('Изменение не сохранено','Change could not be saved');
    status.hidden=!status.textContent;render();
  }
  function animalPicker(record,change){
    const wrapper=el('div','crow-pet-compact');
    const select=el('select');select.setAttribute('aria-label',msg('Вид животного','Animal type'));select.disabled=busy||model.disabled;select.required=true;select.append(new Option(msg('Выбрать животное','Choose an animal'),''));
    for(const a of classicCreatureCatalog.filter(p=>p.category==='animal'))select.append(new Option(a.name[model.language],a.id));
    select.value=record.creatureId??'';
    const portrait=el('img','hx-hero-avatar');portrait.alt='';
    const seats=el('input');seats.type='number';seats.min='0';seats.max='16';seats.step='1';
    seats.setAttribute('aria-label',msg('Мест для всадников','Rider places'));
    const label=el('label');label.append(msg('Мест для всадников','Rider places'),seats);
    const sync=()=>{const p=getClassicCreature(select.value);portrait.hidden=!p;if(p){portrait.src=p.token;portrait.alt=p.name[model.language];}label.hidden=!p||p.size<2;seats.value=String(!p||p.size<2?0:record.mountSeats??0);};
    select.onchange=()=>{record.creatureId=select.value;record.mountSeats=0;sync();change?.(record);};
    seats.oninput=()=>{record.mountSeats=Number(seats.value);change?.(record);};
    wrapper.append(select,portrait,label);sync();return wrapper;
  }
  let sharedStashDraft=false;
  function management(kind){
    if(!model.expedition||!kind)return;
    const add=button(kind==='stash'?msg('+ Схрон','+ Stash'):msg('＋ Питомец','＋ Pet'),()=>{
      createKind=kind;sharedStashDraft=false;render();manage.querySelector('input[type=text],input:not([type])')?.focus();
    });
    if(createKind!==kind){manage.append(add);return;}
    const form=el('form',kind==='stash'?'crow-stash-editor':'crow-pet-add');
    const name=el('input');name.required=kind==='stash';name.maxLength=80;
    const nameLabel=kind==='stash'?msg('Название схрона','Stash name'):msg('Имя питомца','Pet name');
    name.setAttribute('aria-label',nameLabel);name.placeholder=nameLabel;
    const save=button(msg('Добавить','Add'),()=>{});save.type='submit';
    const cancel=button(msg('Отмена','Cancel'),()=>{createKind=undefined;sharedStashDraft=false;render();add.focus();});
    if(kind==='pet')form.append(animalPicker(petDraft,r=>{petDraft=r;}));
    form.append(name);
    const shared=el('input');shared.type='checkbox';shared.checked=sharedStashDraft;shared.onchange=()=>{sharedStashDraft=shared.checked;};
    if(kind==='stash'&&model.master){const access=el('label');access.append(shared,msg('Доступ для всех','Shared access'));form.append(access);}
    form.append(save,cancel);
    form.onsubmit=event=>{
      event.preventDefault();
      const title=name.value.trim()||(kind==='pet'?getClassicCreature(petDraft.creatureId)?.name[model.language]:'');if(!title||!form.reportValidity())return;
      void manageHolder(kind==='stash'?{op:'store',storeId:crypto.randomUUID(),hero:shared.checked?'':model.hero,name:title}:
        {op:'add',holder:model.hero,type:'pet',name:title,speed:0,seats:0,creatureId:petDraft.creatureId,mountSeats:petDraft.mountSeats});
    };
    manage.append(form);
  }
  function render(){
    const draft=manage.querySelector('input[type=text],input:not([type])');
    const draftValue=draft?.value,restoreDraft=draft===document.activeElement;
    manage.replaceChildren();
    grid.replaceChildren();
    host.hidden=!model||sectionName==='about';
    if(host.hidden)return;
    if(selected){
      const armed=classicSelectionEntry(model.holders,selected);
      if(armed){const row=el('div','classic-move-selection');row.dataset.classicMoveSelection='';
        const label=el('span');label.textContent=msg('Куда перенести: ','Move to: ')+(crowPT3BaseItemById(armed.definitionId)?.[ru()?'ru':'en']??armed.name);
        row.append(label,button(msg('Отмена','Cancel'),()=>{selected=undefined;expandedEntry=undefined;render();}));manage.append(row);}
    }
    if(sectionName==='stashes'){const label=el('small');label.textContent=model.master?msg('Все схроны','All stashes'):msg('Схроны в текущем гексе','Stashes in this hex');manage.append(label);}
    management(sectionName==='stashes'?'stash':sectionName==='pets'?'pet':undefined);
    const newDraft=manage.querySelector('input[type=text],input:not([type])');
    if(newDraft&&draftValue!==undefined){newDraft.value=draftValue;if(restoreDraft)newDraft.focus({preventScroll:true});}
    const visibleParent=new Set([model.hero,...model.holders.filter(h=>h.kind==='stash'&&(model.master||!h.owner||h.owner===model.hero)).map(h=>h.id)]);
    let hasHolder=false;
    for(const holder of model.holders){
      if(holder.kind==='pack'&&holder.id!==model.hero)continue;
      if(!model.master&&holder.owner&&holder.kind==='stash'&&holder.owner!==model.hero)continue;
      if(holder.kind==='pet'&&!visibleParent.has(holder.owner))continue;
      if(sectionName==='play'&&(holder.kind==='stash'||holder.kind==='pet'&&holder.owner!==model.hero))continue;
      if(sectionName==='stashes'&&(holder.kind==='pack'||holder.kind==='pet'&&holder.owner===model.hero))continue;
      if(sectionName==='pets'&&holder.kind!=='pet')continue;
      hasHolder=true;
      const section=el('article','crow-carry-zone');
      section.dataset.classicHolder=holder.id;
      const caption=holder.kind==='pack'?msg('Рюкзак','Backpack'):holder.kind==='stash'?crowStoreLabel(holder,ru()):holder.name||msg('Схрон','Stash');
      if(holder.kind==='stash'&&model.master&&typeof holder.remote==='boolean')section.dataset.stashRemote=String(holder.remote);
      const header=el('div',holder.kind==='pack'?'classic-slot-heading':'crow-storage-heading');
      const addSlot=button('+',()=>send({kind:'classic-inventory-resize',holder:holder.id}));
      const capacity=classicSlotCapacity(holder),capacityLabel=el('small','classic-slot-capacity');
      capacityLabel.dataset.classicCapacity=String(capacity.free);capacityLabel.textContent=msg('Занято ','Used ')+capacity.used+'/'+capacity.total+' · '+msg('свободно ','free ')+capacity.free;
      if(holder.slotCount>=classicSlotLimit){addSlot.disabled=true;addSlot.title=msg('Достигнут предел слотов','Slot limit reached');}
      addSlot.setAttribute('aria-label',msg('+ Слот','+ Slot'));if(holder.slotCount<classicSlotLimit)addSlot.title=msg('Добавить слот','Add slot');
      const content=el('div',holder.kind==='pet'?'crow-pet-cargo-content':'crow-stash-content');
      if(holder.kind==='pack'){
        const title=el('h5');title.textContent=caption; header.append(title,capacityLabel,addSlot);
      }else{
        section.classList.add(holder.kind==='pet'?'crow-pet-cargo-card':'crow-stash-card');
        const title=button(caption,()=>{
          if(collapsed.has(holder.id))collapsed.delete(holder.id);else collapsed.add(holder.id);
          content.hidden=collapsed.has(holder.id);title.setAttribute('aria-expanded',String(!content.hidden));
        });
        content.hidden=collapsed.has(holder.id);
        title.setAttribute('aria-expanded',String(!content.hidden));if(holder.kind==='pet'&&holder.creatureId){
          const profile=getClassicCreature(holder.creatureId);if(profile){const img=el('img','hx-hero-avatar');img.src=profile.token;img.alt='';img.title=profile.name[model.language];title.prepend(img);title.setAttribute('aria-label',caption);}
        }
        header.append(title,capacityLabel,addSlot);
      }
      section.append(header,content);
      if(holder.kind==='stash'&&model.expedition)content.append(button(msg('Транспорт и питомцы здесь','Pets and transport here'),()=>window.dispatchEvent(new CustomEvent('journey-open',{detail:holder.id}))));
      if(sectionName==='pets'&&holder.kind==='pet'&&model.expedition){
        const config=el('details','classic-inventory-menu'),summary=el('summary');summary.textContent=msg('Вид и места','Type and seats');config.append(summary);
        const pet={creatureId:holder.creatureId??'',mountSeats:holder.mountSeats??0};
        const form=el('form');form.append(animalPicker(pet));
        const save=button(msg('Сохранить','Save'),()=>{});save.type='submit';form.append(save);form.onsubmit=e=>{e.preventDefault();if(form.reportValidity())void manageHolder({op:'pet-profile',asset:holder.id,...pet});};
        config.append(form);content.append(config);
        const location=el('label','crow-pet-compact');
        const options=el('select');options.disabled=busy||model.disabled;
        options.setAttribute('aria-label',msg('Место питомца · ','Pet location · ')+caption);
        for(const target of model.holders.filter(h=>h.kind==='pack'||h.kind==='stash'&&(model.master||!h.owner||h.owner===model.hero))){
          options.append(new Option(target.kind==='stash'?crowStoreLabel(target,ru()):target.name||msg('Общий схрон','Shared stash'),target.id));
        }
        options.value=holder.owner;
        options.onchange=()=>void manageHolder({op:'move',asset:holder.id,holder:options.value});
        location.append(msg('Где находится ','Location '),options);content.append(location);
        if(!holder.slots.length){
          const remove=button(msg('Удалить питомца','Remove pet'),()=>{
            const confirm=button(msg('Подтвердить удаление','Confirm removal'),()=>void manageHolder({op:'remove',asset:holder.id}));
            remove.replaceWith(confirm);confirm.focus();
          });
          content.append(remove);
        }
      }
      const slots=el('div',holder.kind==='pet'?'crow-position-grid crow-pet-cargo-grid':'crow-position-grid');
      const occupied=new Map(holder.slots.map(({slot,entry})=>[slot,entry]));
      for(let index=0;index<holder.slotCount;index++){
        const entry=occupied.get(index),active=selected?.id===entry?.id&&Boolean(selected);
        const shown=entry?.id===expandedEntry&&Boolean(entry);
        const tile=button('',()=>{
          if(selected){move(holder.id,index);return;}
          if(!entry){pick(holder.id,index);return;}
          expandedEntry=shown?undefined:entry.id;render();
          [...grid.querySelectorAll('[data-entry]')].find(node=>node.dataset.entry===entry.id)?.focus({preventScroll:true});
        },'crow-position-card');
        const label=holder.kind==='pack'?String(index+1).padStart(2,'0'):'';
        tile.dataset.slot=String(index);tile.dataset.crowEmpty=String(!entry);
        if(label)tile.dataset.crowPlace='pack:'+String(index+1);
        tile.setAttribute('aria-pressed',String(active||shown));
        tile.ondragover=event=>{if(selected){event.preventDefault();tile.dataset.crowDrop=entry?'swap':'move';}};
        tile.ondragleave=()=>{delete tile.dataset.crowDrop;};
        tile.ondrop=event=>{event.preventDefault();delete tile.dataset.crowDrop;move(holder.id,index);};
        if(!entry){
          tile.classList.add('crow-empty-cell');
          tile.setAttribute('aria-label',selected?msg('Сюда','Here'):msg('+ Предмет','+ Item'));
          paintItemPosition(tile,{label,value:msg('＋ Свободно','＋ Empty')});
          const remove=button('−',()=>send({kind:'classic-inventory-resize',holder:holder.id,slot:index}),'classic-remove-slot');
          remove.setAttribute('aria-label',msg('Убрать пустой слот','Remove empty slot'));
          const position=el('div','classic-position-with-control');
          position.append(tile,remove);slots.append(position);continue;
        }
        const item=crowPT3BaseItemById(entry.definitionId);
        const title=(item?.[ru()?'ru':'en']??entry.name)+(entry.quantity>1?' ×'+entry.quantity:'');
        const kind=item?.kind;
        tile.dataset.entry=entry.id;
        const view=crowItemView({gear:{itemId:item?.id},card:entry.card},ru());
        paintItemPosition(tile,{label,view,value:title,linkedTitle:entry.card?.title,
          worn:entry.worn?msg('Надето','Worn'):undefined});
        tile.draggable=!busy&&!model.disabled;
        tile.ondragstart=event=>{
          selected={id:entry.id,holder:holder.id,slot:index};
          if(event.dataTransfer){event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',entry.id);}
        };
        tile.ondragend=()=>{selected=undefined;render();};
        const quick=el('div','classic-slot-quick');
        if(kind==='armor'&&holder.kind==='pack')quick.append(button(entry.worn?msg('Снять','Take off'):msg('Надеть','Wear'),
          ()=>send({kind:'classic-inventory-wear',entryId:entry.id,worn:!entry.worn})));
        if(holder.kind==='pack'&&['weapon','spellbook','alchemy','light','magic','gear','supply'].includes(kind))
          quick.append(button(kind==='weapon'?msg('Атаковать','Attack'):kind==='spellbook'?msg('Применить','Cast'):msg('Использовать','Use'),
            ()=>send({kind:'classic-use-item',entryId:entry.id,language:model.language})));
        if(quick.childElementCount){
          const position=el('div','classic-position-with-control');
          position.append(tile,quick);slots.append(position);
        }else slots.append(tile);
        if(!shown)continue;
        const controls=el('div','crow-position-actions');controls.dataset.classicEntryControls=entry.id;
        const transfer=button(active?msg('Отмена','Cancel'):msg('Перенести','Move'),()=>{
          if(selected){move(holder.id,index);return;}
          selected={id:entry.id,holder:holder.id,slot:index};render();
        });
        transfer.setAttribute('aria-pressed',String(active));controls.append(transfer);
        const recipients=[...new Map([...(model.recipients??[]),...model.holders.filter(h=>h.kind==='stash').map(h=>({id:h.id,name:crowStoreLabel(h,ru())}))].map(row=>[row.id,row])).values()].filter(row=>row.id!==holder.id);
        if(recipients.length){
          const targets=recipients.map(row=>{const target=model.holders.find(h=>h.id===row.id);const full=target&&classicSlotCapacity(target).free===0;
            return {...row,...(full&&{disabled:true,name:row.name+msg(' · нет свободного слота',' · no free slot')})};});
          const transferMenu=details(msg('Передать','Transfer'),targets,msg('Получатель','Recipient'),
            (target,quantity)=>send({kind:'classic-inventory-transfer',entryId:entry.id,holder:target,quantity:entry.definitionId?entry.quantity:quantity}),entry.definitionId?1:entry.quantity);
          if(targets.every(x=>x.disabled)){const note=el('small');note.textContent=msg('Нет свободного слота у доступных получателей','No free slot at the available destinations');transferMenu.append(note);}
          controls.append(transferMenu);
        }
        if(model.links?.length||entry.cardId)controls.append(details(msg('Связать с карточкой','Link item card'),
          [{id:'-',name:msg('Без ссылки','No link')},...(model.links??[]).map(card=>({id:card.id,name:card.title}))],
          msg('Карточка предмета','Item card'),target=>send({kind:'inventory-link',entryId:entry.id,cardId:target==='-'?null:target})));
        controls.append(details(msg('Списать','Spend'),[{id:'yes',name:msg('Списать из ячейки','Spend from slot')}],
          msg('Ячейка','Slot'),(_key,quantity)=>send({kind:'inventory-spend',entryId:entry.id,quantity}),entry.quantity));
        slots.append(controls);
      }
      content.append(slots);
      if(lastAction&&holder.kind==='pack'){
        const result=el('div','crow-hand-result'),announcement=el('span');
        announcement.setAttribute('role','status');
        announcement.textContent=classicItemActionText(lastAction.hero,crowPT3BaseItemById(lastAction.definition),model.language);
        result.append(announcement);
        if(model.openChat)result.append(button(msg('Чат','Chat'),model.openChat));
        content.append(result);
      }
      grid.append(section);
    }
    if(!hasHolder&&sectionName==='pets'){const empty=el('p','crow-carry-zone');empty.textContent=msg('Питомцев нет','No pets');grid.append(empty);}
    if(!hasHolder&&sectionName==='stashes'){const empty=el('p','crow-carry-zone');empty.dataset.classicNoStashes='';empty.textContent=model.master?msg('Схронов пока нет','No stashes yet'):msg('В этом гексе нет доступных схронов','No accessible stashes in this hex');grid.append(empty);}
  }
  return {setSection(next){
    if(sectionName===next)return;
    sectionName=next;createKind=undefined;sharedStashDraft=false;closePicker();render();
  },update(next){
    if(next?.hero!==model?.hero){selected=undefined;expandedEntry=undefined;createKind=undefined;sharedStashDraft=false;lastAction=undefined;closePicker();}
    else{
      // A real move, transfer, or room update may remove the source from
      // this viewer's projection while a local transfer is armed. Never leave
      // the empty slots blocked by an inaccessible item or stale destination.
      if(selected&&!classicSelectionEntry(next?.holders,selected)){
        selected=undefined;expandedEntry=undefined;
        if(!busy){status.textContent=msg('Перенос отменён: предмет больше недоступен','Move cancelled: item is no longer available');status.hidden=false;}
      }
      if(expandedEntry&&!next?.holders.some(h=>h.slots.some(({entry})=>entry.id===expandedEntry)))expandedEntry=undefined;
      if(pickerId&&!vacantPicker(next?.holders,pickerId)){closePicker();if(!busy){status.textContent=msg('Выбранный слот больше недоступен','Selected slot is no longer available');status.hidden=false;}}
    }
    model=next;
    // Polls refresh revision and callbacks, but must not erase a focused
    // quantity field or collapse a menu when the actual stock is unchanged.
    const key=next&&JSON.stringify([next.hero,next.holders,next.language,next.disabled,next.recipients,next.links]);
    if(key===viewKey)return;
    viewKey=key;render();
  }};
}
