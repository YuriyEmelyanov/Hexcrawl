import {generatedProfileBit,localCrowProfile} from './crow-profile-locale.mjs';
// A form may have been open before another participant saved. Send only fields
// changed in this form, never the projected card or its stale snapshot.
const same = (left,right) => JSON.stringify(left) === JSON.stringify(right);

export function crowSheetChanges(baseline, draft) {
  const values = {};
  const positions = {};
  for (const field of ['name','description']) if (!same(baseline[field],draft[field])) values[field] = draft[field];
  const before = baseline.crow ?? {}, after = draft.crow ?? {};
  for (const key of new Set([...Object.keys(before),...Object.keys(after)])) {
    if (['version','edition','rolls','generatedText','rules'].includes(key) || same(before[key],after[key])) continue;
    if (key === 'wornItems') {
      const current = before[key] ?? {}, edited = after[key] ?? {};
      for (const id of new Set([...Object.keys(current),...Object.keys(edited)])) {
        if (current[id] !== edited[id]) values['crow.wornItems.'+id] = edited[id] ?? null;
      }
      continue;
    }

    if (/^(?:slotEntry(?:10|[1-9])|beltEntry[1-4]|handEntry[1-2])$/.test(key)) positions[key] = before[key] ?? null;
    values['crow.'+key] = after[key] ?? null;
  }
  return {values,positions};
}

// The field diff comes from the user's original form. The operation itself is
// new at the time Save is pressed; use the latest observed card revision then.
export function crowSaveIntent(pending, id, revision, changes) {
  const key = JSON.stringify([id,changes]);
  return pending?.key === key ? pending : {key,revision,id:crypto.randomUUID()};
}

export function crowInlineIntent(previous,id,revision,value,makeChanges) {
  if(previous?.uncertain&&Object.is(previous.value,value))return previous;
  const changes=makeChanges();
  return {value,changes,intent:crowSaveIntent(undefined,id,revision,changes)};
}

// One draft/intent per hero and field. A late delivery is the same command,
// never a whole-card overwrite. The server remains the Q07 authority.
export function bindCrowInline(form, getModel) {
  const drafts = new Map(), values = new WeakMap(), composing = new WeakSet(), suppressedBlur=new WeakSet(), edited=new WeakSet();
  let queue = Promise.resolve();
  const field = el => el instanceof HTMLElement && el.dataset.crowField ? el : undefined;
  const keyOf = (id,path) => id+'\u0000'+path;
  const read = el => el.dataset.crowField==='description' ? el.value.trim() : el.type==='checkbox' ? +el.checked : el.type==='number'||el.hasAttribute('data-crow-number')
    ? el.value==='' ? null : Number(el.value) : el.value.trim()||null;
  const write = (el,val) => {if(el.type==='checkbox') el.checked=Boolean(val); else el.value=val??'';};
  const paint = (el, record, ru) => {
    const wrap=el.closest('label')??el.parentElement;
    let ui=wrap.querySelector(':scope > [data-crow-field-result]');
    if(!record?.failed){ui?.remove();el.removeAttribute('aria-invalid');return;}
    el.setAttribute('aria-invalid','true');
    if(!ui) {
      ui=document.createElement('span');ui.dataset.crowFieldResult='';ui.setAttribute('role','status');
      wrap.append(ui);
    }
    if(record.localError){
      ui.textContent=(ru?'Не сохранено. Предел выносливости: ':'Not saved. Stamina maximum: ')+record.localError.max;
      return;
    }
    const retry=document.createElement('button');retry.type='button';retry.textContent=ru?'Повторить':'Retry';
    retry.onpointerdown=e=>e.preventDefault();
    retry.onclick=()=>commit(el,true);
    ui.replaceChildren(record.uncertain?(ru?'Нет подтверждения. ':'Not confirmed. '):(ru?'Не сохранено. ':'Not saved. '),retry);
  };
  function commit(el,retry=false,selection) {
    const model=getModel();
    if(!model||!el||(!selection&&!retry&&!values.has(el))||composing.has(el)||el.disabled||el.readOnly)return;
    const path=el.dataset.crowField,id=model.id,key=keyOf(id,path);
    const previous=drafts.get(key);
    const visible=read(el);
    const chosen=selection??(retry&&previous?.choice?.visible===visible?previous.choice:undefined);
    const value=chosen?.value??visible;
    if(path==='crow.stamina'&&Number.isInteger(value)){
      const max=model.value('crow.maxStamina');
      if(Number.isInteger(max)&&value>max){
        // Keep the draft and explanation available (including locale changes)
        // but do not submit or present the attempted amount as confirmed.
        const bad={value,failed:true,localError:{max}};
        drafts.set(key,bad);paint(el,bad,model.ru);return;
      }
    }
    if(!el.validity.valid||(path==='name'&&!value)||(el.type==='number'&&(el.validity.badInput||el.value==='')))return;
    const explicit = Boolean(chosen)||edited.has(el) && model.personalizable?.(path);
    edited.delete(el);
    if(!retry&&!explicit&&Object.is(values.get(el),value))return;
    if(!retry&&previous&&Object.is(previous.value,value)&&same(previous.choice,chosen))return;
    if(!explicit&&!previous?.uncertain&&Object.is(model.value(path)??null,value)){drafts.delete(key);paint(el,null,model.ru);return;}
    const replay=crowInlineIntent(retry?previous:undefined,id,model.revision,value,
      ()=>{
        const change=model.change?.(path,value)??{values:{[path]:value},positions:{}};
        if(chosen?.ids.length)change.rules={[path.slice(5)]:chosen.ids};
        return change;
      });
    const {intent,changes}=replay;
    const record={value,intent,changes,choice:chosen};
    drafts.set(key,record);paint(el,record,model.ru);
    queue=queue.then(async()=>{
      if(drafts.get(key)!==record)return;
      const live=getModel();
      if(!live||!live.allowed(id)){drafts.delete(key);return;}
      try {
        const outcome=await model.send(id,intent,changes);
        record.failed=outcome!==true;record.uncertain=outcome===undefined;
      } catch {record.failed=record.uncertain=true;}
      if(drafts.get(key)!==record)return;
      if(!record.failed) drafts.delete(key);
      const current=getModel();
      if(current?.id===id){
        const target=[...form.querySelectorAll('[data-crow-field]')].find(input=>input.dataset.crowField===path);
        if(target){
          if(!record.failed && replay.uncertain && Object.is(read(target),record.choice?.visible??record.value)){
            const canonical=current.value(path);
            if(!Object.is(canonical??null,record.value)){
              write(target,canonical);
              values.set(target,read(target));
              current.cancel?.(path,canonical);
              target.dispatchEvent(new Event('input',{bubbles:true}));
            }
          }
          paint(target,record,current.ru);
        }
      }
    });
  }
  const handlers={
    'crow-rule-pick'(e){commit(field(e.target),false,e.detail);},
    focusin(e){const el=field(e.target);if(el)values.set(el,read(el));},
    focusout(e){const el=field(e.target);if(el&&!suppressedBlur.delete(el))commit(el);},
    input(e){const el=field(e.target);if(!el)return;const m=getModel();if(!m)return;
      if(e.isTrusted)edited.add(el);
      if(!values.has(el))values.set(el,m.value(el.dataset.crowField)??null);},
    change(e){const el=field(e.target);if(el&&(el.type==='checkbox'||el.tagName==='SELECT'))commit(el);},
    compositionstart(e){const el=field(e.target);if(el)composing.add(el);},
    compositionend(e){const el=field(e.target);if(el)composing.delete(el);},
    keydown(e){const el=field(e.target);if(!el||!getModel()||e.isComposing||composing.has(el))return;
      if(e.key==='Escape'){
        e.preventDefault();
        const m=getModel(),path=el.dataset.crowField,d=drafts.get(keyOf(m.id,path));
        if(d?.localError){drafts.delete(keyOf(m.id,path));paint(el,null,m.ru);}
        const value=d?.localError?m.value(path):d?.choice?.visible??d?.value??m.value(path);
        write(el,value);values.set(el,read(el));edited.delete(el);
        m.cancel?.(path,value);el.dispatchEvent(new Event('input',{bubbles:true}));suppressedBlur.add(el);el.blur();
      }
      if(e.key==='Enter'&&el.tagName!=='TEXTAREA'&&el.tagName!=='SELECT'){e.preventDefault();el.blur();}},
  };
  for (const [type,handler] of Object.entries(handlers))form.addEventListener(type,handler,true);
  return {
    hasDraft(id){return [...drafts.keys()].some(key=>key.startsWith(id+'\u0000'));},
    refresh(){
      const m=getModel();if(!m)return;
      for(const el of form.querySelectorAll('[data-crow-field]')){
        const record=drafts.get(keyOf(m.id,el.dataset.crowField));
        if(record&&document.activeElement!==el)write(el,record.choice?.visible??record.value);
        paint(el,record,m.ru);
      }
    },
    dispose(){for(const [type,handler] of Object.entries(handlers))form.removeEventListener(type,handler,true);},
  };
}

