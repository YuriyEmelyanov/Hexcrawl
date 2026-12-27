// Keep only the hero row in view; do not scroll the surrounding room/map.
export function revealHeroTab(row,button){
  if(!row||!button)return;
  const outer=row.getBoundingClientRect(), inner=button.getBoundingClientRect();
  if(inner.left<outer.left)row.scrollLeft+=inner.left-outer.left;
  else if(inner.right>outer.right)row.scrollLeft+=inner.right-outer.right;
}

// Plain hero fields, shared by the host and guest views. The room's existing
// card revision protects both fields; a rejected save keeps the typed draft.
export function createHeroIdentity(host, save, changeSection) {
  let model;
  const tabs=document.createElement('nav');tabs.className='crow-local-tabs';
  const options=[['play','sheet','Игра','Play'],['about','about','О персонаже','About'],
    ['stashes','home','Схроны','Stashes'],['pets','pets','Питомцы','Pets']];
  const buttons=options.map(([id,crowId])=>{
    const button=document.createElement('button');button.type='button';button.dataset.section=crowId;
    button.onclick=()=>switchSection(id);tabs.append(button);return button;
  });
  const play=document.createElement('div'),about=document.createElement('div');
  play.className='crow-play-header';
  about.className='vtt-crow-sheet';
  const aboutGrid=document.createElement('div');aboutGrid.className='crow-about-grid';about.append(aboutGrid);
  const identity=document.createElement('section');identity.className='crow-about-group';
  const identityTitle=document.createElement('h4');identity.append(identityTitle);aboutGrid.append(identity);
  host.append(tabs,play,about);
  const switchSection=next=>{
    host.dataset.classicSection=next;
    host.dataset.folioSection=options.find(([id])=>id===next)[1];
    play.hidden=next!=='play';about.hidden=next!=='about';
    options.forEach(([id],index)=>buttons[index].setAttribute('aria-pressed',String(id===next)));
    changeSection?.(next);
  };
  switchSection('play');
  const fields = ['name','description'].map(key=>{
    const row=document.createElement('div');row.className='classic-hero-field crow-compact-field'+(key==='description'?' crow-compact-note':'');
    const title=document.createElement('span');title.className='crow-compact-caption';
    const edit=document.createElement('button');edit.type='button';edit.className='crow-edit-value';
    const input=document.createElement(key==='name'?'input':'textarea');
    input.maxLength=key==='name'?80:4000;
    if(input.tagName==='TEXTAREA')input.rows=3;
    const done=key==='description'?document.createElement('button'):undefined;
    if(done){done.type='button';done.className='classic-hero-done';}
    const error=document.createElement('span');error.setAttribute('role','status');
    const retry=document.createElement('button');retry.type='button';
    const feedback=document.createElement('div');feedback.className='classic-hero-feedback';
    feedback.append(error,retry);row.append(title,edit,input);if(done)row.append(done);row.append(feedback);identity.append(row);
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
  const avatar=mountHeroAvatarPicker(identity,save);
  const companionPortrait=document.createElement('img');companionPortrait.className='hx-hero-avatar';companionPortrait.alt='';identity.append(companionPortrait);
  const parameters = createClassicParameters(play,aboutGrid,save);
  return {update(card,ru,disabled){
    if(model?.card.id!==card?.id)for(const field of fields)field.reset();
    host.hidden=!card;
    model=card?{card,ru,disabled}:undefined;
    options.forEach(([, ,r,e],index)=>buttons[index].textContent=ru?r:e);
    identityTitle.textContent=ru?'Имя и описание':'Name and description';
    for(const field of fields)field.paint();
    parameters.update(card,ru,disabled);
    avatar.update(card?.classicCompanion?undefined:card,ru,disabled);companionPortrait.hidden=!card?.classicCompanion;if(card?.classicCompanion)companionPortrait.src=heroAvatarSource(card);
  }};
}

export function createClassicParameters(play,about,save) {
  const values=document.createElement('div'),setup=document.createElement('section');
  values.className='crow-play-primary';
  setup.className='crow-about-group';play.append(values);about.append(setup);
  const labelButton=(label,action)=>{
    const el=document.createElement('button');el.type='button';el.textContent=label;el.onclick=action;return el;
  };
  const decimal=(source)=>source.trim()&&/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(source.trim())
    ? Number(source.replace(',','.')) : NaN;
  let card,ru=false,disabled=false,editing, pending=false,modelKey='';
  const t=(r,e)=>ru?r:e;
  function fieldLabel(row,name){const label=document.createElement('span');label.className='crow-compact-caption';label.textContent=name;row.append(label);return label;}
  function rowFor(host,style){const row=document.createElement('div');row.className=style;host.append(row);return row;}
  function updateBusy(){
    for(const button of [play,setup].flatMap(node=>[...node.querySelectorAll('button')]))button.disabled=disabled||pending;
    for(const input of [play,setup].flatMap(node=>[...node.querySelectorAll('input,select')]))input.disabled=pending;
  }
  function showError(text){
    const error=(editing?.location==='play'?values:setup).querySelector('[role=status]');
    if(error)error.textContent=text;
  }
  async function commit(list,form){
    const opened=editing;
    if(!opened||pending||disabled)return;
    pending=true;updateBusy();
    let ok=false;
    try{ok=await save(opened.base,'classicFields',list)===true;}catch{}
    if(!editing||editing!==opened)return;
    pending=false;
    if(ok){editing=undefined;paint();}
    else{
      updateBusy();showError(t('Не сохранено. Отмените и откройте поле заново, чтобы увидеть актуальное значение.',
        'Not saved. Cancel and reopen the field to see its current value.'));
      form.querySelector('input')?.focus({preventScroll:true});
    }
  }
  function start(location,kind,id){
    if(disabled||pending)return;
    if(editing){(editing.location==='play'?values:setup).querySelector('input')?.focus({preventScroll:true});return;}
    editing={location,kind,id,base:card};
    paint();
    (location==='play'?values:setup).querySelector('input')?.focus({preventScroll:true});
  }
  function renderEditor(host,field){
    const session=editing;
    if(!session)return;
    const form=document.createElement('form');form.className='classic-parameter-editor';
    const feedback=document.createElement('small');feedback.setAttribute('role','status');
    const cancel=labelButton(t('Отмена','Cancel'),()=>{editing=undefined;paint();});
    form.onkeydown=ev=>{if(ev.key==='Escape'&&!pending){ev.preventDefault();ev.stopPropagation();cancel.click();}};
    cancel.onpointerdown=ev=>ev.preventDefault();
    const submit=document.createElement('button');submit.type='submit';submit.textContent=t('Готово','Done');
    const add=session.kind==='add';
    const makeInput=(label,value,max,inputMode)=>{
      const input=document.createElement('input');input.setAttribute('aria-label',label);
      input.value=value;input.maxLength=max;if(inputMode)input.inputMode=inputMode;
      return input;
    };
    let getList;
    const list=session.base.classicFields??[];
    if(session.location==='play'&&field?.kind==='maximum'){
      const input=makeInput(t('Текущее значение: ','Current value: ')+field.name,String(field.current),64,'decimal');
      const limit=document.createElement('span');limit.textContent=' / '+field.maximum;
      form.append(input,limit);
      getList=()=>{
        const current=decimal(input.value);
        return Number.isFinite(current)?list.map(row=>row.id===field.id?{...row,current}:row):undefined;
      };
      // The current value follows the same inline blur/Enter pattern as the name.
      input.onblur=ev=>{
        if(!pending&&ev.relatedTarget!==cancel&&ev.relatedTarget!==submit&&input.value!==String(field.current))void submitForm();
      };
    }else if(session.kind==='remove'&&field){
      const prompt=document.createElement('span');prompt.textContent=t('Удалить параметр «','Remove parameter “')+field.name+t('»?','”?');
      form.append(prompt);getList=()=>list.filter(row=>row.id!==field.id);
      submit.textContent=t('Удалить','Remove');
    }else{
      const name=makeInput(t('Название параметра','Parameter name'),field?.name??'',80);
      name.placeholder=t('Название','Name');
      const kind=document.createElement('select');kind.setAttribute('aria-label',t('Вид параметра','Parameter type'));
      for(const [key,caption] of [['text',t('Текст','Text')],['number',t('Число','Number')],['maximum',t('Число с максимумом','Number with maximum')]]){
        const option=document.createElement('option');option.value=key;option.textContent=caption;kind.append(option);
      }
      kind.value=field?.kind??'text';
      const value=makeInput(t('Значение параметра','Parameter value'),String(field?.value??field?.maximum??''),400);
      function sync(){
        const maximum=kind.value==='maximum';value.inputMode=kind.value==='text'?'text':'decimal';
        value.placeholder=maximum?t('Максимум','Maximum'):t('Значение','Value');
        value.setAttribute('aria-label',maximum?t('Максимум','Maximum'):t('Значение параметра','Parameter value'));
      }
      kind.onchange=sync;sync();
      form.append(name);if(add)form.append(kind);form.append(value);
      getList=()=>{
        if(!name.value.trim())return;
        const id=field?.id??(session.newId??=crypto.randomUUID());
        const row={id,name:name.value.trim(),kind:kind.value};
        if(kind.value==='text')row.value=value.value;
        else{
          const number=decimal(value.value);if(!Number.isFinite(number))return;
          if(kind.value==='number')row.value=number;
          else{row.maximum=number;row.current=field?.current??number;}
        }
        return add?[...list,row]:list.map(previous=>previous.id===id?row:previous);
      };
    }
    async function submitForm(){
      if(disabled||pending)return;
      const next=getList?.();
      if(!next){showError(t('Введите название и допустимое значение.','Enter a name and a valid value.'));return;}
      await commit(next,form);
    }
    form.onsubmit=ev=>{ev.preventDefault();void submitForm();};
    form.append(submit,cancel,feedback);host.append(form);
  }
  function paint(){
    if(!card)return;
    values.replaceChildren();setup.replaceChildren();
    const list=card.classicFields??[];
    const heading=document.createElement('h4');heading.textContent=t('Базовые параметры','Base parameters');setup.append(heading);
    for(const field of list){
      const live=rowFor(values,'crow-resource-pair classic-play-field'), config=rowFor(setup,'classic-hero-field crow-compact-field');
      fieldLabel(live,field.name).classList.add('crow-game-caption');fieldLabel(config,field.name);
      const used=editing?.id===field.id;
      if(used&&editing.location==='play')renderEditor(live,field);
      else if(field.kind==='maximum'){
        const display=document.createElement('span');display.className='classic-parameter-pair crow-compact-field';
        const change=labelButton(String(field.current),()=>start('play','edit',field.id));change.className='crow-edit-value';
        change.setAttribute('aria-label',t('Текущее значение: ','Current value: ')+field.name);
        const limit=document.createElement('span');limit.className='crow-play-maximum';limit.textContent=' / '+field.maximum;
        display.append(change,limit);live.append(display);
      }else{
        const readOnly=document.createElement('span');readOnly.className=field.kind==='number'?'crow-game-number':'classic-play-text';readOnly.textContent=String(field.value);live.append(readOnly);
      }
      if(used&&editing.location==='about')renderEditor(config,field);
      else{
        const actions=document.createElement('div');actions.className='classic-parameter-actions';
        const edit=labelButton(String(field.kind==='maximum'?field.maximum:field.value)||'—',()=>start('about','edit',field.id));
        edit.className='crow-edit-value';edit.setAttribute('aria-label',t('Изменить параметр: ','Edit parameter: ')+field.name);
        const remove=labelButton('×',()=>start('about','remove',field.id));
        remove.setAttribute('aria-label',t('Удалить параметр: ','Remove parameter: ')+field.name);
        actions.append(edit,remove);config.append(actions);
      }
    }
    if(editing?.kind==='add')renderEditor(setup,undefined);
    else if(list.length<32)setup.append(labelButton(t('+ Параметр','+ Parameter'),()=>start('about','add')));
    updateBusy();
  }
  return {update(next,isRu,isDisabled){
    if(card?.id!==next?.id){editing=undefined;pending=false;}
    card=next;ru=isRu;disabled=isDisabled;
    const key=JSON.stringify([card?.id,card?.revision,ru]);
    if(key!==modelKey&&(!editing||!values.querySelector('form')&&!setup.querySelector('form'))){
      modelKey=key;paint();
    }else updateBusy();
  }};
}

export const heroAvatarIds=Object.freeze(Array.from({length:40},(_,i)=>'hero-'+String(i+1).padStart(2,'0')));
export const isHeroAvatarId=id=>typeof id==='string'&&heroAvatarIds.includes(id);

// New hero IDs are randomly generated UUIDs. Derive and store the portrait from
// that independent entropy: no change to the dice stream and retries are stable.
export function getHeroAvatarId(card){
  if(isHeroAvatarId(card?.avatarId))return card.avatarId;
  let hash=2166136261;
  for(const char of card?.id??'')hash=Math.imul(hash^char.charCodeAt(0),16777619);
  return heroAvatarIds[(hash>>>0)%heroAvatarIds.length];
}

export const heroAvatarSource=card=>card?.villageNpcPortrait??(typeof card?.classicCompanion?.templateId==='string'&&/^[a-z0-9-]{1,100}$/.test(card.classicCompanion.templateId)
  ? '/crows/opponents/'+card.classicCompanion.templateId+'.webp'
  : '/tokens/heroes/'+getHeroAvatarId(card)+'.webp');

export function heroAvatarImage(card){
  const image=document.createElement('img');image.className='hx-hero-avatar';
  image.alt='';image.src=heroAvatarSource(card);image.draggable=false;
  return image;
}

export function mountHeroAvatarPicker(host,save,defaultPortrait){
  const root=document.createElement('div');root.className='hx-hero-avatar-editor';
  const trigger=document.createElement('button');trigger.type='button';trigger.className='hx-hero-avatar-trigger';
  const grid=document.createElement('div');grid.className='hx-hero-avatar-grid';grid.setAttribute('role','group');
  const status=document.createElement('span');status.setAttribute('role','status');
  root.append(trigger, grid, status);host.append(root);
  let card,ru=false,disabled=false,open=false,pending=false,failed=false,explicit,focusId,generation=0;
  const t=(r,e)=>ru?r:e;
  const selectedId=()=>explicit??(defaultPortrait&&!isHeroAvatarId(card?.avatarId)?'profile':getHeroAvatarId(card));
  const sourceFor=id=>id==='profile'?defaultPortrait:heroAvatarSource({avatarId:id});
  const render=()=>{
    root.hidden=!card;grid.hidden=!open||!!card?.villageNpcPortrait;trigger.disabled=disabled||pending||!!card?.villageNpcPortrait;
    trigger.setAttribute('aria-expanded',String(open));
    trigger.setAttribute('aria-label',t('Сменить портрет','Change portrait'));
    grid.setAttribute('aria-label',t('Портреты персонажей','Character portraits'));
    status.textContent=failed?t('Портрет не сохранён. Попробуйте ещё раз.','Portrait not saved. Try again.'):'';
    if(!card)return;
    const selected=selectedId();
    let image=trigger.querySelector('img');
    if(!image){image=heroAvatarImage({avatarId:selected});trigger.append(image);}
    const src=card.villageNpcPortrait??sourceFor(selected);if(image.getAttribute('src')!==src)image.src=src;
    for(const [index,option] of [...grid.children].entries()){
      option.setAttribute('aria-label',option.dataset.avatar==='profile'?t('Портрет профиля','Profile portrait'):t('Портрет ','Portrait ')+(index+(defaultPortrait?0:1)));
      option.setAttribute('aria-pressed',String(option.dataset.avatar===selected));
      option.disabled=disabled||pending;
      option.tabIndex=option.dataset.avatar===(focusId??selected)?0:-1;
    }
  };
  async function pick(id){
    if(!card||disabled||pending||card.villageNpcPortrait)return;
    if(id===selectedId()){close();return;}
    const ticket=generation;pending=true;failed=false;render();
    let ok=false;
    try{ok=await save(card,'avatarId',id)===true;}catch{}
    if(ticket!==generation)return;
    pending=false;
    if(ok){explicit=id;close();}else{
      failed=true;render();grid.querySelector('[data-avatar="'+id+'"]')?.focus({preventScroll:true});
    }
  }
  function focus(option){
    if(!option)return;
    focusId=option.dataset.avatar;render();option.focus({preventScroll:true});
    const area=grid.getBoundingClientRect(),box=option.getBoundingClientRect();
    if(box.top<area.top)grid.scrollTop+=box.top-area.top;
    else if(box.bottom>area.bottom)grid.scrollTop+=box.bottom-area.bottom;
  }
  function close(){open=false;focusId=undefined;failed=false;render();trigger.focus({preventScroll:true});}
  trigger.onclick=()=>{
    if(open){close();return;}
    if(!grid.children.length)for(const id of (defaultPortrait?['profile',...heroAvatarIds]:heroAvatarIds)){
      const option=document.createElement('button');option.type='button';option.dataset.avatar=id;
      const image=heroAvatarImage({avatarId:id});image.src=sourceFor(id);image.loading='lazy';option.append(image);
      option.onclick=()=>void pick(id);grid.append(option);
    }
    open=true;render();
    focus(grid.querySelector('[aria-pressed=true]'));
  };
  root.onkeydown=event=>{
    if(event.key==='Escape'&&open&&!pending){event.preventDefault();event.stopPropagation();close();return;}
    const buttons=[...grid.children],i=buttons.indexOf(event.target);
    if(i<0||pending||disabled)return;
    const cols=getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const next={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:buttons.length-1}[event.key];
    if(next===undefined)return;
    event.preventDefault();event.stopPropagation();
    focus(buttons[Math.min(buttons.length-1,Math.max(0,next))]);
  };
  return {update(next,isRu,isDisabled){
    if(next?.id!==card?.id){generation++;open=false;pending=false;failed=false;focusId=undefined;}
    if(next?.id!==card?.id||next?.avatarId!==card?.avatarId||next?.revision!==card?.revision)explicit=undefined;
    card=next;ru=isRu;disabled=isDisabled;render();
  }};
}
