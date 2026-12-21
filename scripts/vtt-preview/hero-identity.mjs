// Keep only the hero row in view; do not scroll the surrounding room/map.
export function revealHeroTab(row,button){
  if(!row||!button)return;
  const outer=row.getBoundingClientRect(), inner=button.getBoundingClientRect();
  if(inner.left<outer.left)row.scrollLeft+=inner.left-outer.left;
  else if(inner.right>outer.right)row.scrollLeft+=inner.right-outer.right;
}

// Plain hero fields, shared by the host and guest views. The room's existing
// card revision protects both fields; a rejected save keeps the typed draft.
export function createHeroIdentity(host, save) {
  let model;
  const fields = ['name','description'].map(key=>{
    const row=document.createElement('div');row.className='classic-hero-field';
    const title=document.createElement('span');title.className='classic-hero-field-title';
    const edit=document.createElement('button');edit.type='button';edit.className='crow-edit-value';
    const input=document.createElement(key==='name'?'input':'textarea');
    input.maxLength=key==='name'?80:4000;
    if(input.tagName==='TEXTAREA')input.rows=3;
    const done=key==='description'?document.createElement('button'):undefined;
    if(done){done.type='button';done.className='classic-hero-done';}
    const error=document.createElement('span');error.setAttribute('role','status');
    const retry=document.createElement('button');retry.type='button';
    const feedback=document.createElement('div');feedback.className='classic-hero-feedback';
    feedback.append(error,retry);row.append(title,edit,input);if(done)row.append(done);row.append(feedback);host.append(row);
    let active=false, pending=false, failed=false, composing=false;
    let base, generation=0, deferredBlur=false;
    function paint(){
      if(!model)return;
      const {ru,card,disabled}=model;
      const name=key==='name';
      const label=name?(ru?'Имя':'Name'):(ru?'Описание':'Description');
      title.textContent=label;
      const action=name?(ru?'Изменить имя':'Edit name'):(ru?'Изменить описание':'Edit description');
      edit.setAttribute('aria-label',action);input.setAttribute('aria-label',action);
      edit.textContent=card[key]||(ru?'Не задано':'Not set');
      edit.disabled=disabled||pending;edit.hidden=active;
      input.hidden=!active;input.readOnly=pending;
      if(done){done.hidden=!active||failed;done.disabled=pending||disabled;done.textContent=ru?'Готово':'Done';}
      if(failed)input.setAttribute('aria-invalid','true');else input.removeAttribute('aria-invalid');
      feedback.hidden=!failed;
      error.textContent=name&&!input.value.trim()
        ?(ru?'Введите имя.':'Enter a name.')
        :(ru?'Не сохранено.':'Not saved.');
      retry.textContent=ru?'Повторить':'Retry';retry.disabled=disabled||pending;
    }
    function close(focus){
      active=false;failed=false;deferredBlur=false;paint();
      if(focus)edit.focus({preventScroll:true});
    }
    edit.onclick=()=>{
      if(!model||model.disabled)return;
      base=model.card;input.value=base[key];
      active=true;failed=false;paint();input.focus({preventScroll:true});
    };
    async function commit(focus, retrying=false){
      if(!active||pending||!model||composing||(!retrying&&failed))return;
      const value=key==='name'?input.value.trim():input.value;
      const card=retrying?model.card:base;
      if(!card||card.id!==model.card.id){close(false);return;}
      if(key==='name'&&!value){failed=true;paint();return;}
      if(value===card[key]){close(focus);return;}
      const ticket=generation;
      pending=true;failed=false;paint();
      let confirmed=false;
      try{confirmed=await save(card,key,value)===true;}catch{}
      if(ticket!==generation)return;
      pending=false;
      if(confirmed)close(focus&&(document.activeElement===input||document.activeElement===done));
      else{failed=true;paint();}
    }
    if(done){done.onpointerdown=event=>event.preventDefault();done.onclick=()=>void commit(true);}
    retry.onpointerdown=event=>event.preventDefault();
    retry.onclick=()=>void commit(true,true);
    input.addEventListener('compositionstart',()=>{composing=true;});
    input.addEventListener('compositionend',()=>{composing=false;if(deferredBlur){deferredBlur=false;void commit(false);}});
    input.addEventListener('input',()=>{if(failed&&base?.revision===model?.card.revision){failed=false;paint();}});
    input.addEventListener('blur',()=>{if(composing)deferredBlur=true;else void commit(false);});
    input.addEventListener('keydown',event=>{
      if(event.isComposing||composing||pending)return;
      if(event.key==='Escape'){
        event.preventDefault();event.stopPropagation();close(true);
      }else if(event.key==='Enter'&&(key==='name'||event.ctrlKey||event.metaKey)){
        event.preventDefault();void commit(true,failed);
      }
    });
    return {paint,reset(){++generation;active=false;pending=false;failed=false;composing=false;deferredBlur=false;base=undefined;}};
  });
  return {update(card,ru,disabled){
    if(model?.card.id!==card?.id)for(const field of fields)field.reset();
    host.hidden=!card;
    model=card?{card,ru,disabled}:undefined;
    for(const field of fields)field.paint();
  }};
}