export function crowInlinePersonalizable(card,path) {
  const field=path.slice(5);
  return path.startsWith('crow.')&&(Boolean((card.crow?.generatedText??0)&generatedProfileBit(field))||Boolean(card.crow?.rules?.[field]?.length));
}

export function crowUnifiedNotes(description,notes,legacyEffect) {
  const base=!description||description===notes?notes:!notes?description:
    notes.startsWith(description+'\n\n')?notes:description+'\n\n'+notes;
  if(!legacyEffect)return base;
  // Old v52 saves may still contain this extra free-text field. Preserve it
  // in the ordinary note, not a second control; don't duplicate an identical
  // note paragraph. Old JSON remains valid until the user actually edits.
  if(!base)return legacyEffect;
  if(('\n\n'+base+'\n\n').includes('\n\n'+legacyEffect+'\n\n'))return base;
  return base+'\n\n'+legacyEffect;
}

export function crowInlineValue(card,path,ru) {
  if(!path.startsWith('crow.'))return card[path];
  if(path==='crow.notes')return crowUnifiedNotes(card.description,card.crow?.notes,card.crow?.temporaryEffects);
  if(path.startsWith('crow.wornItems.'))return card.crow?.wornItems?.[path.slice('crow.wornItems.'.length)]??0;
  return typeof ru==='boolean'?localCrowProfile(card.crow,path.slice(5),ru):card.crow?.[path.slice(5)];
}

export function crowInlineChange(card,profile,path,value) {
  if(path==='crow.notes')return {values:{...(card.description&&{description:''}),'crow.notes':value,
    ...(card.crow?.temporaryEffects!==undefined&&{'crow.temporaryEffects':null})},positions:{}};
  if(!path.startsWith('crow.wornItems.'))return {values:{[path]:value},positions:{}};
  const item=path.slice('crow.wornItems.'.length),all=crowSheetChanges(card,{...card,crow:profile});
  const positions=Object.fromEntries(Object.entries(all.positions).filter(([slot,before])=>
    before===item||all.values['crow.'+slot]===item));
  const values={[path]:value||null};
  for(const slot of Object.keys(positions))values['crow.'+slot]=all.values['crow.'+slot]??null;
  return {values,positions};
}
