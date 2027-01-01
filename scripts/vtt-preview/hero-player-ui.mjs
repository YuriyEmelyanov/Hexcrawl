import {bindCrowPace,isCrowPace,canRetryCrowPace,crowPaceSatisfied,isCrowRoleCommand,canRetryCrowRole,crowRoleSatisfied,canRetryCrowRestRequest,isCrowRestRequest,restRequestSatisfied,isCrowRestDraftChoice,bindCrowRestDraftChoice,canRetryCrowRestDraftChoice,isCrowRoleRoll,canRetryCrowRoleRoll,bindCrowRestRequest,isLocalStashCreate,bindLocalStashCreate,canRetryLocalStashCreate,isCrowRestCancel,bindCrowRestCancel,canRetryCrowRestCancel,bindLocalStashTransfer,canRetryLocalStashTransfer} from './command-retry.mjs';
import {sameCrowActivationInputs,sameClassicActivationInputs,sameClassicBasicInputs} from './crow-activation-retry.mjs';
import {createHeroIdentity,revealHeroTab,heroAvatarImage,mountHeroAvatarPicker} from './hero-identity.mjs';
import {bindCrowCreateMenuLayout, bindCrowEditActions, bindCrowMobileEdit, syncCrowEditActions} from './crow-mobile-edit.mjs';
import {createInventoryPanel} from './inventory-ui.mjs';
import {createCrowSheet, focusCrowName,readCrowHeroFile} from './crow-sheet.mjs';
import {bindCrowInline,crowInlineValue,crowInlinePersonalizable,crowInlineChange,crowSaveIntent, crowSheetChanges} from './crow-sheet-edit.mjs';

