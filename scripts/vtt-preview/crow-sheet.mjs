import {crowSpellbookRecipe,minorHealingBookId} from './crow-item-activation.mjs';
import {crowAmmoCapacity,crowAmmoId,crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowsPetCatalog} from './crow-pet-catalog.mjs';
import {crowEarnedLevel,planCrowCard} from './crow-advancement.mjs';
import {backgrounds,crowExpertise,crowExpertiseGroups,crowExpertiseParts} from './crow-pt3.mjs';
import {crowTraitBounds,crowExpertiseBounds,crowBenefitBounds} from './crow-pt3-page-bounds.mjs';
import {createCrowPT3SourceView} from './crow-pt3-reference-view.mjs';
import {crowPT3TraitSource,crowPT3TraitEffect} from './crow-pt3-trait-effects.mjs';
import {crowPT3BaseItems,crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowPT3LookupRows,crowPT3TableIds,crowPT3ItemSource} from './crow-reference-catalog.mjs';
import {crowRelationships,crowRuleLabel,generatedProfileBit,localCrowProfile} from './crow-profile-locale.mjs';
import {crowStoreContents,crowStoreLabel,localCrowStock} from './crow-packing.mjs';
import {clearCrowPlace,crowAvailablePlaces,crowFootprint,crowGroups,crowPlacement,crowSwapPlacement,setCrowPlace} from './crow-packing.mjs';
import {crowItemView,createCrowItemIcon,crowManualIcons} from './crow-item-catalogue.mjs';
import {crowInlineChange,crowUnifiedNotes} from './crow-sheet-edit.mjs';
import {crowWalking} from './crow-walking.mjs';
import {crowRestBlocked, crowWearableLimit, crowWornCount} from './crow-wearables.mjs';

const fields = [
  ['background','Предыстория','Background'], ['trait','Черта','Trait'],
  ['skills','Специализации','Specialties'], ['feature','Примета','Distinctive feature'],
  ['mind','Разум','Mind',-1], ['strength','Сила','Strength',-1], ['agility','Ловкость','Agility',-1],
  ['stamina','Выносливость','Stamina',0], ['maxStamina','Макс. выносливость','Max stamina',0],
  ['effort','Усилие','Effort',0], ['maxEffort','Макс. усилие','Max effort',0],
  ['speed','Скорость','Speed',0], ['xp','Опыт','Experience',0],
  ['ad','Защита брони','Armor defense',0], ['maxAd','Макс. защита брони','Max armor defense',0],
  ['village','Деревня','Village'], ['npc','Значимый человек','Village contact'],
  ['relationship','Отношение','Relationship'], ['benefit','Выгода связи','Relationship benefit'],
  ['notes','Описание','Description']
];
const conditions = [
  ['Blessed','Благословлён'], ['Grabbed','Схвачен'], ['Prone','Сбит с ног'],
  ['Vulnerable','Уязвим'], ['Unconscious','Без сознания'], ['Weakened','Ослаблен']
];

// A keyboard command can replace or disable its trigger before the form opens.
export function focusCrowName(name, trigger) {
  const active = name.ownerDocument.activeElement;
  if ((active === trigger || active === name.ownerDocument.body) && !name.disabled && name.getClientRects().length) {
    name.focus();
  }
}

// This picker accepts character files only. The room validates the complete
// contents and references before it may import anything.
export async function readCrowHeroFile(file) {
  if(!file||file.size>48*1024)return;
  try {
    const value=JSON.parse(await file.text());
    if(value?.version!==1)return;
    if((value.schema==='hexcrawl-crows-hero'&&value.edition==='PT3')||value.schema==='hexcrawl-hero-cards')return value;
  } catch { /* Invalid file. */ }
}

// A one-shot picker uses the real map and its existing tab, not a duplicate map or point.
let cancelStashMapPick;
function pickStashHex(ru){
  cancelStashMapPick?.();
  const tab=id=>document.querySelector('[role=tab][data-vtt-tab="'+id+'"]')?.click();
  tab('hexcrawl');
  return new Promise(resolve=>{
    const abort=new AbortController(), options={capture:true,signal:abort.signal};
    const notice=document.createElement('div');notice.className='crow-stash-map-prompt';
    notice.dataset.crowStashMapPick='';notice.setAttribute('role','status');
    const cancel=document.createElement('button');cancel.type='button';cancel.textContent=ru?'Отмена':'Cancel';
    function finish(hex){
      abort.abort();notice.remove();cancelStashMapPick=undefined;
      tab('characters');resolve(hex);
    }
    cancelStashMapPick=()=>finish();
    cancel.onclick=()=>finish();
    notice.append(ru?'Выберите гекс на карте':'Select a hex on the map',cancel);document.body.append(notice);
    let start;
    document.addEventListener('pointerdown',event=>{start=[event.clientX,event.clientY];},options);
    document.addEventListener('click',event=>{
      if(event.target.closest('[role=tab]')&&!event.target.closest('[data-vtt-tab=hexcrawl]')){
        abort.abort();notice.remove();cancelStashMapPick=undefined;resolve();return;
      }
      if(start&&Math.hypot(event.clientX-start[0],event.clientY-start[1])>5)return;
      const tile=document.elementsFromPoint(event.clientX,event.clientY).find(node=>
        node.matches('polygon.hex:not(.candidate)[data-hex-key], #map polygon[data-cell]'));
      const location=tile?.getAttribute('data-hex-key')??tile?.getAttribute('data-cell');
      if(!location||!/^-?\d+,-?\d+$/.test(location))return;
      const [q,r]=location.split(',').map(Number);
      event.preventDefault();event.stopImmediatePropagation();finish({q,r});
    },options);
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();finish();}
    },options);
    cancel.focus({preventScroll:true});
  });
}

