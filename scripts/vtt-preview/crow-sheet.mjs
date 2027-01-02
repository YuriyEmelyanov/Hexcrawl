import {miasmaDetail,miasmaLabel,miasmaSheetStatus} from './crow-miasma.mjs';
import {hirelingProfile,hirelingWage,hirelingTraits,hirelingGuard} from './crow-hirelings.mjs';
import {crowTraitSpend} from './crow-traits.mjs';
import {createCrowTraitUI} from './crow-trait-ui.mjs';
import {createCrowPlayReferenceUI} from './crow-play-reference-ui.mjs';
import {crowVitalIcon,crowVitalArrow,crowWoundCount,crowWoundCapacity,crowConditions as conditions,crowConditionIcon} from './crow-vitals.mjs';
import {paintItemPosition} from './item-position.mjs';
import {createCrowTradePicker} from './crow-trade-ui.mjs';
import {crowItemActivationText} from './crow-item-activation-text.mjs';
import {crowEquipment} from './crow-equipment.mjs';
import {crowSpellbookRecipe,minorHealingBookId} from './crow-item-activation.mjs';
import {crowAmmoCapacity,crowAmmoId,crowWeaponRecipe} from './crow-weapon-recipes.mjs';
import {crowsPetCatalog,crowsPetProfileId,crowsVehicleCatalog} from './crow-pet-catalog.mjs';
import {crowEarnedLevel,planCrowCard} from './crow-advancement.mjs';
import {backgrounds,crowExpertise,crowExpertiseGroups,crowExpertiseParts} from './crow-pt3.mjs';
import {createCrowPT3SourceView} from './crow-pt3-reference-view.mjs';
import {crowPT3ConnectionReminder,crowPT3ExpertiseRule,crowPT3TraitRule} from './crow-pt3-trait-effects.mjs';
import {crowItemNames,crowPT3InventoryItems,crowPT3BaseItemById} from './crow-pt3-base-items.mjs';
import {crowPT3LookupRows,crowPT3TableIds,crowPT3ItemSource} from './crow-reference-catalog.mjs';
import {crowRelationships,crowRuleLabel,generatedProfileBit,localCrowProfile} from './crow-profile-locale.mjs';
import {crowStoreContents,crowStoreLabel,localCrowStock,displayedRationAmount,formatRationAmount} from './crow-packing.mjs';
import {clearCrowPlace,crowAvailablePlaces,crowFootprint,crowGroups,crowPlacement,crowSwapPlacement,setCrowPlace,crowRationBase} from './crow-packing.mjs';
import {crowItemView,createCrowItemIcon} from './crow-item-catalogue.mjs';
import {createCompendiumItemDetail} from './compendium-item.mjs';
import {crowInlineChange,crowUnifiedNotes} from './crow-sheet-edit.mjs';
import {crowNotesLength} from './crow-notes.mjs';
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
  const miasmaWrap=document.createElement('div');miasmaWrap.dataset.crowMiasma='';
  const miasmaLine=document.createElement('div');miasmaLine.dataset.crowMiasmaSummary='';
  const miasmaStatus=document.createElement('div');
  miasmaWrap.append(miasmaLine,miasmaStatus);
  miasmaStatus.hidden=true;
  const miasmaBody=document.createElement('div');miasmaStatus.append(miasmaBody);
  const moveStatus = document.createElement('p');
  moveStatus.className = 'crow-move-status';
  moveStatus.setAttribute('role','status');
  moveStatus.hidden = true;
  const placesNav=document.createElement('div');placesNav.className='controls crow-places';
  playPack.append(packTitle,placesNav,slots,moveStatus);
  let draggingEntry,draggingCargo;
  let stashDraft, pendingStashSelection, stashBusy=false, stashStatus='';
  let carrying, destination, selectedId, tradeEntry, visibleStore, addingHolder, magicPicker, adding=false, spend=false, linking=false, pendingPlace;
  let spendQuantity='1';
  let carryFingerprint,playing=false,section='about',foliated;
  const sections=document.createElement('nav');sections.className='crow-local-tabs';
  const statbar=document.createElement('div');statbar.className='crow-statbar';
  const story=document.createElement('div');story.className='crow-story';
  const identitySlot=document.createElement('div');identitySlot.className='crow-about-identity';
  const identityCaption=document.createElement('span');identityCaption.className='crow-compact-caption';
  identityCaption.textContent=ru?'Имя':'Name';identityCaption.hidden=true;identitySlot.append(identityCaption);
  let legacyDescription='';
  const inventoryEquipment=document.createElement('div');
  const armorSummary=document.createElement('div');armorSummary.dataset.crowArmorSummary='';
  const armorCaption=document.createElement('span');armorCaption.className='crow-game-caption';
  const armorAmount=document.createElement('span');armorAmount.className='crow-game-amount';
  const armorCurrent=document.createElement('strong');armorCurrent.className='crow-game-number';
  const armorDivider=document.createTextNode(' / ');
  const armorMaximum=document.createElement('span');armorMaximum.className='crow-play-maximum';
  armorMaximum.setAttribute('aria-label',ru?'Макс. защита':'Max defense');
  armorAmount.append(armorCurrent,armorDivider,armorMaximum);
  armorSummary.append(crowVitalIcon('armor',ru),armorCaption,armorAmount);
  const woundSummary=document.createElement('div');woundSummary.className='crow-wound-summary';woundSummary.dataset.crowWounds='';
  const woundAmount=document.createElement('strong');woundAmount.className='crow-game-number';
  const woundMax=document.createElement('span');woundMax.className='crow-play-maximum';woundMax.textContent=String(crowWoundCapacity);
  woundSummary.append(crowVitalIcon('wounds',ru),woundAmount,' / ',woundMax);
  const aboutArmor=document.createElement('div'),aboutWounds=document.createElement('div');
  const aboutArmorValue=document.createElement('strong'),aboutWoundsValue=document.createElement('strong');
  aboutArmor.className=aboutWounds.className='crow-about-vital';
  aboutArmor.append(crowVitalIcon('armor',ru),ru?'Защита':'Armor defense',aboutArmorValue);
  aboutWounds.append(crowVitalIcon('wounds',ru),ru?'Раны':'Wounds',aboutWoundsValue);
  let actionRecord,openChat;
  const actionResult=document.createElement('div');actionResult.className='crow-hand-result';
  const actionText=document.createElement('span');actionText.setAttribute('role','status');
  const castChoices=document.createElement('div');castChoices.className='crow-cast-choices';castChoices.hidden=true;
  const chatShortcut=document.createElement('button');chatShortcut.type='button';chatShortcut.textContent=ru?'Чат':'Chat';chatShortcut.onclick=()=>openChat?.();
  actionResult.append(actionText,castChoices,chatShortcut);actionResult.hidden=true;
  const legacyArmor=document.createElement('details');legacyArmor.dataset.crowLegacyArmor='';
  const legacyTitle=document.createElement('summary');legacyTitle.textContent=ru?'Старые сведения о защите':'Legacy defense values';
  const legacyValues=document.createElement('p');legacyArmor.append(legacyTitle,legacyValues);

  let draftName='',draftQty='1',draftItemId,moveQty;
  const ruleSelections=new Map(), rulePickers=[];
  let expertiseUI;
  const tableFor={background:crowPT3TableIds.backgrounds,trait:crowPT3TableIds.starterTraits,skills:crowPT3TableIds.expertises,benefit:crowPT3TableIds.benefits};
  const pickerNames={background:['Выбрать предысторию','Choose background'],trait:['Выбрать стартовую черту','Choose starter trait'],
    skills:['Добавить специализацию','Add expertise'],benefit:['Выбрать бонус связи','Choose relationship benefit']};
  const tr=(r,e)=>ru?r:e;
  const ruleText=key=>{
    const line=document.createElement('p');line.className='crow-profile-rule';line.dataset.crowProfileRule=key;
    line.hidden=true;return line;
  };
  const traitRule=ruleText('trait'),expertiseRule=ruleText('expertise'),benefitRule=ruleText('benefit');
  const showRule=(line,text)=>{line.textContent=text??'';line.hidden=!text;};
  const itemSource=createCrowPT3SourceView(ru,'inventory-item');
  const playExpertises=document.createElement('div');playExpertises.className='crow-play-expertise';playExpertises.hidden=true;
  const expertiseChoices=document.createElement('p');
  playExpertises.append(expertiseChoices);
  const traitEffects=document.createElement('div');traitEffects.className='crow-trait-effects';traitEffects.hidden=true;
  let referenceAct;
  const playReferences=createCrowPlayReferenceUI(traitEffects,ru,{canSend:()=>Boolean(referenceAct&&!disabled),send:id=>referenceAct?.(id)});
  let activeExpertise;
  const showExpertise=id=>{
    activeExpertise=id;
    showRule(expertiseRule,crowPT3ExpertiseRule(id,ru));
    for(const chip of expertiseUI?.list?.querySelectorAll('li[data-crow-expertise] .crow-expertise-reference')??[]){
      chip.setAttribute('aria-pressed',String(chip.closest('li').dataset.crowExpertise===id));
    }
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
    const {list,legacy,picker,add}=expertiseUI;
    const {value,ids}=expertiseState();
    const signature=JSON.stringify([value,ids,picker.disabled]);
    if(playing){
      const chosen=ids.map(id=>crowRuleLabel('skills',id,ru)).filter(Boolean);
      expertiseChoices.textContent=chosen.length?chosen.join(' · '):tr('Нет специализаций','No expertises');
      playExpertises.hidden=section!=='sheet';
      playExpertises.title=tr('Подходящая специализация: 1 Усилие повышает результат проверки на ступень, если это не Рок.','Applicable expertise: spend 1 Effort to raise a non-doom test one tier.');
    }
    if(activeExpertise&&!ids.includes(activeExpertise))showExpertise();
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
      const reference=control(name,()=>showExpertise(id));
      reference.className='crow-expertise-reference';reference.setAttribute('aria-pressed',String(activeExpertise===id));
      item.append(reference,remove);return item;
    });
    picker.options[0].textContent=buttons.length?'+':tr('Добавить специализацию','Add expertise');
    add.dataset.hasChips=String(Boolean(buttons.length));
    list.replaceChildren(...buttons,add);
    const free=crowExpertiseParts(value).filter(part=>legacyExpertise(part,ids)).map(part=>part.raw).join(',');
    legacy.hidden=!free;legacy.lastElementChild.textContent=free;
    for(const option of picker.options)if(option.value)option.disabled=ids.includes(option.value);
    if(focused)picker.focus({preventScroll:true});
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
  const progressHeader=document.createElement('div');progressHeader.className='crow-progression-header';
  const progressLevel=document.createElement('span');
  const progressXP=document.createElement('div');
  const progressRemaining=document.createElement('span');progressRemaining.className='crow-progress-remaining';
  const progressControls=document.createElement('div');progressControls.className='crow-progression-controls';
  const progressSpent=document.createElement('span');progressSpent.dataset.crowSpentXp='';progressSpent.className='crow-xp-metric';
  const progressAvailable=control('',()=>traitUI.open());progressAvailable.dataset.crowAvailableXp='';progressAvailable.className='crow-xp-metric';
  progressHeader.append(progressLevel,progressXP,progressSpent,progressAvailable);
  progressRemaining.dataset.crowNextLevel='';
  progression.append(progressHeader,progressControls);
  let progressAct,progressOpen=false,progressBusy=false,progressError='',progressFingerprint='';
  const hirelingFact=document.createElement('div');hirelingFact.dataset.crowHireling='';hirelingFact.hidden=true;
  const hirelingAbout=document.createElement('section');hirelingAbout.dataset.crowHirelingAbout='';hirelingAbout.hidden=true;
  let linkedNpc;
  const linkedNpcLine=document.createElement('button');linkedNpcLine.type='button';linkedNpcLine.className='secondary place-npc-link';linkedNpcLine.dataset.crowNpcContact='';linkedNpcLine.hidden=true;
  function refreshHireling(){
    const hire=confirmed?.hirelingProfile&&hirelingProfile(confirmed.hirelingProfile);
    hirelingFact.hidden=!hire||!playing||section!=='sheet';
    hirelingAbout.hidden=!hire||section!=='about';
    // Never leave invisible progression or relationship fields editable.
    for(const key of ['xp','background','trait','feature','npc','relationship','benefit']){
      const input=inputs.get(key);if(!input)continue;
      const label=input.closest('label');const wrapper=label?.closest('[data-crow-inline-row]')??label;if(wrapper)wrapper.hidden=Boolean(hire)||key==='npc'&&Boolean(linkedNpc);
    }
    linkedNpcLine.hidden=Boolean(hire)||!linkedNpc;
    const relationTitle=relationships.querySelector('h4');if(relationTitle)relationTitle.textContent=hire?tr('Деревня найма','Village of hire'):tr('Деревня и связь','Village and connection');
    const trainingTitle=background.querySelector('h4');if(trainingTitle)trainingTitle.textContent=hire?tr('Специализации','Expertises'):tr('Предыстория и обучение','Background and training');
    const label=hire&&[tr('Наёмник','Hireling'),hire.name[ru?'ru':'en'],tr('Мощь','Power')+' '+hire.power,hirelingWage(hire.id)+' gc/'+tr('день','day')].join(' · ');
    hirelingFact.textContent=label||'';
    const signature=JSON.stringify([hire?.id,ru]);
    if(hirelingAbout.dataset.profile!==signature){
      hirelingAbout.dataset.profile=signature;hirelingAbout.replaceChildren();
      if(hire){
        const heading=document.createElement('h4');heading.textContent=label;hirelingAbout.append(heading);
        for(const t of hirelingTraits(hire.id)){
          if(!t?.name||!t?.effect)continue;
          const detail=document.createElement('details'),title=document.createElement('summary'),p=document.createElement('p');
          title.textContent=t.name[ru?'ru':'en'];p.textContent=t.effect[ru?'ru':'en'];detail.append(title,p);hirelingAbout.append(detail);
        }
      }
    }
  }
  function renderProgression(){
    const hired=Boolean(confirmed?.hirelingProfile);
    refreshHireling();
    traitUI.update(hired?undefined:confirmed,!hired&&playing&&section==='about'&&Boolean(confirmed));
    progression.hidden=hired||!playing||section!=='sheet'||!progressAct||!confirmed;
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
    progressLevel.replaceChildren(mark);
    const remaining=plan ? Math.max(0,plan.threshold-xp) : null;
    progressRemaining.textContent=remaining===null?'':remaining===0?tr('Порог достигнут','Threshold reached'):
      tr('До уровня ','To level ')+plan.level+' · '+new Intl.NumberFormat(ru?'ru':'en').format(remaining)+' XP';
    progressRemaining.hidden=remaining===null;
    progressLevel.title=progressRemaining.textContent;
    mark.title=progressRemaining.textContent;
    const balances=crowTraitSpend(profile),fmt=n=>new Intl.NumberFormat(ru?'ru':'en').format(n);
    progressSpent.textContent=tr('Потр. ','Spent ')+fmt(balances.spent);
    progressSpent.title=tr('Потрачено XP: ','Spent XP: ')+fmt(balances.spent);
    progressAvailable.textContent=tr('Своб. ','Free ')+fmt(balances.available);
    progressAvailable.title=tr('Доступный XP · Купить черты','Available XP · Learn traits');
    progressAvailable.setAttribute('aria-label',tr('Доступный опыт: ','Available experience: ')+fmt(balances.available)+tr(' · Деревья черт',' · Trait trees'));
    progressControls.replaceChildren();
    if(progressOpen&&remaining!==null)progressControls.append(progressRemaining);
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
    const status=text=>{const node=document.createElement('p');node.textContent=text;progressControls.append(node);};
    if(level===undefined&&earned>1){
      status(tr('Укажите уже полученный уровень. Характеристики не изменятся.','Record the level already applied. No stats will change.'));
      const input=document.createElement('input');input.type='number';input.min='1';input.max=String(earned);
      input.step='1';input.required=true;
      input.setAttribute('aria-label',tr('Уже полученный уровень','Level already applied'));
      const save=control(tr('Записать уровень','Record level'),()=>{
        if(input.reportValidity())void send({op:'establish',level:input.valueAsNumber});
      });
      input.disabled=save.disabled=disabled||progressBusy;progressControls.append(input,save);
    }else if(plan){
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
        apply.disabled=disabled||progressBusy;choices.append(apply);progressControls.append(choices);
      }
    }
    const rest=control(tr('Отдых завершён','Rest completed'),()=>void send({op:'record-rest',completed:true}));
    rest.dataset.crowCompletedRest='';rest.disabled=disabled||progressBusy||crowRestBlocked(profile);
    progressControls.append(rest);
    if(progressError)status(progressError);
  }
  const movementStatus=document.createElement('p');
  movementStatus.setAttribute('aria-live','polite');
  const speedCaption=document.createElement('span');speedCaption.className='crow-game-caption';
  const speedAmount=document.createElement('strong');speedAmount.className='crow-game-number';
  movementStatus.append(speedCaption,' ',speedAmount);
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
  const villageUnavailable = document.createElement('small');
  villageUnavailable.dataset.crowVillageUnavailable='';
  villageUnavailable.textContent=tr('Нет доступных деревень на карте. Для выбора ведущий должен открыть игроку название поселения.',
    'No villages are available on the map. The GM needs to reveal a settlement name before a player can select it.');
  villageUnavailable.hidden=true;
  const villageControls = document.createElement('div');villageControls.className='crow-village-inline';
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
  const villageCaption=document.createElement('span');villageCaption.className='crow-compact-caption';villageCaption.textContent=tr('Деревня','Village');
  villageLink.className='crow-canonical-picker';villageLink.append(villageCaption, village);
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
  function profileGroup(key,title){
    const group=document.createElement('section');group.className='crow-about-group';group.dataset.crowAboutGroup=key;
    const heading=document.createElement('h4');heading.textContent=title;
    group.append(heading);return group;
  }
  const identity=profileGroup('identity',tr('Имя и описание','Name and description'));
  const base=profileGroup('base',tr('Базовые параметры','Base stats'));
  const background=profileGroup('training',tr('Предыстория и обучение','Background and training'));
  const relationships=profileGroup('village',tr('Деревня и связь','Village and connection'));
  const attributes = document.createElement('div');
  attributes.className='crow-profile-attributes';
  identity.append(identitySlot,story);
  base.append(statbar,attributes,aboutArmor,aboutWounds);
  relationships.append(villageStatus,linkedNpcLine);
  const aboutGrid=document.createElement('div');aboutGrid.className='crow-about-grid';
  aboutGrid.append(identity,base,background,relationships);
  box.append(aboutGrid);
  const canonicalPickers=new Map();
  function refreshCanonicalPickers(){
    for(const [key,picker] of canonicalPickers){
      const value=inputs.get(key).value;
      const canonical=ruleSelections.get(key)?.ids?.[0]??confirmed?.rules?.[key]?.[0];
      const label=canonical&&crowRuleLabel(key,canonical,ru);
      const isCanonical=Boolean(canonical&&value===label);
      picker.options[0].textContent=isCanonical||!value?tr('Не задано','Not set'):value;
      picker.value=isCanonical?canonical:'';
    }
  }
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
    } else input.maxLength = key==='notes'?crowNotesLength:500;
    label.append(input);
    if (['ad','maxAd'].includes(key)) input.readOnly=true;
    else if (typeof min === 'number') attributes.append(label);
    else if(key==='notes')story.append(label);
    else if(key==='feature')identity.append(label);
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
      if(key!=='skills'){
        input.type='hidden';label.classList.add('crow-canonical-picker');label.dataset.crowInlineRow=key;label.prepend(Object.assign(document.createElement('span'),{className:'crow-compact-caption',textContent:label.firstChild.textContent}));label.childNodes[1].remove();label.append(picker);canonicalPickers.set(key,picker);
        picker.setAttribute('aria-label',tr(labelRu,labelEn));
        if(key==='benefit')label.append(benefitRule);
        if(key==='trait')label.append(traitRule);
      }
      rulePickers.push(picker);
      if(key==='skills'){
        label.after(expertiseRule);
        label.classList.add('crow-profile-expertise');
        const heading=document.createElement('span');heading.className='crow-compact-caption';heading.textContent=label.firstChild.textContent;label.firstChild.replaceWith(heading);
        const list=document.createElement('ul');list.className='crow-expertise-chips';list.setAttribute('aria-label',tr('Специализации','Expertise'));
        const add=document.createElement('li');add.className='crow-expertise-add';add.append(picker);list.append(add);
        const legacy=document.createElement('details');legacy.className='crow-expertise-legacy';
        const title=document.createElement('summary');title.textContent=tr('Старый текст специализаций','Legacy expertise text');
        legacy.append(title,document.createElement('p'));label.append(list,legacy);
        expertiseUI={list,legacy,picker,add};
      }

      input.addEventListener('input',event=>{if(event.isTrusted)ruleSelections.delete(key);});
      picker.onchange=()=>{
        const id=picker.value;
        picker.value='';
        const target=crowRuleLabel(key,id,false);
        if(!target)return;
        if(key==='skills'){
          publishExpertise(id,false);showExpertise(id);picker.focus({preventScroll:true});return;
        }
        const value=target,ids=[id];
        if(value.length>input.maxLength)return;
        const visible=localCrowProfile({[key]:value,rules:{[key]:ids}},key,ru);
        ruleSelections.set(key,{value,ids,visible});
        input.value=visible;
        input.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value,ids,visible}}));
        refreshCanonicalPickers();
        if(key==='trait'||key==='benefit')refreshSummary();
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
  // One expiring point is shown separately from the permanent pool; spending
  // it is the ordinary confirmed card edit path, not a local-only display.
  const restEffortField=document.createElement('span');restEffortField.className='crow-rest-effort-field';
  const restEffortInput=document.createElement('input');restEffortInput.type='number';restEffortInput.min='0';restEffortInput.max='1';restEffortInput.hidden=true;restEffortInput.dataset.crowField='crow.restEffort';restEffortField.append(restEffortInput);
  let changedEffortIndex;
  const changeEffort=delta=>{
    const input=inputs.get('effort'),amount=input.valueAsNumber;
    const max=Number(localCrowProfile(confirmed,'maxEffort',ru)), value=amount+delta;
    if(!playing||!Number.isInteger(amount)||!Number.isInteger(max)||value<0||value>max||input.disabled||input.readOnly)return;
    changedEffortIndex=delta<0?value:value-1;
    input.value=String(value);
    input.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value,ids:[]}}));
    refreshSummary();
  };
  function renderEffortPips(){
    const input=inputs.get('effort');
    const max=Number(localCrowProfile(confirmed,'maxEffort',ru));
    const amount=input.valueAsNumber;
    const valid=Number.isInteger(max)&&max>=0&&max<=12&&Number.isInteger(amount)&&amount>=0&&amount<=max;
    const temporary=confirmed?.restEffort===1;
    restEffortInput.disabled=input.disabled||input.readOnly;restEffortInput.value=temporary?'1':'0';
    const signature=JSON.stringify([max,amount,input.disabled,input.readOnly,temporary]);
    if(effortPips.dataset.signature===signature)return;
    effortPips.dataset.signature=signature;
    const focusIndex=[...effortPips.children].indexOf(document.activeElement);
    effortPips.replaceChildren();
    effortPips.setAttribute('aria-label',valid?tr('Усилие: ','Effort: ')+amount+' / '+max+(temporary?' + 1 ('+tr('до отдыха','until rest')+')':''):tr('Усилие не задано','Effort not set'));
    if(!valid){effortPips.textContent='—';return;}
    if(max===0&&!temporary){effortPips.textContent='—';return;}
    for(let i=0;i<max;i++){
      const filled=i<amount;
      const pip=control('',()=>changeEffort(filled?-1:1));
      pip.className='crow-effort-pip';pip.dataset.available=String(filled);
      pip.disabled=input.disabled||input.readOnly;
      pip.setAttribute('aria-label',filled?tr('Потратить одно Усилие','Spend one Effort'):tr('Вернуть одно Усилие','Restore one Effort'));
      effortPips.append(pip);
    }
    if(temporary){
      const pip=control('+1',()=>{pip.disabled=true;restEffortInput.value='0';restEffortInput.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value:0,ids:[]}}));});
      pip.className='crow-effort-pip crow-rest-effort-pip';pip.dataset.available='true';pip.disabled=input.disabled||input.readOnly;
      pip.setAttribute('aria-label',tr('Потратить дополнительное Усилие отдыха','Spend temporary rest Effort'));pip.title=tr('До расхода или следующего отдыха','Until spent or next rest');effortPips.append(pip);
    }
    if(focusIndex>=0){
      const next=effortPips.children[changedEffortIndex??focusIndex]??effortPips;
      next?.focus({preventScroll:true});
    }
    changedEffortIndex=undefined;
  }
  const writtenVillage = inputs.get('village');
  const writtenVillageLabel = writtenVillage.parentElement;
  const writtenVillageCaption = writtenVillageLabel.firstChild;
  villageStatus.before(villageControls,villageUnavailable);
  const states = document.createElement('fieldset');
  const statesTitle = document.createElement('legend');
  states.className='crow-condition-choices';
  statesTitle.textContent = tr('Эффекты','Effects');
  states.append(statesTitle);
  for (const [key,labelRu] of conditions) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    label.append(input,crowConditionIcon(key,ru), ru ? labelRu : key);
    states.append(label);
    input.dataset.crowField='crow.'+key;
    inputs.set(key,input);
  }
  const blessedDuration=document.createElement('label'),blessedManual=document.createElement('input');
  blessedManual.type='checkbox';blessedManual.dataset.crowField='crow.blessedManual';
  blessedDuration.append(blessedManual,document.createTextNode(tr('Благословение: особая длительность (по решению мастера)','Blessed: special duration (GM adjudicates)')));
  blessedDuration.title=tr('Обычно действует до конца хода подземелья. Отметьте только если правило задаёт иную длительность.','Normally lasts until the end of a dungeon turn. Check only when a rule specifies another duration.');
  inputs.set('blessedManual',blessedManual);states.append(blessedDuration);
  function refreshBlessedDuration(){
    blessedDuration.hidden=!inputs.get('Blessed').checked||(!carrying?.master&&!blessedManual.checked);
    blessedManual.disabled=!carrying?.master||inputs.get('Blessed').disabled;
    if(!inputs.get('Blessed').checked)blessedManual.checked=false;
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
  armorLabel.className='crow-armor-picker';
  const armor = document.createElement('select');
  armor.dataset.crowField='crow.armorEntry';
  armor.setAttribute('aria-label',tr('Надетая броня','Worn armor'));
  armorLabel.append(armor);armorLabel.hidden=true;
  armor.addEventListener('change', () => {armorEntry = armor.value;});
  const wearableList = document.createElement('div');
  const wearableControls = new Map();
  const restStatus = document.createElement('p');
  restStatus.dataset.crowRestStatus = '';
  restStatus.setAttribute('role','status');
  equipment.append(equipmentTitle,armorLabel,wearableList);
  box.append(states,armorSummary,legacyArmor,equipment);
  showExpertise();
  host.replaceChildren(sections,resources,progression,speedLine, speedReason, speedFieldLink, summaryConditions, miasmaWrap, playPack, inventoryEquipment, restStatus, petPane, box, source);
  const traitUI=createCrowTraitUI(host,ru,{getProfile:()=>confirmed,canEdit:()=>Boolean(progressAct&&!disabled&&!progressBusy),
    purchase:async traitId=>{
      if(!progressAct||disabled||progressBusy)return false;
      progressBusy=true;renderProgression();let saved=false;
      try{saved=Boolean(await progressAct({op:'buy-trait',traitId}));}catch{}
      progressBusy=false;renderProgression();return saved;
    }});
  box.append(hirelingAbout,traitUI.owned);

  const playStats=document.createElement('div');playStats.className='crow-play-stats';
  const playHeader=document.createElement('section');playHeader.className='crow-play-header';
  const protection=document.createElement('div');protection.className='crow-protection';protection.append(armorSummary);
  const primary=document.createElement('div');primary.className='crow-play-primary';
  const vitals=document.createElement('div');vitals.className='crow-vital-chain';vitals.dataset.crowVitalChain='';
  vitals.append(protection,crowVitalArrow(),crowVitalArrow(),woundSummary);
  resources.before(playHeader);playHeader.append(hirelingFact,progression,playStats,primary,resources);
  primary.append(vitals,speedLine);
  playStats.hidden=true;
  const statOutputs=new Map(),compact=new Map();
  function installCompactFields(){
    for(const [key,input] of inputs){
      if(!['number','text','textarea'].includes(input.type)||['ad','maxAd','village'].includes(key))continue;
      const label=input.closest('label');
      if(!label||compact.has(key))continue;
      const title=[...label.childNodes].filter(node=>node.nodeType===Node.TEXT_NODE).map(node=>node.textContent).join('').trim();
      const wrap=document.createElement('div');wrap.className='crow-compact-field';wrap.dataset.crowInlineRow=key;
      if(input.tagName==='TEXTAREA')wrap.classList.add('crow-compact-note');
      const caption=document.createElement('span');caption.className='crow-compact-caption';
      caption.textContent=title;
      if(key==='stamina'||key==='maxStamina'){
        const titleText=document.createElement('span');titleText.className='crow-vital-label-text';titleText.textContent=title;
        caption.replaceChildren(crowVitalIcon('stamina',ru),titleText);
      }
      const button=control('',()=>{wrap.classList.add('is-editing');input.focus();});
      button.className='crow-edit-value';button.dataset.crowEditField=key;
      button.setAttribute('aria-label',tr('Изменить: ','Edit: ')+title);
      const value=document.createElement('span');value.className='crow-compact-value';
      button.append(value);label.before(wrap);wrap.append(caption,button,label);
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
        if(key==='stamina'){
          pair.cell.classList.add('crow-vital-stamina');
          vitals.insertBefore(pair.cell,vitals.children[2]);
        }
        const numericLine=document.createElement('div');numericLine.className='crow-resource-values';
        const divider=pair.cell.querySelector(':scope > span[aria-hidden=true]');
        numericLine.append(button,label,divider,pair.display);
        if(key==='effort'){
          wrap.classList.add('crow-field-with-pips');
          numericLine.replaceChildren(effortPips,restEffortField,label);
          pair.cell.classList.add('crow-effort-group');
        }
        wrap.append(numericLine);
        if(key==='effort')wrap.append(playExpertises);
      }
      compact.set(key,{button,value,input});
    }
  }
  function refreshCompact(){
    refreshCanonicalPickers();
    for(const {button,value,input} of compact.values()){
      value.textContent=input.value||(input.type==='number'?'—':tr('Не задано','Not set'));
      button.disabled=input.readOnly||input.disabled;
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
    playStats.hidden=!playing||!inventory;playHeader.hidden=playing?!inventory:!about;
    speedLine.hidden=playing?!inventory:section==='home';
    aboutArmor.hidden=aboutWounds.hidden=!playing||!about;
    vitals.classList.toggle('crow-vital-compact',playing&&inventory);
    vitals.hidden=!playing;
    if(!playing&&about){armorCaption.hidden=false;}else armorCaption.hidden=true;
    baseSpeed.hidden=!playing;playPack.hidden=about||section==='pets';inventoryEquipment.hidden=!inventory;
    petPane.hidden=section!=='pets';
    box.hidden=!about;story.hidden=!about;
    placesNav.hidden=section!=='home';packTitle.hidden=playing;
    if(playing)box.open=about;
    villageStatus.hidden=!visibleVillageName||!about||!villageControls.hidden;
    if(playing)summaryConditions.hidden=true;
    playExpertises.hidden=!playing||!inventory;
    playReferences.update(confirmed,playing&&inventory,carrying?.id);
    if(playing&&!inventory){reason.hidden=true;speedReason.hidden=true;speedFieldLink.hidden=true;}
    if(playing&&!inventory)restStatus.hidden=true;
    renderProgression();
    host.dataset.folioSection=section;
    host.dispatchEvent(new CustomEvent('crow-folio-section',{bubbles:true,detail:section}));
  }
  for(const [id,title] of [['sheet',tr('Игра','Play')],['about',tr('О персонаже','About')],['home',tr('Схроны','Stashes')],['pets',tr('Питомцы и транспорт','Pets and transport')]]) {
    const button=control(title,()=>{
      if(id==='home'){
        const home=carrying?.stores.find(store=>store.home&&store.owner===carrying.id);
        visibleStore=home?.id;
      }else if(id==='sheet')visibleStore=undefined;
      if(section!==id){magicPicker=false;adding=false;draftName='';draftQty='1';draftItemId=undefined;}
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
  const currentProtection=row=>{
    const limit=crowEquipment(row?.gear,row?.card)?.defense;
    return Number.isInteger(limit)?{remaining:row.gear?.defenseRemaining??limit,limit}:undefined;
  };
  function refreshArmorSummary(){
    const authority=confirmed??profile;
    const equipped=stock.find(row=>row.id===authority?.armorEntry);
    const held=new Set([authority?.handEntry1,authority?.handEntry2]);
    const shields=stock.filter(row=>held.has(row.id)&&crowEquipment(row.gear,row.card)?.kind==='shield');
    const pieces=[equipped,...shields].filter(Boolean);
    const source=pieces.map(row=>({row,protection:currentProtection(row)}));
    const extraGuard=hirelingGuard(authority,stock);
    const total=key=>source.reduce((n,entry)=>n+(entry.protection?.[key]??0),0)+(extraGuard?(key==='remaining'?extraGuard.current:extraGuard.max):0);
    const extra=inputs.get('ad');const extraLabel=extra?.closest('label');
    if(extraLabel){
      if(extraLabel.parentElement!==inventoryEquipment)inventoryEquipment.append(extraLabel);
      extraLabel.hidden=!extraGuard;
      extra.readOnly=!extraGuard;
      if(extraGuard){extra.max=String(extraGuard.max);if(document.activeElement!==extra)extra.value=String(extraGuard.current);}
    }
    armorSummary.hidden=false;
    armorCaption.textContent=tr('Защита','Defense');
    const unknown=source.some(entry=>!entry.protection);
    armorCurrent.textContent=unknown?'—':String(total('remaining'));
    armorDivider.data=unknown?'':' / ';
    armorMaximum.textContent=unknown?'':String(total('limit'));
    armorMaximum.hidden=unknown;
    aboutArmorValue.textContent=unknown?'—':total('remaining')+' / '+total('limit');
    armorSummary.title=source.map(({row,protection})=>localCrowStock(row,ru)+(protection?' '+protection.remaining+' / '+protection.limit:'')).join(' · ');
  }
  function renderEquipment() {
    const packed = new Set([...crowPlacement(confirmed,stock).anchors].filter(([,place])=>place.startsWith('pack:')).map(([id])=>id));
    const armors = stock.filter(row => packed.has(row.id) &&
      crowEquipment(row.gear,row.card)?.kind==='armor');
    if (!armors.some(row => row.id === armorEntry)) armorEntry = '';
    armor.replaceChildren(new Option(ru ? 'Без брони' : 'No armor',''),
      ...armors.map(row => new Option(row.name,row.id)));
    armor.value = armorEntry;
    const old=(confirmed??profile);
    legacyArmor.hidden=!(old?.ad||old?.maxAd);
    legacyValues.textContent=legacyArmor.hidden?'':tr('Значения старого листа (не влияют на броню): ','Values from the old sheet (do not affect armor): ')+(old?.ad??'—')+' / '+(old?.maxAd??'—');
    armorLabel.hidden = true;
    const wearables = stock.filter(row => row.category === 'wearable' || (!row.category && profile?.wornItems?.[row.id]));
    worn = Object.fromEntries(wearables.flatMap(row => {
      const amount = Math.min(row.quantity,worn[row.id] ?? 0);
      return amount > 0 ? [[row.id,amount]] : [];
    }));
    const active = [...wearableControls.values()].some(({count})=>count===document.activeElement)
      ? document.activeElement : null;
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
          renderRestStatus();
        });
        count.addEventListener('keydown', event => {
          if(event.key!=='Escape'||!event.defaultPrevented||!playing)return;
          // The shared autosave binder has already discarded and blurred.
          // Return to the item whose disclosure owns this inline editor.
          [...slots.querySelectorAll('button[data-inventory-entry][data-crow-anchor=true]')]
            .find(item=>item.dataset.inventoryEntry===row.id)?.focus({preventScroll:true});
        });
        label.className='crow-wearable-edit';
        label.append(caption,count);
        control = {label,caption,count};
        wearableControls.set(row.id,control);
      }
      const {label,caption,count} = control;
      caption.data = (ru ? 'Надето: ' : 'Worn: ') + row.name;
      count.max = String(limit);
      const previouslyWorn=confirmed?.wornItems?.[row.id]??0;
      const noSpace=previouslyWorn===row.quantity&&!crowAvailablePlaces(confirmed,stock,row).length;
      count.min=String(noSpace?previouslyWorn:0);
      if(noSpace)count.title=tr('Сначала освободите место в снаряжении','Free a carrying slot first');
      else count.removeAttribute('title');
      const value = String(worn[row.id] ?? 0);
      if (count.value !== value) count.value = value;
      count.disabled = disabled || limit === 0;
      if(!playing||!label.isConnected){
        const at = wearableList.children[index] ?? null;
        if (at !== label) wearableList.insertBefore(label,at);
      }
    }
    if (active?.isConnected && !active.disabled && document.activeElement !== active) {
      active.focus({preventScroll:true});
    }
    equipment.hidden = playing || (!armors.length&&!wearables.length);
    refreshSummary();
  }
  let petAdding=false,petSaving=false,petStatus='',petRequest,petDraftForm;
  let petCargoAdding, cargoDestination, petCargoBusy=false, petCargoError='';
  const layouts=new Map();
  let collapsed=new Set(), displayOrder=new Map();
  function layoutFor(id){
    if(layouts.has(id))return layouts.get(id);
    const fallback={collapsed:new Set(),order:new Map()};
    if(!id)return fallback;
    try{
      const data=JSON.parse(localStorage.getItem('hexcrawl:crow-storage:'+id)??'null');
      if(Array.isArray(data?.collapsed)&&Array.isArray(data?.order)){
        fallback.collapsed=new Set(data.collapsed.filter(key=>typeof key==='string').slice(0,100));
        fallback.order=new Map(data.order.filter(pair=>Array.isArray(pair)&&typeof pair[0]==='string'&&Array.isArray(pair[1])).slice(0,100).map(([group,ids])=>[group,ids.filter(id=>typeof id==='string').slice(0,100)]));
      }
    }catch{}
    layouts.set(id,fallback);return fallback;
  }
  function rememberLayout(){
    if(!carrying?.id)return;
    try{localStorage.setItem('hexcrawl:crow-storage:'+carrying.id,JSON.stringify({collapsed:[...collapsed],order:[...displayOrder]}));}catch{}
  }
  let draggedHeader;
  function ordered(rows,key){
    const previous=displayOrder.get(key)??[];
    const ids=[...previous.filter(id=>rows.some(row=>row.id===id)),...rows.map(row=>row.id).filter(id=>!previous.includes(id))];
    displayOrder.set(key,ids);return ids.map(id=>rows.find(row=>row.id===id));
  }
  function reorderHeader(key,id,target){
    const ids=displayOrder.get(key);
    if(!ids?.includes(id)||!ids.includes(target)||id===target)return;
    const index=ids.indexOf(target);
    ids.splice(ids.indexOf(id),1);ids.splice(index,0,id);rememberLayout();
    refreshCarrying();slots.querySelectorAll('[data-crow-order]').forEach(handle=>{
      if(handle.dataset.crowOrder===id&&handle.dataset.crowOrderGroup===key)handle.focus({preventScroll:true});
    });
  }
  function listHeader(container,key,id,label,content,attributes={}){
    const header=document.createElement('div');header.className='crow-storage-heading';
    const state=key+'|'+id;
    const expanded=!collapsed.has(state);
    const title=control(label,()=>{
      if(collapsed.has(state))collapsed.delete(state);else collapsed.add(state);rememberLayout();
      content.hidden=collapsed.has(state);title.setAttribute('aria-expanded',String(!content.hidden));
    });
    title.dataset.crowCollapseId=state;
    for(const [name,value] of Object.entries(attributes))title.dataset[name]=value;
    title.setAttribute('aria-expanded',String(expanded));content.hidden=!expanded;
    const handle=control('↕',()=>{});handle.dataset.crowOrder=id;handle.dataset.crowOrderGroup=key;
    handle.setAttribute('aria-label',tr('Изменить порядок: ','Reorder: ')+label);
    handle.title=tr('Перетащите или используйте ↑ / ↓','Drag or use ↑ / ↓');
    handle.draggable=true;
    handle.ondragstart=event=>{draggedHeader={key,id};event.dataTransfer?.setData('application/x-hexcrawl-crow-order',id);};
    handle.ondragend=()=>{draggedHeader=undefined;};
    handle.onkeydown=event=>{
      if(event.key!=='ArrowUp'&&event.key!=='ArrowDown')return;
      const ids=displayOrder.get(key),target=ids?.[ids.indexOf(id)+(event.key==='ArrowUp'?-1:1)];
      if(!target)return;event.preventDefault();reorderHeader(key,id,target);
    };
    header.ondragover=event=>{if(draggedHeader?.key===key&&draggedHeader.id!==id)event.preventDefault();};
    header.ondrop=event=>{
      if(draggedHeader?.key!==key||!draggedHeader.id)return;
      event.preventDefault();const source=draggedHeader.id;draggedHeader=undefined;reorderHeader(key,source,id);
    };
    header.append(title,handle);container.append(header,content);
  }
  const petCargoCount = pet => pet?.cargoCapacity===undefined?'':(' · '+pet.cargoUsed+'/'+pet.cargoCapacity);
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
      petStatus=saved?'':tr('Не удалось сохранить. Проверьте доступ, груз и местонахождение.','Not saved. Check access, cargo and location.');
      if(saved){petRequest=undefined;if(['roster-add-pet','roster-add-vehicle'].includes(action.kind)){petAdding=false;petDraftForm=undefined;}}
      petSaving=false;refreshPets();return saved;
    }
    function card(pet,isLegacy=false){
      const def=isLegacy?undefined:crowsPetCatalog[pet.type];
      const label=isLegacy?localCrowStock(pet,ru):pet.label||def.name[lang];
      const card=document.createElement('article');card.className='crow-pet-card';card.dataset.crowPet=pet.id;
      const title=document.createElement('h5');
      const portrait=def&&'/crows/opponents/'+crowsPetProfileId(pet.type)+'.webp';
      if(portrait){const image=document.createElement('img');image.className='hx-hero-avatar';image.src=portrait;image.alt='';image.draggable=false;title.append(image);}
      title.append(label+petCargoCount(pet));card.append(title);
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
          note.textContent=tr('Сначала освободите питомца в отряде.','Free this animal in the party first.');
          card.append(note);
        }
      }
      return card;
    }
    const vehicles=model?.roster?.vehicles?.filter(v=>v.ownerId===model.id)??[];
    nodes.push(...rows.map(pet=>card(pet)),...legacy.map(pet=>card(pet,true)));
    for(const v of vehicles){
      const def=crowsVehicleCatalog[v.type], article=document.createElement('article');
      article.className='crow-pet-card';article.dataset.crowVehicle=v.id;
      const title=document.createElement('h5');title.textContent=v.label||def.name[lang];article.append(title);
      const stats=document.createElement('div');stats.className='crow-pet-stats';
      stats.textContent=tr('Выносливость ','Stamina ')+(v.stamina??def.stamina)+'/'+def.stamina+' · '+tr('Груз ','Cargo ')+(v.cargoSlots??0)+'/'+def.slots;
      article.append(stats);
      // The party panel is intentionally absent for vehicles left at base.
      // Permit the owner to unload their own retained stock into the sheet
      // (the normal packing authority still rejects a full backpack).
      if(v.atBase){
        for(const load of model.roster.cargo.filter(l=>l.vehicleId===v.id)){
          const stock=model.roster.cargoStock.find(row=>row.id===load.entryId&&row.holder===model.id);
          if(!stock)continue;
          const row=document.createElement('div');row.className='jr-cargo-actions';
          row.append(localCrowStock(stock,ru)+' ×'+formatRationAmount(displayedRationAmount(load)));
          const unload=control(tr('Снять','Unload'),()=>void sendPet({kind:'roster-set-cargo',entryId:load.entryId,vehicleId:null}));
          unload.disabled=!interactive;row.append(unload);article.append(row);
        }
      }
      if(v.locationUnavailable){const note=document.createElement('small');note.textContent=tr('Схрон недоступен','Stash unavailable');article.append(note);}
      else{
        const place=document.createElement('select');place.setAttribute('aria-label',tr('Место транспорта','Vehicle location'));
        place.append(new Option(tr('При персонаже','With character'),''));
        for(const stash of model.stores.filter(s=>!s.remote||s.id===v.stashId))place.append(new Option(crowStoreLabel(stash,ru),stash.id));
        place.value=v.stashId??'';place.disabled=!interactive||Boolean(model.stores.find(s=>s.id===v.stashId)?.remote)||
          Boolean(v.cargoSlots)||v.driverOccupied||model.roster.members.some(m=>m.vehicleId===v.id)||model.roster.pets?.some(p=>p.vehicleId===v.id);
        place.onchange=()=>void sendPet({kind:'roster-set-vehicle-stash',vehicleId:v.id,stashId:place.value||null});article.append(place);
      }
      if(model.master&&!v.parked&&model.roster.vehicleOwnerChoices?.includes(model.id)){
        const owner=document.createElement('select');owner.setAttribute('aria-label',tr('Владелец транспорта','Vehicle owner'));
        for(const hero of model.heroes.filter(h=>model.roster.vehicleOwnerChoices?.includes(h.id)))owner.append(new Option(hero.name,hero.id));
        owner.value=model.id;owner.disabled=!interactive;owner.onchange=()=>void sendPet({kind:'roster-set-vehicle-owner',vehicleId:v.id,ownerId:owner.value});
        article.append(owner);
      }
      nodes.push(article);
    }
    const shared=model?.master&&model.roster.vehicleOwnerChoices?.includes(model.id)?model.roster?.vehicles?.filter(v=>!v.ownerId)??[]:[];
    for(const v of shared){
      const button=control(tr('Закрепить за персонажем: ','Assign to character: ')+(v.label||crowsVehicleCatalog[v.type].name[lang]),()=>void sendPet({kind:'roster-set-vehicle-owner',vehicleId:v.id,ownerId:model.id}));
      button.disabled=!interactive;nodes.push(button);
    }
    if(!nodes.length){const empty=document.createElement('p');empty.textContent=tr('Нет питомцев и транспорта','No pets or transport');nodes.push(empty);}
    if(petAdding){
      if(!petDraftForm){
        const form=document.createElement('form');form.className='crow-pet-add';
        const type=document.createElement('select');type.setAttribute('aria-label',petAdding==='vehicle'?tr('Тип транспорта','Vehicle type'):tr('Вид питомца','Pet type'));
        for(const ordinary of [true,false]){
          const group=document.createElement('optgroup');group.label=ordinary?tr('Обычные питомцы','Ordinary pets'):tr('Верховые и вьючные животные','Mounts and pack animals');
          for(const [id,def] of Object.entries(crowsPetCatalog))if(Boolean(def.ordinary)===ordinary)group.append(new Option(def.name[lang],id));
          type.append(group);
        }
        if(petAdding==='vehicle'&&model?.master){
          type.replaceChildren();
          const group=document.createElement('optgroup');group.label=tr('Транспорт','Vehicles');
          for(const [id,def] of Object.entries(crowsVehicleCatalog))group.append(new Option(def.name[lang],'vehicle:'+id));
          type.append(group);
        }
        const name=document.createElement('input');name.maxLength=80;name.placeholder=tr('Имя (необязательно)','Name (optional)');
        name.setAttribute('aria-label',petAdding==='vehicle'?tr('Название транспорта','Vehicle name'):tr('Имя питомца','Pet name'));
        const save=control(tr('Добавить','Add'),()=>{});
        const cancel=control(tr('Отмена','Cancel'),()=>{petAdding=false;petDraftForm=undefined;refreshPets();});
        form.onsubmit=e=>{e.preventDefault();save.click();};
        form.append(type,name,save,cancel);petDraftForm=form;
      }
      const [type,name,save,cancel]=petDraftForm.children;
      // Preserve the unsaved draft DOM and focus across remote revisions, but
      // bind the save to the latest owner, room revision and permissions.
      save.onclick=()=>void sendPet(type.value.startsWith('vehicle:')?{kind:'roster-add-vehicle',ownerId:model.id,vehicleType:type.value.slice(8),label:name.value}:{kind:'roster-add-pet',heroId:model.id,petType:type.value,label:name.value});
      for(const field of [type,name,save,cancel])field.disabled=!interactive;
      nodes.push(petDraftForm);
    }else{
      const add=control(tr('＋ Питомец','＋ Pet'),()=>{petAdding=true;refreshPets();petPane.querySelector('form select')?.focus();});
      add.disabled=!interactive;nodes.push(add);
      if(model?.master){const transport=control(tr('＋ Транспорт','＋ Vehicle'),()=>{petAdding='vehicle';refreshPets();petPane.querySelector('form select')?.focus();});transport.disabled=!interactive;nodes.push(transport);}
    }
    if(petAdding&&petDraftForm?.parentElement===petPane){
      // Never detach a live text input/select just because another player
      // changed the room. Keep typing focus, caret and entered values.
      for(const child of [...petPane.children])if(child!==petDraftForm)child.remove();
      for(const node of nodes)if(node!==petDraftForm)petPane.insertBefore(node,petDraftForm);
      petPane.append(status);
    }else petPane.replaceChildren(...nodes,status);
  }

  function refreshCarrying() {
    const {id,rows,stores,assets,heroes,roster,links,act,revision,stashAct,master,tradeRecipients,dungeonInside}=carrying;
    playPack.hidden=!id||section==='about'||section==='pets';
    if(section!=='home'||!id||!stashAct)placesNav.replaceChildren();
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
    const selected=rows.find(row=>row.quantity>0&&!row.containedIn&&row.id===selectedId);
    if(!selected){selectedId=destination=tradeEntry=undefined;spend=linking=false;}
    const storeLabel=s=>crowStoreLabel(s,ru);
    const stashById=new Map(stores.map(store=>[store.id,store]));
    const allPetSheets=(roster?.petSheets??[]).filter(pet=>pet.cargoCapacity!==undefined&&
      (pet.heroId===id||pet.stashId&&stashById.has(pet.stashId)));
    const petLabel=pet=>pet.label||crowsPetCatalog[pet.type]?.name[ru?'ru':'en']||tr('Питомец','Pet');
    const stockSize=(row,quantity)=>Math.ceil(quantity/(row.gear?.stack??1))*(row.gear?.width??1);
    const freeSlots=pet=>Math.max(0,pet.cargoCapacity-pet.cargoUsed);
    const canLoad=(row,pet,quantity)=>!row.containedIn&&!row.gear?.coinPurse&&!confirmed?.wornItems?.[row.id]&&
      confirmed?.armorEntry!==row.id&&pet.stamina>0&&quantity>0&&quantity<=row.quantity&&stockSize(row,quantity)<=freeSlots(pet);
    // A room projection can arrive between pointerdown and click. Keep the
    // controls of the current draft connected so a real tap is not discarded.
    const retainedEditor=section==='home'&&stashAct&&stashDraft
      ? [...placesNav.children].find(node=>node.dataset.stashDraft===stashDraft.id) : undefined;
    for(const node of [...placesNav.children])if(node!==retainedEditor)node.remove();
    if(section==='home'&&stashAct){
      const coords=location=>location.q+', '+location.r;
      const hint=document.createElement('small');hint.dataset.crowStashLocation='';
      const position=stores.find(store=>store.location)?.location;
      hint.textContent=master?tr('Все схроны','All stashes'):tr('Схроны в текущем гексе','Stashes in this hex')+(position?' · '+coords(position):'');placesNav.insertBefore(hint,retainedEditor??null);
      const add=control(tr('+ Схрон','+ Stash'),()=>{
        stashDraft=stashDraft?undefined:{id:crypto.randomUUID(),name:''};stashStatus='';refreshCarrying();
        placesNav.querySelector('[data-crow-stash-name]')?.focus({preventScroll:true});
      });
      add.disabled=disabled||stashBusy;placesNav.insertBefore(add,retainedEditor??null);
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
      if(stashDraft){
        const editor=retainedEditor??document.createElement('div');
        const draft=stashDraft;
        if(!retainedEditor){
          editor.className='crow-stash-editor';editor.dataset.stashDraft=draft.id;
          const label=document.createElement('label');
          label.append(document.createTextNode(''));
          const name=document.createElement('input');name.required=true;name.maxLength=80;
          name.dataset.crowStashName='';label.append(name);editor.append(label);
          if(master){const access=document.createElement('label'),shared=document.createElement('input');shared.type='checkbox';access.append(shared,document.createTextNode(''));editor.append(access);}
          const confirm=control('',()=>{});confirm.dataset.crowStashConfirm='';editor.append(confirm);
          placesNav.append(editor);
        }
        const name=editor.querySelector('[data-crow-stash-name]');
        const confirm=editor.querySelector('[data-crow-stash-confirm]');
        name.parentElement.firstChild.nodeValue=tr('Название схрона','Stash name');
        if(name.value!==draft.name)name.value=draft.name;
        const commit=()=>{if(stashDraft===draft&&name.value.trim())void save({op:'store',storeId:draft.id,hero:draft.shared?'':id,name:name.value.trim()});};
        name.oninput=()=>{draft.name=name.value;};
        name.onkeydown=event=>{if(event.key==='Enter'&&!event.isComposing){event.preventDefault();commit();}};
        confirm.onclick=commit;confirm.textContent=tr('Создать схрон','Create stash');
        confirm.disabled=name.disabled=disabled||stashBusy;
        const shared=editor.querySelector('input[type=checkbox]');
        if(shared){
          shared.checked=!!draft.shared;shared.disabled=disabled||stashBusy;
          shared.parentElement.lastChild.nodeValue=tr('Доступ для всех','Shared access');
          shared.onchange=()=>{draft.shared=shared.checked;};
        }
      }
      if(stashStatus){const status=document.createElement('span');status.setAttribute('role','status');status.textContent=stashStatus;placesNav.append(status);}
    }
    packTitle.textContent=tr('Рюкзак','Backpack');
    playPack.dataset.crowStore=visibleStore??'';
    const active=document.activeElement?.dataset.crowPackFocus;
    const activeField=document.activeElement?.dataset.crowField;
    const activeSpend=slots.contains(document.activeElement)&&document.activeElement?.hasAttribute('data-crow-spend-quantity');
    function renderCarryZone(visibleStore,petOnly=false){
    const holder=visibleStore||id;
    const present=visibleStore?crowStoreContents(assets,visibleStore):[];
    const storedAssets=present.filter(asset=>asset.kind!=='pack'&&!asset.typedPet);
    const local=rows.filter(row=>row.quantity>0&&!row.containedIn&&row.holder===holder);
    const children=[];
    function enable(button){button.disabled=disabled||moving;return button;}
    async function send(action,focus){
      const key=JSON.stringify(action);
      if(pendingPlace?.key!==key)pendingPlace={key,id:crypto.randomUUID()};
      moving=true;refreshCarrying();
      let saved=false;
      try{saved=Boolean(await act({...action,revision,requestId:pendingPlace.id}));}catch{}
      moving=false;
      if(saved){pendingPlace=undefined;selectedId=destination=tradeEntry=undefined;spend=adding=linking=false;draftName='';draftQty='1';draftItemId=undefined;}
      const activated=action.kind==='crow-activate-item';
      const trade=action.kind==='inventory-transfer'&&action.recipientPlayerId;
      showMoveResult(saved?(activated?'':trade?tr('Предмет передан','Item transferred'):tr('Готово','Done')):trade?
        tr('Передача не прошла. Проверьте, что у героя получателя есть место и доступ к нему не изменился.','Transfer not completed. Check that the recipient still controls the hero and has space.'):
        tr('Не удалось сохранить. Проверьте место и доступ.','Not saved. Check the place and access.'));
      refreshCarrying();
      if(focus)[...slots.querySelectorAll('button')].find(button=>button.dataset.crowPackFocus===focus)?.focus({preventScroll:true});
    }
    const makeMove=(row,holder,place,quantity=moveQty??row.quantity)=>{
      if(!Number.isSafeInteger(quantity)||quantity<1||quantity>row.quantity)return;
      const action={kind:row.holder===holder?'inventory-place':'inventory-transfer',entryId:row.id,
        quantity,holder,...(place&&{place})};
      return send(action,place);
    };
    const foundTurns=row=>row.dungeonFind?[row.dungeonFind.turn]:[...new Set((row.coinLots??[]).flatMap(l=>l.dungeonFind?[l.dungeonFind.turn]:[]))];
    function foundLabel(row,full=false){
      if(row.coinLots){
        const groups=new Map();
        for(const lot of row.coinLots)if(lot.dungeonFind){
          const find=lot.dungeonFind,bonus=find.greedEligibility==='first'&&find.turn<=3?(4-find.turn)*10:0;
          const key=String(find.turn)+'|'+String(bonus)+'|'+(find.greedEligibility??'unknown');
          const old=groups.get(key);
          groups.set(key,{find,bonus,quantity:(old?.quantity??0)+lot.quantity});
        }
        if(!groups.size)return '';
        return [...groups.values()].map(({find,bonus,quantity})=>tr('Найдено: ','Found: ')+quantity+tr(' зм, ход ',' gc, turn ')+find.turn+
          (bonus?' · '+tr('ценность +','value +')+bonus+'%':full&&(!find.greedEligibility||find.greedEligibility==='unknown')?' · '+tr('бонус уточняет мастер','GM verifies bonus'):'')).join(' / ');
      }
      const find=row.dungeonFind;if(!find)return '';
      const label=(full?tr('Найдено в подземелье: ход ','Found in dungeon: turn '):tr('Найдено: ход ','Found: turn '))+find.turn;
      const bonus=find.greedEligibility==='first'&&find.turn<=3?(4-find.turn)*10:0;
      return label+(bonus?' · '+tr('ценность +','value +')+bonus+'%':full&&(!find.greedEligibility||find.greedEligibility==='unknown')?' · '+tr('бонус уточняет мастер','GM verifies bonus'):'');
    }
    function description(row,place){
      const coins=row.gear?.coinPurse?rows.filter(x=>x.containedIn===row.id).reduce((n,x)=>n+x.quantity,0):0;
      const footprint=place?crowFootprint(place,row):[];
      return localCrowStock(row,ru)+(row.quantity>1||row.rationUnits?' ×'+formatRationAmount(displayedRationAmount(row)):'')+(row.gear?.coinPurse?' · '+coins+' gc':'')+
        (footprint.length>1?' · '+footprint.map(cellLabel).join('–'):'')+(row.gear?.lightDice!==undefined?' · '+row.gear.lightDice+'d6':'');
    }
    function activationBlock(row,weapon,spell){
      if(actionRecord?.pendingId)return tr('Сначала завершите начатое заклинание.','Finish the pending casting first.');
      if(weapon?.ammo&&!own.some(item=>anchors.get(item.id)?.startsWith('belt:')&&crowAmmoId(item.gear)===weapon.ammo&&
        (item.gear.ammoRemaining??crowAmmoCapacity(item.gear))>0))
        return tr('Нужны боеприпасы на поясе.','Put compatible ammo in a belt slot.');
      if(spell&&row.gear?.usageDice===0)
        return tr('Книга исчерпана до завершения отдыха.','Book depleted until you finish a rest.');
      return '';
    }
    function slotActivation(row,place){
      if(!place?.startsWith('hand:')||row?.holder!==id)return;
      const weapon=crowWeaponRecipe(row.gear),spell=crowSpellbookRecipe(row.gear);
      const light=carrying.dungeonLights?.rows.find(x=>x.id===row.id&&x.holder===id);
      if(light&&carrying.lightAct){
        const box=document.createElement('div');box.className='crow-slot-action';
        const status=document.createElement('small');status.textContent=(light.lit?tr('Горит','Lit'):tr('Не горит','Unlit'))+' · '+light.remaining+'d6';status.dataset.crowLightState=String(light.lit);box.append(status);
        const run=async op=>{if(moving||disabled)return;moving=true;refreshCarrying();let ok=false;try{ok=Boolean(await carrying.lightAct({kind:'dungeon',op,dungeonId:carrying.dungeonLights.dungeonId,entryId:row.id,revision}));}catch{}moving=false;showMoveResult(ok?'':tr('Свет не изменён. Повторите действие.','Light unchanged. Try again.'));refreshCarrying();};
        if(light.remaining>0){const toggle=enable(control(light.lit?tr('Погасить','Douse'):tr('Зажечь','Light'),()=>void run(light.lit?'douse':'light')));toggle.dataset.crowLight=row.id;toggle.setAttribute('aria-pressed',String(light.lit));box.append(toggle);}
        if(light.canRefuel&&!light.lit){const refill=enable(control(tr('Заправить','Refuel'),()=>void run('refuel')));refill.dataset.crowLightRefuel=row.id;box.append(refill);}
        return box;
      }
      if(carrying.dungeonLights&&!light&&['факел','свеча','фонарь','torch','candle','lantern'].includes(row.name.trim().toLowerCase())){
        const box=document.createElement('div');box.className='crow-slot-action';
        const note=document.createElement('small');note.textContent=tr('Нужен предмет из справочника','Catalogue item required');box.append(note);return box;
      }
      if(!weapon&&!spell)return;
      const box=document.createElement('div');box.className='crow-slot-action';
      const block=activationBlock(row,weapon,spell);
      const modes=weapon?['melee','ranged'].filter(mode=>weapon[mode]):[undefined];
      for(const mode of modes){
        const modeName=mode==='melee'?tr('Вблизи','Melee'):tr('На расстоянии','Ranged');
        const text=weapon?(modes.length>1?(mode==='ranged'?tr('Дальняя','Ranged'):modeName):weapon.reload?tr('Заряжен: атака','Loaded: attack'):tr('Атака','Attack')):tr('Применить','Use');
        const ready=enable(control(text,()=>{
          if(ready.disabled||moving)return;
          void send({kind:'crow-activate-item',id,entryId:row.id,
            ...(weapon&&{mode,...(weapon.reload&&{reloaded:true})})},'activate:'+place+(mode??''));
        }));
        ready.dataset.crowPackFocus='activate:'+place+(mode??'');
        ready.setAttribute('aria-label',weapon?(modes.length>1?tr('Бросок атаки в чат','Roll attack to chat')+' · '+modeName:
          weapon.reload?tr('Арбалет заряжен: атака в чат','Crossbow loaded: roll attack'):tr('Бросок атаки в чат','Roll attack to chat')):spell.id===minorHealingBookId?
          tr('Исцелить себя · в чат','Heal self · to chat'):tr('Бросок заклинания в чат','Roll spell to chat'));
        ready.disabled=disabled||moving||Boolean(block);box.append(ready);
      }
      if(block){const hint=document.createElement('small');hint.textContent=block;box.append(hint);}
      return box;
    }
    function inline(container,row,place,magicOnly=false){
      const actions=document.createElement('div');actions.className='crow-position-actions';
      const wornPieces=row.holder===id?(confirmed?.wornItems?.[row.id]??0):0;
      const movableQty=row.quantity-wornPieces;
      const move=enable(control(tr('Переложить','Move item'),()=>{
        destination=destination?undefined:'choose';tradeEntry=undefined;moveQty=movableQty;spend=linking=false;refreshCarrying();
        slots.querySelector('.crow-position-destination:not(:disabled)')?.focus({preventScroll:true});
      }));move.dataset.crowPackFocus='move';
      const cash=rows.find(item=>item.holder===row.holder&&item.containedIn===row.id&&item.quantity>0);
      const take=enable(control(cash?tr('Потратить монеты','Spend coins'):tr('Списать','Spend'),
        ()=>{spend=!spend;if(spend)spendQuantity='1';linking=false;destination=undefined;refreshCarrying();}));
      const title=document.createElement('strong');title.className='crow-selected-item';
      title.textContent=description(row,place);
      actions.append(title);
      const foundText=foundLabel(row,true);if(foundText){const found=document.createElement('small');found.dataset.dungeonFindTurn=foundTurns(row).join(',');
        found.textContent=foundText;actions.append(found);}
      const view=crowItemView(row,ru);
      const actionSummary=document.createElement('small');actionSummary.className='crow-item-action-summary';
      actionSummary.textContent=view.short;
      if(view.short)actions.append(actionSummary);
      const spell=crowSpellbookRecipe(row.gear);
      const weapon=crowWeaponRecipe(row.gear);
      const protection=currentProtection(row);
      if(protection&&row.holder===id){
        const label=document.createElement('label');label.className='crow-ad-edit';
        label.textContent=tr('Текущая защита','Current defense');
        const input=document.createElement('input');input.type='number';input.min='0';input.max=String(protection.limit);
        input.step='1';input.required=true;input.value=String(protection.remaining);
        const commit=()=>{if(!moving&&input.checkValidity()&&input.valueAsNumber!==protection.remaining)
          void send({kind:'inventory-set-defense',entryId:row.id,remaining:input.valueAsNumber},place);};
        input.onchange=commit;input.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();commit();}};
        label.append(input,document.createTextNode(' / '+protection.limit));actions.append(label);
      }
      const ammoCapacity=crowAmmoCapacity(row.gear);
      if(ammoCapacity){
        const note=document.createElement('small');note.textContent=tr('Боеприпасы','Ammo')+' '+(row.gear.ammoRemaining??ammoCapacity)+' / '+ammoCapacity;
        actions.append(note);
      }
      if(row.holder===id&&(weapon||spell)){
        const hint=!place?.startsWith('hand:')
          ?tr('Для действия возьми предмет в руку.','To use this item, move it to a hand slot.')
          :activationBlock(row,weapon,spell);
        if(hint){const note=document.createElement('small');note.textContent=hint;actions.append(note);}
      }
      const wearable=wearableControls.get(row.id);
      if(wearable&&row.holder===id){
        actions.append(wearable.label);
        const adjust=(amount)=>{
          const count=wearable.count;if(count.disabled||moving||amount<Number(count.min)||amount>Number(count.max))return;
          count.value=String(amount);count.dispatchEvent(new Event('input',{bubbles:true}));
          count.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value:amount,visible:amount,ids:[]}}));
        };
        // One click for normal don/doff; numeric edit remains available for
        // stacks and legacy saves. An unworn stack still needs a carry slot.
        if(wearable.count.min==='0'&&wornPieces>0){
          const remove=enable(control(tr('Снять','Remove'),()=>adjust(wornPieces-1)));
          remove.dataset.crowMagicRemove=row.id;actions.append(remove);
        }
        if(row.category==='wearable'&&wornPieces<row.quantity||Number(wearable.count.max)>wornPieces){
          const wear=enable(control(tr('Надеть','Wear'),()=>adjust(wornPieces+1)));
          wear.dataset.crowMagicEquip=row.id;actions.append(wear);
        }
        if(Number(wearable.count.min)>0){
          const note=document.createElement('small');note.textContent=tr('Нет места, чтобы снять предмет','No carrying space to remove item');actions.append(note);
        }
      }
      if(movableQty>0)actions.append(move,take);
      if(!destination&&!tradeEntry&&!spend&&!linking&&!magicOnly&&movableQty===row.quantity&&!row.containedIn){
        if(stashById.has(row.holder)){
          // Retrieve to the first real free position, not a fictional capacity.
          const possible=!row.gear||row.quantity<=row.gear.stack?crowAvailablePlaces(confirmed,own,row):[];
          const first=possible.find(p=>p.startsWith('pack:'))??possible.find(p=>p.startsWith('belt:'))??possible[0];
          if(first){
            const get=enable(control(tr('Забрать','Take')+' · '+cellLabel(first),()=>void makeMove(row,id,first,row.quantity)));
            get.dataset.crowQuickStashTake='';actions.append(get);
          }
        }else if(row.holder===id){
          if(stores.length===1){
            const store=stores[0];
            const put=enable(control(tr('В схрон: ','Stash: ')+storeLabel(store),()=>void makeMove(row,store.id,undefined,row.quantity)));
            put.dataset.crowQuickStashPut=store.id;actions.append(put);
          }else if(stores.length>1){
            const put=document.createElement('select');put.dataset.crowQuickStashPut='';
            put.setAttribute('aria-label',tr('В какой схрон','Choose stash'));
            put.append(new Option(tr('В схрон…','Stash…'),''),...stores.map(store=>new Option(storeLabel(store),store.id)));
            put.disabled=disabled||moving;put.onchange=()=>{if(put.value)void makeMove(row,put.value,undefined,row.quantity);};
            actions.append(put);
          }
        }
      }
      if(row.holder===id&&place&&tradeRecipients?.some(target=>target.id!==row.holder)&&
        confirmed?.armorEntry!==row.id&&!confirmed?.wornItems?.[row.id]){
        const give=enable(control(tr('Передать игроку','Give to player'),()=>{
          tradeEntry=tradeEntry===row.id?undefined:row.id;destination=undefined;spend=linking=false;refreshCarrying();
          slots.querySelector('[data-crow-trade] select')?.focus({preventScroll:true});
        }));
        give.dataset.crowTradeOpen=row.id;give.setAttribute('aria-expanded',String(tradeEntry===row.id));actions.append(give);
        if(tradeEntry===row.id){
          const picker=createCrowTradePicker({ru,entry:row,recipients:tradeRecipients,send});
          if(picker){picker.dataset.crowTrade='';actions.append(picker);}
        }
      }
      if(links&&!magicOnly)actions.append(enable(control(tr('Связать с карточкой','Link item card'),()=>{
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
      if (destination&&movableQty>0) {
        if(movableQty>1){
          const qty=document.createElement('input');qty.type='number';qty.min='1';qty.max=String(movableQty);qty.value=String(moveQty??movableQty);
          qty.setAttribute('aria-label',tr('Сколько переложить','Quantity to move'));
          qty.required=true;qty.dataset.crowField='move-quantity';
          // Updating on blur used to replace the target before its click fired.
          // Repaint during input instead and restore focus through crowField.
          qty.oninput=()=>{moveQty=qty.valueAsNumber;if(qty.checkValidity())refreshCarrying();};
          actions.append(qty);
        }
        const payload=(moveQty??movableQty)<row.quantity?{...row,id:'split',quantity:moveQty??movableQty}:row;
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
        if(stashById.has(row.holder)&&carrying.petAct){
          for(const pet of allPetSheets.filter(pet=>canLoad(row,pet,moveQty??row.quantity))){
            const btn=enable(control(tr('Питомец: ','Pet: ')+petLabel(pet),()=>void loadPet(row,pet,moveQty??row.quantity)));
            btn.className='crow-position-destination';btn.dataset.crowDestinationPet=pet.id;actions.append(btn);
          }
        }
        if(heroes.some(h=>h.id!==id&&h.crow)){
          const other=document.createElement('select');other.setAttribute('aria-label',tr('Другой герой','Other hero'));
          other.append(new Option(tr('Другой герой','Other hero'),''),
            ...heroes.filter(h=>h.id!==id&&h.crow).map(h=>new Option(h.name,h.id)));
          other.value=!here?destination:'';other.onchange=()=>{destination=other.value||'choose';refreshCarrying();};
          actions.append(other);
        }
      }
      if(spend&&movableQty>0){
        const expendable=cash??{...row,quantity:movableQty};
        const quantity=document.createElement('input');quantity.type='number';quantity.min='1';quantity.max=String(expendable.quantity);quantity.value=spendQuantity;
        quantity.dataset.crowSpendQuantity='';
        quantity.oninput=()=>{spendQuantity=quantity.value;};
        quantity.setAttribute('aria-label',cash?tr('Количество монет','Coin amount'):tr('Количество','Quantity'));
        const ok=enable(control(tr('Подтвердить расход','Confirm spend'),()=>{
          if(quantity.checkValidity())void send({kind:'inventory-spend',entryId:expendable.id,quantity:quantity.valueAsNumber});
        }));
        const form=document.createElement('div');form.dataset.inventoryAction='inventory-spend';form.append(quantity,ok);actions.append(form);
      }
      container.push(actions);
    }
    function renderCell(button,row,label,value,continuation=false){
      if(!row||continuation){paintItemPosition(button,{label,value});return;}
      const view=crowItemView(row,ru);
      const protection=currentProtection(row);
      const isWorn=row.holder===id&&confirmed?.armorEntry===row.id;
      const wornUnits=row.holder===id?(confirmed?.wornItems?.[row.id]??0):0;
      const worn=isWorn?tr('Надето','Worn'):wornUnits?tr('Надето: ','Worn: ')+wornUnits+' / '+row.quantity:'';
      const detail=row.gear?.coinPurse?rows.filter(x=>x.containedIn===row.id).reduce((n,x)=>n+x.quantity,0)+' / 500 '+tr('зм','gc'):protection?tr('Защита ','Defense ')+protection.remaining+' / '+protection.limit:view.short;
      const found=foundLabel(row);
      paintItemPosition(button,{label,value:row.gear?.coinPurse?localCrowStock(row,ru):value,view,worn,detail:[detail,found].filter(Boolean).join(' · ')});
      if(found)button.dataset.dungeonFindTurn=foundTurns(row).join(',');
    }
    const sendCargo=async action=>{
        const submit=carrying?.petAct;
        if(petCargoBusy||disabled||!submit||carrying.id!==id)return;
        petCargoBusy=true;petCargoError='';refreshCarrying();
        let ok=false;
        try{ok=Boolean(await submit({...action,requestId:crypto.randomUUID(),revision}));}catch{}
        petCargoBusy=false;
        if(carrying?.id!==id)return;
        if(ok){petCargoAdding=cargoDestination=undefined;}
        else petCargoError=tr('Груз не перемещён. Проверьте ячейки, доступ и состояние питомца.','Cargo not moved. Check space, access and pet status.');
        showMoveResult(petCargoError);
        refreshCarrying();
        if(document.activeElement===document.body&&action.petId)[...slots.querySelectorAll('[data-crow-cargo-pet]')].find(x=>x.dataset.crowCargoPet===action.petId)?.focus({preventScroll:true});
      };
    const transferPet=(entryId,petId,stashId,direction,quantity)=>({kind:'roster-transfer-stash-cargo',entryId,petId,stashId,direction,quantity});
    const loadPet=(row,pet,quantity)=>sendCargo(stashById.has(row.holder)?transferPet(row.id,pet.id,row.holder,'load',quantity):
      {kind:'roster-set-cargo',entryId:row.id,petId:pet.id,quantity,stackSize:row.gear?.stack??1,slotsPerStack:row.gear?.width??1});
    const transferPetCargo=(entryId,fromPetId,petId,quantity)=>({kind:'roster-transfer-pet-cargo',entryId,fromPetId,petId,quantity});
    function wearButton(row,place){
      if(!place?.startsWith('pack:')||row?.holder!==id||crowEquipment(row.gear,row.card)?.kind!=='armor')return;
      const isWorn=confirmed?.armorEntry===row.id;
      const toggle=enable(control(isWorn?tr('Снять','Remove'):tr('Надеть','Wear'),()=>{
        if(armor.disabled||!armor.querySelector('option[value="'+row.id+'"]'))return;
        const value=isWorn?null:row.id;
        armor.value=value??'';armorEntry=armor.value;
        armor.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value,visible:value,ids:[]}}));
      }));
      toggle.className='crow-wear-direct';toggle.dataset.crowWear=row.id;toggle.dataset.crowPackFocus='wear:'+row.id;
      toggle.setAttribute('aria-label',(isWorn?tr('Снять броню: ','Remove armor: '):tr('Надеть броню: ','Wear armor: '))+localCrowStock(row,ru));
      toggle.setAttribute('aria-pressed',String(isWorn));
      return toggle;
    }
    function rationAdd(row,place){
      const ration=crowRationBase(row);
      if(!ration||visibleStore||!place||row.holder!==id)return;
      // Do not mix separately tracked dungeon lots or pet-reserved stock.
      // An overflowing stack starts a separate lot in the first free slot.
      const canMerge=!dungeonInside&&!row.dungeonFind&&!row.treasureFind&&
        !place.startsWith('hand:')&&row.quantity<ration.stack&&!(roster?.cargo??[]).some(x=>x.entryId===row.id);
      const nextPlace=canMerge?undefined:crowAvailablePlaces(confirmed,own,{id:'new-ration',quantity:1,gear:{width:ration.slots,stack:ration.stack}})[0];
      const focus='replenish:'+row.id;
      const add=enable(control('+1',()=>{if(add.disabled||moving)return;
        void send(canMerge?{kind:'inventory-replenish',entryId:row.id,quantity:1}:
          {kind:'inventory-add',holder:id,itemId:ration.id,quantity:1,place:nextPlace},focus);
      }));
      add.className='crow-ration-add';add.dataset.crowRationAdd=row.id;add.dataset.crowPackFocus=focus;
      add.disabled=disabled||moving||(!canMerge&&!nextPlace);
      add.setAttribute('aria-label',tr('Добавить 1: ','Add 1: ')+localCrowStock(row,ru));
      add.title=canMerge?tr('Добавить один рацион в стопку','Add one ration to the stack'):
        nextPlace?tr('Добавить в отдельную свободную ячейку','Add to a separate free slot'):
          tr('Нет свободной ячейки','No free slot');
      return add;
    }
    function card(row,place,magicOnly=false){
      const id=row?.id;
      const anchor=place&&row?occupied.get(place)?.place:undefined;
      const isAnchor=!anchor||anchor===place;
      const continuation=Boolean(row&&!isAnchor);
      const targetPlace=anchor??place;
      const label=place?cellLabel(place):'';
      const target=place??true;
      const button=continuation?document.createElement('div'):control('',()=>{
        magicPicker=false;selectedId=row&&selectedId!==id?id:undefined;
        destination=tradeEntry=undefined;spend=linking=false;
        adding=!row&&(adding!==target||addingHolder!==holder)?target:false;addingHolder=holder;
        refreshCarrying();
        if(adding)slots.querySelector('[data-inventory-action="inventory-add"] input')?.focus({preventScroll:true});
      });
      button.className='crow-position-card';
      if(place){
        button.dataset.crowPlace=place;button.dataset.crowPackFocus=place;
        if(place.startsWith('pack:'))button.dataset.crowSlot=place.slice(5);
      }
      if(id)button.dataset.inventoryEntry=id;
      if(magicOnly){button.dataset.crowMagicWorn='';button.dataset.crowPackFocus='magic:'+id;}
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
      renderCell(button,row,label,continuation?'↳ '+cellLabel(anchor):row ? description(row,place) : (place?tr('＋ Свободно','＋ Empty'):tr('＋ Пустая ячейка','＋ Empty cell')),continuation);
      if(row&&isAnchor&&!button.disabled&&!magicOnly&&!confirmed?.wornItems?.[row.id]){
        button.draggable=true;
        button.ondragstart=event=>{
          if(!event.dataTransfer)return;
          draggingEntry=row.id;
          event.dataTransfer.effectAllowed='move';
          event.dataTransfer.setData('application/x-hexcrawl-crow-item',row.id);
        };
        button.ondragend=()=>{draggingEntry=undefined;for(const cell of slots.querySelectorAll('[data-crow-drop]'))delete cell.dataset.crowDrop;};
      }
      const cargoReturn=()=>{
        if(disabled||moving||petCargoBusy||!carrying.petAct||!draggingCargo)return;
        const {id:entryId,quantity,gear}=draggingCargo.row;
        if(visibleStore)return !row||row.id===entryId ? transferPet(entryId,draggingCargo.petId,visibleStore,'unload',quantity):undefined;
        if(!place||draggingCargo.holder!==holder)return;
        const returned=own.find(item=>item.id===entryId);
        if(returned)return row?.id===entryId&&isAnchor?{kind:'roster-set-cargo',entryId,vehicleId:null,place}:undefined;
        return !row&&crowAvailablePlaces(confirmed,own,{id:entryId,quantity,gear}).includes(place)
          ?{kind:'roster-set-cargo',entryId,vehicleId:null,place}:undefined;
      };
      if(!visibleStore&&place){
        const droppable=()=>{
          if(disabled||moving||!draggingEntry)return;
          const source=own.find(entry=>entry.id===draggingEntry);
          if(!source||anchors.get(source.id)===targetPlace)return;
          if(row)return crowSwapPlacement(confirmed,own,source.id,row.id,targetPlace)?source:undefined;
          return crowAvailablePlaces(confirmed,own,source).includes(place)?source:undefined;
        };
        button.ondragover=event=>{
          if(!cargoReturn()&&!droppable())return;
          event.preventDefault();button.dataset.crowDrop=!draggingCargo&&row?'swap':'move';
          if(event.dataTransfer)event.dataTransfer.dropEffect='move';
        };
        button.ondragleave=event=>{if(!button.contains(event.relatedTarget))delete button.dataset.crowDrop;};
        button.ondrop=event=>{
          delete button.dataset.crowDrop;
          const cargoAction=cargoReturn();
          if(cargoAction&&event.dataTransfer?.getData('application/x-hexcrawl-crow-cargo')===cargoAction.entryId){
            event.preventDefault();draggingCargo=undefined;void sendCargo(cargoAction);return;
          }
          const source=droppable();
          if(!source||event.dataTransfer?.getData('application/x-hexcrawl-crow-item')!==source.id)return;
          event.preventDefault();draggingEntry=undefined;
          if(row)void send({kind:'inventory-place',entryId:source.id,swapEntryId:row.id,
            holder:source.holder,place:targetPlace,quantity:source.quantity},targetPlace);
          else void makeMove(source,source.holder,place,source.quantity);
        };
      }
      if(visibleStore){
        // A stash has no grid-size limit and does not replace existing entries.
        const incoming=()=>!row&&!disabled&&!moving&&!petCargoBusy&&
          rows.find(item=>item.id===draggingEntry&&item.holder!==holder&&stashById.has(item.holder)&&!item.containedIn);
        button.ondragover=event=>{if(cargoReturn()||incoming()){event.preventDefault();button.dataset.crowDrop='move';}};
        button.ondragleave=()=>{delete button.dataset.crowDrop;};
        button.ondrop=event=>{
          delete button.dataset.crowDrop;const action=cargoReturn();
          if(action&&event.dataTransfer?.getData('application/x-hexcrawl-crow-cargo')===action.entryId){
            event.preventDefault();draggingCargo=undefined;void sendCargo(action);return;
          }
          const source=incoming();
          if(!source||event.dataTransfer?.getData('application/x-hexcrawl-crow-item')!==source.id)return;
          event.preventDefault();draggingEntry=undefined;void makeMove(source,holder,undefined,source.quantity);
        };
      }
      const replenish=row&&isAnchor?rationAdd(row,place):undefined;
      if(place?.startsWith('pack:')){
        const cell=slotWithWound(button,place.slice(5));
        const wear=row&&isAnchor?wearButton(row,place):undefined;
        if(wear){cell.classList.add('crow-slot-with-armor');cell.insertBefore(wear,cell.lastElementChild);}
        if(replenish){cell.classList.add('crow-slot-with-ration');cell.insertBefore(replenish,cell.lastElementChild);}
        children.push(cell);
      }else{
        const quick=row&&isAnchor?slotActivation(row,place):undefined;
        if(place?.startsWith('hand:')){
          const hand=document.createElement('div');hand.className='crow-action-slot';
          // The quick-action area occupies the right side of the same hand
          // position; a drag landing there still targets the hand, never a click.
          if(quick){
          quick.ondragover=event=>button.ondragover?.(event);
          quick.ondragleave=event=>{if(!hand.contains(event.relatedTarget))button.ondragleave?.(event);};
          quick.ondrop=event=>button.ondrop?.(event);
          }
          hand.append(button);if(quick)hand.append(quick);if(replenish){hand.classList.add('crow-ration-slot');hand.append(replenish);}children.push(hand);
        }else if(replenish){const wrap=document.createElement('div');wrap.className='crow-ration-slot';wrap.append(button,replenish);children.push(wrap);}
        else children.push(button);
      }
      if(row&&isAnchor&&selected?.id===id)inline(children,row,place,magicOnly);
    }
    if(!visibleStore&&!petOnly){
      for(const zone of ['hand','pack','belt']){
        const n=crowGroups[zone];
        const heading=document.createElement('h5');heading.className='crow-carry-zone';heading.textContent=zone==='belt'?tr('Пояс','Belt'):zone==='hand'?tr('Руки','Hands'):tr('Рюкзак','Backpack');children.push(heading);
        for(let i=1;i<=n;i++){
          const of=zone+':'+i;
          card(occupied.get(of)?.row,of);
        }
        if(zone==='hand'){
          const pending=actionRecord?.pendingId;
          castChoices.replaceChildren();castChoices.hidden=!pending;
          if(pending){
            const decision=(effort,label)=>{const b=enable(control(label,()=>void send({kind:'crow-activate-item',id,pendingId:pending,effort},'cast-decision')));b.dataset.crowCastDecision=effort?'effort':'keep';return b;};
            if(actionRecord.canEffort)castChoices.append(decision(true,tr('Усилие −1 · ступень ','Effort −1 · tier ')+(actionRecord.activation.tier+1)));
            castChoices.append(decision(false,tr('Оставить ступень ','Keep tier ')+actionRecord.activation.tier));
          }
          children.push(actionResult);
          // The magic-item band is a real three-position view of wornItems.
          // Repeated units in a stack occupy distinct magic positions, but
          // only one row is an inventory entry (the existing carry anchor or
          // the first fully worn position). No duplicate item or independent
          // equipment state can be exported, moved, traded, or lost.
          const magicUnits=[],overflowUnits=[];
          for(const row of own.filter(row=>!row.containedIn)){
            let units=Math.min(row.quantity,confirmed?.wornItems?.[row.id]??0);
            while(units>0&&magicUnits.length<crowWearableLimit){magicUnits.push({row});units--;}
            if(units>0)overflowUnits.push({row,overflow:units});
          }
          while(magicUnits.length<crowWearableLimit)magicUnits.push({});
          magicUnits.push(...overflowUnits);
          const heading=document.createElement('h5');heading.className='crow-carry-zone';heading.dataset.crowMagicWornHeading='';
          heading.textContent=tr('Магические предметы','Magic items');children.push(heading);
          const grid=document.createElement('div');grid.className='crow-magic-grid';grid.dataset.crowMagicSlots='';
          const canonical=new Set(), candidates=own.filter(row=>!row.containedIn&&anchors.has(row.id)&&
            stock.some(item=>item.id===row.id&&item.category==='wearable')&&(confirmed?.wornItems?.[row.id]??0)<row.quantity);
          const setMagicCount=(row,amount)=>{
            const entry=wearableControls.get(row.id);if(!entry||disabled||moving||amount<Number(entry.count.min)||amount>Number(entry.count.max))return;
            magicPicker=false;selectedId=row.id;destination=tradeEntry=undefined;adding=spend=linking=false;refreshCarrying();
            const count=entry.count;if(!count.isConnected)return;
            count.value=String(amount);count.dispatchEvent(new Event('input',{bubbles:true}));
            count.dispatchEvent(new CustomEvent('crow-rule-pick',{bubbles:true,detail:{value:amount,visible:amount,ids:[]}}));
          };
          const openMagicSlot=(row)=>{
            magicPicker=false;selectedId=selectedId===row.id?undefined:row.id;destination=tradeEntry=undefined;adding=spend=linking=false;refreshCarrying();
            if(selectedId===row.id&&anchors.has(row.id)){
              const anchor=[...slots.querySelectorAll('button[data-inventory-entry][data-crow-anchor=true]')].find(x=>x.dataset.inventoryEntry===row.id);
              anchor?.scrollIntoView({block:'nearest'});anchor?.focus({preventScroll:true});
            }
          };
          for(let index=0;index<Math.max(crowWearableLimit,magicUnits.length);index++){
            const {row,overflow}=magicUnits[index];
            const button=control('',()=>row?openMagicSlot(row):(()=>{
              selectedId=destination=tradeEntry=undefined;adding=spend=linking=false;
              magicPicker=magicPicker===index+1?false:index+1;refreshCarrying();
            })());
            button.className='crow-position-card';
            button.dataset.crowMagicSlot=String(index+1);
            button.dataset.crowPackFocus='magic-slot:'+(index+1);
            button.dataset.crowEmpty=String(!row);
            if(overflow)button.dataset.crowMagicOverflow='';
            button.disabled=disabled||moving||(!row&&!candidates.length);
            button.setAttribute('aria-pressed',String(row?selectedId===row.id:magicPicker===index+1));
            const label=overflow?'+'+overflow:positionName(index+1);
            if(row){
              const fullyWorn=!anchors.has(row.id)&&(confirmed?.wornItems?.[row.id]??0)>=row.quantity;
              if(fullyWorn&&!canonical.has(row.id)){
                canonical.add(row.id);button.dataset.inventoryEntry=row.id;button.dataset.crowAnchor='true';
                button.dataset.crowMagicWorn='';button.dataset.crowPackFocus='magic:'+row.id;
              }
              renderCell(button,row,label,description(row,undefined));
              button.setAttribute('aria-label',tr('Магическая ячейка ','Magic slot ')+(index+1)+' · '+localCrowStock(row,ru));
            }else{
              button.classList.add('crow-empty-cell');
              renderCell(button,undefined,label,tr('Свободно','Empty'));
              button.setAttribute('aria-label',tr('Магическая ячейка ','Magic slot ')+(index+1)+' · '+tr('Свободно','Empty'));
            }
            grid.append(button);
          }
          children.push(grid);
          if(overflowUnits.length){
            const warning=document.createElement('small');warning.className='crow-magic-overload';warning.dataset.crowMagicOverload='';
            warning.textContent=tr('Перенасыщение: отдых невозможен, в конце хода подземелья 1d6 ран','Overload: cannot rest; 1d6 wounds at each dungeon turn end');
            children.push(warning);
          }
          if(magicPicker&&candidates.length){
            const choices=document.createElement('div');choices.className='crow-position-actions';choices.dataset.crowMagicChoices='';
            for(const row of candidates){
              const wear=enable(control(localCrowStock(row,ru),()=>setMagicCount(row,(confirmed?.wornItems?.[row.id]??0)+1)));
              wear.dataset.crowMagicChoose=row.id;wear.setAttribute('aria-label',tr('Надеть: ','Wear: ')+localCrowStock(row,ru));wear.prepend(createCrowItemIcon(crowItemView(row,ru)));choices.append(wear);
            }
            children.push(choices);
          }
          if(selected&&canonical.has(selected.id))inline(children,selected,undefined,true);
        }
      }
    }else if(!petOnly){
      for(const row of local)card(row);
      card(null);
    }
    if(visibleStore&&stashAct&&(storedAssets.length||assets.some(asset=>asset.kind!=='pack'&&!asset.typedPet&&!asset.legacy&&heroes.some(hero=>hero.id===asset.holder)))){
      const section=document.createElement('section');section.className='crow-carry-zone';
      const heading=document.createElement('h5');heading.textContent=tr('Питомцы и транспорт','Pets and transport');
      const list=document.createElement('ul');
      for(const asset of storedAssets){
        const line=document.createElement('li');line.dataset.crowStoredAsset=asset.id;line.textContent=localCrowStock(asset,ru);list.append(line);
      }
      const manage=control(tr('Управлять питомцами и транспортом','Manage pets and transport'),()=>
        window.dispatchEvent(new CustomEvent('journey-open',{detail:visibleStore})));
      if(storedAssets.length)section.append(heading,list);section.append(manage);
      children.push(section);
    }
    const pets=ordered(assets.filter(asset=>asset.typedPet&&asset.holder===holder),'pets|'+holder);
    const petCargo=(roster?.cargo??[]).filter(allocation=>pets.some(pet=>pet.id===allocation.petId));
    if(pets.length){
      const section=document.createElement('section');section.className='crow-carry-zone';section.dataset.crowPetCargo='';
      const heading=document.createElement('h5');heading.textContent=petOnly?tr('Питомцы при герое','Pets with hero'):tr('Питомцы и груз','Pets and cargo');section.append(heading);
      for(const asset of pets){
        const pet=roster?.petSheets?.find(row=>row.id===asset.id);
        const box=document.createElement('article');box.className='crow-pet-cargo-card';
        if(visibleStore)box.dataset.crowStoredAsset=asset.id;
        const label=localCrowStock(asset,ru)+petCargoCount(pet);
        const cargoContent=document.createElement('div');cargoContent.className='crow-pet-cargo-content';
        if(pet?.cargoCapacity!==undefined){
          const grid=document.createElement('div');grid.className='crow-position-grid crow-pet-cargo-grid';
          const canEdit=Boolean(carrying.petAct&&!disabled&&!petCargoBusy);
          for(const row of pet.cargoLoads??[]){
            const unload=control(tr('Снять','Unload'),()=>void sendCargo({kind:'roster-set-cargo',entryId:row.id,vehicleId:null}));
            unload.disabled=!canEdit;unload.title=tr('Снять','Unload');unload.setAttribute('aria-label',tr('Снять с питомца: ','Unload from pet: ')+localCrowStock(row,ru));
            const load=document.createElement('div');load.className='crow-pet-cargo-load';
            const key=pet.id+'|'+row.id;
            const cell=control('',()=>{cargoDestination=cargoDestination===key?undefined:key;refreshCarrying();
              [...slots.querySelectorAll('[data-crow-cargo-entry]')].find(x=>x.dataset.crowCargoEntry===key)?.focus({preventScroll:true});});
            cell.className='crow-position-card';cell.dataset.crowCargoEntry=key;
            cell.disabled=!canEdit;cell.setAttribute('aria-expanded',String(cargoDestination===key));
            renderCell(cell,row,'',localCrowStock(row,ru)+' ×'+formatRationAmount(displayedRationAmount(row)));
            if(canEdit){
              cell.draggable=true;
              cell.ondragstart=event=>{
                if(!event.dataTransfer)return;draggingCargo={row,holder,petId:pet.id};
                event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('application/x-hexcrawl-crow-cargo',row.id);
              };
              cell.ondragend=()=>{draggingCargo=undefined;for(const target of slots.querySelectorAll('[data-crow-drop]'))delete target.dataset.crowDrop;};
            }
            load.append(cell);grid.append(load);
            const gear=row.gear;
            const cost=Math.ceil(row.quantity/(gear?.stack??1))*(gear?.width??1);
            for(let i=1;i<cost;i++){
              const extra=document.createElement('div');extra.className='crow-position-card';extra.dataset.crowContinuation='';
              renderCell(extra,null,'','↳ '+localCrowStock(row,ru),true);grid.append(extra);
            }
            if(cargoDestination===key){
              const move=document.createElement('div');move.className='crow-position-actions';move.dataset.crowCargoDestinations=key;
              const qty=document.createElement('input');qty.type='number';qty.min='1';qty.max=String(row.quantity);qty.value=String(row.quantity);
              qty.setAttribute('aria-label',tr('Сколько переложить','Quantity to move'));
              if(row.quantity>1)move.append(qty);
              move.append(unload);
              for(const target of allPetSheets.filter(target=>target.id!==pet.id&&target.stamina>0&&stockSize(row,1)<=freeSlots(target))){
                const button=enable(control(tr('Питомец: ','Pet: ')+petLabel(target),()=>{if(qty.checkValidity()&&stockSize(row,qty.valueAsNumber)<=freeSlots(target))
                  void sendCargo(transferPetCargo(row.id,pet.id,target.id,qty.valueAsNumber));}));
                button.dataset.crowCargoPetDestination=target.id;
                const sync=()=>button.disabled=!canEdit||!qty.checkValidity()||stockSize(row,qty.valueAsNumber)>freeSlots(target);
                qty.addEventListener('input',sync);sync();move.append(button);
              }
              for(const store of stores){
                const button=enable(control(storeLabel(store),()=>{if(qty.checkValidity())
                  void sendCargo(transferPet(row.id,pet.id,store.id,'unload',qty.valueAsNumber));}));
                button.dataset.crowCargoDestination=store.id;move.append(button);
              }
              grid.append(move);
            }
          }
          const free=freeSlots(pet);
          const otherCargo=allPetSheets.some(other=>other.id!==pet.id&&other.cargoLoads?.some(load=>stockSize(load,1)<=free));
          const sources=rows.filter(row=>(stashById.has(row.holder)||(!petOnly&&!visibleStore&&row.holder===holder))&&
            canLoad(row,pet,1)&&(stashById.has(row.holder)||!(roster?.cargo??[]).some(load=>load.entryId===row.id)));
          const load=(row,quantity)=>loadPet(row,pet,quantity);
          for(let index=0;index<free;index++){
            const cell=sources.length&&pet.stamina>0?control('',()=>{
              petCargoAdding=petCargoAdding===asset.id?undefined:asset.id;refreshCarrying();
              if(petCargoAdding)slots.querySelector('[data-crow-cargo-load-form] select')?.focus();
              else [...slots.querySelectorAll('[data-crow-cargo-pet]')].find(x=>x.dataset.crowCargoPet===asset.id)?.focus();
            }):document.createElement('div');
            cell.dataset.crowCargoFree='';cell.dataset.crowEmpty='true';
            cell.className='crow-position-card crow-empty-cell';
            renderCell(cell,null,'',tr('＋ Свободно','＋ Empty'));
            if(cell.tagName==='BUTTON'){
              cell.disabled=!canEdit;
              if(index===0)cell.setAttribute('aria-label',tr('Загрузить предмет','Load item'));
              else cell.setAttribute('aria-label',tr('Загрузить в ячейку ','Load in slot ')+(pet.cargoUsed+index+1));
              cell.setAttribute('aria-expanded',String(petCargoAdding===asset.id));
            }
            const dropSource=()=>canEdit&&pet.stamina>0&&sources.find(row=>row.id===draggingEntry&&
              stockSize(row,row.quantity)<=free);
            const fromAnimal=()=>canEdit&&pet.stamina>0&&draggingCargo&&draggingCargo.petId!==pet.id&&
              otherCargo&&stockSize(draggingCargo.row,draggingCargo.row.quantity)<=free?draggingCargo:undefined;
            cell.ondragover=event=>{if(dropSource()||fromAnimal()){event.preventDefault();cell.dataset.crowDrop='move';if(event.dataTransfer)event.dataTransfer.dropEffect='move';}};
            cell.ondragleave=event=>{if(!cell.contains(event.relatedTarget))delete cell.dataset.crowDrop;};
            cell.ondrop=event=>{
              delete cell.dataset.crowDrop;
              const cargo=fromAnimal();
              if(cargo&&event.dataTransfer?.getData('application/x-hexcrawl-crow-cargo')===cargo.row.id){
                event.preventDefault();draggingCargo=undefined;
                void sendCargo(transferPetCargo(cargo.row.id,cargo.petId,pet.id,cargo.row.quantity));return;
              }
              const row=dropSource();
              if(!row||event.dataTransfer?.getData('application/x-hexcrawl-crow-item')!==row.id)return;
              event.preventDefault();draggingEntry=undefined;void load(row,row.quantity);
            };
            grid.append(cell);
          }
          cargoContent.append(grid);
          if(petCargoAdding===asset.id&&sources.length){
            const form=document.createElement('form');form.dataset.crowCargoLoadForm='';
            const options=document.createElement('select');options.setAttribute('aria-label',tr('Предмет для питомца','Item for pet'));
            for(const row of sources)options.append(new Option(localCrowStock(row,ru)+' ×'+formatRationAmount(displayedRationAmount(row))+
              (row.holder===holder?'':' · '+storeLabel(stashById.get(row.holder))),row.id));
            const qty=document.createElement('input');qty.type='number';qty.min='1';qty.required=true;
            qty.setAttribute('aria-label',tr('Количество груза','Cargo quantity'));
            const sync=()=>{const row=sources.find(item=>item.id===options.value);
              qty.max=String(Math.min(row.quantity,Math.floor(free/(row.gear?.width??1))*(row.gear?.stack??1)));qty.value='1';};
            options.onchange=sync;sync();
            const submit=document.createElement('button');submit.type='submit';submit.disabled=!canEdit;submit.textContent=tr('Загрузить','Load');
            form.onsubmit=event=>{event.preventDefault();const row=sources.find(item=>item.id===options.value);
              if(qty.checkValidity())void load(row,qty.valueAsNumber);};
            form.append(options,qty,submit);cargoContent.append(form);
          }
        }
        if(!cargoContent.childElementCount)cargoContent.textContent=tr('Нет грузовых ячеек','No cargo slots');
        listHeader(box,'pets|'+holder,asset.id,label,cargoContent,{crowCargoPet:asset.id});
        section.append(box);
      }
      children.push(section);
    }
    const missing=own.filter(row=>!row.containedIn&&!anchors.has(row.id)&&
      (confirmed?.wornItems?.[row.id]??0)+petCargo.filter(entry=>entry.entryId===row.id).reduce((sum,entry)=>sum+entry.quantity,0)<row.quantity);
    if(missing.length&&home&&!visibleStore&&!petOnly) {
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
    if(adding&&addingHolder===holder&&!petOnly){
      const inputs=document.createElement('div');inputs.className='crow-position-actions';inputs.dataset.inventoryAction='inventory-add';
      const name=document.createElement('input');name.setAttribute('aria-label',tr('Название','Name'));name.maxLength=80;
      name.placeholder=tr('Найти в справочнике или ввести своё','Find in the catalogue or enter your own');
      name.value=draftName;
      const qty=document.createElement('input');qty.setAttribute('aria-label',tr('Количество','Quantity'));qty.type='number';qty.min='1';
      qty.value=draftQty;qty.oninput=()=>{draftQty=qty.value;};
      const hints=document.createElement('div');hints.className='crow-item-suggestions';
      const add=enable(control(tr('Добавить вещь','Add item'),()=>{
        const item=crowPT3BaseItemById(draftItemId);
        if(!name.value.trim()||!qty.checkValidity()||!(qty.valueAsNumber>=1))return;
        void send({kind:'inventory-add',holder:visibleStore||id,name:name.value,quantity:qty.valueAsNumber,
          ...(item&&{itemId:item.id}),...(typeof adding==='string'&&{place:adding})},typeof adding==='string'?adding:'stash-add');
      }));
      function renderSuggestions(){
        const item=crowPT3BaseItemById(draftItemId);
        const max=item?(typeof adding==='string'&&adding.startsWith('hand:')?1:item.stack):undefined;
        if(max)qty.max=String(max);else qty.removeAttribute('max');
        hints.replaceChildren();
        if(item){
          const selected = createCompendiumItemDetail(item.id,'crows',ru?'ru':'en');
          if (selected) hints.append(selected);
          return;
        }
        const query=name.value.trim().toLocaleLowerCase(ru?'ru':'en');
        if(!query)return;
        const matches=crowPT3InventoryItems.filter(item=>item.stack&&item.slots&&
          crowItemNames(item).some(label=>label.toLocaleLowerCase(ru?'ru':'en').includes(query))).slice(0,8);
        for(const candidate of matches){
          const view=crowItemView({gear:{itemId:candidate.id}},ru);
          const btn=enable(control(candidate[ru?'ru':'en'],()=>{
            draftItemId=candidate.id;name.value=draftName=candidate[ru?'ru':'en'];
            const limit=typeof adding==='string'&&adding.startsWith('hand:')?1:candidate.stack;
            if(qty.valueAsNumber>limit)qty.value=draftQty=String(limit);
            renderSuggestions();qty.focus();
          }));
          btn.dataset.crowCatalogueChoice=candidate.id;
          btn.prepend(createCrowItemIcon(view));hints.append(btn);
        }
      }
      name.oninput=()=>{draftName=name.value;draftItemId=undefined;renderSuggestions();};
      inputs.append(name,qty,add,hints);renderSuggestions();
      const target=children.findIndex(node=>typeof adding==='string'
        ? node.dataset.crowPlace===adding||node.querySelector('[data-crow-place="'+adding+'"]')
        : node.dataset.crowPackFocus==='stash-add');
      children.splice(target<0?children.length:target+1,0,inputs);
    }
    return children;
    }
    const display=section==='home'?ordered(home?[home,...stores.filter(store=>store!==home)]:stores,'stashes').map(store=>{
      const article=document.createElement('article');article.className='crow-stash-card crow-carry-zone';article.dataset.crowStashCard=store.id;
      if(master&&typeof store.remote==='boolean')article.dataset.stashRemote=String(store.remote);
      const content=document.createElement('div');content.className='crow-stash-content';
      const grid=document.createElement('div');grid.className='crow-position-grid';grid.append(...renderCarryZone(store.id));content.append(grid);
      listHeader(article,'stashes',store.id,storeLabel(store)+' · '+crowStoreContents(assets,store.id).length,content,store.id===home?.id?{crowHome:store.id}:{});
      return article;
    }):renderCarryZone(undefined);
    if(section==='home')display.push(...renderCarryZone(undefined,true));
    slots.replaceChildren(...display);
    if(activeSpend)slots.querySelector('[data-crow-spend-quantity]:not(:disabled)')?.focus({preventScroll:true});
    if(activeField) [...slots.querySelectorAll('[data-crow-field]')].find(input=>input.dataset.crowField===activeField&&!input.disabled)?.focus({preventScroll:true});
    if(active)[...slots.querySelectorAll('button')].find(btn=>btn.dataset.crowPackFocus===active&&!btn.disabled)?.focus({preventScroll:true});
  }

  function renderStock() {renderEquipment();}
  function renderRestStatus(){
    const count = crowWornCount({wornItems:worn});
    const blocked = crowRestBlocked({wornItems:worn});
    restStatus.textContent = count
      ? (ru ? 'Магические предметы: ' : 'Magic items: ') + count + '/' + crowWearableLimit +
        (blocked ? (ru ? ' · Отдых недоступен' : ' · Cannot rest') : '')
      : '';
    restStatus.hidden = count === 0 || (playing&&section!=='sheet');

  }
  function renderMiasma() {
    const miasma=miasmaSheetStatus(confirmed,ru);
    miasmaLine.textContent=miasma.expandable?tr('Миазма · Жестокость: ','Miasma · Cruelty: ')+Number(confirmed?.cruelty??0):miasma.status;
    miasmaStatus.hidden=!miasma.expandable;
    miasmaBody.replaceChildren(...miasma.pairs.map(pair=>{
      const row=document.createElement('div');row.className='crow-miasma-effect';
      const label=document.createElement('strong');label.textContent=miasmaLabel(pair,ru);
      const detail=document.createElement('p');detail.textContent=miasmaDetail(pair,ru);row.append(label,detail);
      if(pair===4){const target=document.createElement('small');target.textContent=tr('Объект зависти: ','Jealous target: ')+(carrying?.heroes.find(h=>h.id===confirmed?.miasmaJealousOf)?.name??tr('Уточните у мастера','Ask the GM'));row.append(target);}
      return row;
    }));
    if(miasma.pending){const p=document.createElement('p');p.textContent=tr('Есть преимущество к следующему тесту','Edge pending on next test');miasmaBody.append(p);}
  }

  function refreshSummary() {
    refreshBlessedDuration();
    refreshArmorSummary();
    const background = inputs.get('background').value;
    const current = {...confirmed,speed:inputs.get('speed').valueAsNumber};
    for(const [id] of conditions)current[id]=inputs.get(id).checked?1:0;
    for (let slot=1;slot<=10;slot++) {
      current['wound' + slot] = Number(inputs.get('wound' + slot).value);
    }
    const woundCount=crowWoundCount(current);
    woundAmount.textContent=String(woundCount);aboutWoundsValue.textContent=woundCount+' / '+crowWoundCapacity;
    const {speed, injuredSlots} = crowWalking(current,()=>true,id=>stock.find(row=>row.id===id)?.gear?.width??1);
    summary.textContent = [ru ? 'Лист Crows' : 'Crows sheet', background].filter(Boolean).join(' · ');

    reason.hidden = (playing&&section!=='sheet') || speed === null || !injuredSlots.length;
    speedFieldLink.hidden = (playing&&section!=='sheet') || speed !== null;
    speedReason.hidden = true;
    const slotList=injuredSlots.map(positionName).join(', ');
    reason.textContent=injuredSlots.length===1?tr('· рана: ','· wound: ')+slotList:tr('· раны: ','· wounds: ')+slotList;
    reason.setAttribute('aria-label',tr('Перейти к ране в слоте ','Go to wound in slot ')+slotList);
    speedReason.textContent = injuredSlots.length ? (ru ? 'Раны в занятых слотах: ' : 'Wounds in occupied slots: ')
      + injuredSlots.map(slot=>(ru?'слот ':'#')+positionName(String(slot))).join(', ') : '';
    const active = conditions.filter(([key]) => inputs.get(key).checked);
    summaryConditions.replaceChildren(...active.map(([id,label])=>{const span=document.createElement('span');span.append(crowConditionIcon(id,ru),ru?label:id);return span;}));
    summaryConditions.hidden = playing || active.length === 0;
    renderMiasma();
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
    speedCaption.textContent=tr('Скорость','Speed');speedAmount.textContent=speed??tr('не задана','unset');
    const base=localCrowProfile(confirmed,'speed',ru);
    baseSpeed.textContent=' / '+(base??'—');
    baseSpeed.title=tr('Базовая скорость','Base speed');
    renderRestStatus();
    for(const [key,{display}] of playMaximums){
      const value=localCrowProfile(confirmed,key,ru);
      display.textContent=value??'—';
    }
    refreshCompact();
    renderExpertise();
    const picked=ruleSelections.get('trait');
    const traitId=picked?.ids?.[0]??(confirmed??profile)?.rules?.trait?.[0];
    showRule(traitRule,crowPT3TraitRule(traitId,ru));
    const benefitId=ruleSelections.get('benefit')?.ids?.[0]??(confirmed??profile)?.rules?.benefit?.[0];
    showRule(benefitRule,crowPT3ConnectionReminder(benefitId,ru));
    playReferences.update(confirmed,playing&&section==='sheet',carrying?.id);
  }
  const readStock = rows => rows.filter(row => row.quantity > 0).map(({id,name,quantity,card,gear,containedIn,rationUnits}) =>
    ({id,name,quantity,gear,containedIn,card,rationUnits,category:card?.crowsEquipment ?? crowEquipment(gear,card)?.kind}));
  function refreshWrittenVillage() {
    const linked = Boolean(villageSelection || visibleVillageName);
    // When the map supplies choices, keep the old written value as the
    // unlinked entry in the same selector, not as a second editor.
    writtenVillageLabel.hidden = !villageControls.hidden || linked || ((playing||writtenVillage.readOnly) && !writtenVillage.value);
    writtenVillageCaption.textContent = tr('Деревня','Village');
    if(village.options.length)village.options[0].textContent=writtenVillage.value||tr('Без связи с картой','No map link');
  }
  function setVillageName(name, readOnly = false) {
    writtenVillage.readOnly = readOnly;
    visibleVillageName = name;
    villageStatus.textContent = name ? (ru ? 'Деревня: ' : 'Village: ') + name : '';
    villageStatus.hidden = !name || (playing&&section!=='about') || !villageControls.hidden;
    refreshWrittenVillage();
  }
  const refreshField=event=>{
    const path=event.target?.dataset?.crowField;
    // Wearable input already updates its rest preview. Rebuilding the inventory
    // here removes the active editor from the DOM and commits via focusout.
    if(path&&!path.startsWith('crow.wornItems.'))refreshSummary();
  };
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
        const value = key==='notes'&&playing?crowUnifiedNotes(legacyDescription,crow?.notes,crow?.temporaryEffects):localCrowProfile(crow,key,ru);
        if (input.type === 'checkbox') input.checked = value === 1;
        else input.value = value ?? (input.tagName === 'SELECT' ? '0' : '');
      }
      refreshBlessedDuration();
      setVillageName(villageName);
      renderStock();renderProgression();
    },
    setVillageName,
    setNpcContact(contact,open){
      linkedNpc=contact;linkedNpcLine.replaceChildren();
      if(contact){const img=document.createElement('img');img.src=contact.portrait;img.alt='';img.draggable=false;
        linkedNpcLine.append(img,document.createTextNode(tr('Значимый человек: ','Village contact: ')+contact.name));}
      linkedNpcLine.onclick=()=>{if(contact)open?.(contact);};linkedNpcLine.disabled=!open||!contact;inputs.get('npc').readOnly=Boolean(contact);
      refreshHireling();
    },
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
        progressXP.append(inputs.get('xp').closest('label'));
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
      if(carrying?.id!==model?.id){placesNav.replaceChildren();actionRecord=undefined;actionResult.hidden=true;petCargoAdding=cargoDestination=undefined;const layout=layoutFor(model?.id);collapsed=layout.collapsed;displayOrder=layout.order;petCargoError='';petAdding=false;petStatus='';petRequest=undefined;petDraftForm=undefined;stashDraft=pendingStashSelection=undefined;stashStatus='';draggingEntry=draggingCargo=undefined;magicPicker=false;visibleStore=selectedId=destination=tradeEntry=undefined;adding=spend=linking=false;pendingPlace=undefined;draftName='';draftQty='1';draftItemId=undefined;}
      const fingerprint=model&&JSON.stringify([model.id,model.revision,model.rows,model.dungeonInside,model.stores,model.assets,model.roster?.cargo,model.roster?.cargoStock,model.roster?.petSheets,model.links,model.tradeRecipients,model.heroes.map(h=>[h.id,h.name,h.crow])]);
      carrying=model;refreshBlessedDuration();
      playReferences.update(confirmed,playing&&section==='sheet',carrying?.id);
      if(fingerprint!==carryFingerprint){carryFingerprint=fingerprint;renderMiasma();refreshPack();}
    },
    openStore(storeId) {
      if(!carrying?.stores.some(store=>store.id===storeId))return false;
      visibleStore=storeId;selectedId=destination=undefined;adding=spend=linking=false;showMoveResult('');
      if(playing)showSection('home');
      collapsed.delete('stashes|'+storeId);rememberLayout();refreshCarrying();
      [...slots.querySelectorAll('[data-crow-collapse-id]')].find(x=>x.dataset.crowCollapseId==='stashes|'+storeId)?.focus({preventScroll:true});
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
          const before=key==='notes'?crowUnifiedNotes(previousDescription,previous?.notes,previous?.temporaryEffects):localCrowProfile(previous,key,ru);
          const after=key==='notes'?crowUnifiedNotes(legacyDescription,next?.notes,next?.temporaryEffects):localCrowProfile(next,key,ru);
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
      villageUnavailable.hidden = !villageControls.hidden || !playing;
      villageStatus.hidden=!visibleVillageName||(playing&&section!=='about')||!villageControls.hidden;
      const currentChoice = () => choices.find(choice => choice.id === village.value);
      const refreshLink = () => {openVillage.hidden = !open || !currentChoice();};
      village.onchange = () => {
        villageSelection = village.value;
        refreshLink();
        refreshWrittenVillage();
      };
      refreshLink();
      refreshWrittenVillage();
      openVillage.onclick = () => {
        const choice = currentChoice();
        if (choice) open?.(choice);
      };
    },
    setActionResult(record,open){
      openChat=open;chatShortcut.hidden=!open||!!record?.pendingId;
      if(actionRecord===record)return;
      actionRecord=record;
      actionResult.hidden=!record;actionResult.toggleAttribute('data-crow-cast-pending',!!record?.pendingId);
      actionText.textContent=record?crowItemActivationText(record.activation,record.rolls,ru?'ru':'en'):'';
      if(record?.pendingId&&!record.canEffort)actionText.textContent=actionText.textContent.replace(tr('Выберите: оставить результат или потратить 1 Усилие','Keep the result or spend 1 Effort'),tr('Усилие недоступно. Завершите заклинание','Effort unavailable. Finish the casting'));
      if(carrying)refreshCarrying();
    },
    setStock(rows) {
      const next = readStock(rows);
      if (JSON.stringify(stock) === JSON.stringify(next)) return;
      stock = next;
      renderStock();
      if(playing)refreshSummary();
    },
    setProgression(act){progressAct=act;renderProgression();},
    setReferenceAction(act){referenceAct=act;playReferences.update(confirmed,playing&&section==='sheet',carrying?.id);},
    setDisabled(next,inlineAllowed=false) {
      const carryingChanged=disabled!==next;
      disabled = next;
      renderProgression();
      playReferences.update(confirmed,playing&&section==='sheet',carrying?.id);
      speedFieldLink.disabled = disabled;
      armor.disabled = disabled;
      village.disabled = disabled;
      openVillage.disabled = disabled;
      for (const input of inputs.values()) input.disabled = disabled&&!inlineAllowed;
      refreshBlessedDuration();
      refreshCompact();
      for(const picker of rulePickers)picker.disabled=disabled&&!inlineAllowed;
      renderExpertise();
      for (const {count} of wearableControls.values()) count.disabled = disabled || Number(count.max) === 0;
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
        if(key==='notes'&&playing){
          if(input.value===(crowUnifiedNotes(legacyDescription,profile?.notes,profile?.temporaryEffects)??''))continue;
          // Only an explicit note edit retires the hidden legacy field. A
          // profile read or unrelated save must not discard old manual text.
          delete updated.temporaryEffects;
        }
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