export function setupHeroAccess(path, headers, fragment, {
  heroAccessFile, isHeroAccessToken, newHeroAccess, readHeroAccessFile, readVttHeroInvitation,
  request: requestRoom, selfRegistration = false, roomIdentity, onPlayer, onChatAccess, mountRoster, mountClassicStock, classicCardBundle, readClassicCardBundle, openCharacters, backToMap, openChat, openVillage, openNpc, onBattleHeroes
}) {
  const get = id => document.getElementById(id);
  const panel = get('player-heroes');
  const fileInput = get('hero-access-file');
  const accessLabel = get('open-hero-access-file');
  accessLabel.addEventListener('click', () => fileInput.click());
  const exportButton = get('hero-access-export');
  const form = get('assigned-hero-form');
  const cardsList = get('assigned-heroes');
  const name = get('assigned-hero-name');
  const description = get('assigned-hero-description');
  const identity = get('hero-player-name');
  const createButton = get('create-assigned-hero');
  let ru = document.documentElement.lang !== 'en';
  const tr = (r, e) => ru ? r : e;
  if (!ru) {
    panel.querySelector(':scope > summary').textContent = 'My heroes';
    cardsList.setAttribute('aria-label', 'Hero cards');
    get('assigned-heroes-empty').textContent = 'The GM has not assigned any heroes yet.';
    createButton.textContent = 'Create hero';
    name.closest('label').firstChild.textContent = 'Name';
    description.closest('label').firstChild.textContent = 'Description';
    get('cancel-assigned-hero').textContent = 'Cancel';
    get('assigned-hero-share-player').closest('label').firstChild.textContent = 'Share with';
    get('share-assigned-hero').textContent = 'Grant access';
    exportButton.textContent = 'Save access JSON';
    accessLabel.textContent = 'Open access JSON';
  }
  const generateButton = document.createElement('button');
  generateButton.type = 'button';
  generateButton.hidden = true;
  createButton.after(generateButton);
  const rosterTitle=document.createElement('header');rosterTitle.className='crow-roster-title';
  const rosterHeading=document.createElement('h3');
  const createMenu=document.createElement('div');createMenu.className='crow-create-menu';
  const createToggle=document.createElement('button');createToggle.type='button';createToggle.className='crow-create-toggle';
  const creation=document.createElement('div');creation.className='controls crow-add-options';creation.hidden=true;
  const archiveSection=document.createElement('div');archiveSection.className='controls crow-add-options';archiveSection.hidden=true;
  const restoreMenu=document.createElement('button');restoreMenu.type='button';
  const restoreBack=document.createElement('button');restoreBack.type='button';
  const archiveNotice=document.createElement('small');archiveNotice.setAttribute('role','status');
  createMenu.append(createToggle,creation,archiveSection);creation.append(generateButton,createButton,restoreMenu);
  rosterTitle.append(rosterHeading);cardsList.before(rosterTitle);
  const rosterStrip=document.createElement('div');rosterStrip.hidden=rosterStrip.inert=true;
  cardsList.before(rosterStrip);rosterStrip.append(cardsList,createMenu);
  bindCrowCreateMenuLayout(createMenu);
  const rosterActions=document.createElement('div');rosterActions.className='crow-roster-actions';rosterActions.hidden=true;
  rosterStrip.append(rosterActions);
  const classicTabButtons=new Map();let revealedClassicTab;
  const activeTab=document.createElement('span');activeTab.className='crow-active-hero';
  const activeButton=document.createElement('button');activeButton.type='button';activeButton.className='secondary';
  const renameButton=document.createElement('button');renameButton.type='button';renameButton.className='crow-edit-value';
  activeTab.append(activeButton);cardsList.append(activeTab);
  let rosterMenu='closed';
  function showRosterMenu(mode,focus=false){
    rosterMenu=mode;
    creation.hidden=mode!=='add';archiveSection.hidden=mode!=='archive';
    createToggle.setAttribute('aria-expanded',String(mode!=='closed'));
    if(focus){
      const target=mode==='add'?creation.querySelector('button:not([disabled])'):
        mode==='archive'?archiveSection.querySelector('button:not([disabled])'):createToggle;
      target?.focus({preventScroll:true});
    }
  }
  createToggle.onclick=event=>showRosterMenu(rosterMenu==='closed'?'add':'closed',event.detail===0);
  restoreMenu.onclick=()=>{archiveNotice.textContent='';showRosterMenu('archive',true);};
  restoreBack.onclick=()=>showRosterMenu('add',true);
  creation.addEventListener('click',event=>{if(heroShell()&&event.target.closest('button')&&event.target!==restoreMenu&&event.target!==restoreBack)showRosterMenu('closed',false);});
  createMenu.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&rosterMenu!=='closed'){event.stopPropagation();showRosterMenu('closed',true);}
  });

  const heroSearch = document.createElement('input');
  heroSearch.type = 'search';
  heroSearch.placeholder = tr('Найти героя', 'Find hero');
  heroSearch.setAttribute('aria-label',heroSearch.placeholder);
  heroSearch.hidden = true;
  rosterStrip.before(heroSearch);
  heroSearch.addEventListener('input',renderCards);
  const portableButtons=document.createElement('div');portableButtons.className='controls crow-portable-controls';
  portableButtons.hidden=portableButtons.inert=true;
  const portableInput=document.createElement('input');portableInput.type='file';portableInput.accept='application/json,.json';portableInput.hidden=true;
  const portableOpen=document.createElement('button');portableOpen.type='button';
  const portableSave=document.createElement('button');portableSave.type='button';portableSave.className='crow-roster-icon-export';
  const trash=document.createElement('button');trash.type='button';trash.className='crow-roster-icon-trash';
  const trashPanel=document.createElement('div');trashPanel.className='crow-archive-actions';trashPanel.hidden=true;
  const archiveButton=document.createElement('button');archiveButton.type='button';
  const archiveCancel=document.createElement('button');archiveCancel.type='button';
  const archiveError=document.createElement('small');archiveError.setAttribute('role','status');
  trashPanel.append(archiveButton,archiveCancel,archiveError);
  trash.onclick=()=>{trashPanel.hidden=!trashPanel.hidden;archiveError.textContent='';trash.setAttribute('aria-expanded',String(!trashPanel.hidden));};
  archiveCancel.onclick=()=>{trashPanel.hidden=true;trash.setAttribute('aria-expanded','false');trash.focus();};
  const portableRetry=document.createElement('button');portableRetry.type='button';portableRetry.hidden=true;
  const portableStatus=document.createElement('p');portableStatus.setAttribute('role','status');portableStatus.hidden=true;
  creation.insertBefore(portableOpen,createButton);
  portableButtons.append(portableRetry,portableInput,portableStatus);
  const undoEditor=document.createElement('button');undoEditor.type='button';undoEditor.className='crow-roster-icon-undo';
  undoEditor.textContent='↶';undoEditor.hidden=true;undoEditor.dataset.manualHeroUndo='';
  // Keep the focusout editor from racing a just-pressed undo.
  undoEditor.onpointerdown=event=>event.preventDefault();
  undoEditor.onclick=()=>{
    if(busy||!currentCard||newCardId)return;
    const live=cards.find(card=>card.id===currentCard.id);
    if(live?.manualUndoRevision!==live?.revision)return;
    const active=document.activeElement;
    // Do not discard an uncommitted editor just to undo a confirmed action.
    // draftEdited is not evidence of this: it may remain true after blur saved.
    if(inline.hasDraft(live.id)||(active?.matches('input:not([type=checkbox]),textarea,select')&&
       (form.contains(active)||classicIdentityHost.contains(active)))){
      notify(tr('Сначала завершите текущую правку.','Finish the current edit first.'));return;
    }
    void submitAction({kind:'undo-manual-hero-edit',id:live.id,cardRevision:live.revision},
      data=>{draftEdited=false;applyProjection(data);},tr('Правка уже изменилась.','The edit is no longer current.'),tr('Не удалось отменить правку.','Could not undo the edit.'),true);
  };
  rosterActions.append(undoEditor,portableSave,trash);
  rosterStrip.after(trashPanel,portableButtons);
  const credentials=document.createElement('details');
  const credentialsTitle=document.createElement('summary');credentials.append(credentialsTitle);
  const credentialsAnchor=document.createComment('hero-access-controls');
  const settings=selfRegistration?get('vtt-panel-settings'):undefined;
  exportButton.before(credentialsAnchor,credentials);credentials.hidden=true;
  if(settings){
    credentialsTitle.textContent=tr('Доступ игрока','Player access');
    credentials.append(exportButton,accessLabel,fileInput);
    settings.append(credentials);credentials.hidden=false;
  }
  const saveButton = get('save-assigned-hero');
  const cancelButton = get('cancel-assigned-hero');
  const controllers = get('assigned-hero-controllers');
  const shareForm = get('assigned-hero-share');
  const sharePlayer = get('assigned-hero-share-player');
  const shareButton = get('share-assigned-hero');
  const status = get('hero-player-status');
  const cachePrefix = 'hex-vtt-hero-access:v1:';
  const legacyCacheKey = cachePrefix + path;
  const cacheKey = selfRegistration && roomIdentity ? cachePrefix + 'host:' + roomIdentity : legacyCacheKey;
  const pendingKey = cacheKey + ':pending';
  const registrationKey = cacheKey + ':registration';
  let token;
  let pending;
  let replacePending;
  let registration;
  let pendingCheck = 0;
  let authorized = false;
  let crows = false, classicShell=false;
  const heroShell=()=>crows||classicShell;
  let cards = [];
  let player;
  let players = [];
  let assignments = {};
  let inventoryRows = [],classicInventory,dungeonLights;
  let inventoryRecipients = [],inventoryTradeRecipients=[];
  let rosterView, expedition;
  let currentCard;
  let archivedHeroCards=[];
  let removalCard;
  let heroVillages=[],actionRecords=[];
  let portablePending;
  let originalCard;
  let newCardId;
  let pendingCrowId;
  let busy = false;
  let generation = 0;
  let revision = -1;
  let displayedWorld;
  const notify = message => {status.textContent = message; status.hidden = !message;};
  const loadingText=()=>tr('Загружаем персонажей…','Loading characters…');
  const inventoryHost = document.createElement('div');
  const crowProfile = document.createElement('div');
  crowProfile.hidden = true;
  form.insertBefore(crowProfile,description.closest('label'));
  const identityEditor = document.createElement('details');
  identityEditor.className = 'crow-identity-edit';
  const identitySummary = document.createElement('summary');
  identitySummary.textContent = tr('Имя и описание','Name and description');
  identityEditor.append(identitySummary);
  const nameLabel = name.closest('label'), descLabel = description.closest('label');
  let editingName=false;
  const showNameEditor=(show,focus=false)=>{
    editingName=show;nameLabel.hidden=!show;renameButton.hidden=show;
    if(focus)name.focus({preventScroll:true});
  };
  renameButton.onclick=()=>showNameEditor(true,true);
  name.addEventListener('input',()=>{if(editingName)draftEdited=true;});
  name.addEventListener('blur',()=>{
    if(editingName&&name.value.trim()===cards.find(card=>card.id===currentCard?.id)?.name)showNameEditor(false);
  });
  name.dataset.crowField='name';description.dataset.crowField='description';descLabel.classList.add('crow-description');

  let pendingEdit, disposeMobileEdit,mobileMode;
  function editAction(base,change) {
    const currentRevision = cards.find(card => card.id === base.id)?.revision ?? base.revision;
    pendingEdit = crowSaveIntent(pendingEdit,base.id,currentRevision,change);
    return {kind:'edit-assigned-hero',id:base.id,cardRevision:pendingEdit.revision,requestId:pendingEdit.id,crowChange:change,manualHeroEdit:true};
  }

  const villageTitle=card=>card?.villageNames?.[ru?'ru':'en']??card?.villageName;
  let crowSheet,crowAvatar;
  let loadedCard;
  let loadedNewCardId;
  let loadedPlaying;
  const parkedDrafts = new Map();
  let paperDraft;
  let draftEdited = false;
  const needsActions = () => !crows || Boolean(newCardId) || draftEdited;
  form.addEventListener('input', event => {
    if (event.target instanceof Element && event.target.closest('.crow-position-pack')) return;
    draftEdited = true;
    if (crows&&newCardId) syncCrowEditActions(form,true);
  });
  const inline=bindCrowInline(panel,()=>{
    if(!crows||newCardId||!currentCard||!authorized)return;
    const card=cards.find(entry=>entry.id===currentCard.id);
    if(!card)return;
    return {id:card.id,revision:card.revision,ru,
      value:path=>path==='crow.villageId'?card.villageChoiceId??null:crowInlineValue(card,path,ru),personalizable:path=>crowInlinePersonalizable(card,path),change:(path,value)=>crowSheet?.inlineChange(card,path,value)??crowInlineChange(card,card.crow,path,value),
      allowed:id=>authorized&&cards.some(entry=>entry.id===id),
      cancel:(path,value)=>{
        if(path==='name'){name.value=value??'';showNameEditor(false);renameButton.focus({preventScroll:true});}
      },
      send:(id,intent,changes)=>submitAction({kind:'edit-assigned-hero',id,cardRevision:intent.revision,requestId:intent.id,crowChange:changes,manualHeroEdit:true},data=>{
        if(!form.contains(document.activeElement)&&document.activeElement!==name)draftEdited=false;
        if(currentCard?.id===id&&name.value.trim()===changes.values.name)showNameEditor(false);
        applyProjection(data);
      },'','',true)};
  });
  window.addEventListener('vtt-locale-change',e=>{
    if(e.detail!=='ru'&&e.detail!=='en')return;
    if(ru===(e.detail==='ru'))return;
    const prior=crowSheet?.read();
    if(currentCard&&draftEdited)currentCard={...currentCard,crow:prior};
    if(newCardId&&prior)paperDraft=readDraft();
    const loading=!authorized&&status.textContent===loadingText();
    ru=e.detail==='ru';crowSheet=loadedCard=undefined;
    if(loading)notify(loadingText());
    renderCards();
  });
  function readDraft() {
    return {...currentCard,id:currentCard?.id ?? newCardId,
      name:name.value,description:description.value,crow:crowSheet?.read()};
  }
  function parkDraft() {
    if (!crows || !draftEdited) return;
    const saved = readDraft();
    if (newCardId) paperDraft = saved;
    else if (currentCard) parkedDrafts.set(currentCard.id,{draft:saved, original:originalCard});
  }
  function canRecoverVillageDraft(card) {
    if (!draftEdited || !card || originalCard?.id !== card.id ||
        originalCard.readOnlyFields?.includes('village') || !card.readOnlyFields?.includes('village')) return false;
    // Rebase only a village-only change. Other remote edits still require conflict review.
    const {village, ...otherFields} = originalCard.crow ?? {version:1,edition:'PT3'};
    return originalCard.name === card.name && originalCard.description === card.description &&
      JSON.stringify(otherFields) === JSON.stringify(card.crow ?? {});
  }
  const classicIdentityHost=document.createElement('div');classicIdentityHost.className='crow-play-sheet classic-hero-identity';classicIdentityHost.hidden=true;
  let classicIdentity;
  form.after(classicIdentityHost,inventoryHost);
  const inventory = createInventoryPanel(inventoryHost, action =>
    submitAction(action, applyProjection, '', ''));
  const classicHost=document.createElement('div');classicHost.className='classic-play-inventory';
  inventoryHost.after(classicHost);
  const classicSlots=mountClassicStock?.(classicHost);
  const roster = mountRoster?.(action => submitAction({...action,revision}, applyProjection, '', ''));

  function renderInventory() {
    crowSheet?.setStock(inventoryRows.filter(row => row.holder === currentCard?.id));
    crowSheet?.setInventory(crows&&currentCard?{id:currentCard.id,rows:inventoryRows,stores:expedition?.stores??[],assets:expedition?.assets??[],heroes:cards,roster:rosterView,tradeRecipients:inventoryTradeRecipients,revision,dungeonLights,dungeonInside:expedition?.dungeonInside,lightAct:action=>submitAction(action,applyProjection,'','',true),
      act:action=>submitAction(action,applyProjection,'',''),petAct:action=>submitAction(action,applyProjection,'',''),
      stashAct:action=>submitAction({kind:'expedition',...action,revision},applyProjection,'','')}:undefined);
    crowSheet?.setActionResult(actionRecords.find(record=>record.heroId===currentCard?.id),openChat);
    const useClassic=Boolean(classicSlots&&classicShell&&classicInventory);
    classicSlots?.update(useClassic&&currentCard?{hero:currentCard.id,holders:classicInventory,revision,disabled:busy,recipients:inventoryRecipients,
      language:document.documentElement.lang === 'en' ? 'en' : 'ru',
      openChat,expedition:action=>submitAction({kind:'expedition',...action,revision},applyProjection,'','',true),
      submit:action=>submitAction(action,applyProjection,'','',true)}:undefined);
    inventory.update({enabled:!crows && !useClassic && selfRegistration && authorized, disabled:busy,
      language:document.documentElement.lang === 'en' ? 'en' : 'ru', revision,
      hero:currentCard && inventoryRecipients.find(holder => holder.id === currentCard.id),
      recipients:inventoryRecipients, rows:inventoryRows});
    renderRoster();
  }
  function renderRoster(){
    roster?.update(authorized && expedition ? {expedition:{...expedition,dungeonInside:Boolean(expedition.dungeonInside||displayedWorld?.dungeonInside)},roster:rosterView,cards,canCreateHero:selfRegistration&&!newCardId,pendingMovement:displayedWorld?.proposal!=null,partyHeroes:expedition.heroes,disabled:busy,classicFolio:classicShell,current:currentCard?.id,campRows:crows?inventoryRows:undefined,campRecipients:crows?inventoryTradeRecipients:undefined} : undefined);
  }

  function readCache(key = cacheKey) {
    try {return localStorage.getItem(key);} catch {return null;}
  }

  function readCachedAccess() {
    const saved = readCache();
    return isHeroAccessToken(saved) ? saved : readCache(legacyCacheKey);
  }

  function cacheAccess(value) {
    try {
      localStorage.setItem(cacheKey, value);
      if (cacheKey !== legacyCacheKey && localStorage.getItem(legacyCacheKey) === value) {
        localStorage.removeItem(legacyCacheKey);
      }
    } catch {
      notify(tr('Браузер не сохранил доступ. Сохраните JSON для повторного входа.', 'The browser could not save access. Save the access JSON to rejoin.'));
    }
  }

  function forgetCachedAccess(access) {
    try {
      for (const key of new Set([cacheKey, legacyCacheKey])) {
        if (localStorage.getItem(key) === access) localStorage.removeItem(key);
      }
    } catch {
      // The room still rejects the invalid access key.
    }
  }

  function rememberPending(access) {
    pending = access;
    try {
      if (access) sessionStorage.setItem(pendingKey, access);
      else sessionStorage.removeItem(pendingKey);
    } catch {
      // The current page can still retry while open.
    }
  }

  function clearRegistration(access) {
    if (registration === access) registration = undefined;
    try {
      if (localStorage.getItem(registrationKey) === access) localStorage.removeItem(registrationKey);
    } catch {
      // Registration still works within the current page.
    }
  }

  async function prepareRegistration() {
    const {token: fresh} = await newHeroAccess();
    const prepare = () => {
      const cached = readCachedAccess();
      if (isHeroAccessToken(cached)) return {access:cached, registered:true};
      const inFlight = readCache(registrationKey);
      if (isHeroAccessToken(inFlight)) return {access:inFlight, registered:false};
      try {localStorage.setItem(registrationKey, fresh);} catch {
        // Use the same in-memory token for retries if storage is unavailable.
      }
      return {access:fresh, registered:false};
    };
    return navigator.locks ? navigator.locks.request(registrationKey, prepare) : prepare();
  }

  function renderSharing() {
    const controlling = selfRegistration && currentCard && player && assignments[currentCard.id];
    const names = controlling ? players.filter(entry => controlling.includes(entry.id)).map(entry => entry.name) : [];
    controllers.hidden = heroShell() || names.length === 0;
    controllers.textContent = names.length ? tr('Управляют: ', 'Controlled by: ') + names.join(', ') : '';
    const candidates = controlling&&!currentCard?.crow?.hirelingProfile&&!currentCard?.classicCompanion ? players.filter(entry => !controlling.includes(entry.id)) : [];
    const selected = sharePlayer.value;
    sharePlayer.replaceChildren(new Option(tr('Выберите игрока', 'Choose a player'), ''),
      ...candidates.map(entry => new Option(entry.name, entry.id)));
    sharePlayer.value = candidates.some(entry => entry.id === selected) ? selected : '';
    if(classicShell&&settings&&shareForm.parentElement!==credentials)credentials.append(shareForm);
    shareForm.hidden = candidates.length === 0;
    sharePlayer.disabled = busy;
    shareButton.disabled = busy || !sharePlayer.value;
  }

  function selectCard(card,keyboard=false,trigger) {
        const sameCard = card.id === currentCard?.id;
        if (heroShell() && sameCard && !canRecoverVillageDraft(card)) {
          return;
        }
        if (!sameCard) {parkDraft();identityEditor.open=false;editingName=false;}
        const parked = !sameCard && parkedDrafts.get(card.id);
        const recovered = sameCard && canRecoverVillageDraft(card) && readDraft();
        if (recovered?.crow) delete recovered.crow.village;
        parkedDrafts.delete(card.id);
        draftEdited = Boolean(parked || recovered);
        newCardId = undefined;
        originalCard = parked ? parked.original : card;
        currentCard = recovered ? {...card,name:recovered.name,description:recovered.description,crow:recovered.crow}
          : parked?.draft || card;
        if (!recovered) loadedCard = undefined;
        name.value = currentCard.name;
        description.value = currentCard.description;
        notify(recovered ? tr('Остальные правки остались в форме. Проверьте их и сохраните героя.',
          'Your other changes are still in the form. Review them and save the hero.') : '');
        renderCards();
  }
  window.addEventListener('crows-open-hero',event => {
    const detail=event.detail;
    const card=crows&&cards.find(entry=>entry.id===(typeof detail==='string'?detail:detail?.id));
    if(!card||busy)return;
    openCharacters?.();
    selectCard(card);
    if(typeof detail!=='string')crowSheet?.openStore(detail.storeId);
  });
  function renderCards() {
    exportButton.hidden = !authorized;
    rosterStrip.hidden=rosterStrip.inert=!authorized;
    credentialsTitle.textContent=tr('Доступ игрока','Player access');
    exportButton.textContent=tr('Сохранить JSON доступа','Save access JSON');
    accessLabel.textContent=tr('Открыть JSON доступа','Open access JSON');
    if(heroShell()&&exportButton.parentElement!==credentials){
      if(settings)settings.append(credentials);
      credentials.hidden=false;credentials.open=false;credentials.append(exportButton,accessLabel,fileInput);
    }else if(!heroShell()&&authorized&&exportButton.parentElement===credentials){
      credentialsAnchor.after(exportButton,accessLabel,fileInput,credentials);credentials.hidden=true;
    }
    const portableClassic=classicShell&&classicCardBundle&&readClassicCardBundle;
    portableButtons.hidden=portableButtons.inert=!(crows||portableClassic)||!authorized||!selfRegistration;
    rosterActions.hidden=!heroShell()||!authorized||!selfRegistration||!currentCard||Boolean(newCardId);
    if(rosterActions.hidden||removalCard!==currentCard?.id){trashPanel.hidden=true;trash.setAttribute('aria-expanded','false');}
    removalCard=currentCard?.id;
    const undoCard=currentCard&&cards.find(card=>card.id===currentCard.id);
    undoEditor.hidden=rosterActions.hidden||!undoCard||undoCard.manualUndoRevision!==undoCard.revision;
    undoEditor.disabled=busy;undoEditor.title=tr('Отменить правку','Undo last edit');
    undoEditor.setAttribute('aria-label',undoEditor.title);
    trash.hidden=!!currentCard?.villageNpcPortrait;trash.disabled=archiveButton.disabled=busy;
    trash.setAttribute('aria-label',crows?tr('Управление удалением персонажа','Manage character removal'):tr('Архивировать персонажа','Archive character'));
    trash.title=tr('Архивировать персонажа','Archive character');
    archiveButton.textContent=tr('Убрать в архив','Move to archive');
    archiveCancel.textContent=tr('Отменить','Cancel');
    restoreMenu.textContent=tr('Вернуть из архива','Restore from archive');restoreMenu.disabled=busy;
    restoreBack.textContent=tr('Назад','Back');
    archiveSection.replaceChildren(...(archivedHeroCards.length?archivedHeroCards.map(card=>{
      const button=document.createElement('button');button.type='button';button.textContent=card.name;button.disabled=busy;
      button.onclick=async()=>{
        archiveNotice.textContent='';
        const result=await submitAction({kind:'restore-crow-hero',id:card.id,revision},data=>{
          applyProjection(data);
          const live=cards.find(entry=>entry.id===card.id);
          if(live){showRosterMenu('closed',false);selectCard(live);}
        },'','',true);
        if(!result)archiveNotice.textContent=tr('Не удалось вернуть персонажа.','Could not restore the character.');
      };
      return button;
    }):[Object.assign(document.createElement('small'),{textContent:tr('Архив пуст.','The archive is empty.')})]),
      restoreBack,archiveNotice);
    portableOpen.hidden=!(crows||portableClassic);portableSave.hidden=portableOpen.hidden||Boolean(currentCard?.crow?.hirelingProfile||currentCard?.classicCompanion);restoreMenu.hidden=!heroShell();
    portableOpen.disabled=portableSave.disabled=portableRetry.disabled=busy;
    portableOpen.textContent=tr('Загрузить','Load');
    portableSave.setAttribute('aria-label',tr('Выгрузить героя','Export character'));
    portableSave.title=classicShell?tr('Выгрузить карточку персонажа','Export character card'):tr('Выгрузить персонажа','Export character');
    portableRetry.textContent=tr('Повторить загрузку','Retry import');
    portableInput.setAttribute('aria-label',tr('Файл персонажа','Character file'));
    rosterHeading.textContent=tr('Персонажи','Characters');
    createToggle.setAttribute('aria-label',tr('Добавить персонажа','Add character'));
    createToggle.textContent=heroShell()&&!cards.length?tr('Добавить персонажа','Add character'):'+';
    createToggle.disabled=busy;
    rosterHeading.hidden=!heroShell();
    createToggle.hidden=!heroShell();
    if(!heroShell())showRosterMenu(authorized?'add':'closed');
    heroSearch.setAttribute('aria-label',tr('Найти героя','Find hero'));
    heroSearch.placeholder=tr('Найти героя','Find hero');
    nameLabel.firstChild.textContent=tr('Имя','Name');
    descLabel.firstChild.textContent=tr('Описание','Description');

    accessLabel.disabled = fileInput.disabled = busy;
    identity.hidden = !player;
    identity.textContent = player ? tr('Вы: ', 'You: ') + player.name : '';
    createButton.hidden = !selfRegistration || !authorized || Boolean(newCardId);
    createButton.disabled = busy;
    createButton.textContent = crows ? tr('Добавить вручную', 'Add manually') : classicShell?tr('Новый персонаж','New character'):tr('Создать героя','Create hero');
    generateButton.hidden = createButton.hidden || !crows;
    createMenu.hidden=createButton.hidden;
    identity.hidden=heroShell()||identity.hidden;
    generateButton.disabled = busy;
    generateButton.textContent = pendingCrowId && !busy
      ? (ru ? 'Повторить генерацию' : 'Retry generation') : (ru ? 'Сгенерировать' : 'Generate');
    heroSearch.hidden = !heroShell() || cards.length <= 4;
    if (heroSearch.hidden) heroSearch.value = '';
    const query = heroSearch.value.trim().toLocaleLowerCase();
    rosterStrip.className=classicShell?'crow-hero-strip classic-hero-strip':heroShell()?'crow-hero-strip':'';
    cardsList.classList.toggle('crow-hero-tabs',heroShell());
    if(!classicShell) {
      cardsList.querySelectorAll(':scope > button').forEach(button=>button.remove());
      classicTabButtons.clear();
    }
    const visibleCards=cards.filter(card=>currentCard?.id===card.id||card.name.toLocaleLowerCase().includes(query));
    if(classicShell)for(const [id,button] of classicTabButtons) {
      if(!visibleCards.some(card=>card.id===id)){button.remove();classicTabButtons.delete(id);}
    }
    const playing=Boolean(crows&&currentCard&&!newCardId);
    activeTab.hidden=!playing;
    if(!playing){delete activeButton.dataset.crowHeroTab;activeButton.removeAttribute("aria-pressed");}
    if((!playing||!crowSheet)&&nameLabel.parentElement!==form){form.insertBefore(nameLabel,crowProfile);nameLabel.hidden=false;}
    (classicShell?visibleCards:cards.filter(card=>playing&&card.id===currentCard.id||card.name.toLocaleLowerCase().includes(query))).forEach((card,index)=>{
      const active=playing&&currentCard.id===card.id;
      const button=active?activeButton:(classicShell?classicTabButtons.get(card.id):undefined)??document.createElement('button');
      if(classicShell)classicTabButtons.set(card.id,button);
      button.type='button';button.className='secondary';button.textContent=card.name;button.disabled=busy;
      if(heroShell()){button.dataset.crowHeroTab=card.id;button.prepend(heroAvatarImage(card));}
      button.setAttribute('aria-pressed',String(currentCard?.id===card.id));
      button.onclick=event=>selectCard(card,event.detail===0,button);
      if(active){
        activeTab.style.order=String(index);
        renameButton.setAttribute('aria-label',tr('Переименовать','Rename'));
        renameButton.textContent=card.name;
        renameButton.disabled=busy;
      }else{button.style.order=String(index);if(button.parentElement!==cardsList)cardsList.append(button);}
    });
    if(classicShell&&revealedClassicTab!==currentCard?.id){
      revealedClassicTab=currentCard?.id;
      revealHeroTab(cardsList,classicTabButtons.get(revealedClassicTab));
    }
    get('assigned-heroes-empty').hidden = crows||!authorized||selfRegistration||cards.length>0;
    if(crows)get('assigned-heroes-empty').textContent=tr('Пока нет персонажей.','No characters yet.');
    form.hidden = (!currentCard||classicShell) && !newCardId;
    inventoryHost.classList.toggle('classic-play-inventory',classicShell);
    if (classicShell && currentCard && !newCardId) {
      classicIdentity??=createHeroIdentity(classicIdentityHost,(card,key,value)=>submitAction(
        {kind:'edit-assigned-hero',id:card.id,cardRevision:card.revision,card:{name:card.name,description:card.description,[key]:value},manualHeroEdit:true},
        applyProjection,'','',true),section=>classicSlots?.setSection(section));
      classicIdentity.update(cards.find(card=>card.id===currentCard.id),ru,busy);
    } else if(classicIdentity) {
      classicIdentity.update(undefined,ru,busy);
      classicIdentityHost.replaceChildren();
      classicIdentity=undefined;
    }
    if (crows && !form.hidden) {
      const nextMode=Boolean(newCardId);
      if(mobileMode!==nextMode){disposeMobileEdit?.();disposeMobileEdit=undefined;mobileMode=nextMode;}
      disposeMobileEdit ??= bindCrowMobileEdit(form,nextMode);
    } else if (disposeMobileEdit) {
      disposeMobileEdit();
      disposeMobileEdit = undefined;
    }
    nameLabel.classList.toggle('crow-inline-name',playing);
    name.setAttribute('aria-label',playing?tr('Изменить имя','Edit name'):tr('Имя','Name'));
    if(crows)descLabel.remove();
    else if(descLabel.parentElement!==form)form.insertBefore(descLabel,crowProfile);
    if (form.hidden) name.value = description.value = '';
    name.disabled = description.disabled = busy&&!playing;
    saveButton.disabled=busy;
    saveButton.textContent = newCardId ? tr('Создать героя', 'Create hero') : tr('Сохранить героя', 'Save hero');
    cancelButton.hidden = !newCardId;
    cancelButton.disabled = busy;
    crowProfile.hidden = !crows || form.hidden;
    if (crowProfile.hidden) {
      if (crowSheet) crowProfile.replaceChildren();
      crowAvatar=undefined;
      crowSheet = loadedCard = loadedNewCardId = undefined;
    } else {
      if (!crowSheet||loadedPlaying!==playing) {
        const last=loadedPlaying===playing?crowProfile.dataset.folioSection:undefined;
        loadedPlaying=playing;loadedCard=undefined;loadedNewCardId=undefined;
        crowAvatar=undefined;
        crowSheet=createCrowSheet(crowProfile,ru);crowProfile.className='crow-play-sheet';
        crowSheet.folio(playing);
        if(last)crowSheet.setSection(last);
      }
      crowSheet.folio(playing);
      if(playing){
        if(nameLabel.parentElement!==crowSheet.identitySlot)crowSheet.identitySlot.append(renameButton,nameLabel);
        crowAvatar??=mountHeroAvatarPicker(crowSheet.identitySlot,(card,_key,value)=>{
          const command=editAction(card,{values:{avatarId:value},positions:{}});
          return submitAction(command,data=>{if(pendingEdit?.id===command.requestId)pendingEdit=undefined;applyProjection(data);},'','',true);
        });
        crowAvatar.update(cards.find(card=>card.id===currentCard.id),ru,busy);
        showNameEditor(editingName);
      }

      if (loadedCard !== currentCard || loadedNewCardId !== newCardId) {
        const sameCard = Boolean(currentCard && loadedCard?.id === currentCard.id);
        loadedCard = currentCard;
        loadedNewCardId = newCardId;
        const profile = currentCard?.crow ?? (paperDraft?.id === newCardId ? paperDraft?.crow : undefined);
        crowSheet.load(profile,inventoryRows.filter(row => row.holder === currentCard?.id),villageTitle(currentCard),sameCard,originalCard?.description);
      }
      const liveCard = cards.find(card => card.id === currentCard?.id);
      if (liveCard) crowSheet.setConfirmed(liveCard.crow,liveCard.description);
      crowSheet.setVillages(heroVillages.map(village=>({...village,name:village.names?.[ru?'ru':'en']??village.name})),
        openVillage,playing?(liveCard?.villageChoiceId??''):undefined);
      crowSheet.setVillageName(villageTitle(liveCard), liveCard?.readOnlyFields?.includes('village'));
      crowSheet.setNpcContact(liveCard?.villageNpcContact,openNpc);
      crowSheet.setProgression(liveCard?change=>submitAction({kind:'crow-progression',id:liveCard.id,
        cardRevision:cards.find(card=>card.id===liveCard.id)?.revision??liveCard.revision,
        requestId:crypto.randomUUID(),...change},applyProjection,'','',true):undefined);
      crowSheet.setReferenceAction(liveCard?referenceId=>submitAction({kind:'crow-play-reference',id:liveCard.id,referenceId,revision,requestId:crypto.randomUUID()},applyProjection,'','',true):undefined);
      crowSheet.setDisabled(busy,playing);
    }
    if(playing) form.querySelector(':scope > .controls').hidden=true;
    else syncCrowEditActions(form,needsActions());
    renderSharing();
    renderInventory();
    inline.refresh();
  }

  async function request(access, action, onConflict) {
    const response = await requestRoom('/state?view=heroes', {
      headers:{...headers, 'x-vtt-hero-access':access, ...(action && {'content-type':'application/json'})},
      ...(action && {method:'POST', body:JSON.stringify(action)}),
      signal:AbortSignal.timeout(4500)
    });
    if (response.status === 404 && !selfRegistration) return {authorized:false, cards:[], revision:0};
    if (response.status === 409 && action) {
      const problem=await response.json().catch(()=>null);
      onConflict?.(problem?.code);
      if (action.kind === 'register-hero-player' && problem?.code === 'room-changed') {
        throw new Error('Hero registration is waiting for another room update');
      }
      return null;
    }
    if (!response.ok) throw new Error('Hero access unavailable');
    const data = await response.json();
    return action?.kind==='import-crow-hero' ? {...data.view,importedHeroId:data.importedHeroId} : action ? data.view : data;
  }

  function applyProjection(data, resetDraft = false) {
    if (!data.authorized) {
      portablePending=undefined;portableRetry.hidden=true;
      const attempted = token;
      token = undefined;
      forgetCachedAccess(attempted);
      authorized = false;
      crows = classicShell = false;
      onChatAccess?.(undefined);
      cards = [];
      archivedHeroCards=[];showRosterMenu('closed');
      heroVillages=[];actionRecords=[];
      if (player) onPlayer?.(null);
      player = undefined;
      players = [];
      assignments = {};
      inventoryRows = [];classicInventory=undefined;dungeonLights=undefined;
      inventoryRecipients = [];inventoryTradeRecipients=[];
      rosterView = expedition = undefined;
      currentCard = undefined;
      newCardId = undefined;
      pendingCrowId = undefined;
      parkedDrafts.clear();
      paperDraft = undefined;
      draftEdited = false;
      renderCards();
      onBattleHeroes?.();
      notify(tr('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.', 'Hero access is invalid. Open a new personal link or an access JSON file.'));
      return;
    }
    if (data.revision < revision) return;
    revision = data.revision;
    authorized = true;
    if (resetDraft) {
      currentCard = undefined;
      newCardId = undefined;
      pendingCrowId = undefined;
      parkedDrafts.clear();
      paperDraft = undefined;
      draftEdited = false;
    }
    const allowedIds = new Set(data.cards.map(card => card.id));
    for (const id of parkedDrafts.keys()) if (!allowedIds.has(id)) parkedDrafts.delete(id);
    if (currentCard && !allowedIds.has(currentCard.id)) {
      const wasArchived=classicShell&&data.archivedHeroCards?.some(card=>card.id===currentCard.id);
      if(wasArchived){
        const index=cards.findIndex(card=>card.id===currentCard.id);
        currentCard=data.cards.find(card=>card.id===cards[index+1]?.id)
          ??data.cards.find(card=>card.id===cards[index-1]?.id)??data.cards[0];
      }else{
        currentCard=undefined;
        notify(tr('Назначение этой карточки изменилось.', 'Access to this card has changed.'));
      }
      draftEdited=false;
    }
    const nextPlayers = data.players ?? [];
    const nextAssignments = data.assignments ?? {};
    const nextCrows = data.crows === true, nextClassic=data.classicHeroShell===true;
    const nextVillages=data.heroVillages??[];
    const nextArchive=data.archivedHeroCards??[];
    const changed = resetDraft || exportButton.hidden || crows !== nextCrows || classicShell!==nextClassic || JSON.stringify(cards) !== JSON.stringify(data.cards) ||
      JSON.stringify(player) !== JSON.stringify(data.player) || JSON.stringify(players) !== JSON.stringify(nextPlayers) ||
      JSON.stringify(assignments) !== JSON.stringify(nextAssignments)||JSON.stringify(heroVillages)!==JSON.stringify(nextVillages)||JSON.stringify(archivedHeroCards)!==JSON.stringify(nextArchive);
    cards = data.cards;
    heroVillages=nextVillages;actionRecords=data.crowItemActivations??[];
    archivedHeroCards=nextArchive;
    crows = nextCrows;classicShell=nextClassic;
    if (player?.id !== data.player?.id) onPlayer?.(data.player?.id ?? null);
    player = data.player;
    players = nextPlayers;
    assignments = nextAssignments;
    inventoryRows = data.inventory ?? [];classicInventory=data.classicInventory;dungeonLights=data.dungeonLights;
    if (heroShell() && currentCard && !draftEdited) {
      const confirmed = cards.find(card => card.id === currentCard.id);
      if (confirmed && confirmed.revision !== currentCard.revision) {
        originalCard = currentCard = confirmed;
        name.value = confirmed.name;
        description.value = confirmed.description;
      }
    }
    inventoryRecipients = data.inventoryRecipients ?? [];inventoryTradeRecipients=data.inventoryTradeRecipients??[];
    rosterView = data.roster; expedition=data.expedition;
    if (changed) renderCards();
    else renderInventory();
    onBattleHeroes?.();
  }

  async function connect(access, replaceInvalid = false) {
    const attempt = ++generation;
    pendingCheck = attempt;
    rememberPending(access);
    replacePending = replaceInvalid;
    onChatAccess?.(access);
    try {
      const data = await request(access);
      if (attempt !== generation) return;
      rememberPending(undefined);
      if (!data.authorized) {
        forgetCachedAccess(access);
        if (access === token) applyProjection(data);
        else {
          onChatAccess?.(authorized ? token : undefined, player?.id);
          notify(tr('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.', 'Hero access is invalid. Open a new personal link or an access JSON file.'));
        }
        if (replaceInvalid) {
          clearRegistration(access);
          void startRegistration();
        }
        return;
      }
      const switchedAccess = token !== access;
      token = access;
      revision = -1;
      notify('');
      applyProjection(data, switchedAccess);
      onChatAccess?.(access,data.player?.id);
      cacheAccess(access);
      if (registration) clearRegistration(registration);
    } catch {
      if (attempt === generation) notify(tr('Не удалось проверить доступ к героям. Ожидаем подключения.', 'Hero access could not be verified. Waiting for the connection.'));
    } finally {
      if (pendingCheck === attempt) pendingCheck = 0;
    }
  }

  async function register(access) {
    const attempt = ++generation;
    pendingCheck = attempt;
    onChatAccess?.(access);
    try {
      const data = await request(access, {kind:'register-hero-player'});
      if (attempt !== generation) return;
      if (!data?.authorized) {
        clearRegistration(access);
        notify(tr('Не удалось получить доступ к созданию героев.', 'Could not get permission to create heroes.'));
        return;
      }
      token = access;
      revision = -1;
      notify('');
      applyProjection(data, true);
      onChatAccess?.(access,data.player?.id);
      cacheAccess(access);
      clearRegistration(access);
    } catch {
      if (attempt === generation) notify(tr('Ожидаем подключения к игре…', 'Waiting to connect to the game…'));
    } finally {
      if (pendingCheck === attempt) pendingCheck = 0;
    }
  }

  async function startRegistration() {
    const attempt = generation;
    try {
      const {access, registered} = await prepareRegistration();
      if (attempt !== generation) return;
      if (registered) {
        token = access;
        void connect(access, true);
      } else {
        registration = access;
        void register(access);
      }
    } catch {
      if (attempt === generation) notify(tr('Не удалось получить доступ к созданию героев.', 'Could not get permission to create heroes.'));
    }
  }

  function readInvitation(hash) {
    const {token, remainingHash} = readVttHeroInvitation(hash);
    if (token !== null) {
      const url = new URL(location.href);
      url.hash = remainingHash;
      history.replaceState(history.state, '', url.href);
    }
    return token;
  }
  const invitation = readInvitation(fragment);
  const cached = readCachedAccess();
  try {
    const savedPending = sessionStorage.getItem(pendingKey);
    if (isHeroAccessToken(savedPending)) pending = savedPending;
  } catch {
    // The verified token and link still work if session storage is disabled.
  }
  if(selfRegistration)notify(loadingText());
  panel.hidden = false;
  // Reissued invitations can navigate within the existing room document.
  window.addEventListener('hashchange', () => {
    const next = readInvitation(location.hash.slice(1));
    if (next === null) return;
    panel.open = true;
    if (isHeroAccessToken(next)) void connect(next);
    else notify(tr('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.', 'Hero access is invalid. Open a new personal link or an access JSON file.'));
  });
  const access = isHeroAccessToken(invitation) ? invitation : pending ?? cached;
  if (invitation !== null && !isHeroAccessToken(invitation)) {
    rememberPending(undefined);
    panel.open = true;
    notify(tr('Доступ к героям недействителен. Откройте новую личную ссылку или JSON доступа.', 'Hero access is invalid. Open a new personal link or an access JSON file.'));
  } else if (isHeroAccessToken(access)) {
    panel.open = true;
    // Retry a failed first network read in the same tab. Persist only verified access.
    token = access;
    void connect(access, selfRegistration && invitation === null && access === cached);
  } else if (selfRegistration && invitation === null) {
    void startRegistration();
  }

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const access = file.size <= 2048 && readHeroAccessFile(JSON.parse(await file.text()), path);
      if (access) {
        await connect(access);
        return;
      }
    } catch {
      // JSON access files are small and belong to this specific room.
    }
    notify(tr('Выберите JSON доступа к героям этой комнаты.', 'Select a hero access JSON file for this room.'));
  });

  function portableNotice(message) {
    portableStatus.textContent=message;portableStatus.hidden=!message;
  }
  async function sendPortable(){
    if(!heroShell()||!selfRegistration||!authorized||busy||!portablePending)return;
    const pending=portablePending;
    portableRetry.hidden=true;
    portableNotice('');
    const outcome=await submitAction(pending.kind==='create-player-hero'?{...pending,revision}:pending,data=>{
      applyProjection(data);
      const imported=cards.find(card=>card.id===(pending.id??data.importedHeroId));
      if(imported)selectCard(imported);
    },'','',true);
    if(pending!==portablePending)return;
    if(outcome===undefined){
      portableRetry.hidden=false;
      portableNotice(tr('Загрузка не подтверждена.','Import not confirmed.'));
    }else{
      portablePending=undefined;
      portableNotice(outcome?tr('Персонаж загружен.','Character imported.'):
        tr('Не удалось загрузить персонажа. Проверьте файл и доступ.','Could not import the character. Check the file and access.'));
    }
  }
  archiveButton.onclick=async()=>{
    if(!currentCard||busy)return;
    const id=currentCard.id;
    archiveError.textContent='';
    const result=await submitAction({kind:'archive-crow-hero',id,revision},data=>{
      applyProjection(data);notify('');trashPanel.hidden=true;createToggle.focus({preventScroll:true});
    },'','',true);
    if(!result)archiveError.textContent=crows
      ?tr('Не удалось архивировать. Проверьте транспорт и груз.','Could not archive. Check transport and cargo.')
      :tr('Не удалось архивировать персонажа.','Could not archive the character.');
  };
  portableOpen.onclick=()=>portableInput.click();
  portableInput.onchange=async()=>{
    const file=portableInput.files?.[0];
    portableInput.value='';
    if(!file)return;
    if(classicShell&&readClassicCardBundle){
      let card;
      try{
        const list=file.size<=48*1024&&readClassicCardBundle(JSON.parse(await file.text()))?.cards;
        if(list?.length===1)card=list[0];
      }catch{}
      if(!card||!authorized){portableNotice(tr('Выберите JSON одной карточки персонажа.','Choose a single character card JSON.'));return;}
      if(portablePending?.kind==='create-player-hero'&&JSON.stringify(portablePending.card)!==JSON.stringify(card)){
        portableNotice(tr('Сначала повторите предыдущую загрузку.','Retry the previous import first.'));return;
      }
      portablePending??={kind:'create-player-hero',id:crypto.randomUUID(),card};
      await sendPortable();
      return;
    }
    const access=token,bundle=await readCrowHeroFile(file);
    if(token!==access||!authorized)return;
    if(bundle===undefined){
      portableNotice(tr('Выберите файл персонажа Crows PT3, не JSON доступа.','Choose a Crows PT3 character file, not an access JSON.'));
      return;
    }
    portablePending={kind:'import-crow-hero',requestId:crypto.randomUUID(),bundle};
    await sendPortable();
  };
  portableRetry.onclick=()=>void sendPortable();
  portableSave.onclick=async()=>{
    if(!selfRegistration||!authorized||!token||!currentCard||busy)return;
    if(classicShell&&classicCardBundle){
      const card=cards.find(row=>row.id===currentCard.id);if(!card)return;
      const blob=new Blob([JSON.stringify(classicCardBundle([card]))],{type:'application/json'});
      const url=URL.createObjectURL(blob),link=document.createElement('a');
      link.href=url;link.download='hexcrawl-character-card.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      return;
    }
    if(!crows)return;
    const access=token,id=currentCard.id;
    try{
      const response=await requestRoom('/state?view=heroes',{
        method:'POST',headers:{...headers,'x-vtt-hero-access':access,'content-type':'application/json'},
        body:JSON.stringify({kind:'export-crow-hero',id}),signal:AbortSignal.timeout(4500)
      });
      if(!response.ok)throw new Error('Unavailable');
      const data=await response.blob();
      if(token!==access||!authorized||!cards.some(card=>card.id===id))return;
      const url=URL.createObjectURL(data),link=document.createElement('a');
      link.href=url;link.download='crows-hero.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch{portableNotice(tr('Персонаж недоступен для выгрузки.','Character is unavailable for export.'));}
  };

  exportButton.addEventListener('click', () => {
    if (!token || !authorized) return;
    const source = new Blob([JSON.stringify(heroAccessFile(path, token))], {type:'application/json'});
    const url = URL.createObjectURL(source);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'hexcrawl-hero-access.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  createButton.addEventListener('click', () => {
    if (!authorized || busy || newCardId) return;
    parkDraft();
    newCardId = paperDraft?.id ?? crypto.randomUUID();
    currentCard = undefined;
    name.value = paperDraft?.name ?? '';
    description.value = paperDraft?.description ?? '';
    draftEdited = Boolean(paperDraft);
    notify('');
    renderCards();
    name.focus();
  });

  generateButton.addEventListener('click', event => {
    if (!crows || !selfRegistration || !authorized || busy || newCardId) return;
    parkDraft();
    const id = pendingCrowId ?? crypto.randomUUID();
    pendingCrowId = id;
    notify('');
    const unconfirmed = ru ? 'Сохранение героя не подтверждено. Повторите попытку.'
      : 'Hero creation is unconfirmed. Try again.';
    const keyboard = event.detail === 0;
    void submitAction({kind:'create-player-hero', id, generateCrow:true, ru}, data => {
      const generated = data.cards.find(entry => entry.id === id);
      if (generated) {
        pendingCrowId = undefined;
        draftEdited = false;
        originalCard = currentCard = generated;
        name.value = generated.name;
        description.value = generated.description;
        notify('');
      } else notify(unconfirmed);
      applyProjection(data);
    }, unconfirmed, unconfirmed).then(saved => {
      if(saved&&keyboard&&currentCard?.id===id){crowSheet?.setSection('about');showNameEditor(true);focusCrowName(name,generateButton);}
    });
  });

  cancelButton.addEventListener('click', () => {
    newCardId = undefined;
    paperDraft = undefined;
    draftEdited = false;
    notify('');
    renderCards();
    (heroShell()?createToggle:createButton).focus();
  });

  async function submitAction(action, apply, conflict, unavailable,inline=false) {
    if (!authorized || !token || busy) return inline?false:undefined;
    const access = token;
    const attempt = ++generation;
    const beforeExpedition=expedition,beforeCards=cards,roleWorld=displayedWorld;
    action=bindCrowPace(bindLocalStashCreate(bindCrowRestCancel(bindCrowRestRequest(bindCrowRestDraftChoice(action,beforeExpedition),beforeExpedition,displayedWorld),beforeExpedition),beforeExpedition,displayedWorld),beforeExpedition);
    action=bindLocalStashTransfer(action,beforeExpedition,displayedWorld,inventoryRows);
    const classicInventoryAction=action.kind.startsWith('classic-inventory-')||action.kind==='classic-use-item';
    const inventoryAction = action.kind.startsWith('inventory-');
    const rosterAction = action.kind.startsWith('roster-');
    busy = true;
    renderCards();
    try {
      let replayedTransport=false,conflictCode;
      const data = await request(access, action,code=>{conflictCode=code;}).catch(error => {
        if (action.kind!=='crow-progression' && !inventoryAction && !classicInventoryAction && !rosterAction && action.kind!=='crow-activate-item' && action.kind!=='crow-combat-action' && action.kind!=='crow-play-reference' && action.kind!=='crow-resolve-pack' && action.kind!=='import-crow-hero' && !action.crowChange && action.generateCrow !== true) throw error;
        if (attempt !== generation || access !== token) return;
        // The host may have committed the action before its response was lost.
        // Replay the original command, including its ID and revision.
        replayedTransport=true;
        return request(access, action).catch(replayError=>{
          // Import has a server receipt keyed by the original request ID.
          // One final authoritative replay resolves two lost acknowledgements
          // automatically, without creating a second copy.
          if(action.kind!=='import-crow-hero'||attempt!==generation||access!==token)throw replayError;
          return request(access,action);
        });
      });
      if (attempt !== generation || access !== token) return;
      if (data?.authorized) {
        apply(data);
        return true;
      }
      else if (data) applyProjection(data);
      else {
        if(!isCrowPace(action)&&!isCrowRestRequest(action)&&!isCrowRestDraftChoice(action)&&!isCrowRoleRoll(action))notify(conflict);
        const fresh = await request(access);
        if (attempt !== generation || access !== token) return;
        if(fresh?.authorized&&(crowPaceSatisfied(action,beforeExpedition,fresh.expedition)||restRequestSatisfied(action,beforeExpedition,fresh.expedition))){apply(fresh);return true;}
        // Only deterministic role assignments may rebase twice: two distinct
        // owners can race again between a fresh GET and the first retry.
        // Recheck the original actor/role, day, targets and context every
        // time; never retry an uncertain transport or a different rejection.
        if(!replayedTransport&&conflictCode==='room-changed'&&isCrowRoleCommand(action)){
          let latest=fresh,previousRevision=action.revision;
          for(let retries=0;latest?.authorized&&latest.revision>previousRevision;retries++){
            if(attempt!==generation||access!==token)return;
            if(crowRoleSatisfied(action,beforeExpedition,latest.expedition,roleWorld)){notify('');apply(latest);return true;}
            if(retries>=2||!canRetryCrowRole(action,beforeExpedition,latest.expedition,roleWorld))break;
            previousRevision=latest.revision;
            let retryCode;
            const retried=await request(access,{...action,revision:previousRevision},code=>{retryCode=code;});
            if(attempt!==generation||access!==token)return;
            if(retried?.authorized){notify('');apply(retried);return true;}
            latest=await request(access).catch(()=>latest);
            if(attempt!==generation||access!==token)return;
            if(retryCode!=='room-changed')break;
          }
          if(attempt===generation&&access===token){notify(conflict);applyProjection(latest??fresh);}
          return inline?false:undefined;
        }
        if(!replayedTransport&&conflictCode==='room-changed'&&fresh.authorized&&fresh.revision>action.revision&&(canRetryCrowPace(action,beforeExpedition,fresh.expedition)||canRetryCrowRoleRoll(action,beforeExpedition,fresh.expedition,beforeCards,fresh.cards)||canRetryCrowRestRequest(action,beforeExpedition,fresh.expedition)||canRetryCrowRestDraftChoice(action,beforeExpedition,fresh.expedition)||canRetryLocalStashCreate(action,beforeExpedition,fresh.expedition)||canRetryCrowRestCancel(action,beforeExpedition,fresh.expedition))){
          const retried=await request(access,{...action,revision:fresh.revision});
          if(attempt!==generation||access!==token)return;
          if(retried?.authorized){notify('');apply(retried);return true;}
          // A second race or invalid choice is definitive: refresh, don't replay.
          const latest=await request(access).catch(()=>fresh);
          if(attempt===generation&&access===token){notify(conflict);applyProjection(latest??fresh);}
          return inline?false:undefined;
        }
        if(isCrowPace(action)||isCrowRestRequest(action)||isCrowRestDraftChoice(action)||isCrowRoleRoll(action))notify(conflict);
        if (!replayedTransport&&fresh.authorized&&fresh.revision>action.revision&&
            (['crow-activate-item','crow-combat-action'].includes(action.kind)&&sameCrowActivationInputs(action.id,cards,inventoryRows,fresh.cards,fresh.inventory)||
             action.kind==='classic-use-item'&&(action.basicActionId? sameClassicBasicInputs(action.heroId,cards,fresh.cards):sameClassicActivationInputs(action.entryId,cards,classicInventory,fresh.cards,fresh.classicInventory)))) {
          const retried=await request(access,{...action,revision:fresh.revision});
          if(attempt!==generation||access!==token)return;
          if(retried?.authorized){notify('');apply(retried);return true;}
          applyProjection(retried??fresh);return inline?false:undefined;
        }
        if ((inventoryAction||action.kind.startsWith('classic-inventory-')) && fresh.authorized && fresh.revision > action.revision &&
            !(['inventory-add','inventory-replenish'].includes(action.kind)&&(beforeExpedition?.dungeonInside||fresh.expedition?.dungeonInside)) &&
            (action.stashBasis===undefined||!replayedTransport&&conflictCode==='room-changed'&&canRetryLocalStashTransfer(action,beforeExpedition,fresh.expedition,inventoryRows,fresh.inventory)) &&
            (inventoryAction?JSON.stringify(fresh.inventory) === JSON.stringify(inventoryRows)
              :JSON.stringify(fresh.classicInventory) === JSON.stringify(classicInventory)) &&
            JSON.stringify(fresh.inventoryRecipients) === JSON.stringify(inventoryRecipients)) {
          // Other room actions can advance the revision without changing this inventory form.
          const retried = await request(access, {...action, revision:fresh.revision});
          if (attempt !== generation || access !== token) return;
          if (retried?.authorized) {
            apply(retried);
            return true;
          }
          applyProjection(retried ?? fresh);
          return;
        }
        // The host may have saved the action before the first response was lost.
        const created = action.kind === 'create-player-hero' && fresh.cards.some(card => card.id === action.id);
        const granted = action.kind === 'grant-hero-control' && fresh.assignments?.[action.id]?.includes(action.playerId);
        if (fresh.authorized && (created || granted)) {
          apply(fresh);
          return true;
        }
        else {
          applyProjection(fresh);
          if (action.kind === 'edit-assigned-hero' && canRecoverVillageDraft(cards.find(card => card.id === action.id))) {
            notify(tr('Карточка изменилась. Деревня теперь связана с картой. Скопируйте свой текст, если он нужен. Выберите героя снова, чтобы оставить остальные правки.',
              'The card changed. The village is now linked to the map. Copy your text if needed. Select the hero again to keep your other changes.'));
          }
        }
      }
      if(inline)return false; // a reply, not a transport timeout, rejected the operation
    } catch {
      // A transport failure is unconfirmed, not a server rejection. The
      // inline editor relies on undefined to retry the same operation ID.
      if(attempt===generation&&access===token&&isCrowRestRequest(action)){
        const fresh=await request(access).catch(()=>undefined);
        if(attempt===generation&&access===token&&fresh?.authorized&&restRequestSatisfied(action,beforeExpedition,fresh.expedition)){apply(fresh);return true;}
      }
      if (attempt === generation) notify(unavailable);
    } finally {
      busy = false;
      renderCards();
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if ((heroShell()&&!newCardId)||(!currentCard&&!newCardId)||!syncCrowEditActions(form,needsActions()))return;
    const profile = crowSheet?.read();
    const card = {name:name.value, description:description.value, ...(profile && {crow:profile})};
    const creating = Boolean(newCardId);
    const action = creating ? {kind:'create-player-hero', id:newCardId, card}
      : crows && originalCard?.id === currentCard.id ? editAction(originalCard,crowSheetChanges(originalCard,card))
      : {kind:'edit-assigned-hero', id:currentCard.id, cardRevision:currentCard.revision, card,manualHeroEdit:true};
    void submitAction(action, data => {
      newCardId = undefined;
      if (creating) paperDraft = undefined;
      parkedDrafts.delete(action.id);
      if (pendingEdit?.id === action.requestId) pendingEdit = undefined;
      draftEdited = false;
      originalCard = currentCard = creating || data.crows
        ? data.cards.find(entry => entry.id === action.id) : undefined;
      if (currentCard) {
        name.value = currentCard.name;
        description.value = currentCard.description;
      }
      notify('');
      applyProjection(data);
    }, creating ? tr('Не удалось создать героя.', 'Could not create the hero.')
      : crows ? tr('Правка не сохранена. Проверьте доступ и введённые значения.', 'Edit not saved. Check access and the entered values.')
      : tr('Карточка изменилась или доступ отозван. Выберите её снова, чтобы открыть сохранённую версию.', 'The card changed or access was revoked. Select it again to open the saved version.'),
    tr('Не удалось сохранить карточку. Введённый текст остался в форме.', 'Could not save the card. Your changes are still in the form.'));
  });

  sharePlayer.addEventListener('change', () => {shareButton.disabled = busy || !sharePlayer.value;});
  shareForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!currentCard || !sharePlayer.value) return;
    void submitAction({kind:'grant-hero-control', id:currentCard.id, playerId:sharePlayer.value}, data => {
      notify('');
      applyProjection(data);
    }, tr('Не удалось выдать доступ. Проверьте текущий список управляющих.', 'Could not grant access. Check the current list of controllers.'), tr('Не удалось выдать доступ к герою.', 'Could not grant hero access.'));
  });

  async function followAssignments() {
    if (pending && !busy && !pendingCheck) {
      await connect(pending, replacePending);
    } else if (registration && !busy && !pendingCheck) {
      await register(registration);
    } else if (token && !busy && !pendingCheck) {
      const attempt = generation;
      const access = token;
      try {
        const projection = await request(access);
        if (attempt === generation && access === token && !busy) {
          const previous = authorized;
          applyProjection(projection);
          if (!previous && authorized) {
            notify('');
            cacheAccess(access);
          }
        }
      } catch {
        // Keep the active draft until a server response confirms an access change.
      }
    }
    setTimeout(followAssignments, 700);
  }
  setTimeout(followAssignments, 700);
  const activeAccess = () => authorized ? token : undefined;
  // Only a displayed, settled map view binds a camp intent. Nothing here
  // changes roster ownership, and no private map data is added to the hero view.
  activeAccess.observeWorld = next => { const changed=Boolean(displayedWorld?.dungeonInside)!==Boolean(next?.dungeonInside)||(displayedWorld?.proposal!=null)!==(next?.proposal!=null);displayedWorld=next&&{position:!!next.position,routeBasis:next.routeBasis,proposal:next.proposal,dungeonInside:next.dungeonInside,weather:next.weather??null};if(changed)renderRoster(); };
  // Reuse the same authorization-scoped hero projection and command path as the sheet.
  activeAccess.battleContext = () => authorized ? {cards, inventory:inventoryRows, classicInventory, revision,actionRecords} : undefined;
  activeAccess.battleHeroAction = command => {
    if (!authorized || !token || !command || !['crow-activate-item','crow-combat-action','edit-assigned-hero','inventory-set-defense','classic-use-item'].includes(command.kind)) return false;
    return submitAction(command,applyProjection,tr('Карточка изменилась. Повторите действие.','The card changed. Try again.'),tr('Действие не подтверждено.','Action not confirmed.'),true);
  };
  return activeAccess;
}