export function createCrowSheet(host, ru) {
  const box = document.createElement('details');
  box.className = 'vtt-crow-sheet';
  const petPane = document.createElement('section');
  petPane.className='crow-pet-pane';
  petPane.hidden=true;
  const playPack = document.createElement('section');
  playPack.className = 'crow-position-pack';
  const packTitle = document.createElement('h4');
  packTitle.textContent = ru ? 'Рюкзак' : 'Backpack';
  const slots = document.createElement('div');
  slots.className = 'crow-position-grid';
  const summaryConditions = document.createElement('p');
  summaryConditions.className = 'crow-active-conditions';
  summaryConditions.hidden = true;
  const moveStatus = document.createElement('p');
  moveStatus.className = 'crow-move-status';
  moveStatus.setAttribute('role','status');
  moveStatus.hidden = true;
  const placesNav=document.createElement('div');placesNav.className='controls crow-places';
  const credit=document.createElement('a');credit.href='/crows-icons-credit.html';credit.target='_blank';credit.rel='noreferrer';
  credit.className='crow-icon-credit';credit.textContent=ru?'Авторы пиктограмм':'Icon credits';
  playPack.append(packTitle,placesNav,slots,moveStatus,credit);
  let draggingEntry;
  let stashDraft, pendingStashSelection, stashBusy=false, stashStatus='';
  let carrying, destination, selectedId, visibleStore, adding=false, spend=false, linking=false, pendingPlace;
  let carryFingerprint,playing=false,section='about',foliated;
  const sections=document.createElement('nav');sections.className='crow-local-tabs';
  const statbar=document.createElement('div');statbar.className='crow-statbar';
  const story=document.createElement('div');story.className='crow-story';
  const identitySlot=document.createElement('div');identitySlot.className='crow-about-identity';
  const identityCaption=document.createElement('span');identityCaption.className='crow-compact-caption';
  identityCaption.textContent=ru?'Имя':'Name';identityCaption.hidden=true;identitySlot.append(identityCaption);
  let legacyDescription='';
  const inventoryEquipment=document.createElement('div');
  const armorSummary=document.createElement('p');armorSummary.dataset.crowArmorSummary='';
  const legacyArmor=document.createElement('details');legacyArmor.dataset.crowLegacyArmor='';
  const legacyTitle=document.createElement('summary');legacyTitle.textContent=ru?'Старые сведения о защите':'Legacy defense values';
  const legacyValues=document.createElement('p');legacyArmor.append(legacyTitle,legacyValues);

  let draftName='',draftQty='1',draftItemId,draftIcon,moveQty;
  const ruleSelections=new Map(), rulePickers=[];
  let expertiseUI;
  const tableFor={background:crowPT3TableIds.backgrounds,trait:crowPT3TableIds.starterTraits,skills:crowPT3TableIds.expertises,benefit:crowPT3TableIds.benefits};
  const pickerNames={background:['Выбрать предысторию','Choose background'],trait:['Выбрать стартовую черту','Choose starter trait'],
    skills:['Добавить специализацию','Add expertise'],benefit:['Выбрать бонус связи','Choose relationship benefit']};
  const tr=(r,e)=>ru?r:e;
  const traitSource=createCrowPT3SourceView(ru,'trait');
  const expertiseSource=createCrowPT3SourceView(ru,'expertise');
  const benefitSource=createCrowPT3SourceView(ru,'benefit');
  const itemSource=createCrowPT3SourceView(ru,'inventory-item');
  const playExpertises=document.createElement('div');playExpertises.className='crow-play-expertise';playExpertises.hidden=true;
  const expertiseHint=document.createElement('small');expertiseHint.textContent=tr('После проверки: ячейка поднимает результат на ступень.','After a qualifying test: one box raises the result one tier.');
  const expertiseChoices=document.createElement('p');
  playExpertises.append(expertiseChoices,expertiseHint);
  const traitEffects=document.createElement('div');traitEffects.className='crow-trait-effects';traitEffects.hidden=true;
  let activeExpertise;
  const showExpertise=id=>{
    activeExpertise=id;
    expertiseSource.show({book:'rules',page:9,id,regions:crowExpertiseBounds[id],name:id?crowRuleLabel('skills',id,ru):tr('Специализации','Expertises')});
  };
  function expertiseState(){
    const input=inputs.get('skills'), selected=ruleSelections.get('skills');
    if(selected&&input.value===(selected.visible??''))return selected;
    const source=confirmed??profile;
    const value=source?.skills??'';
    const [a,b]=source?.rolls??[];
    const starter=backgrounds[6*(a-1)+b-1];
    const generated=!!(source?.generatedText&generatedProfileBit('skills'))&&starter&&
      (value===starter.skills||value===starter.canonicalSkills);
    const ids=source?.rules?.skills??(generated?crowExpertiseParts(value).flatMap(part=>part.entry?[part.entry.id]:[]):[]);
    return {value,ids};
  }
  function legacyExpertise(part,ids){
    return !part.entry||!ids.includes(part.entry.id);
  }
  function publishExpertise(id,remove){
    const input=inputs.get('skills');
    const before=expertiseState();
    const ids=remove?before.ids.filter(value=>value!==id):[...new Set([...before.ids,id])];
    if(!remove&&before.ids.includes(id))return;
    const parts=crowExpertiseParts(before.value);
    const removeIndex=remove?parts.findIndex(part=>part.entry?.id===id):-1;
    const existingIndex=!remove?parts.findIndex(part=>part.entry?.id===id):-1;
    const value=parts.flatMap((part,index)=>{
      if(index===removeIndex)return [];
      if(!part.entry||!ids.includes(part.entry.id)||(!before.ids.includes(part.entry.id)&&index!==existingIndex))return [part.raw];
      return [part.raw.replace(part.raw.trim(),crowRuleLabel('skills',part.entry.id,false))];
    }).join(',');
    const raw=!remove&&existingIndex<0?(value?value+', ':'')+crowRuleLabel('skills',id,false):value;
    if(raw.length>500)return;
    const visible=localCrowProfile({skills:raw,rules:{skills:ids}},'skills',ru)||null;
    const choice={value:raw||null,ids,visible};
    ruleSelections.set('skills',choice);
    input.value=visible??'';
    input.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:choice}));
    renderExpertise();
  }
  function renderExpertise(){
    if(!expertiseUI)return;
    const {list,legacy,picker,open}=expertiseUI;
    const {value,ids}=expertiseState();
    const signature=JSON.stringify([value,ids,picker.disabled]);
    if(playing){
      const chosen=ids.map(id=>crowRuleLabel('skills',id,ru)).filter(Boolean);
      expertiseChoices.textContent=chosen.length?tr('Специализации: ','Expertises: ')+chosen.join(' · '):tr('Специализации пока не выбраны','No expertises selected yet');
      playExpertises.hidden=section!=='sheet';
      expertiseHint.hidden=!chosen.length;
      playExpertises.title=tr('Подходящая специализация: 1 Усилие повышает результат проверки на ступень, если это не Рок.','Applicable expertise: spend 1 Effort to raise a non-doom test one tier.');
    }
    if(list.dataset.signature===signature)return;
    list.dataset.signature=signature;
    const focused=list.contains(document.activeElement);
    const buttons=ids.map(id=>{
      const item=document.createElement('li');
      const name=crowRuleLabel('skills',id,ru);
      item.dataset.crowExpertise=id;
      const remove=control('×',()=>publishExpertise(id,true));
      remove.disabled=picker.disabled;
      remove.setAttribute('aria-label',tr('Удалить: ','Remove: ')+name);
      const reference=control(name,()=>{showExpertise(id);expertiseSource.node.open=true;expertiseSource.node.querySelector('summary')?.focus();});
      reference.className='crow-expertise-reference';reference.title=tr('Описание из правил','Rules description');
      item.append(reference,remove);return item;
    });
    list.replaceChildren(...buttons);list.hidden=!buttons.length;
    const free=crowExpertiseParts(value).filter(part=>legacyExpertise(part,ids)).map(part=>part.raw).join(',');
    legacy.hidden=!free;legacy.lastElementChild.textContent=free;
    for(const option of picker.options)if(option.value)option.disabled=ids.includes(option.value);
    if(focused)open.focus({preventScroll:true});
  }

  const control=(label,click)=>{
    const button=document.createElement('button');button.type='button';button.textContent=label;button.onclick=click;return button;
  };
  const cellLabel=where=>{
    const [zone,n]=where.split(':');
    return zone==='pack'?positionName(n):zone==='hand'?tr('Рука ','Hand ')+n:tr('Пояс ','Belt ')+n;
  };
  const speedWith=(profile,rows)=>crowWalking(profile,id=>rows.some(row=>row.id===id),id=>rows.find(row=>row.id===id)?.gear?.width??1).speed;
  let moving = false;
  let confirmed;
  const positionName = n => String(n).padStart(2,'0');

  const summary = document.createElement('summary');
  const resources = document.createElement('div');
  resources.className='crow-resource-pairs';
  const progression=document.createElement('div');progression.className='crow-progression';progression.hidden=true;
  let progressAct,progressOpen=false,progressBusy=false,progressError='',progressFingerprint='';
  function renderProgression(){
    progression.hidden=!playing||section!=='sheet'||!progressAct||!confirmed;
    if(progression.hidden)return;
    const profile=confirmed;
    const xp=profile.xp??0, level=profile.level, earned=crowEarnedLevel(xp), plan=planCrowCard(profile);
    const signature=JSON.stringify([profile,ru,disabled,progressOpen,progressBusy,progressError]);
    if(signature===progressFingerprint)return;
    progressFingerprint=signature;
    const ready=Boolean(plan?.hasEnoughXP||(level===undefined&&earned>1));
    const mark=control(level===undefined&&earned>1?tr('Уровень не указан','Level not recorded'):
      tr('Уровень ','Level ')+(level??1),()=>{progressOpen=!progressOpen;renderProgression();});
    mark.dataset.crowLevel='';mark.dataset.ready=String(ready);
    mark.setAttribute('aria-expanded',String(progressOpen));mark.disabled=disabled||progressBusy;
    progression.replaceChildren(mark);
    if(!progressOpen)return;
    const send=async(change)=>{
      if(disabled||progressBusy)return;
      progressBusy=true;progressError='';renderProgression();
      let saved=false;
      try{saved=Boolean(await progressAct(change));}catch{}
      progressBusy=false;
      if(saved&&change.op==='apply')progressOpen=false;
      if(!saved)progressError=tr('Не сохранилось. Проверьте подключение и повторите.','Not saved. Check the connection and try again.');
      renderProgression();
    };
    const status=text=>{const node=document.createElement('p');node.textContent=text;progression.append(node);};
    if(level===undefined&&earned>1){
      status(tr('Укажите уже полученный уровень. Характеристики не изменятся.','Record the level already applied. No stats will change.'));
      const input=document.createElement('input');input.type='number';input.min='1';input.max=String(earned);
      input.step='1';input.required=true;
      input.setAttribute('aria-label',tr('Уже полученный уровень','Level already applied'));
      const save=control(tr('Записать уровень','Record level'),()=>{
        if(input.reportValidity())void send({op:'establish',level:input.valueAsNumber});
      });
      input.disabled=save.disabled=disabled||progressBusy;progression.append(input,save);
    }else if(plan){
      const number=new Intl.NumberFormat(ru?'ru':'en');
      status((ru?'До уровня ':'To level ')+plan.level+': '+number.format(xp)+' / '+number.format(plan.threshold)+' XP');
      if(plan.hasEnoughXP&&!plan.afterRest)status(tr('Бонусы можно получить после отдыха.','Bonuses become available after a rest.'));
      if(plan.hasEnoughXP&&plan.afterRest&&!plan.canApply)status(tr('Укажите характеристики и максимум выносливости в листе.','Set characteristics and maximum Stamina on the sheet.'));
      if(level!==undefined&&plan.canApply){
        const choices=document.createElement('div');choices.className='crow-progression-choices';
        const select=(title,entries)=>{
          if(!entries.length)return;
          const item=document.createElement('select');item.required=true;item.setAttribute('aria-label',title);
          item.append(new Option(title,''),...entries.map(([key,label])=>new Option(label,key)));
          item.disabled=disabled||progressBusy;choices.append(item);return item;
        };
        const expertise=select(tr('Новая специализация','New expertise'),
          plan.expertiseChoices.map(id=>[id,crowExpertise(id)?.label[ru?'ru':'en']??id]));
        const attrs={agility:tr('Ловкость','Agility'),mind:tr('Разум','Mind'),strength:tr('Сила','Strength')};
        const characteristic=select(tr('Повысить характеристику','Increase a characteristic'),
          plan.characteristicChoices.map(key=>[key,attrs[key]+' +1']));
        status(tr('Макс. выносливость +','Max Stamina +')+plan.maxStaminaGain+
          ' · '+tr('Макс. усилие: ','Max Effort: ')+Math.max(profile.maxEffort??0,plan.maxEffort));
        const apply=control(tr('Получить уровень ','Gain level ')+plan.level,()=>{
          if((expertise&&!expertise.reportValidity())||(characteristic&&!characteristic.reportValidity()))return;
          void send({op:'apply',level:plan.level,...(expertise&&{expertise:expertise.value}),
            ...(characteristic&&{characteristic:characteristic.value})});
        });
        apply.disabled=disabled||progressBusy;choices.append(apply);progression.append(choices);
      }
    }
    const rest=control(tr('Отдых завершён','Rest completed'),()=>void send({op:'record-rest',completed:true}));
    rest.dataset.crowCompletedRest='';rest.disabled=disabled||progressBusy;
    progression.append(rest);
    if(progressError)status(progressError);
  }
  const movementStatus=document.createElement('p');
  movementStatus.setAttribute('aria-live','polite');
  const speedLine=document.createElement('div');speedLine.className='crow-speed-line';
  const baseSpeed=document.createElement('span');baseSpeed.className='crow-play-maximum';
  baseSpeed.setAttribute('aria-label',tr('Базовая скорость','Base speed'));
  speedLine.append(movementStatus,baseSpeed);
  const playMaximums=new Map();
  const reason = document.createElement('button');
  reason.type = 'button';
  reason.className = 'direct-value';
  reason.textContent = ru ? 'Почему снизилась скорость?' : 'Why did speed drop?';
  reason.hidden = true;
  reason.setAttribute('aria-expanded','false');
  const speedReason = document.createElement('p');
  speedReason.hidden = true;
  speedReason.id = 'crow-speed-' + crypto.randomUUID();
  speedReason.dataset.crowSpeedReason = '';
  reason.setAttribute('aria-controls',speedReason.id);
  const speedFieldLink = document.createElement('button');
  speedFieldLink.type = 'button';
  speedFieldLink.className = 'direct-value';
  speedFieldLink.textContent = ru ? 'К полю скорости' : 'Go to speed field';
  speedLine.append(reason);
  speedFieldLink.onclick = () => {
    showSection('about');
    box.open = true;
    inputs.get('speed').focus();
  };
  const villageStatus = document.createElement('p');
  const villageControls = document.createElement('div');
  const villageLink = document.createElement('label');
  const village = document.createElement('select');
  village.dataset.crowField='crow.villageId';
  const villageLabel = ru ? 'Деревня на карте' : 'Village on the map';
  village.setAttribute('aria-label',villageLabel);
  const openVillage = document.createElement('button');
  openVillage.type = 'button';
  openVillage.className = 'secondary';
  openVillage.textContent = ru ? 'Показать на карте' : 'Show on map';
  openVillage.hidden = villageControls.hidden = true;
  villageLink.append(villageLabel, village);
  villageControls.append(villageLink,openVillage);
  const source = document.createElement('a');
  const inputs = new Map();
  let stock = [];
  let worn = {};
  let armorEntry = '';
  let disabled = false;
  let villageSelection = '';
  let visibleVillageName;
  source.href = 'https://www.patreon.com/mcdm/posts/crows-public-3-172281213';
  source.target = '_blank';
  source.rel = 'noreferrer';
  source.textContent = ru ? 'Crows PT3 · бета-тест · MCDM' : 'Crows PT3 · beta test · MCDM';
  box.append(summary);
  const attributes = document.createElement('div');
  attributes.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,7rem),1fr));gap:.35rem .5rem';
  const background = document.createElement('div');
  const relationships = document.createElement('fieldset');
  relationships.className='crow-home-village';
  const villageTitle=document.createElement('legend');villageTitle.textContent=tr('Домашняя деревня','Home village');
  relationships.append(villageTitle,villageStatus);
  box.append(identitySlot, attributes, background, relationships);
  for (const [key,labelRu,labelEn,min] of fields) {
    const label = document.createElement(key==='skills'?'div':'label');
    const input = document.createElement(key==='notes'?'textarea':'input');
    if(key==='notes')input.rows=3;
    label.textContent = ru ? labelRu : labelEn;
    if (typeof min === 'number') {
      input.type = 'number';
      input.min = String(min);
      input.max = key==='xp'?String(Number.MAX_SAFE_INTEGER):'9999';
      input.step = '1';
    } else input.maxLength = key==='notes'?10000:500;
    label.append(input);
    if (['ad','maxAd'].includes(key)) input.readOnly=true;
    else if (typeof min === 'number') attributes.append(label);
    else if(key==='notes')story.append(label);
    else if (['village','npc','relationship','benefit'].includes(key)) relationships.append(label);
    else background.append(label);
    input.dataset.crowField='crow.'+key;
    inputs.set(key,input);
    if(key==='relationship'){
      const suggestions=document.createElement('datalist');
      suggestions.id='crow-relationship-'+crypto.randomUUID();
      suggestions.append(...[...crowRelationships.map(pair=>pair[ru?1:0]),tr('Другое','Other')].map(value=>new Option(value,value)));
      input.setAttribute('list',suggestions.id);label.append(suggestions);
    }
    if(tableFor[key]){
      const picker=document.createElement('select');
      const [ruName,enName]=pickerNames[key];
      const caption=tr(ruName,enName);
      picker.dataset.crowRulePicker=key;picker.setAttribute('aria-label',caption);
      const language=ru?'ru':'en',rows=crowPT3LookupRows(tableFor[key],language);
      picker.append(new Option(caption,''));
      if(key==='skills'){
        input.type='hidden';
        for(const [id,titles] of Object.entries(crowExpertiseGroups)){
          const group=document.createElement('optgroup');group.label=titles[language];
          group.append(...rows.filter(row=>crowExpertise(row.id)?.group===id).map(row=>new Option(row.text,row.id)));
          picker.append(group);
        }
      }else picker.append(...rows.map(row=>new Option(row.text,row.id)));
      const control=document.createElement('details');control.className='crow-rule-picker';
      const open=document.createElement('summary');open.textContent=caption;
      control.append(open,picker);label.after(control);rulePickers.push(picker);
      if(key==='benefit')control.after(benefitSource.node);
      if(key==='trait'){
        control.after(traitSource.node);
        const context=document.createElement('small');context.className='crow-starting-trait-context';
        context.textContent=tr('При генерации стартовую черту задаёт предыстория.','For generated heroes, the background sets the starting trait.');
        control.before(context);
      }
      if(key==='skills'){
        control.after(expertiseSource.node);
        const list=document.createElement('ul');list.className='crow-expertise-chips';list.setAttribute('aria-label',tr('Специализации','Expertise'));
        const legacy=document.createElement('details');legacy.className='crow-expertise-legacy';
        const title=document.createElement('summary');title.textContent=tr('Старый текст специализаций','Legacy expertise text');
        legacy.append(title,document.createElement('p'));label.append(list,legacy);
        expertiseUI={list,legacy,picker,open};
      }

      input.addEventListener('input',event=>{if(event.isTrusted)ruleSelections.delete(key);});
      picker.onchange=()=>{
        const id=picker.value;
        picker.value='';
        const target=crowRuleLabel(key,id,false);
        if(!target)return;
        if(key==='skills'){
          publishExpertise(id,false);showExpertise(id);control.open=false;open.focus({preventScroll:true});return;
        }
        const value=target,ids=[id];
        if(value.length>input.maxLength)return;
        const visible=localCrowProfile({[key]:value,rules:{[key]:ids}},key,ru);
        ruleSelections.set(key,{value,ids,visible});
        input.value=visible;
        input.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value,ids,visible}}));
        if(key==='trait'||key==='benefit')refreshSummary();
        control.open=false;open.focus({preventScroll:true});
      };
    }
  }
  for(const [key,max] of [['stamina','maxStamina'],['effort','maxEffort']]){
    const cell=document.createElement('div');cell.className='crow-resource-pair';
    const divider=document.createElement('span');divider.textContent='/';divider.setAttribute('aria-hidden','true');
    const current=inputs.get(key),capacity=inputs.get(max);
    current.closest('label').classList.add('crow-resource-current');
    capacity.closest('label').classList.add('crow-resource-maximum');
    const display=document.createElement('span');
    display.className='crow-play-maximum';
    display.setAttribute('aria-label',capacity.closest('label').textContent.trim());
    playMaximums.set(max,{display,cell,label:capacity.closest('label')});
    cell.append(current.closest('label'),divider,capacity.closest('label'));resources.append(cell);
  }
  const effortPips=document.createElement('span');
  effortPips.className='crow-effort-pips';effortPips.dataset.crowEffortPips='';
  effortPips.setAttribute('role','group');effortPips.tabIndex=-1;
  const spendEffort=()=>{
    const input=inputs.get('effort'),amount=input.valueAsNumber;
    if(!playing||!Number.isInteger(amount)||amount<1||input.disabled)return;
    const value=amount-1;input.value=String(value);
    input.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value,ids:[]}}));
    refreshSummary();
  };
  function renderEffortPips(){
    const input=inputs.get('effort');
    const max=Number(localCrowProfile(confirmed,'maxEffort',ru));
    const amount=input.valueAsNumber;
    const valid=Number.isInteger(max)&&max>=0&&max<=12&&Number.isInteger(amount)&&amount>=0&&amount<=max;
    const signature=JSON.stringify([max,amount,input.disabled]);
    if(effortPips.dataset.signature===signature)return;
    effortPips.dataset.signature=signature;
    const focusIndex=[...effortPips.children].indexOf(document.activeElement);
    effortPips.replaceChildren();
    effortPips.setAttribute('aria-label',valid?tr('Усилие: ','Effort: ')+amount+' / '+max:tr('Усилие не задано','Effort not set'));
    if(!valid||max===0){effortPips.textContent='—';return;}
    for(let i=0;i<max;i++){
      const filled=i<amount;
      const pip=control('',spendEffort);
      pip.className='crow-effort-pip';pip.dataset.available=String(filled);
      pip.disabled=!filled||input.disabled;
      pip.setAttribute('aria-label',filled?tr('Потратить одно Усилие','Spend one Effort'):tr('Потрачено','Spent'));
      effortPips.append(pip);
    }
    if(focusIndex>=0){
      const next=amount?effortPips.children[Math.min(focusIndex,amount-1)]:effortPips;
      next?.focus({preventScroll:true});
    }
  }
  const writtenVillage = inputs.get('village');
  const writtenVillageLabel = writtenVillage.parentElement;
  const writtenVillageCaption = writtenVillageLabel.firstChild;
  villageStatus.before(villageControls);
  const states = document.createElement('fieldset');
  const statesTitle = document.createElement('legend');
  states.className='crow-condition-choices';
  statesTitle.textContent = tr('Эффекты','Effects');
  states.append(statesTitle);
  for (const [key,labelRu] of conditions) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    label.append(input, ru ? labelRu : key);
    states.append(label);
    input.dataset.crowField='crow.'+key;
    inputs.set(key,input);
  }
  states.append(traitEffects);
  const causes=ru?['Без раны','Обычная','Голод','Истощение']:['No wound','Ordinary','Hunger','Exhaustion'];
  for(let slot=1;slot<=10;slot++){
    const select=document.createElement('select');
    select.dataset.crowField='crow.wound'+slot;select.dataset.crowNumber='';
    select.setAttribute('aria-label',tr('Рана, слот ','Wound, slot ')+positionName(slot));
    select.append(...causes.map((cause,index)=>new Option(cause,String(index))));
    inputs.set('wound'+slot,select);
  }
  const equipment = document.createElement('fieldset');
  equipment.hidden = true;
  const equipmentTitle = document.createElement('legend');
  equipmentTitle.textContent = ru ? 'Надетое снаряжение' : 'Worn equipment';
  const armorLabel = document.createElement('label');
  armorLabel.textContent = ru ? 'Надетая броня' : 'Worn armor';
  const armor = document.createElement('select');
  armor.dataset.crowField='crow.armorEntry';
  armorLabel.append(armor);
  armor.addEventListener('change', () => {armorEntry = armor.value;});
  const wearableList = document.createElement('div');
  const wearableControls = new Map();
  const restStatus = document.createElement('p');
  restStatus.dataset.crowRestStatus = '';
  restStatus.setAttribute('role','status');
  equipment.append(equipmentTitle,armorLabel,wearableList);
  box.append(states,armorSummary,legacyArmor,story,equipment);
  showExpertise();
  host.replaceChildren(sections,statbar,resources,progression,speedLine, speedReason, speedFieldLink, summaryConditions, playPack, inventoryEquipment, restStatus, petPane, box, source);
  const playStats=document.createElement('div');playStats.className='crow-play-stats';
  statbar.before(playStats);playStats.hidden=true;
  const statOutputs=new Map(),compact=new Map();
  function installCompactFields(){
    for(const [key,input] of inputs){
      if(!['number','text','textarea'].includes(input.type)||['ad','maxAd','village'].includes(key))continue;
      const label=input.closest('label');
      if(!label||compact.has(key))continue;
      const title=label.textContent.trim();
      const wrap=document.createElement('div');wrap.className='crow-compact-field';
      if(input.tagName==='TEXTAREA')wrap.classList.add('crow-compact-note');
      const caption=document.createElement('span');caption.className='crow-compact-caption';
      caption.textContent=title;
      const button=control('',()=>{wrap.classList.add('is-editing');input.focus({preventScroll:true});});
      button.className='crow-edit-value';button.dataset.crowEditField=key;
      button.setAttribute('aria-label',tr('Изменить: ','Edit: ')+title);
      const value=document.createElement('span');value.className='crow-compact-value';
      const pencil=document.createElement('span');pencil.className='crow-edit-pencil';pencil.textContent='✎';pencil.setAttribute('aria-hidden','true');
      button.append(value,pencil);label.before(wrap);wrap.append(caption,button,label);
      label.classList.add('crow-compact-input');
      const oldCaption=label.firstChild;
      if(oldCaption?.nodeType===Node.TEXT_NODE){const sr=document.createElement('span');sr.className='crow-compact-sr';sr.textContent=oldCaption.textContent;oldCaption.replaceWith(sr);}
      wrap.addEventListener('focusout',()=>{
        queueMicrotask(()=>{if(!wrap.contains(document.activeElement)){wrap.classList.remove('is-editing');refreshCompact();}});
      });
      const restoreFocus=event=>{
        if((event.key==='Escape'||(event.key==='Enter'&&input.tagName!=='TEXTAREA'))&&!event.isComposing){
          queueMicrotask(()=>{if(!wrap.contains(document.activeElement))button.focus({preventScroll:true});});
        }
      };
      input.addEventListener('keydown',restoreFocus);
      if(key==='stamina'||key==='effort'){
        const pair=playMaximums.get(key==='stamina'?'maxStamina':'maxEffort');
        const numericLine=document.createElement('div');numericLine.className='crow-resource-values';
        const divider=pair.cell.querySelector(':scope > span[aria-hidden=true]');
        numericLine.append(button,label,divider,pair.display);
        if(key==='effort'){
          wrap.classList.add('crow-field-with-pips');
          numericLine.replaceChildren(effortPips,label);
          pair.cell.classList.add('crow-effort-group');
        }
        wrap.append(numericLine);
        if(key==='effort')wrap.append(playExpertises);
      }
      compact.set(key,{button,value,input});
    }
  }
  function refreshCompact(){
    for(const {button,value,input} of compact.values()){
      value.textContent=input.value||(input.type==='number'?'—':tr('Не задано','Not set'));
      button.disabled=input.readOnly||input.disabled;
      if(input.type==='number')input.style.setProperty('--crow-value-width',String(Math.max(2,input.value.length+1))+'ch');
    }
    renderEffortPips();
    for(const [key,output] of statOutputs)output.textContent=String(localCrowProfile(confirmed,key,ru)??'—');
  }
  let profile;
  function showSection(next) {
    section=next;
    for(const button of sections.querySelectorAll('button')){
      const active=button.dataset.section===section;
      button.setAttribute('aria-pressed',String(active));
      if(active)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');
    }
    const about=section==='about', inventory=section==='sheet';
    statbar.hidden=!playing||!about;resources.hidden=playing?!inventory:!about;states.hidden=playing?!inventory:!about;
    playStats.hidden=!playing||!inventory;
    speedLine.hidden=playing?!inventory:section==='home';
    baseSpeed.hidden=!playing;playPack.hidden=about||section==='pets';inventoryEquipment.hidden=!inventory;
    petPane.hidden=section!=='pets';
    box.hidden=!about;story.hidden=!about;
    placesNav.hidden=section!=='home';
    if(playing)box.open=about;
    villageStatus.hidden=!visibleVillageName||!about||!villageControls.hidden;
    if(playing)summaryConditions.hidden=true;
    playExpertises.hidden=!playing||!inventory;
    traitEffects.hidden=!playing||!inventory||!traitEffects.childElementCount;
    if(playing&&!inventory){reason.hidden=true;speedReason.hidden=true;speedFieldLink.hidden=true;}
    if(playing&&!inventory)restStatus.hidden=true;
    renderProgression();
    host.dataset.folioSection=section;
    host.dispatchEvent(new CustomEvent('crow-folio-section',{bubbles:true,detail:section}));
  }
  for(const [id,title] of [['sheet',tr('Игра','Play')],['about',tr('О персонаже','About')],['home',tr('Схроны','Stashes')],['pets',tr('Питомцы','Pets')]]) {
    const button=control(title,()=>{
      if(id==='home'){
        const home=carrying?.stores.find(store=>store.home&&store.owner===carrying.id);
        visibleStore=home?.id;
      }else if(id==='sheet')visibleStore=undefined;
      if(section!==id){adding=false;draftName='';draftQty='1';draftItemId=draftIcon=undefined;}
      showSection(id);refreshPack();refreshSummary();
    });
    button.dataset.section=id;sections.append(button);
  }
  sections.hidden=statbar.hidden=true;
  sections.querySelector('[data-section=home]').hidden=true;
  sections.querySelector('[data-section=pets]').hidden=true;


  function showMoveResult(message) {
    moveStatus.textContent = message;
    moveStatus.hidden = !message;
  }
  function paintWound(select,tag,mark) {
    const status=Number(select.value);
    mark.textContent=(ru?['🩹','Рана','Голод','Ист.']:['🩹','Wound','Hunger','Exh.'])[status];
    tag.title=causes[status];
  }
  function slotWithWound(button,pos) {
    const select=inputs.get('wound'+pos);
    const wrap=document.createElement('div');wrap.className='crow-slot-cell';
    const tag=document.createElement('label');tag.className='crow-slot-wound';
    const mark=document.createElement('span');mark.setAttribute('aria-hidden','true');
    paintWound(select,tag,mark);tag.append(mark,select);wrap.append(button,tag);
    return wrap;
  }
  const manualCells=[];
  function refreshPack() {
    if(carrying){refreshCarrying();return;}
    playPack.hidden=section!=='sheet';
    if(manualCells.length&&slots.firstElementChild===manualCells[0]){
      for(const select of slots.querySelectorAll('select'))paintWound(select,select.parentElement,select.previousElementSibling);
      return;
    }
    const focused=document.activeElement;
    manualCells.length=0;
    for(let i=1;i<=10;i++){
      const label=document.createElement('span');label.className='crow-position-card';label.dataset.crowSlot=String(i);
      label.textContent=positionName(i)+' · '+tr('Свободно','Empty');
      manualCells.push(slotWithWound(label,i));
    }
    slots.replaceChildren(...manualCells);
    if(focused instanceof HTMLSelectElement&&slots.contains(focused))focused.focus({preventScroll:true});
  }
  function renderEquipment() {
    const packed = new Set([...crowPlacement(confirmed,stock).anchors].filter(([,place])=>place.startsWith('pack:')).map(([id])=>id));
    const armors = stock.filter(row => packed.has(row.id) &&
      (row.category === 'armor' || (!row.category && profile?.armorEntry === row.id)));
    if (!armors.some(row => row.id === armorEntry)) armorEntry = '';
    armor.replaceChildren(new Option(ru ? 'Без брони' : 'No armor',''),
      ...armors.map(row => new Option(row.name,row.id)));
    armor.value = armorEntry;
    const equipped = armors.find(row=>row.id===armorEntry);
    armorSummary.hidden=!equipped;
    armorSummary.textContent=equipped?tr('Надетая броня: ','Worn armor: ')+equipped.name+' · '+tr('Защита не отслеживается','Defense is not tracked'):'';
    const old=(confirmed??profile);
    legacyArmor.hidden=!(old?.ad||old?.maxAd);
    legacyValues.textContent=legacyArmor.hidden?'':tr('Значения старого листа (не влияют на броню): ','Values from the old sheet (do not affect armor): ')+(old?.ad??'—')+' / '+(old?.maxAd??'—');
    armorLabel.hidden = !armors.length;
    const wearables = stock.filter(row => row.category === 'wearable' || (!row.category && profile?.wornItems?.[row.id]));
    worn = Object.fromEntries(wearables.flatMap(row => {
      const amount = Math.min(row.quantity,worn[row.id] ?? 0);
      return amount > 0 ? [[row.id,amount]] : [];
    }));
    const active = wearableList.contains(document.activeElement) ? document.activeElement : null;
    const visible = new Set(wearables.map(row=>row.id));
    for (const [id,control] of wearableControls) {
      if (visible.has(id)) continue;
      control.label.remove();
      wearableControls.delete(id);
    }
    for (const [index,row] of wearables.entries()) {
      const available = row.quantity;
      const limit = row.category ? available : Math.min(available,profile?.wornItems?.[row.id] ?? 0);
      let control = wearableControls.get(row.id);
      if (!control) {
        const label = document.createElement('label');
        const caption = document.createTextNode('');
        const count = document.createElement('input');
        count.dataset.crowField='crow.wornItems.'+row.id;
        count.type = 'number';
        count.min = '0';
        count.step = '1';
        count.addEventListener('input', () => {
          if (!count.validity.valid) return;
          const amount = count.valueAsNumber;
          if (amount > 0) worn[row.id] = amount;
          else delete worn[row.id];
          refreshSummary();
        });
        label.append(caption,count);
        control = {label,caption,count};
        wearableControls.set(row.id,control);
      }
      const {label,caption,count} = control;
      caption.data = (ru ? 'Надето: ' : 'Worn: ') + row.name;
      count.max = String(limit);
      const value = String(worn[row.id] ?? 0);
      if (count.value !== value) count.value = value;
      count.disabled = disabled || limit === 0;
      const at = wearableList.children[index] ?? null;
      if (at !== label) wearableList.insertBefore(label,at);
    }
    if (active?.isConnected && !active.disabled && document.activeElement !== active) {
      active.focus({preventScroll:true});
    }
    equipment.hidden = !armors.length && !wearables.length;
    refreshSummary();
  }
  let petAdding=false,petSaving=false,petStatus='',petRequest;
  function refreshPets(){
    const model=carrying;
    const rows=model?.roster?.petSheets?.filter(pet=>pet.heroId===model.id)??[];
    const ownedStashes = new Set(model?.stores.filter(store=>store.owner===model.id).map(store=>store.id));
    const legacy = model?.assets.filter(pet=>pet.kind==='pet'&&!pet.typedPet&&
      (pet.holder===model.id||ownedStashes.has(pet.holder)))??[];
    const interactive=Boolean(model?.petAct&&!disabled&&!petSaving);
    const lang=ru?'ru':'en';
    const nodes=[];
    const status=document.createElement('p');status.className='crow-pet-status';status.setAttribute('role','status');
    status.textContent=petStatus;status.hidden=!petStatus;
    async function sendPet(action){
      if(!interactive)return false;
      const key=JSON.stringify(action);
      if(petRequest?.key!==key)petRequest={key,id:crypto.randomUUID()};
      petSaving=true;
      for(const field of petPane.querySelectorAll('button,input,select'))field.disabled=true;
      let saved=false;
      try{saved=Boolean(await model.petAct({...action,requestId:petRequest.id,revision:model.revision}));}catch{}
      petStatus=saved?'':tr('Не удалось сохранить. Проверьте доступ и состояние питомца.','Not saved. Check access and pet status.');
      if(saved){petRequest=undefined;petAdding=false;}
      petSaving=false;refreshPets();return saved;
    }
    function card(pet,isLegacy=false){
      const def=isLegacy?undefined:crowsPetCatalog[pet.type];
      const label=isLegacy?localCrowStock(pet,ru):pet.label||def.name[lang];
      const card=document.createElement('article');card.className='crow-pet-card';card.dataset.crowPet=pet.id;
      const title=document.createElement('h5');title.textContent=label;card.append(title);
      if(def){
        const compact=document.createElement('div');compact.className='crow-pet-stats';
        const edit=control(String(pet.stamina),()=>{
          const input=document.createElement('input');input.type='number';input.min='0';input.max=String(def.stamina);
          input.value=String(pet.stamina);input.setAttribute('aria-label',tr('Текущая выносливость','Current stamina'));
          input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();input.blur();}if(e.key==='Escape'){e.preventDefault();input.onblur=null;input.replaceWith(edit);edit.focus();}};
          input.onblur=()=>{const n=input.valueAsNumber;if(Number.isInteger(n)&&n>=0&&n<=def.stamina&&n!==pet.stamina)
              void sendPet({kind:'roster-set-pet-stamina',petId:pet.id,stamina:n});else input.replaceWith(edit);};
          edit.replaceWith(input);input.focus();input.select();
        });
        edit.className='crow-pet-edit';edit.disabled=!interactive;edit.setAttribute('aria-label',tr('Текущая выносливость · ','Current stamina · ')+pet.stamina);
        compact.append(tr('Выносливость ','Stamina '),edit,' / '+def.stamina,' · '+tr('Скорость ','Speed ')+def.speed);
        card.append(compact);
      }else{
        const unavailable=document.createElement('small');unavailable.textContent=tr('Характеристики не заданы','No statistics set');card.append(unavailable);
      }
      const holder=isLegacy?pet.holder:pet.stashId??pet.heroId;
      if(pet.locationUnavailable){
        const location=document.createElement('p');location.textContent=tr('Схрон недоступен','Stash unavailable');card.append(location);
      }else{
        const assign=document.createElement('label');assign.append(tr('Где находится ','Location '));
        const select=document.createElement('select');select.setAttribute('aria-label',tr('Место питомца · ','Pet location · ')+label);
        const party=new Map(model.heroes.map(hero=>[hero.id,hero.name]));
        const champs=document.createElement('optgroup');champs.label=tr('Персонажи','Characters');
        for(const [id,name] of party)champs.append(new Option(name,id));
        const stashes=document.createElement('optgroup');stashes.label=tr('Схроны','Stashes');
        for(const stash of model.stores)stashes.append(new Option(crowStoreLabel(stash,ru),stash.id));
        select.append(champs,stashes);select.value=holder;select.disabled=!interactive||Boolean(pet.moveLocked);
        select.onchange=()=>void sendPet({kind:'expedition',op:'move',asset:pet.id,holder:select.value});
        assign.append(select);card.append(assign);
        if(pet.moveLocked){
          const note=document.createElement('small');
          note.textContent=tr('Сначала снимите груз или освободите питомца в отряде.','Unload or free this animal in the party first.');
          card.append(note);
        }
      }
      return card;
    }
    nodes.push(...rows.map(pet=>card(pet)),...legacy.map(pet=>card(pet,true)));
    if(!nodes.length){const empty=document.createElement('p');empty.textContent=tr('Питомцев нет','No pets');nodes.push(empty);}
    if(petAdding){
      const form=document.createElement('form');form.className='crow-pet-add';
      const type=document.createElement('select');type.setAttribute('aria-label',tr('Вид питомца','Pet type'));
      for(const [id,def] of Object.entries(crowsPetCatalog))type.add(new Option(def.name[lang],id));
      const name=document.createElement('input');name.maxLength=80;name.placeholder=tr('Имя (необязательно)','Name (optional)');
      name.setAttribute('aria-label',tr('Имя питомца','Pet name'));
      const save=control(tr('Добавить','Add'),()=>void sendPet({kind:'roster-add-pet',heroId:model.id,petType:type.value,label:name.value}));
      const cancel=control(tr('Отмена','Cancel'),()=>{petAdding=false;refreshPets();});
      for(const field of [type,name,save,cancel])field.disabled=!interactive;
      form.onsubmit=e=>{e.preventDefault();save.click();};
      form.append(type,name,save,cancel);nodes.push(form);
    }else{
      const add=control(tr('＋ Питомец','＋ Pet'),()=>{petAdding=true;refreshPets();petPane.querySelector('form select')?.focus();});
      add.disabled=!interactive;nodes.push(add);
    }
    petPane.replaceChildren(...nodes,status);
  }

  function refreshCarrying() {
    const {id,rows,stores,assets,heroes,roster,links,act,revision,stashAct,master}=carrying;
    playPack.hidden=!id||section==='about'||section==='pets';
    if(section==='pets'){refreshPets();return;}
    if(!id)return;
    if(pendingStashSelection&&stores.some(store=>store.id===pendingStashSelection)){
      visibleStore=pendingStashSelection;pendingStashSelection=undefined;
    }
    const home=stores.find(s=>s.home&&s.owner===id);
    const own=rows.filter(row=>row.holder===id&&row.quantity>0);
    const {occupied,anchors}=crowPlacement(confirmed,own);
    if(section==='home'&&!visibleStore)visibleStore=home?.id??stores[0]?.id;
    if(visibleStore&&!stores.some(store=>store.id===visibleStore))visibleStore=undefined;
    const present=visibleStore?crowStoreContents(assets,visibleStore):[];
    const storedAssets=present.filter(asset=>asset.kind!=='pack');
    const local=rows.filter(row=>row.quantity>0&&!row.containedIn&&row.holder===(visibleStore||id));
    const selected=local.find(row=>row.id===selectedId);
    if(!selected){selectedId=destination=undefined;spend=linking=false;}
    const storeLabel=s=>crowStoreLabel(s,ru);
    const reset=store=>{visibleStore=store;selectedId=destination=undefined;adding=spend=linking=false;showMoveResult('');refreshCarrying();};
    placesNav.replaceChildren();
    if(home){
      const hb=control(storeLabel(home)+' · '+crowStoreContents(assets,home.id).length,()=>reset(home.id));
      hb.dataset.crowHome=home.id;
      hb.setAttribute('aria-pressed',String(home.id===visibleStore));placesNav.append(hb);
    }
    const others=stores.filter(s=>s.id!==home?.id);
    if(others.length){
      const other=document.createElement('select');other.setAttribute('aria-label',tr('Другие схроны','Other stashes'));
      other.append(new Option(tr('Другие схроны','Other stashes'),''),
        ...others.map(s=>new Option(storeLabel(s),s.id)));
      other.value=others.some(s=>s.id===visibleStore)?visibleStore:'';
      other.onchange=()=>reset(other.value||home?.id||others[0]?.id);placesNav.append(other);
    }
    if(section==='home'&&stashAct){
      const selectedStore=stores.find(store=>store.id===visibleStore);
      const coords=location=>location.q+', '+location.r;
      const add=control(tr('+ Схрон','+ Stash'),()=>{
        stashDraft=stashDraft?undefined:{id:crypto.randomUUID(),name:''};stashStatus='';refreshCarrying();
        placesNav.querySelector('[data-crow-stash-name]')?.focus({preventScroll:true});
      });
      add.disabled=disabled||stashBusy;placesNav.append(add);
      const save=async(change)=>{
        if(stashBusy||disabled||carrying?.id!==id)return;
        stashBusy=true;stashStatus='';refreshCarrying();
        let ok=false;
        try{ok=Boolean(await stashAct(change));}catch{}
        stashBusy=false;
        if(!host.isConnected||carrying?.id!==id)return;
        if(ok&&change.op==='store'){stashDraft=undefined;pendingStashSelection=change.storeId;}
        stashStatus=ok?'':tr('Схрон не сохранён. Проверьте доступ и гекс.','Stash not saved. Check access and the hex.');
        refreshCarrying();
      };
      const choose=async(use)=>{
        const hex=await pickStashHex(ru);
        if(hex&&host.isConnected&&carrying?.id===id)use(hex);
      };
      if(stashDraft){
        const editor=document.createElement('div');editor.className='crow-stash-editor';
        const label=document.createElement('label');label.textContent=tr('Название схрона','Stash name');
        const name=document.createElement('input');name.required=true;name.maxLength=80;
        name.dataset.crowStashName='';name.value=stashDraft.name;
        const commit=()=>{if(name.value.trim())void save({op:'store',storeId:stashDraft.id,hero:id,name:name.value.trim(),
          ...(stashDraft.location&&{location:stashDraft.location})});};
        name.oninput=()=>{stashDraft.name=name.value;};
        name.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();commit();}};
        label.append(name);
        const point=control(stashDraft.location?tr('Гекс: ','Hex: ')+coords(stashDraft.location):
          tr('Выбрать гекс на карте','Choose hex on map'),()=>{
          const draft=stashDraft;
          void choose(hex=>{if(draft===stashDraft){draft.location=hex;refreshCarrying();
            placesNav.querySelector('[data-crow-stash-confirm]')?.focus({preventScroll:true});}});
        });
        const confirm=control(tr('Создать схрон','Create stash'),commit);confirm.dataset.crowStashConfirm='';
        point.disabled=confirm.disabled=disabled||stashBusy;name.disabled=disabled||stashBusy;
        editor.append(label,point,confirm);placesNav.append(editor);
      }
      if(selectedStore&&!selectedStore.home&&selectedStore.id!=='shared'){
        if(selectedStore.location){
          const place=document.createElement('span');place.dataset.crowStashLocation='';
          place.textContent=tr('Гекс: ','Hex: ')+coords(selectedStore.location);placesNav.append(place);
        }
        if(master||selectedStore.owner&&heroes.some(hero=>hero.id===selectedStore.owner)){
          const locate=control(selectedStore.location?tr('Изменить гекс','Change hex'):tr('Привязать к гексу','Bind to hex'),
            ()=>void choose(location=>void save({op:'locate-store',storeId:selectedStore.id,location})));
          locate.disabled=disabled||stashBusy;placesNav.append(locate);
        }
      }
      if(stashStatus){const status=document.createElement('span');status.setAttribute('role','status');status.textContent=stashStatus;placesNav.append(status);}
    }
    packTitle.textContent=visibleStore?storeLabel(stores.find(s=>s.id===visibleStore))+' · '+present.length:tr('Рюкзак','Backpack');
    playPack.dataset.crowStore=visibleStore??'';
    const active=document.activeElement?.dataset.crowPackFocus;
    const activeWound=document.activeElement?.dataset.crowField;
    const children=[];
    function enable(button){button.disabled=disabled||moving;return button;}
    async function send(action,focus){
      const key=JSON.stringify(action);
      if(pendingPlace?.key!==key)pendingPlace={key,id:crypto.randomUUID()};
      moving=true;refreshCarrying();
      let saved=false;
      try{saved=Boolean(await act({...action,revision,requestId:pendingPlace.id}));}catch{}
      moving=false;
      if(saved){pendingPlace=undefined;selectedId=destination=undefined;spend=adding=linking=false;draftName='';draftQty='1';draftItemId=draftIcon=undefined;}
      const activated=action.kind==='crow-activate-item';
      showMoveResult(saved?(activated?tr('Результат в чате игры.','Result in game chat.'):tr('Готово','Done')):tr('Не удалось сохранить. Проверьте место и доступ.','Not saved. Check the place and access.'));
      refreshCarrying();
      if(focus)[...slots.querySelectorAll('button')].find(button=>button.dataset.crowPackFocus===focus)?.focus({preventScroll:true});
    }
    const makeMove=(row,holder,place,quantity=moveQty??row.quantity)=>{
      const action={kind:row.holder===holder?'inventory-place':'inventory-transfer',entryId:row.id,
        quantity,holder,...(place&&{place})};
      return send(action,place);
    };
    function description(row,place){
      const coins=row.gear?.coinPurse?rows.filter(x=>x.containedIn===row.id).reduce((n,x)=>n+x.quantity,0):0;
      const footprint=place?crowFootprint(place,row):[];
      return localCrowStock(row,ru)+(row.quantity>1?' ×'+row.quantity:'')+(coins?' · '+coins+' gc':'')+
        (footprint.length>1?' · '+footprint.map(cellLabel).join('–'):'');
    }
    function inline(container,row,place){
      const actions=document.createElement('div');actions.className='crow-position-actions';
      const move=enable(control(tr('Переложить','Move item'),()=>{
        destination=destination?undefined:'choose';moveQty=row.quantity;spend=linking=false;refreshCarrying();
        slots.querySelector('.crow-position-destination:not(:disabled)')?.focus({preventScroll:true});
      }));move.dataset.crowPackFocus='move';
      const cash=rows.find(item=>item.holder===row.holder&&item.containedIn===row.id&&item.quantity>0);
      const take=enable(control(cash?tr('Потратить монеты','Spend coins'):tr('Списать','Spend'),
        ()=>{spend=!spend;linking=false;destination=undefined;refreshCarrying();}));
      const title=document.createElement('strong');title.className='crow-selected-item';
      title.textContent=description(row,place);
      actions.append(title);
      const view=crowItemView(row,ru);
      const actionSummary=document.createElement('small');actionSummary.className='crow-item-action-summary';
      actionSummary.textContent=[view.type,view.short].filter(Boolean).join(' · ');
      actions.append(actionSummary);
      const spell=crowSpellbookRecipe(row.gear);
      const weapon=crowWeaponRecipe(row.gear);
      const ammoCapacity=crowAmmoCapacity(row.gear);
      if(ammoCapacity){
        const note=document.createElement('small');note.textContent=tr('Боеприпасы','Ammo')+' '+(row.gear.ammoRemaining??ammoCapacity)+' / '+ammoCapacity;
        actions.append(note);
      }
      if(row.holder===id&&(weapon||spell)){
        if(!place?.startsWith('hand:')){
          const hint=document.createElement('small');hint.textContent=tr('Для действия возьми предмет в руку.','To use this item, move it to a hand slot.');
          actions.append(hint);
        }else if(weapon){
          const mode=document.createElement('select');mode.setAttribute('aria-label',tr('Дальность атаки','Attack range'));
          if(weapon.melee)mode.add(new Option(tr('Вблизи','Melee')+' '+weapon.melee,'melee'));
          if(weapon.ranged)mode.add(new Option(tr('На расстоянии','Ranged')+' '+weapon.ranged,'ranged'));
          const stat=document.createElement('select');stat.setAttribute('aria-label',tr('Характеристика атаки','Attack stat'));
          for(const name of weapon.mods)stat.add(new Option(name==='agility'?tr('Ловкость','Agility'):tr('Сила','Strength'),name));
          if(mode.options.length>1)actions.append(enable(mode));
          if(stat.options.length>1)actions.append(enable(stat));
          const ammoOk=!weapon.ammo||own.some(item=>anchors.get(item.id)?.startsWith('belt:')&&crowAmmoId(item.gear)===weapon.ammo&&
            (item.gear.ammoRemaining??crowAmmoCapacity(item.gear))>0);
          if(!ammoOk){
            const hint=document.createElement('small');hint.textContent=tr('Нужны боеприпасы на поясе.','Put compatible ammo in a belt slot.');
            actions.append(hint);
          }else{
            actions.append(enable(control(weapon.reload?tr('Арбалет заряжен: атака в чат','Crossbow loaded: roll attack'):
              tr('Бросок атаки в чат','Roll attack to chat'),()=>send({kind:'crow-activate-item',id,entryId:row.id,
                stat:stat.value,mode:mode.value,...(weapon.reload&&{reloaded:true})},place))));
          }
        }else if(row.gear.usageDice===0){
          const hint=document.createElement('small');hint.textContent=tr('Книга исчерпана до завершения отдыха.','Book depleted until you finish a rest.');
          actions.append(hint);
        }else{
          actions.append(enable(control(spell.id===minorHealingBookId?tr('Исцелить себя · в чат','Heal self · to chat'):
            tr('Бросок заклинания в чат','Roll spell to chat'),
            ()=>send({kind:'crow-activate-item',id,entryId:row.id},place))));
        }
      }
      actions.append(move,take);
      if(links)actions.append(enable(control(tr('Связать с карточкой','Link item card'),()=>{
        linking=!linking;spend=false;destination=undefined;refreshCarrying();
      })));
      if(linking&&links){
        const form=document.createElement('div');form.dataset.inventoryAction='inventory-link';
        const select=document.createElement('select');select.setAttribute('aria-label',tr('Карточка','Item card'));
        select.append(new Option(tr('Без карточки','No item card'),''),...links.map(link=>new Option(link.title,link.id)));
        select.value=row.cardId??'';
        form.append(select,enable(control(tr('Сохранить','Save'),()=>void send({kind:'inventory-link',entryId:row.id,cardId:select.value||null}))));
        actions.append(form);
      }
      if(row.card?.text){
        const detail=document.createElement('details');
        const summary=document.createElement('summary');summary.textContent=tr('Описание вещи','Item description');
        const description=document.createElement('p');description.textContent=row.card.text;
        detail.append(summary,description);actions.append(detail);
      }
      if (destination) {
        if(row.quantity>1){
          const qty=document.createElement('input');qty.type='number';qty.min='1';qty.max=String(row.quantity);qty.value=String(moveQty??row.quantity);
          qty.setAttribute('aria-label',tr('Сколько переложить','Quantity to move'));
          qty.onchange=()=>{moveQty=qty.valueAsNumber;refreshCarrying();};actions.append(qty);
        }
        const payload=(moveQty??row.quantity)<row.quantity?{...row,id:'split',quantity:moveQty}:row;
        const targetHero=destination==='choose'||destination===id?heroes.find(h=>h.id===id):heroes.find(h=>h.id===destination);
        const here=targetHero?.id===id;
        const toRows=rows.filter(x=>x.holder===targetHero?.id);
        const targetProfile=here?confirmed:targetHero?.crow;
        const available=targetHero?crowAvailablePlaces(targetProfile,toRows,payload).filter(place=>
          !(here&&row.holder===id&&anchors.get(row.id)===place)):[];
        const exchanges=here&&row.holder===id&&payload.id===row.id
          ? Array.from(anchors,([itemId,where])=>({itemId,where})).filter(({itemId,where})=>
              crowSwapPlacement(confirmed,own,row.id,itemId,where))
          : [];
        if(!available.length&&!exchanges.length){
          const no=document.createElement('span');
          no.textContent=tr('Нет подходящей позиции','No suitable position');actions.append(no);
        }
        for(const {itemId,where} of exchanges){
          const target=own.find(item=>item.id===itemId);
          const btn=enable(control(tr('Поменять с: ','Swap with: ')+localCrowStock(target,ru)+' · '+cellLabel(where),()=>
            void send({kind:'inventory-place',entryId:row.id,swapEntryId:itemId,holder:id,place:where,quantity:row.quantity},where)));
          btn.className='crow-position-destination';actions.append(btn);
        }
        for(const place of available){
          const original=speedWith(confirmed,own);
          const next=here?speedWith(setCrowPlace(confirmed,payload.id,place),payload.id===row.id&&row.holder===id?own:[...own,payload]):null;
          const name=cellLabel(place)+(original!==null&&next!==null&&original!==next
            ? ' · '+tr('скорость ','speed ')+original+' → '+next:'');
          const btn=enable(control(name,()=>void makeMove(row,targetHero.id,place)));
          btn.className='crow-position-destination';btn.dataset.crowPackFocus=place;actions.append(btn);
        }
        for(const store of stores.filter(s=>s.id!==row.holder)) {
          const before=speedWith(confirmed,own);
          const after=row.holder===id&&payload.id===row.id?speedWith(clearCrowPlace(confirmed,row.id),own):before;
          const forecast=before!==null&&after!==null&&before!==after?' · '+tr('скорость ','speed ')+before+' → '+after:'';
          const btn=enable(control(storeLabel(store)+forecast,()=>void makeMove(row,store.id)));
          btn.className='crow-position-destination';actions.append(btn);
        }
        if(heroes.some(h=>h.id!==id&&h.crow)){
          const other=document.createElement('select');other.setAttribute('aria-label',tr('Другой герой','Other hero'));
          other.append(new Option(tr('Другой герой','Other hero'),''),
            ...heroes.filter(h=>h.id!==id&&h.crow).map(h=>new Option(h.name,h.id)));
          other.value=!here?destination:'';other.onchange=()=>{destination=other.value||'choose';refreshCarrying();};
          actions.append(other);
        }
      }
      if(spend){
        const expendable=cash??row;
        const quantity=document.createElement('input');quantity.type='number';quantity.min='1';quantity.max=String(expendable.quantity);quantity.value='1';
        quantity.setAttribute('aria-label',cash?tr('Количество монет','Coin amount'):tr('Количество','Quantity'));
        const ok=enable(control(tr('Подтвердить расход','Confirm spend'),()=>{
          if(quantity.checkValidity())void send({kind:'inventory-spend',entryId:expendable.id,quantity:quantity.valueAsNumber});
        }));
        const form=document.createElement('div');form.dataset.inventoryAction='inventory-spend';form.append(quantity,ok);actions.append(form);
      }
      container.push(actions);
    }
    function card(row,place){
      const id=row?.id;
      const anchor=place&&row?occupied.get(place)?.place:undefined;
      const isAnchor=!anchor||anchor===place;
      const continuation=Boolean(row&&!isAnchor);
      const targetPlace=anchor??place;
      const label=place?cellLabel(place):'';
      const target=place??true;
      const button=continuation?document.createElement('div'):control('',()=>{
        selectedId=row&&selectedId!==id?id:undefined;
        destination=undefined;spend=linking=false;
        adding=!row&&adding!==target?target:false;
        refreshCarrying();
        if(adding)slots.querySelector('[data-inventory-action="inventory-add"] input')?.focus({preventScroll:true});
      });
      button.className='crow-position-card';
      if(place){
        button.dataset.crowPlace=place;button.dataset.crowPackFocus=place;
        if(place.startsWith('pack:'))button.dataset.crowSlot=place.slice(5);
      }
      if(id)button.dataset.inventoryEntry=id;
      if(target===true&&!row)button.dataset.crowPackFocus='stash-add';
      button.dataset.crowAnchor=String(isAnchor);
      button.dataset.crowEmpty=String(!row);
      if(continuation){
        button.dataset.crowContinuation='';
        button.setAttribute('aria-label',tr('Занято: ','Occupied: ')+localCrowStock(row,ru)+' · '+cellLabel(anchor));
      }else{
        button.disabled=moving||disabled;
        button.setAttribute('aria-pressed',String(row?selectedId===id:adding===target));
      }
      if(!row){
        button.classList.add('crow-empty-cell');
        button.setAttribute('aria-label',place?tr('Добавить в позицию ','Add to position ')+label:tr('Добавить в схрон','Add to stash'));
      }
      const number=document.createElement('span');number.className='crow-position-number';number.textContent=label;
      const item=document.createElement('span');item.className='crow-position-item';
      item.textContent=continuation?'↳ '+cellLabel(anchor):row ? description(row,place) : (place?tr('＋ Свободно','＋ Empty'):tr('＋ Пустая ячейка','＋ Empty cell'));
      item.title=item.textContent;
      button.append(number);
      if(row&&!continuation){
        const view=crowItemView(row,ru),graphic=createCrowItemIcon(view);
        button.dataset.crowItemKind=view.kind;
        const info=document.createElement('span');info.className='crow-item-info';
        const meaning=document.createElement('small');meaning.className='crow-item-meaning';
        meaning.textContent=[view.type,view.short].filter(Boolean).join(' · ');
        meaning.title=meaning.textContent;info.append(item,document.createTextNode(' '),meaning);button.append(graphic,info);
      }else button.append(item);
      if(!visibleStore&&place){
        if(row&&isAnchor&&!button.disabled){
          button.draggable=true;
          button.ondragstart=event=>{
            if(!event.dataTransfer)return;
            draggingEntry=row.id;
            event.dataTransfer.effectAllowed='move';
            event.dataTransfer.setData('application/x-hexcrawl-crow-item',row.id);
          };
          button.ondragend=()=>{draggingEntry=undefined;for(const cell of slots.querySelectorAll('[data-crow-drop]'))delete cell.dataset.crowDrop;};
        }
        const droppable=()=>{
          if(disabled||moving||!draggingEntry)return;
          const source=own.find(entry=>entry.id===draggingEntry);
          if(!source||anchors.get(source.id)===targetPlace)return;
          if(row)return crowSwapPlacement(confirmed,own,source.id,row.id,targetPlace)?source:undefined;
          return crowAvailablePlaces(confirmed,own,source).includes(place)?source:undefined;
        };
        button.ondragover=event=>{
          if(!droppable())return;
          event.preventDefault();button.dataset.crowDrop=row?'swap':'move';
          if(event.dataTransfer)event.dataTransfer.dropEffect='move';
        };
        button.ondragleave=event=>{if(!button.contains(event.relatedTarget))delete button.dataset.crowDrop;};
        button.ondrop=event=>{
          delete button.dataset.crowDrop;
          const source=droppable();
          if(!source||event.dataTransfer?.getData('application/x-hexcrawl-crow-item')!==source.id)return;
          event.preventDefault();draggingEntry=undefined;
          if(row)void send({kind:'inventory-place',entryId:source.id,swapEntryId:row.id,
            holder:source.holder,place:targetPlace,quantity:source.quantity},targetPlace);
          else void makeMove(source,source.holder,place,source.quantity);
        };
      }
      if(place?.startsWith('pack:'))children.push(slotWithWound(button,place.slice(5)));
      else children.push(button);
      if(row&&isAnchor&&selected?.id===id)inline(children,row,place);
    }
    if(!visibleStore){
      for(const [zone,n] of Object.entries(crowGroups)){
        if(zone!=='pack'){
          const heading=document.createElement('h5');heading.className='crow-carry-zone';heading.textContent=zone==='belt'?tr('Пояс','Belt'):tr('Руки','Hands');children.push(heading);
        }
        for(let i=1;i<=n;i++){
          const of=zone+':'+i;
          card(occupied.get(of)?.row,of);
        }
      }
    }else{
      for(const row of local)card(row);
      card(null);
    }
    if(storedAssets.length){
      const section=document.createElement('section');section.className='crow-carry-zone';
      const heading=document.createElement('h5');heading.textContent=tr('Питомцы и транспорт','Pets and transport');
      const list=document.createElement('ul');
      for(const asset of storedAssets){
        const line=document.createElement('li');line.dataset.crowStoredAsset=asset.id;line.textContent=localCrowStock(asset,ru);list.append(line);
      }
      const manage=control(tr('Управлять питомцами и транспортом','Manage pets and transport'),()=>
        window.dispatchEvent(new CustomEvent('journey-open',{detail:visibleStore})));
      section.append(heading,list,manage);
      children.push(section);
    }
    const wearing=own.filter(row=>Number(confirmed?.wornItems?.[row.id])>0);
    if(wearing.length&&!visibleStore){
      const wornText=document.createElement('p');wornText.className='crow-carry-zone';
      wornText.textContent=tr('Надето: ','Worn: ')+wearing.map(row=>row.name+' ×'+confirmed.wornItems[row.id]).join(', ');
      children.push(wornText);
    }
    const pets=assets.filter(asset=>asset.typedPet&&asset.holder===id);
    const petCargo=(roster?.cargo??[]).filter(allocation=>pets.some(pet=>pet.id===allocation.petId));
    if(pets.length&&!visibleStore){
      const section=document.createElement('section');section.className='crow-carry-zone';section.dataset.crowPetCargo='';
      const heading=document.createElement('h5');heading.textContent=tr('Питомцы и груз','Pets and cargo');
      const list=document.createElement('ul');
      // A wholly loaded row has no residual inventory placement. Roster stock
      // already uses the actor's access filter; it supplies labels, not stock.
      const cargoLabels=new Map((roster?.cargoStock??[]).map(row=>[row.id,row]));
      const carriedLabels=new Map(rows.map(row=>[row.id,row]));
      for(const pet of pets){
        const line=document.createElement('li'), cargo=petCargo.filter(allocation=>allocation.petId===pet.id)
          .flatMap(allocation=>{
            const row=carriedLabels.get(allocation.entryId)??cargoLabels.get(allocation.entryId);
            return row?localCrowStock(row,ru)+' ×'+allocation.quantity:[];
          });
        line.textContent=localCrowStock(pet,ru)+(cargo.length?' · '+cargo.join(', '):'');
        list.append(line);
      }
      section.append(heading,list);children.push(section);
    }
    const missing=own.filter(row=>!row.containedIn&&!anchors.has(row.id)&&
      (confirmed?.wornItems?.[row.id]??0)+petCargo.filter(entry=>entry.entryId===row.id).reduce((sum,entry)=>sum+entry.quantity,0)<row.quantity);
    if(missing.length&&home&&!visibleStore) {
      const field=document.createElement('fieldset');field.className='crow-position-actions';field.dataset.crowRecovery='';
      const legend=document.createElement('legend');legend.textContent=tr('Старое снаряжение: выберите, что оставить дома','Old gear: choose what to leave at home');field.append(legend);
      const selected=new Set();
      for(const row of missing) {
        const check=document.createElement('input');check.type='checkbox';
        const label=document.createElement('label');label.append(check,row.name);
        check.onchange=()=>{if(check.checked)selected.add(row.id);else selected.delete(row.id);};
        field.append(label);
      }
      field.append(enable(control(tr('Подтвердить раскладку','Confirm placement'),()=>void send({kind:'crow-resolve-pack',holder:id,entryIds:[...selected]}))));
      children.push(field);
    }
    if(adding){
      const inputs=document.createElement('div');inputs.className='crow-position-actions';inputs.dataset.inventoryAction='inventory-add';
      const name=document.createElement('input');name.setAttribute('aria-label',tr('Название','Name'));name.maxLength=80;
      name.placeholder=tr('Найти в справочнике или ввести своё','Find in the catalogue or enter your own');
      name.value=draftName;
      const qty=document.createElement('input');qty.setAttribute('aria-label',tr('Количество','Quantity'));qty.type='number';qty.min='1';
      qty.value=draftQty;qty.oninput=()=>{draftQty=qty.value;};
      const hints=document.createElement('div');hints.className='crow-item-suggestions';
      const iconLabel=document.createElement('label');iconLabel.className='crow-custom-item-icon';
      const icon=document.createElement('select');icon.setAttribute('aria-label',tr('Значок своей вещи','Custom item icon'));
      icon.append(new Option(tr('Обычный значок','Default icon'),''),
        ...Object.entries(crowManualIcons).map(([id,titles])=>new Option(titles[ru?0:1],id)));
      icon.value=draftIcon??'';
      const iconPreview=document.createElement('span');
      iconLabel.append(iconPreview,icon);
      const add=enable(control(tr('Добавить вещь','Add item'),()=>{
        const item=crowPT3BaseItemById(draftItemId);
        if(!name.value.trim()||!qty.checkValidity()||!(qty.valueAsNumber>=1))return;
        void send({kind:'inventory-add',holder:visibleStore||id,name:name.value,quantity:qty.valueAsNumber,
          ...(item?{itemId:item.id}:draftIcon?{iconId:draftIcon}:{}),...(typeof adding==='string'&&{place:adding})},typeof adding==='string'?adding:'stash-add');
      }));
      function renderSuggestions(){
        const item=crowPT3BaseItemById(draftItemId);
        const previewGear=item?{itemId:item.id}:draftIcon?{iconId:draftIcon}:undefined;
        const preview=crowItemView({gear:previewGear},ru);
        iconPreview.replaceChildren(createCrowItemIcon(preview));
        icon.disabled=Boolean(item)||disabled||moving;iconLabel.hidden=!!item;
        const max=item?(typeof adding==='string'&&adding.startsWith('hand:')?1:item.stack):draftIcon?500:undefined;
        if(max)qty.max=String(max);else qty.removeAttribute('max');
        hints.replaceChildren();
        if(item){
          const status=document.createElement('small');status.textContent=tr('Из справочника: ','From catalogue: ')+item[ru?'ru':'en']+' · '+preview.type;
          hints.append(createCrowItemIcon(preview),status);return;
        }
        const query=name.value.trim().toLocaleLowerCase(ru?'ru':'en');
        if(!query)return;
        const matches=crowPT3BaseItems.filter(item=>item.stack&&item.slots&&
          [item.ru,item.en].some(label=>label.toLocaleLowerCase(ru?'ru':'en').includes(query))).slice(0,8);
        for(const candidate of matches){
          const view=crowItemView({gear:{itemId:candidate.id}},ru);
          const btn=enable(control(candidate[ru?'ru':'en'],()=>{
            draftItemId=candidate.id;draftIcon=undefined;icon.value='';name.value=draftName=candidate[ru?'ru':'en'];
            const limit=typeof adding==='string'&&adding.startsWith('hand:')?1:candidate.stack;
            if(qty.valueAsNumber>limit)qty.value=draftQty=String(limit);
            renderSuggestions();qty.focus();
          }));
          btn.dataset.crowCatalogueChoice=candidate.id;
          btn.prepend(createCrowItemIcon(view));hints.append(btn);
        }
      }
      name.oninput=()=>{draftName=name.value;draftItemId=undefined;renderSuggestions();};
      icon.onchange=()=>{draftIcon=icon.value||undefined;renderSuggestions();};
      inputs.append(name,qty,iconLabel,add,hints);renderSuggestions();
      const target=children.findIndex(node=>typeof adding==='string'
        ? node.dataset.crowPlace===adding||node.querySelector('[data-crow-place="'+adding+'"]')
        : node.dataset.crowPackFocus==='stash-add');
      children.splice(target<0?children.length:target+1,0,inputs);
    }
    slots.replaceChildren(...children);
    if(activeWound) [...slots.querySelectorAll('select')].find(input=>input.dataset.crowField===activeWound)?.focus({preventScroll:true});
    if(active)[...slots.querySelectorAll('button')].find(btn=>btn.dataset.crowPackFocus===active&&!btn.disabled)?.focus({preventScroll:true});
  }

  function renderStock() {renderEquipment();}
  function refreshSummary() {
    const background = inputs.get('background').value;
    const current = {...confirmed,speed:inputs.get('speed').valueAsNumber};
    for (let slot=1;slot<=10;slot++) {
      current['wound' + slot] = Number(inputs.get('wound' + slot).value);
    }
    const {speed, injuredSlots} = crowWalking(current,()=>true,id=>stock.find(row=>row.id===id)?.gear?.width??1);
    summary.textContent = [ru ? 'Лист Crows' : 'Crows sheet', background].filter(Boolean).join(' · ');
    const movement = speed === null ? (ru ? 'Скорость не задана' : 'Speed unset')
      : (ru ? 'Скорость ' : 'Speed ') + speed;
    reason.hidden = (playing&&section!=='sheet') || speed === null || !injuredSlots.length;
    speedFieldLink.hidden = (playing&&section!=='sheet') || speed !== null;
    speedReason.hidden = true;
    const slotList=injuredSlots.map(positionName).join(', ');
    reason.textContent=injuredSlots.length===1?tr('· рана: ','· wound: ')+slotList:tr('· раны: ','· wounds: ')+slotList;
    reason.setAttribute('aria-label',tr('Перейти к ране в слоте ','Go to wound in slot ')+slotList);
    speedReason.textContent = injuredSlots.length ? (ru ? 'Раны в занятых слотах: ' : 'Wounds in occupied slots: ')
      + injuredSlots.map(slot=>(ru?'слот ':'#')+positionName(String(slot))).join(', ') : '';
    const active = conditions.filter(([key]) => inputs.get(key).checked).map(([en,label]) => ru ? label : en);
    summaryConditions.textContent = active.join(' · ');
    summaryConditions.hidden = playing || active.length === 0;
    refreshPack();
    reason.removeAttribute('aria-expanded');
    reason.onclick = () => {
      const card = slots.querySelector('[data-crow-slot="'+injuredSlots[0]+'"]');
      if (card && !card.disabled) {card.focus(); return;}
      box.open = true;
      const field = inputs.get('wound' + injuredSlots[0]);
      if (field.disabled) field.parentElement.scrollIntoView({block:'nearest'});
      else field.focus();
    };
    movementStatus.textContent=movement;
    const base=localCrowProfile(confirmed,'speed',ru);
    baseSpeed.textContent=' / '+(base??'—');
    baseSpeed.title=tr('Базовая скорость','Base speed');
    const count = crowWornCount({wornItems:worn});
    const blocked = crowRestBlocked({wornItems:worn});
    restStatus.textContent = count
      ? (ru ? 'Магические предметы: ' : 'Magic items: ') + count + '/' + crowWearableLimit +
        (blocked ? (ru ? ' · Отдых недоступен' : ' · Cannot rest') : '')
      : '';
    restStatus.hidden = count === 0 || (playing&&section!=='sheet');
    for(const [key,{display}] of playMaximums){
      const value=localCrowProfile(confirmed,key,ru);
      display.textContent=value??'—';
    }
    refreshCompact();
    renderExpertise();
    const picked=ruleSelections.get('trait');
    const traitId=picked?.ids?.[0]??(confirmed??profile)?.rules?.trait?.[0];
    const traitPage=crowPT3TraitSource(traitId,ru);
    const officialTrait=traitPage&&{...traitPage,id:traitId,regions:crowTraitBounds[traitId]};
    traitSource.show(officialTrait);
    const benefitId=ruleSelections.get('benefit')?.ids?.[0]??(confirmed??profile)?.rules?.benefit?.[0];
    const benefitName=crowRuleLabel('benefit',benefitId,ru);
    benefitSource.show(benefitName?{book:'characters',page:49,id:benefitId,name:benefitName,regions:crowBenefitBounds[benefitId]}:undefined);
    if(activeExpertise&&!expertiseState().ids.includes(activeExpertise))showExpertise();
    const wearsArmor=Boolean(confirmed?.armorEntry&&stock.some(row=>row.id===confirmed.armorEntry&&row.category==='armor'));
    const effect=crowPT3TraitEffect(traitId,ru,{wearsArmor});
    const signature=JSON.stringify([traitId,benefitId,section,playing,effect]);
    if(traitEffects.dataset.signature!==signature){
      traitEffects.dataset.signature=signature;traitEffects.replaceChildren();
      if(officialTrait&&effect!==null){
        const details=control(officialTrait.name,()=>{showSection('about');refreshSummary();traitSource.node.open=true;traitSource.node.querySelector('summary')?.focus();});
        details.className='crow-effect-reference';
        const line=document.createElement('small');
        line.textContent=effect?(effect.active?tr('Действует: ','Active: '):tr('По ситуации: ','Situational: '))+effect.text
          :tr('Когда применяется: см. правило','When it applies: see the rule');
        traitEffects.append(details,line);
      }
      if(benefitName){
        const reference=control(benefitName,()=>{showSection('about');refreshSummary();benefitSource.node.open=true;benefitSource.node.querySelector('summary')?.focus();});
        reference.className='crow-effect-reference';
        const hint=document.createElement('small');
        hint.textContent=benefitId==='crafty'?tr('В деревне: +2 к броскам изготовления.','In the village: +2 to crafting rolls.')
          :benefitId==='concerned'?tr('Новый факел при выходе из деревни, раз за цикл.','One torch on leaving the village, once per cycle.')
          :tr('Выгода связи: см. условия','Connection benefit: see conditions');
        traitEffects.append(reference,hint);
      }
    }
    traitEffects.hidden=!playing||section!=='sheet'||!traitEffects.childElementCount;
  }
  const readStock = rows => rows.filter(row => row.quantity > 0).map(({id,name,quantity,card,gear,containedIn}) =>
    ({id,name,quantity,gear,containedIn,category:card?.crowsEquipment}));
  function refreshWrittenVillage() {
    const linked = Boolean(villageSelection || visibleVillageName);
    // Keep a pending draft visible for copying if permissions change mid-edit.
    writtenVillageLabel.hidden = (linked || writtenVillage.readOnly) && !writtenVillage.value;
    writtenVillageCaption.textContent = linked
      ? (ru ? 'Запись из листа' : 'Written note')
      : (ru ? 'Деревня' : 'Village');
  }
  function setVillageName(name, readOnly = false) {
    writtenVillage.readOnly = readOnly;
    visibleVillageName = name;
    villageStatus.textContent = name ? (ru ? 'Деревня: ' : 'Village: ') + name : '';
    villageStatus.hidden = !name || (playing&&section!=='about') || !villageControls.hidden;
    refreshWrittenVillage();
  }
  const refreshField=event=>{if(event.target?.dataset?.crowField)refreshSummary();};
  host.addEventListener('input',refreshField);
  host.addEventListener('change',event=>{
    if(event.target?.dataset?.crowField?.startsWith('crow.wound'))refreshField(event);
  });
  return {
    load(crow, rows, villageName, preserveView = false, description = '') {
      legacyDescription=description;
      stock = readStock(rows);
      profile = crow;
      ruleSelections.clear();
      confirmed = crow;
      villageSelection = crow?.villageId ?? '';
      worn = {...crow?.wornItems};
      armorEntry = crow?.armorEntry ?? '';
      if (!preserveView) {
        box.open = playing&&section==='about';
        speedReason.hidden = true;
      }
      for (const [key,input] of inputs) {
        const value = key==='notes'&&playing?crowUnifiedNotes(legacyDescription,crow?.notes):localCrowProfile(crow,key,ru);
        if (input.type === 'checkbox') input.checked = value === 1;
        else input.value = value ?? (input.tagName === 'SELECT' ? '0' : '');
      }
      setVillageName(villageName);
      renderStock();
    },
    setVillageName,
    identitySlot,
    folio(existing) {
      if(foliated===existing)return;
      foliated=existing;playing=existing;identityCaption.hidden=!existing;sections.hidden=false;source.hidden=true;placesNav.hidden=existing;
      sections.querySelector('[data-section=home]').hidden=!existing;
      sections.querySelector('[data-section=pets]').hidden=!existing;
      if(existing){
        section='sheet';
        for(const {display,cell,label} of playMaximums.values()){attributes.append(label);cell.append(display);}
        for(const key of ['strength','agility','mind']){
          const label=inputs.get(key).closest('label');
          const line=document.createElement('span'),caption=document.createElement('span'),output=document.createElement('strong');
          caption.textContent=label.textContent.trim();output.dataset.crowPlayStat=key;line.append(caption,' ',output);playStats.append(line);
          statOutputs.set(key,output);statbar.append(label);
        }
        resources.append(inputs.get('xp').closest('label'));
        installCompactFields();
        host.insertBefore(states,playPack);
        inventoryEquipment.append(equipment);
        summary.hidden=true;summary.style.display='none';
        box.open=true;
      }else{
        section='about';
        for(const {display,cell,label} of playMaximums.values()){display.remove();cell.append(label);}
      }
      showSection(section);refreshPack();
    },
    setSection(next) {
      const button=[...sections.querySelectorAll('button')].find(value=>value.dataset.section===next);
      button?.click();
    },
    setInventory(model) {
      if(carrying?.id!==model?.id){petAdding=false;petStatus='';petRequest=undefined;stashDraft=pendingStashSelection=undefined;stashStatus='';draggingEntry=undefined;visibleStore=selectedId=destination=undefined;adding=spend=linking=false;pendingPlace=undefined;draftName='';draftQty='1';draftItemId=draftIcon=undefined;}
      const fingerprint=model&&JSON.stringify([model.id,model.revision,model.rows,model.stores,model.assets,model.roster?.cargo,model.roster?.cargoStock,model.roster?.petSheets,model.links,model.heroes.map(h=>[h.id,h.name,h.crow])]);
      carrying=model;
      if(fingerprint!==carryFingerprint){carryFingerprint=fingerprint;refreshPack();}
    },
    openStore(storeId) {
      if(!carrying?.stores.some(store=>store.id===storeId))return false;
      visibleStore=storeId;selectedId=destination=undefined;adding=spend=linking=false;showMoveResult('');
      if(playing)showSection('home');
      refreshCarrying();
      packTitle.tabIndex=-1;packTitle.focus({preventScroll:true});
      return true;
    },
    setConfirmed(next,description=legacyDescription) {
      if (confirmed === next&&legacyDescription===description) return;
      const previousDescription=legacyDescription;legacyDescription=description;
      const previous = confirmed;
      confirmed = next;
      // A protected or focused draft in one field must not freeze clean fields
      // while another controller saves. Preserve any changed input and keep focus.
      if (playing && previous) for (const [key,input] of inputs) {
        if (input.type === 'checkbox') {
          if (input.checked === (previous[key] === 1)) input.checked = next?.[key] === 1;
        } else {
          const empty = input.tagName === 'SELECT' ? '0' : '';
          const before=key==='notes'?crowUnifiedNotes(previousDescription,previous?.notes):localCrowProfile(previous,key,ru);
          const after=key==='notes'?crowUnifiedNotes(legacyDescription,next?.notes):localCrowProfile(next,key,ru);
          if (input.value === String(before ?? empty)) input.value = String(after ?? empty);
        }
      }
      if (playing && previous) {
        if (armorEntry === (previous.armorEntry ?? '')) {
          armorEntry = next?.armorEntry ?? '';
          armor.value = armorEntry;
        }
        const keys = new Set([...Object.keys(previous.wornItems ?? {}), ...Object.keys(next?.wornItems ?? {})]);
        for (const id of keys) {
          const control = wearableControls.get(id)?.count;
          if ((worn[id] ?? 0) !== (previous.wornItems?.[id] ?? 0)) continue;
          const amount = next?.wornItems?.[id] ?? 0;
          if (amount > 0) worn[id] = amount;
          else delete worn[id];
          if (control) control.value = String(amount);
        }
      }
      refreshSummary();
    },
    setVillages(choices, open, currentSelection) {
      if(currentSelection!==undefined)villageSelection=currentSelection;
      const selected = villageSelection;
      const missing = selected && !choices.some(item => item.id === selected);
      village.replaceChildren(new Option(ru ? 'Без связи с картой' : 'No map link', ''),
        ...choices.map(({id,name,q,r}) => new Option(`${name} · ${q}, ${r}`, id)));
      if (missing) village.append(new Option(ru ? 'Деревня недоступна на карте' : 'Village unavailable on map', selected));
      village.value = selected;
      villageControls.hidden = !choices.length && !selected;
      villageStatus.hidden=!visibleVillageName||(playing&&section!=='about')||!villageControls.hidden;
      const currentChoice = () => choices.find(choice => choice.id === village.value);
      const refreshLink = () => {openVillage.hidden = !open || !currentChoice();};
      village.onchange = () => {
        villageSelection = village.value;
        refreshLink();
        refreshWrittenVillage();
      };
      refreshLink();
      openVillage.onclick = () => {
        const choice = currentChoice();
        if (choice) open?.(choice);
      };
    },
    setStock(rows) {
      const next = readStock(rows);
      if (JSON.stringify(stock) === JSON.stringify(next)) return;
      stock = next;
      renderStock();
      if(playing)refreshSummary();
    },
    setProgression(act){progressAct=act;renderProgression();},
    setDisabled(next,inlineAllowed=false) {
      const carryingChanged=disabled!==next;
      disabled = next;
      renderProgression();
      speedFieldLink.disabled = disabled;
      armor.disabled = disabled;
      village.disabled = disabled;
      openVillage.disabled = disabled;
      for (const input of inputs.values()) input.disabled = disabled&&!inlineAllowed;
      refreshCompact();
      for(const picker of rulePickers)picker.disabled=disabled&&!inlineAllowed;
      renderExpertise();
      for (const input of wearableList.querySelectorAll('input')) input.disabled = disabled || Number(input.max) === 0;
      if(carryingChanged && carrying)refreshCarrying();
    },
    inlineChange(card,path,value) {
      let proposal=card.crow;
      if(path.startsWith('crow.wornItems.')){
        const id=path.slice('crow.wornItems.'.length);
        const row=stock.find(item=>item.id===id&&item.category==='wearable');
        if(row&&proposal){
          const before=proposal.wornItems?.[id]??0;
          if(value===row.quantity)proposal=clearCrowPlace(proposal,id);
          else if(before===row.quantity){
            const place=crowAvailablePlaces(proposal,stock,row)[0];
            if(place)proposal=setCrowPlace(proposal,id,place);
          }
        }
      }
      return crowInlineChange(card,proposal,path,value);
    },
    read() {
      let updated = {...profile, version:1, edition:'PT3'};
      const rules={...profile?.rules};
      for (const [key,input] of inputs) {
        if(key==='notes'&&playing&&input.value===(crowUnifiedNotes(legacyDescription,profile?.notes)??''))continue;
        const picked=ruleSelections.get(key);
        if(picked&&input.value===(picked.visible??'')){
          if(picked.value!==null)updated[key]=picked.value;else delete updated[key];
          if(picked.ids.length)rules[key]=picked.ids;else delete rules[key];
          continue;
        }
        if(input.value!==localCrowProfile(profile,key,ru))delete rules[key];
        if (input.type === 'checkbox' || input.tagName === 'SELECT') {
          const value = input.type === 'checkbox' ? Number(input.checked) : Number(input.value);
          if (value || profile?.[key] !== undefined) updated[key] = value;
        } else if (input.value === '') delete updated[key];
        else updated[key] = input.type === 'number' ? input.valueAsNumber :
          input.value === localCrowProfile(profile,key,ru) ? profile[key] : input.value;
      }
      for(const row of stock.filter(r=>r.category==='wearable')){
        const before=profile?.wornItems?.[row.id]??0, after=worn[row.id]??0;
        if(before===after)continue;
        if(after===row.quantity) updated=clearCrowPlace(updated,row.id);
        else if(before===row.quantity){
          const place=crowAvailablePlaces(updated,stock,row)[0];
          if(place)updated=setCrowPlace(updated,row.id,place);
        }
      }
      if(Object.keys(rules).length)updated.rules=rules;else delete updated.rules;
      if (Object.keys(worn).length) updated.wornItems = {...worn};
      else delete updated.wornItems;
      if (armorEntry) updated.armorEntry = armorEntry;
      else delete updated.armorEntry;
      if (!villageControls.hidden) {
        if (village.value) updated.villageId = village.value;
        else delete updated.villageId;
      }
      return Object.keys(updated).length > 2 || profile ? updated : undefined;
    }
  };
}
