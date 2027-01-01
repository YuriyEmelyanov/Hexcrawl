import {DUNGEON_TURN_MINUTES,dungeonTurn} from './dungeon-clock.mjs';
import {isRouteCommand,canRetryRoute,isRelocateCommand,captureRelocation,canKeepRelocation,relocationCommandFields,canRetryRelocation} from './command-retry.mjs';
export function setupRoomView({
  setupHeroAccess, bindVttEffectResize, poiTypeLabel = label => label,
  canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
  visibleVttCalendarParts, toggleVttCalendarPart, makePlayerArchive, readPlayerArchive, playerArchiveFrame,
  createMapPng, terrainNames, geometry, createRoomArtwork, pointPictogram, roomRoute, routePositions, vectors, terrainTextures,
  clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff,
  isVttWeatherId, VTT_WEATHER, VTT_WEATHER_ICON_VIEWBOX, VTT_WEATHER_CHOICES, weatherChoices, weatherEffect, weatherPresentation, visibleVttWeatherParts, toggleVttWeatherPart, heroAccess, catalog,
  roomPath = location.pathname, master = location.pathname === '/master', request = fetch, joiningStatus, updateCompendium, mountBattle
}) {
  const {HEX_SIZE, toPixel, hexPoints, getHexWidth} = geometry;
  let language = document.documentElement.lang === 'en' ? 'en' : 'ru';

  const modeLabels = {
    classic: 'Classic',
    knave: 'Classic · Knave 2e',
    crows: 'Classic · Crows (Cornath)',
    mythic: 'Mythic Bastionland'
  };
  const get = id => document.getElementById(id);
  const map = get('map');
  // Guest camera navigation is local, never a room command or a tab change.
  const recenter = !master ? document.createElement('button') : undefined;
  if (recenter) {
    recenter.type = 'button'; recenter.className = 'vtt-map-recenter'; recenter.hidden = true;
    recenter.innerHTML = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M14 2v6m0 12v6M2 14h6m12 0h6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="14" cy="14" r="2.5" fill="currentColor"/></svg>';
    map.parentElement.append(recenter);
  }
  const inspector = !master ? document.createElement('div') : undefined;
  if (inspector) {
    inspector.className = 'vtt-map-inspector'; inspector.hidden = true;
    map.parentElement.append(inspector);
  }
  const position = get('position');
  const weather = get('weather');
  const weatherControls = get('weather-controls');
  const weatherParts = [...weatherControls.querySelectorAll('[data-vtt-weather-part]')];
  const weatherEditor = get('weather-editor');
  const weatherSummary = get('weather-summary');
  const weatherValue = get('weather-value');
  const weatherRoll = get('weather-roll');
  const weatherGuestSummary=get('weather-guest-summary'),weatherGuestDetail=get('weather-guest-detail'),weatherMasterDetail=get('weather-master-detail');
  let choiceMode;
  function updateWeatherChoices(crows){
    if(choiceMode===crows)return;choiceMode=crows;
    while(weatherValue.options.length>1)weatherValue.remove(1);
    for(const id of weatherChoices(crows))weatherValue.add(new Option(VTT_WEATHER[id][language],id));
  }
  updateWeatherChoices(false);
  weatherGuestSummary?.addEventListener('click',event=>{if(!weatherGuestDetail.textContent)event.preventDefault();});
  for(const control of [weather,weatherEditor])control.addEventListener('keydown',event=>{if(event.key==='Escape'&&control.open){event.preventDefault();event.stopPropagation();control.open=false;control.querySelector('summary')?.focus({preventScroll:true});}});
  const progress = get('progress');
  const connectionStatus = get('vtt-connection-status') ?? progress;
  const confirm = get('confirm');
  const cancel = get('cancel');
  const movement = get('movement');
  const relocate = get('relocate');
  const relocationPanel = get('relocation');
  const confirmRelocation = get('confirm-relocation');
  let relocation;
  const calendarSummary = get('calendar-summary');
  const dungeonSummaries=[get('dungeon-summary'),get('dungeon-battle-summary')].filter(Boolean);
  for(const node of dungeonSummaries){
    // All dynamic values are assigned below via DOM APIs, never HTML.
    node.innerHTML='<div class="vtt-dungeon-readout"><svg viewBox="0 -4 28 38" height="31" width="26" aria-hidden="true"><path d="M3 30H25L22 33H6Z" fill="currentColor"/><rect x="9" width="10" rx="1" stroke="currentColor"/><path data-wick stroke="currentColor" stroke-width="1.2"/><path data-flame fill="#e2aa5d" stroke="#ae7442" stroke-width=".7"/></svg><div><small data-dungeon-number></small><strong data-dungeon-remaining role="timer"></strong><small data-dungeon-paused role="status"></small></div></div>';
  }
  let dungeonDisplay,dungeonInside=false,dungeonResting=false,dungeonReceipt=0,dungeonInterval;
  function paintDungeon(){
    const dt=dungeonTurn(dungeonDisplay,performance.now()-dungeonReceipt);
    for(const node of dungeonSummaries){
      node.hidden=!dt&&!dungeonInside;
      if(!dt||dungeonResting){node.querySelector('[data-dungeon-number]').textContent=dungeonResting?(language==='ru'?'Отдых в подземелье':'Dungeon rest'):language==='ru'?'Подземелье':'Dungeon';node.querySelector('[data-dungeon-remaining]').textContent='';node.querySelector('[data-dungeon-paused]').textContent='';node.querySelector('svg').style.display='none';continue;}
      node.querySelector('svg').style.display='';
      node.dataset.dungeonTurn=String(dt.number);node.dataset.dungeonDuration=String(dungeonDisplay.durationMinutes??DUNGEON_TURN_MINUTES);node.dataset.dungeonRunning=String(dt.running);node.dataset.dungeonComplete=String(dt.complete);
      node.querySelector('[data-dungeon-number]').textContent=(language==='ru'?'Ход ':'Turn ')+dt.number;
      node.querySelector('[data-dungeon-remaining]').textContent=dt.remaining;
      node.querySelector('[data-dungeon-paused]').textContent=dt.running?'':dt.complete?(language==='ru'?'Ход окончен':'Turn ended'):(language==='ru'?'Пауза':'Paused');
      const top=30-18*dt.fraction,candle=node.querySelector('rect');
      candle.setAttribute('y',top);candle.setAttribute('height',30-top);candle.setAttribute('fill',dt.fraction*(dungeonDisplay.durationMinutes??DUNGEON_TURN_MINUTES)<1?'#ca7860':'#efe0a5');
      node.querySelector('[data-wick]').setAttribute('d','M14 '+top+'v-3');
      const flame=node.querySelector('[data-flame]');flame.setAttribute('d',!dt.complete?'M14 '+(top-4)+'c-6 -3 -1 -7 0 -11c1 4 6 8 0 11Z':'');flame.setAttribute('opacity',dt.running?'1':'.6');
    }
  }
  function updateDungeon(display,inside=false,resting=false){
    dungeonInside=inside;dungeonResting=resting;dungeonDisplay=display;dungeonReceipt=performance.now();paintDungeon();
    if(dungeonInterval){clearInterval(dungeonInterval);dungeonInterval=undefined;}
    if(display?.running&&dungeonTurn(display))dungeonInterval=setInterval(paintDungeon,200);
  }

  const publicEffects = get('public-effects');
  const effectSummary = publicEffects.querySelector('summary');
  const effectsLabel = () => language === 'ru' ? 'Эффекты' : 'Effects';
  function relabelEffects() {
    publicEffects.setAttribute('aria-label', effectsLabel());
    publicEffects.querySelector('section').setAttribute('aria-label', effectsLabel());
    get('close-public-effects').setAttribute('aria-label', language === 'ru' ? 'Закрыть эффекты' : 'Close effects');
    const resize = get('resize-public-effects');
    resize.title = language === 'ru' ? 'Изменить размер окна эффектов' : 'Resize effects window';
    resize.setAttribute('aria-label', resize.title);
  }
  relabelEffects();
  const effectList = publicEffects.querySelector('[data-vtt-active-effects]');
  const effectArchive = publicEffects.querySelector('.vtt-effect-archive');
  const archivedEffectList = effectArchive.querySelector('[data-vtt-archived-effects]');
  const resetPublicEffects = () => {
    publicEffects.open = false;
    effectArchive.open = false;
  };
  const closePublicEffects = () => {
    resetPublicEffects();
    effectSummary.focus();
  };
  bindVttEffectResize(get('resize-public-effects'));
  get('close-public-effects').addEventListener('click', closePublicEffects);
  publicEffects.addEventListener('toggle', () => {
    if (!publicEffects.open) effectArchive.open = false;
  });
  publicEffects.addEventListener('keydown', event => {
    if (event.key === 'Escape' && publicEffects.open) closePublicEffects();
  });
  const widgetSettings = get('widget-settings');
  const calendarParts = [...widgetSettings.querySelectorAll('[data-calendar-part]')];
  for (const input of calendarParts) input.addEventListener('change', () => {
    const calendar = toggleVttCalendarPart(readVttCalendar(view?.calendar), input.dataset.calendarPart);
    if (calendar) void action('set-calendar', {calendar});
  });
  const join = get('join');
  const rotateLink = get('rotate-link');
  const closeAccess = get('close-access');
  const key = ({q, r}) => `${q},${r}`;
  const renderMap = createRoomArtwork(geometry, terrainTextures, id => Object.hasOwn(catalog, id) ? catalog[id] : undefined);
  const pointName = point => point?.fields?.name ?? poiTypeLabel(point?.label);
  // Localise the display copy only. Archives and host state stay unchanged.
  const drawRoomMap = (snapshot, options) => renderMap(snapshot.pois?.length ? {
    ...snapshot, pois: snapshot.pois.map(point => ({...point, label:poiTypeLabel(point.label)}))
  } : snapshot, options);
  const onboard = location.hash.slice(1);
  const params = new URLSearchParams(location.search);
  const announceLiveResume = master && onboard && params.get('restored') === 'latest';
  const editorMapSaveFailed = master && onboard && params.get('local-save') === 'map-failed';
  const saveWarning = get('save-warning');
  if (editorMapSaveFailed) saveWarning.textContent = 'Не удалось сохранить карту в браузере.';
  if (editorMapSaveFailed || (master && onboard && params.get('local-save') === 'position-failed')) saveWarning.hidden = false;
  if (master && onboard) {
    // Each master tab owns its room. A shared localStorage key would make two
    // concurrently open rooms overwrite each other's authority on reload.
    sessionStorage.setItem('vtt-preview-master', onboard);
    history.replaceState(null, '', location.pathname);
  }
  const masterKey = master ? sessionStorage.getItem('vtt-preview-master') : null;
  const headers = master
    ? {authorization: 'Bearer ' + masterKey}
    : {'x-preview-room': roomPath};
  const personalAccess = master ? () => undefined : setupHeroAccess(roomPath, headers, onboard, {...heroAccess, request, onPlayer:selectWorkspacePlayer, openVillage:focusReadableVillage, openNpc:focusKnownNpc, onBattleHeroes:refreshBattleHeroes});
  const withPersonalAccess = access => access ? {...headers, 'x-vtt-hero-access':access} : headers;
  const battle = master ? undefined : mountBattle?.({
    world:map.parentElement,
    send:(kind,details)=>action(kind,details),
    heroContext:()=>personalAccess()===lastViewAccess?personalAccess.battleContext?.():undefined,
    sendHero:command=>personalAccess()===lastViewAccess?personalAccess.battleHeroAction?.(command):false,
    async loadImage(id,signal) {
      // A shared battle map belongs to the room/invite, not the personal hero
      // projection. Automatic player registration may finish during this
      // transfer; it does not revoke access to the same shared asset. Scene
      // changes/deactivation still abort the caller's signal and the server
      // checks that this asset belongs to the currently shared scene.
      const response=await request('/state?view=battle-scene-asset&asset='+encodeURIComponent(id),{
        headers,signal:AbortSignal.any([signal,AbortSignal.timeout(120000)])
      });
      if(!response.ok) throw new Error('Battle map unavailable');
      return response.blob();
    }
  });
  let lastViewAccess;
  const masterCache = masterKey && crypto.subtle
    ? vttRoomCacheKey(masterKey).then(async key => {
      const durable = await readVttRoom(key).catch(() => null);
      const handoff = readVttRoomHandoff(key);
      const useHandoff = handoff && (durable?.schema !== 1 || handoff.revision > durable.revision);
      if (useHandoff) saveWarning.hidden = false;
      return {key, stored: useHandoff ? handoff : durable?.schema === 1 ? durable : null};
    }).catch(() => null) : Promise.resolve(null);
  const role = master ? 'Мастер' : 'Игрок';
  get('master-controls').hidden = !master;
  let view;
  // In the modern guest workspace the active tab is the movement intent.
  const directTravel=(next=view)=>!master&&(next?.mapMode==='crows'||next?.mapMode==='classic'&&typeof heroAccess.activeTab==='function');
  const directTravelAvailable=(next=view)=>directTravel(next)&&(!heroAccess.activeTab||heroAccess.activeTab()==='hexcrawl')&&Boolean(next.position)&&!next.crowCampPhase&&!next.dungeonInside;
  const mapMoving=(next=view)=>directTravel(next)?directTravelAvailable(next):movement.getAttribute('aria-pressed')==='true';
  let lastAppliedRevision = -1;
  let commandError = '';
  let pendingActions = 0;
  let guestPlayingTravel = false;
  let revoked = false;
  let connected = false;
  let receivedRoom = false;
  let masterActivated = false;
  let noteScope;
  let selectedNote;
  let selectedUnknownNpc;
  let workspacePlayer;
  const selectableNote = id => id && view?.pois?.some(point => point.noteId === id);
  const selectionKey = () => /^[a-f0-9]{64}$/.test(view?.notesRoomId)
    ? 'hexcrawl:workspace-point:v1:' + view.notesRoomId + ':' + (workspacePlayer ?? 'guest') : undefined;
  function restoreWorkspaceSelection() {
    try {
      const key = selectionKey();
      const saved = key && localStorage.getItem(key);
      if (selectableNote(saved)) selectedNote = saved;
    } catch { /* The room can still use the current selection. */ }
  }
  function selectWorkspacePlayer(id) {
    heroAccess.onPlayer?.(id);
    if (workspacePlayer === id) return;
    workspacePlayer = id;
    selectedNote = undefined;
    selectedUnknownNpc = undefined;
    restoreWorkspaceSelection();
    if(selectableNote(view?.villageVisitNoteId)){selectedNote=view.villageVisitNoteId;heroAccess.selectPointLevel?.();}
    refreshPersonalNotes({loadText:true});
    refreshGeneralPersonalNote();
  }
  const notesCard = get('point-card');
  const noteInput = get('personal-note');
  const noteList = get('note-list');
  const generalNoteCard = get('general-note-card');
  const generalNoteInput = get('general-personal-note');
  const generalNoteStatus = get('general-note-status');
  let loadedGeneralNoteKey;
  // Do not store an unbound note in the existing room-wide POI namespace:
  // its list and archive read every key with that prefix. Require a verified
  // player ID and stable room identifier before loading a private general note.
  const generalNoteKey = () => !master && workspacePlayer && /^[a-f0-9]{64}$/.test(view?.notesRoomId)
    ? 'hex-vtt-general-note:v1:' + view.notesRoomId + ':' + workspacePlayer : undefined;
  function refreshGeneralPersonalNote(force = false) {
    const key = generalNoteKey();
    generalNoteCard.hidden = !key;
    if (!force && key === loadedGeneralNoteKey) return;
    loadedGeneralNoteKey = key;
    generalNoteInput.value = '';
    generalNoteStatus.hidden = true;
    if (!key) return;
    try { generalNoteInput.value = localStorage.getItem(key) ?? ''; }
    catch { generalNoteStatus.hidden = false; }
  }
  generalNoteInput.addEventListener('input', () => {
    const key = generalNoteKey();
    if (!key || key !== loadedGeneralNoteKey) return;
    try {
      if (generalNoteInput.value.trim()) localStorage.setItem(key, generalNoteInput.value);
      else localStorage.removeItem(key);
      generalNoteStatus.hidden = true;
    } catch { generalNoteStatus.hidden = false; }
  });

  const exportArchive = get('export-player-archive');
  const exportPng = get('export-player-png');
  if (language === 'en') exportPng.textContent = 'Export PNG';
  const archiveStatus = get('player-archive-message');
  const archiveDialog = get('player-archive-dialog');
  get('player-archive-actions').hidden = master;

  function showArchiveMessage(message) {
    archiveStatus.textContent = message;
    archiveStatus.hidden = false;
  }

  function readPersonalNotes(scope) {
    if (!scope) return [];
    const notes = [];
    for (let index = 0; index < localStorage.length; index++) {
      const storageKey = localStorage.key(index);
      if (!storageKey?.startsWith(scope)) continue;
      const text = localStorage.getItem(storageKey);
      if (text) notes.push({id:storageKey.slice(scope.length), text});
    }
    return notes;
  }

  function saveArchiveNotes(archive) {
    const scope = 'hex-vtt-notes:v1:' + (archive.room ?? 'archive-' + archive.id) + ':';
    const inserted = [];
    try {
      archive.notes.forEach(({point, text}, index) => {
        const detached = scope + 'import:' + archive.id + ':' + index;
        const current = point && localStorage.getItem(scope + point);
        const key = point && (current == null || current === text) ? scope + point : detached;
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(key, text);
          inserted.push(key);
        }
      });
    } catch (error) {
      for (const key of inserted) localStorage.removeItem(key);
      throw error;
    }
  }

  exportPng.addEventListener('click', async () => {
    if (master || !connected || !view?.cells.length) return;
    // Capture only the guest's current frame, with the same artwork and no draft route.
    const snapshot = {...view, proposal:null, proposedRoute:undefined};
    const {defs, layer} = drawRoomMap(snapshot, {prefix:'player-png-'});
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', playerArchiveFrame(snapshot, toPixel, HEX_SIZE + 12).join(' '));
    svg.append(defs, layer);
    try {
      const png = await createMapPng(svg, {language, terrainLabel:id => terrainNames[id]?.[language] ?? id});
      downloadPlayerMap(png, 'hexcrawl-player-map.png');
      archiveStatus.hidden = true;
    } catch {
      showArchiveMessage(language === 'ru' ? 'Не удалось выгрузить PNG.' : 'Could not export PNG.');
    }
  });

  function downloadPlayerMap(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  exportArchive.addEventListener('click', async () => {
    if (master || !view || !connected) return;
    try {
      const access = personalAccess();
      const response = await request('/state', {headers:withPersonalAccess(access)});
      if (await isRevoked(response)) return showRevoked();
      if (!response.ok || access !== personalAccess()) throw new Error('Current player view unavailable');
      const current = await response.json();
      if (revoked || access !== personalAccess() || current.revision < lastAppliedRevision)
        throw new Error('Player view changed during export');
      const saved = makePlayerArchive(current, readPersonalNotes(noteScope));
      downloadPlayerMap(new Blob([JSON.stringify(saved)], {type:'application/json'}), 'hexcrawl-player-map.json');
      archiveStatus.hidden = true;
    } catch {
      showArchiveMessage('Не удалось выгрузить JSON игрока.');
    }
  });

  get('open-player-archive').addEventListener('click', () => {
    if (!master) get('import-player-archive').click();
  });
  get('import-player-archive').addEventListener('change', async event => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (master || !file) return;
    try {
      const archive = readPlayerArchive(JSON.parse(await file.text()));
      const svg = archiveDialog.querySelector('[data-player-archive-map]');
      const {defs, layer} = drawRoomMap(archive.map, {prefix:'saved-player-'});
      saveArchiveNotes(archive);
      refreshPersonalNotes({loadText:true});
      svg.setAttribute('viewBox', playerArchiveFrame(archive.map, toPixel, HEX_SIZE + 12).join(' '));
      svg.replaceChildren(defs, layer);
      archiveDialog.querySelector('[data-player-archive-fields]').replaceChildren(...archive.map.pois
        .filter(point => point.fields).map(point => {
          const item = document.createElement('li');
          item.textContent = [pointName(point), point.fields.description].filter(Boolean).join(' · ');
          return item;
        }));
      archiveDialog.querySelector('[data-player-archive-notes]').replaceChildren(...archive.notes.map(({text}) => {
        const item = document.createElement('li');
        item.textContent = text;
        return item;
      }));
      archiveStatus.hidden = true;
      if (!archiveDialog.open) archiveDialog.showModal();
    } catch {
      showArchiveMessage('Не удалось открыть JSON игрока. Текущая карта и заметки сохранены.');
    }
  });

  function refreshPersonalNotes({loadText = false} = {}) {
    if (master || !noteScope) return;
    const visible = new Map((view?.pois ?? []).filter(point => point.noteId).map(point => [point.noteId, point]));
    const selected = visible.get(selectedNote);
    let stored = [];
    let failed = false;
    try {
      stored = readPersonalNotes(noteScope);
    } catch {
      failed = true;
    }
    notesCard.hidden = !selected && !stored.some(note => note.id === selectedNote) && !(selectedNote&&(view?.villageNpcs??[]).some(npc=>npc.pointId===selectedNote));
    get('point-title').textContent = pointName(selected) ?? (language === 'en' ? 'Personal note' : 'Личная заметка');
    const pointType=get('point-type'),type=selected?.label&&poiTypeLabel(selected.label);
    pointType.textContent=type??'';pointType.hidden=!selected?.fields?.name||!type||type===selected.fields.name;
    const pictogram = get('point-pictogram');
    const artwork = pointPictogram(selected?.icon, selected?.fill);
    if (artwork) {
      pictogram.src = artwork.src;
      pictogram.style.backgroundColor = artwork.backgroundColor;
      pictogram.hidden = false;
    } else {
      pictogram.removeAttribute('src');
      pictogram.style.removeProperty('background-color');
      pictogram.hidden = true;
    }
    const description = selected?.fields?.description;
    get('point-description').textContent = description ?? '';
    get('point-description').hidden = !description;
    const npcCard=npc=>{
      const article=document.createElement('article');article.className='place-npc';article.dataset.villageNpc=npc.id;
      const header=document.createElement('header');header.className='place-npc-head';
      const img=document.createElement('img');img.src=npc.portrait;img.alt='';img.draggable=false;
      const info=document.createElement('div'),title=document.createElement('strong'),profession=document.createElement('div');
      title.textContent=language==='ru'?npc.name:npc.nameEn??npc.name;profession.textContent=language==='ru'?npc.profession:npc.professionEn??npc.profession;
      info.append(title,profession);
      const flags=document.createElement('small');flags.textContent=[npc.institution&&(language==='ru'?'Учреждение':'Institution'),npc.relationships?.length&&(language==='ru'?'Связь':'Connection')].filter(Boolean).join(' · ');
      info.append(flags);header.append(img,info);article.append(header);
      for(const value of [npc.appearance,npc.description])if(value){const p=document.createElement('p');p.textContent=value;article.append(p);}
      for(const r of npc.relationships??[]){const p=document.createElement('p');p.textContent=[r.heroName,r.relationship,r.benefit].filter(Boolean).join(' · ');p.dataset.npcPrivateConnection='';article.append(p);}
      const status=document.createElement('small');status.textContent=npc.hired?(npc.controlled?(language==='ru'?'Ваш наёмник':'Your hireling'):(language==='ru'?'Нанят':'Hired')):npc.canInteract?(language==='ru'?'Здесь':'Here'):(language==='ru'?'Знакомы · не здесь':'Known · not here');article.append(status);
      return article;
    };
    let npcDirectory=get('known-npc-directory');
    if(!npcDirectory){npcDirectory=document.createElement('details');npcDirectory.id='known-npc-directory';notesCard.after(npcDirectory);}
    const directoryRows=view?.villageNpcs??[];
    if(!directoryRows.some(n=>n.id===selectedUnknownNpc&&!n.pointId))selectedUnknownNpc=undefined;
    const dirSignature=JSON.stringify([language,selectedUnknownNpc,directoryRows.map(n=>n.pointId?[n.id,n.name,n.nameEn,n.pointId]:n)]);
    npcDirectory.hidden=!directoryRows.length;
    if(npcDirectory.dataset.signature!==dirSignature){
      npcDirectory.dataset.signature=dirSignature;npcDirectory.replaceChildren();
      const label=document.createElement('summary');label.textContent=language==='ru'?'Знакомые жители':'Known inhabitants';npcDirectory.append(label);
      for(const row of directoryRows){
        const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=language==='ru'?row.name:row.nameEn??row.name;
        button.dataset.knownNpc=row.id;if(row.pointId)button.onclick=()=>openPersonalNote(row.pointId);
        else{button.setAttribute('aria-expanded',String(selectedUnknownNpc===row.id));button.onclick=()=>{selectedUnknownNpc=selectedUnknownNpc===row.id?undefined:row.id;refreshPersonalNotes();if(selectedUnknownNpc)npcDirectory.querySelector('[data-village-npc]')?.scrollIntoView({block:'nearest'});};}
        npcDirectory.append(button);
        if(!row.pointId&&selectedUnknownNpc===row.id)npcDirectory.append(npcCard(row));
      }
    }
    let npcSection=get('point-npcs');
    if(!npcSection){npcSection=document.createElement('section');npcSection.id='point-npcs';npcSection.className='place-npcs';get('point-description').after(npcSection);}
    const knownNpcs=selectedNote?(view?.villageNpcs??[]).filter(npc=>npc.pointId===selectedNote):[];
    const npcSignature=JSON.stringify([language,knownNpcs]);
    npcSection.hidden=!knownNpcs.length;
    if(npcSection.dataset.signature!==npcSignature){
      npcSection.dataset.signature=npcSignature;npcSection.replaceChildren();
      if(knownNpcs.length){
        const heading=document.createElement('strong');heading.textContent=language==='ru'?'Знакомые жители':'Known inhabitants';npcSection.append(heading);
        for(const npc of knownNpcs)npcSection.append(npcCard(npc));
      }
    }
    let services=get('point-services');
    if(!services){services=document.createElement('section');services.id='point-services';get('point-description').after(services);}
    const ru=language==='ru',options=selected?.villageServiceOptions??[],merchandise=selected?.merchandise??[];
    const heroes=view?.villageServiceHeroes??[];
    const entered=selected?.villageVisitBasis&&selected.villageVisitBasis===view?.villageVisitBasis&&selectedNote===view?.villageVisitNoteId&&!view?.dungeonInside;
    services.hidden=!entered;
    const signature=JSON.stringify([language,selectedNote,entered,selected?.villageProsperity,selected?.buildings,options,merchandise,heroes,view?.routeBasis,selected?.villageVisitBasis]);
    if(services.dataset.signature!==signature){
      const sameVisit=services.dataset.visit===selected?.villageVisitBasis;
      const openTypes=new Set(sameVisit?[...services.querySelectorAll('details[open]')].map(d=>d.dataset.institution):[]);
      let chosen=services.querySelector('[data-commerce-buyer]')?.value;
      const previousFeedback=sameVisit?services.querySelector('[data-commerce-feedback]')?.textContent:'';
      services.dataset.visit=selected?.villageVisitBasis??'';services.dataset.signature=signature;services.replaceChildren();
      if(entered){
        const heading=document.createElement('div');heading.className='crow-institution-heading';
        const headingText=document.createElement('strong');headingText.textContent=ru?'Учреждения и услуги':'Institutions and services';heading.append(headingText);
        if(Number.isInteger(selected.villageProsperity)){const prosperity=document.createElement('small');prosperity.dataset.villageProsperity='';prosperity.textContent=(ru?'Процветание: ':'Prosperity: ')+(selected.villageProsperity>0?'+':'')+selected.villageProsperity;heading.append(prosperity);}services.append(heading);
        const buyer=document.createElement('select');buyer.dataset.commerceBuyer='';buyer.setAttribute('aria-label',ru?'Покупатель':'Buyer');
        for(const h of heroes){const opt=document.createElement('option');opt.value=h.id;opt.textContent=h.name;buyer.append(opt);}
        if(heroes.some(h=>h.id===chosen))buyer.value=chosen;
        buyer.hidden=heroes.length<2;
        const wallet=document.createElement('div');wallet.className='crow-commerce-wallet';
        const balance=document.createElement('strong');balance.dataset.commerceGold='';
        wallet.append(buyer,balance);services.append(wallet);
        const feedback=document.createElement('small');feedback.setAttribute('role','status');feedback.dataset.commerceFeedback='';feedback.textContent=previousFeedback??'';services.append(feedback);
        const getBuyer=()=>heroes.find(h=>h.id===buyer.value);
        const money=n=>String(n)+(ru?' зм':' gc');
        const syncWallet=()=>{const h=getBuyer();balance.textContent=h?(ru?'Золото: ':'Gold: ')+money(h.gold??0)+(h.foreign?(ru?' · чужое поселение +20%':' · other village +20%'):''):(ru?'Нет доступного героя':'No available character');};
        const context=(b,row)=>({village:selectedNote,building:b.type,level:b.level,routeBasis:view.routeBasis,villageVisitBasis:selected.villageVisitBasis});
        const status=text=>{const target=services.querySelector('[data-commerce-feedback]');if(target)target.textContent=text;};
        const quantity=(maximum,label)=>{const input=document.createElement('input');input.type='number';input.min='1';input.max=String(maximum);input.step='1';input.value='1';input.setAttribute('aria-label',label);input.hidden=maximum<=1;return input;};
        const mountTrade=(parent,b,row,sale=false)=>{
          const item=document.createElement('div');item.className='crow-commerce-row';item.dataset[sale?'saleEntry':'merchandiseId']=sale?row.entryId:row.id;
          const itemName=ru?row.ru:row.en,label=document.createElement('span');label.className='crow-commerce-item';label.textContent=itemName;
          if(!sale&&row.remaining==='roll'&&Number.isFinite(row.chance)){const availability=document.createElement('small');availability.className='crow-commerce-availability';availability.textContent=(ru?'Наличие: ':'In stock: ')+row.chance+'%';label.append(availability);}
          const price=document.createElement('span');price.className='crow-commerce-price';const controls=document.createElement('span');controls.className='crow-commerce-controls';
          const qty=quantity(row.maxQuantity??1,(ru?'Количество: ':'Quantity: ')+itemName);
          const send=document.createElement('button');send.type='button';send.textContent=row.mode==='direct'?(sale?(ru?'Продать':'Sell'):(ru?'Купить':'Buy')):(ru?'Запросить':'Request');
          if(row.hintRu||row.hintEn)item.title=ru?row.hintRu:row.hintEn;
          const total=()=>{const h=getBuyer(),n=qty.valueAsNumber;
            return Number.isInteger(n)&&n>=1&&n<=(row.maxQuantity??1)&&Number.isFinite(row.price)?Math.floor(row.price*n*(sale?row.percent:h?.foreign?120:100)/100):undefined;};
          const refresh=()=>{const h=getBuyer(),amount=total(),available=row.remaining!=='soldout';
            price.textContent=row.mode==='request'?(Number.isFinite(row.price)?(ru?'от ':'base ')+money(row.price):ru?'По решению мастера':'GM valuation'):
              !available?(ru?'Нет в наличии':'Out of stock'):amount===undefined?'—':money(amount);
            send.disabled=!h||!available||row.mode==='direct'&&(amount===undefined||amount<=0||!sale&&amount>h.gold);
            send.title=!h?(ru?'Выберите героя':'Choose a character'):!available?(ru?'До следующего цикла':'Until the next cycle'):!sale&&row.mode==='direct'&&Number.isFinite(amount)&&amount>h.gold?(ru?'Не хватает золота':'Insufficient gold'):'';
            if(!sale&&row.mode==='direct'&&row.remaining==='roll'&&available)send.textContent=ru?'Проверить и купить':'Check & buy';
            if(sale&&row.mode==='direct'&&amount===0)price.textContent=ru?'Меньше 1 зм':'Under 1 gc';
          };
          qty.addEventListener('input',refresh);if(!sale)buyer.addEventListener('change',refresh);refresh();
          if(row.mode==='request')qty.hidden=true;
          send.onclick=async()=>{if(send.disabled||pendingActions)return;const h=getBuyer();if(!h)return;send.disabled=true;const amount=total();
            const command=row.mode==='direct'?(sale?'crow-institution-sale':'crow-institution-purchase'):'crow-village-service-request';
            const detail=(sale?(ru?'Продажа: ':'Sell: '):'')+itemName;
            const payload={...context(b,row),id:h.id,requestId:crypto.randomUUID(),...(row.mode==='direct'?{...(sale?{entryId:row.entryId}:{offer:row.id}),quantity:qty.valueAsNumber,price:amount}:{service:row.service,detail})};
            const ok=await action(command,payload);
            if(ok&&row.mode==='direct'&&!sale){const outcome=view?.villageServiceHeroes?.find(x=>x.id===h.id)?.lastPurchase;status(outcome?.id===payload.requestId&&outcome.outcome==='unavailable'?(ru?'Нет в наличии; золото не списано':'Out of stock; no gold spent'):(ru?'Куплено: ':'Purchased: ')+itemName);}
            else if(ok)status(row.mode==='direct'?(ru?'Продано: ':'Sold: ')+itemName:(ru?'Запрос передан мастеру':'Request sent to GM'));
            else status(commandError||(ru?'Действие не выполнено':'Action not applied'));refresh();
          };
          controls.append(qty,send);item.append(label,price,controls);parent.append(item);
        };
        const saleContainers=[];
        for(const b of (selected.buildings??[])){
          const details=document.createElement('details'),summary=document.createElement('summary');details.dataset.institution=b.type;summary.textContent=(ru?b.ru:b.en)+' · '+(ru?'уровень ':'level ')+b.level;details.append(summary);
          // Start every institution collapsed; only keep an explicit opening within this visit.
          details.open=openTypes.has(b.type);
          const sell=document.createElement('div');saleContainers.push({sell,b});details.append(sell);
          const rows=options.filter(o=>o.type===b.type);
          const stock=merchandise.filter(o=>o.type===b.type);
          if(rows.length){const title=document.createElement('small');title.className='crow-commerce-subtitle';title.textContent=ru?'Услуги':'Services';details.append(title);}
          for(const row of rows){
            const item=document.createElement('div'),name=document.createElement('strong'),hint=document.createElement('small');item.className='crow-commerce-service';
            name.textContent=ru?row.ru:row.en;hint.textContent=ru?row.hintRu:row.hintEn;
            item.append(name,document.createElement('br'),hint);
            if(heroes.length&&row.id==='exchange'){
              const select=document.createElement('select'),send=document.createElement('button');select.dataset.crowTreasureExchange='';select.setAttribute('aria-label',ru?'Предмет для обмена':'Item for exchange');send.type='button';send.textContent=ru?'Обменять':'Exchange';
              const refresh=()=>{select.replaceChildren();const empty=document.createElement('option');empty.value='';empty.textContent=ru?'Выберите магический предмет':'Choose magic item';select.append(empty);const h=getBuyer();for(const x of h?.exchangeItems??[]){const o=document.createElement('option');o.value=x.id;o.textContent=(ru?x.ru:x.en)+' · '+money(x.value);select.append(o);}send.disabled=true;};
              select.onchange=()=>{send.disabled=!select.value;};buyer.addEventListener('change',refresh);refresh();item.append(select,send);
              send.onclick=async()=>{if(send.disabled||pendingActions)return;const h=getBuyer(),entryId=select.value;if(!h||!entryId)return;send.disabled=true;const ok=await action('crow-village-service-request',{...context(b,row),service:'exchange',id:h.id,entryId,detail:'',requestId:crypto.randomUUID()});status(ok?(ru?'Обмен завершён · результат в сокровищах':'Exchange complete · see treasures'):(ru?'Обмен не выполнен':'Exchange failed'));if(!ok)send.disabled=false;};
            }else if(heroes.length&&(!stock.some(o=>o.service===row.id)||['buy','sell','travellingMerchant'].includes(row.id))){
              const form=document.createElement('form'),note=document.createElement('input'),send=document.createElement('button'),result=document.createElement('small');
              note.maxLength=250;note.placeholder=ru?'Что именно (необязательно)':'Details (optional)';
              send.type='submit';send.textContent=ru?'Запросить':'Request';result.setAttribute('role','status');
              form.append(note,send,result);item.append(form);
              form.addEventListener('submit',async e=>{e.preventDefault();if(send.disabled||pendingActions)return;const h=getBuyer();if(!h)return;send.disabled=true;
                const ok=await action('crow-village-service-request',{...context(b,row),service:row.id,id:h.id,detail:note.value.trim(),requestId:crypto.randomUUID()});
                result.textContent=ok?(ru?'Запрос передан мастеру':'Request sent to GM'):(ru?'Запрос не отправлен':'Request not sent');send.disabled=false;
              });
            }
            details.append(item);
          }
          if(stock.length){const header=document.createElement('small');header.className='crow-commerce-subtitle';header.textContent=ru?'Купить':'Buy';details.append(header);
            // Standard items first, then distinctly identified variants. No hidden game rules or generic purchase wizard.
            const list=document.createElement('div');list.className='crow-commerce-list';
            for(const row of stock)mountTrade(list,b,row);details.append(list);
          }
          services.append(details);
        }
        const syncSales=()=>{for(const {sell,b} of saleContainers){sell.replaceChildren();const stock=(getBuyer()?.sales??[]).filter(o=>o.type===b.type);sell.hidden=!stock.length;if(!stock.length)continue;
          const header=document.createElement('small');header.className='crow-commerce-subtitle';header.textContent=ru?'Продать из инвентаря':'Sell from inventory';sell.append(header);
          const list=document.createElement('div');list.className='crow-commerce-list';for(const row of stock)mountTrade(list,b,row,true);sell.append(list);
        }};
        buyer.addEventListener('change',()=>{syncWallet();syncSales();});syncWallet();syncSales();
      }
    }
    if (loadText) noteInput.value = stored.find(note => note.id === selectedNote)?.text ?? '';
    get('delete-note').hidden = !noteInput.value;
    if (failed) get('note-status').hidden = false;
    get('personal-notes').hidden = !stored.length;
    noteList.replaceChildren(...stored.map(({id, text}) => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      const point = visible.get(id);
      button.type = 'button';
      button.className = 'secondary';
      button.textContent = `${pointName(point) ?? (language === 'en' ? 'Personal note' : 'Личная заметка')} · ${text.slice(0, 48)}`;
      button.addEventListener('click', () => openPersonalNote(id));
      item.append(button);
      return item;
    }));
  }

  function focusKnownNpc(contact){
    const row=(view?.villageNpcs??[]).find(n=>n.id===contact.id);if(!row)return;
    heroAccess.backToMap?.();
    if(row.pointId){openPersonalNote(row.pointId);return;}
    selectedUnknownNpc=row.id;heroAccess.showPoint?.();refreshPersonalNotes();
    const directory=get('known-npc-directory');if(directory){directory.open=true;directory.scrollIntoView({block:'nearest'});}
  }
  function focusReadableVillage(village) {
    // The projected name is required again here, because the visible map can
    // change between receiving the hero selector data and clicking the link.
    const point=view?.pois?.find(point=>point.noteId===village.id&&point.fields?.name);
    if(!point)return;
    heroAccess.backToMap?.();
    const [x,y]=displayPoint(point),[,,width,height]=camera??partyFrame();
    camera=[x-width/2,y-height/2,width,height];drawCamera();
    openPersonalNote(point.noteId);
  }
  function openPersonalNote(id) {
    selectedNote = id;
    if (heroAccess.onPlayer && selectableNote(id)) {
      const key = selectionKey();
      try { if (key) localStorage.setItem(key,id); }
      catch { /* The note remains selected in this tab. */ }
    }
    get('note-status').hidden = true;
    refreshPersonalNotes({loadText: true});
    if (!notesCard.hidden) {
      heroAccess.showPoint?.();
      noteInput.focus({preventScroll: true});
      noteInput.scrollIntoView({block:'nearest'});
    }
  }

  function writePersonalNote(text) {
    if (!noteScope || !selectedNote) return false;
    try {
      const storageKey = noteScope + selectedNote;
      if (text.trim()) localStorage.setItem(storageKey, text);
      else localStorage.removeItem(storageKey);
      get('note-status').hidden = true;
      refreshPersonalNotes();
      return true;
    } catch {
      get('note-status').hidden = false;
      return false;
    }
  }

  noteInput.addEventListener('input', () => writePersonalNote(noteInput.value));
  get('delete-note').addEventListener('click', () => {
    if (writePersonalNote('')) {
      noteInput.value = '';
      refreshPersonalNotes();
    }
  });
  window.addEventListener('storage', event => {
    if (generalNoteKey() && (event.key === null || event.key === generalNoteKey())) refreshGeneralPersonalNote(true);
    if (noteScope && (event.key === null || event.key.startsWith(noteScope))) {
      refreshPersonalNotes({loadText: event.key === null || event.key === noteScope + selectedNote});
    }
  });
  // An unset camera follows the party.
  let camera;
  let followingSize;

  function displayPoint(point) {
    const {x, y} = toPixel(point.q, point.r);
    return view.rotated ? [-y, x] : [x, y];
  }

  function partyFrame() {
    if (!view?.position) return view ? wholeMapFrame() : [-360, -260, 720, 520];
    const [x, y] = displayPoint(view.position);
    const [width,height] = followingSize ?? [720,520];
    return [x - width / 2, y - height / 2, width, height];
  }

  function wholeMapFrame() {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    const include = (x, y) => {
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    };
    for (const cell of [view.position, ...view.cells, ...(view.pois ?? [])]) if (cell) include(...displayPoint(cell));
    for (const {points} of view.routes ?? []) {
      for (const [x, y] of points) include(...(view.rotated ? [-y, x] : [x, y]));
    }
    for (const {x, y} of view.marks ?? []) include(...(view.rotated ? [-y, x] : [x, y]));
    if (!Number.isFinite(left)) return [-360, -260, 720, 520];
    const padding = HEX_SIZE + 12;
    return [left - padding, top - padding, right - left + 2 * padding, bottom - top + 2 * padding];
  }

  function drawCamera() {
    map.setAttribute('viewBox', (camera ?? partyFrame()).join(' '));
    if (recenter) {
      recenter.hidden = !view?.position;
      recenter.title = language === 'ru' ? 'К отряду' : 'Center on party';
      recenter.setAttribute('aria-label', recenter.title);
    }
  }

  recenter?.addEventListener('click', () => {
    if (!view?.position) return;
    const [,,width,height] = camera ?? partyFrame();
    followingSize = [width,height];
    camera = undefined; clearInspection();
    drawCamera();
  });

  if (heroAccess.onPlayer && typeof ResizeObserver !== 'undefined') {
    let previous;
    new ResizeObserver(([entry]) => {
      const {width,height} = entry.contentRect;
      if (previous && view && width && height &&
          (width !== previous.width || height !== previous.height)) {
        const [x,y,oldWidth,oldHeight] = camera ?? partyFrame();
        const scale = Math.min(previous.width / oldWidth,previous.height / oldHeight);
        const nextWidth = width / scale, nextHeight = height / scale;
        if (scale > 0) {
          if (camera) {
            const point = view.pois?.find(poi => poi.noteId === selectedNote);
            const [px,py] = point ? displayPoint(point) : [Infinity,Infinity];
            const seen = px >= x && px <= x + oldWidth && py >= y && py <= y + oldHeight;
            const left = x + (oldWidth - nextWidth) / 2;
            const top = y + (oldHeight - nextHeight) / 2;
            camera = [seen ? Math.min(px,Math.max(left,px - nextWidth)) : left,
              seen ? Math.min(py,Math.max(top,py - nextHeight)) : top, nextWidth, nextHeight];
          } else followingSize = [nextWidth,nextHeight];
          drawCamera();
        }
      }
      if (width && height) previous = {width,height};
    }).observe(map);
  }

  function panCamera(dx, dy) {
    const [x, y, width, height] = camera ?? partyFrame();
    camera = [x + dx, y + dy, width, height];
    clearInspection(); drawCamera();
  }

  function zoomCamera(factor, clientX, clientY) {
    if (!view) return;
    const [x, y, width, height] = camera ?? partyFrame();
    const nextWidth = width * factor, nextHeight = height * factor;
    if (Math.min(nextWidth, nextHeight) < 2 * HEX_SIZE || Math.max(nextWidth, nextHeight) > 1e7) return;
    const matrix = map.getScreenCTM();
    const anchor = matrix && clientX !== undefined && clientY !== undefined
      ? new DOMPoint(clientX, clientY).matrixTransform(matrix.inverse())
      : {x: x + width / 2, y: y + height / 2};
    camera = [anchor.x + (x - anchor.x) * factor, anchor.y + (y - anchor.y) * factor, nextWidth, nextHeight];
    clearInspection(); drawCamera();
  }

  map.addEventListener('keydown', event => {
    const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]};
    const direction = directions[event.key];
    const scale = map.getScreenCTM()?.a;
    if (!view || !direction || !scale) return;
    event.preventDefault();
    const step = (event.shiftKey ? 120 : 40) / scale;
    panCamera(direction[0] * step, direction[1] * step);
  });
  // Read only the guest's current projection. No master coordinates, fields or
  // requests may be used. Isolated visible landmarks may lack a visible biome.
  let inspectClient, inspectHold, inspectTimer;
  function clearInspection() {
    inspectClient = undefined;
    if (inspector) { inspector.hidden = true; inspector.replaceChildren(); }
  }
  function cancelInspectHold() {
    clearTimeout(inspectTimer); inspectHold = undefined;
  }
  function inspectAt(clientX,clientY) {
    if (!inspector || !view) return;
    const matrix = map.querySelector('[data-room-layer]')?.getScreenCTM();
    if (!matrix) { clearInspection(); return; }
    const point = new DOMPoint(clientX,clientY).matrixTransform(matrix.inverse());
    const contains = ({q,r}) => {
      const {x,y}=toPixel(q,r),dx=Math.abs(point.x-x),dy=Math.abs(point.y-y);
      return dx<=getHexWidth(HEX_SIZE)/2 && dy<=HEX_SIZE-dx/Math.sqrt(3);
    };
    const cell = view.cells.find(contains);
    const pois = (view.pois??[]).filter(p => cell ? p.q===cell.q&&p.r===cell.r : contains(p));
    const terrain = cell && terrainNames[cell.water??cell.biome]?.[language];
    const rows = [...(terrain?[terrain]:[]), ...pois.map(p => {
      const type = poiTypeLabel(p.label),name=p.fields?.name;
      return [type, name&&name!==type?name:undefined].filter(Boolean).join(' · ');
    }).filter(Boolean)];
    if (!rows.length) { clearInspection(); return; }
    inspectClient=[clientX,clientY];
    inspector.replaceChildren(...rows.map(text=>{const row=document.createElement('div');row.textContent=text;return row;}));
    inspector.hidden = false;
  }
  let drag;
  let moved = false;
  let pinchDistance;
  function readPinch(touches) {
    if (touches.length !== 2) return null;
    const [first, second] = touches;
    return {
      distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY),
      x: (first.clientX + second.clientX) / 2,
      y: (first.clientY + second.clientY) / 2
    };
  }
  map.addEventListener('touchstart', event => {
    const pinch = readPinch(event.touches);
    pinchDistance = pinch?.distance;
    if (!pinch) return;
    cancelInspectHold(); clearInspection();
    drag = null;
    moved = true;
  }, {passive: true});
  map.addEventListener('touchmove', event => {
    const pinch = readPinch(event.touches);
    if (!view || !pinch?.distance || !pinchDistance) return;
    event.preventDefault();
    zoomCamera(pinchDistance / pinch.distance, pinch.x, pinch.y);
    pinchDistance = pinch.distance;
  }, {passive: false});
  const finishPinch = () => { pinchDistance = undefined; };
  map.addEventListener('touchend', finishPinch);
  map.addEventListener('touchcancel', finishPinch);
  map.addEventListener('click', event => { if (moved) event.stopImmediatePropagation(); }, true);
  map.addEventListener('pointerdown', event => {
    if (!view || !event.isPrimary || event.button !== 0) return;
    const scale = map.getScreenCTM()?.a;
    if (!scale) return;
    moved = false;
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY, scale};
    if (!inspector) return;
    cancelInspectHold(); clearInspection();
    if (event.pointerType === 'touch') {
      const {pointerId:id,clientX:x,clientY:y}=event;
      inspectHold={id,x,y};
      inspectTimer=setTimeout(()=>{
        if(inspectHold?.id!==id || drag?.id!==id || moved) return;
        // Treat long press like a consumed map gesture, not a route proposal.
        moved=true; drag=null; inspectAt(x,y);
      },500);
    }
  });
  map.addEventListener('pointermove', event => {
    if(inspectHold?.id===event.pointerId && Math.hypot(event.clientX-inspectHold.x,event.clientY-inspectHold.y)>=5) {
      cancelInspectHold(); clearInspection();
    }
    if (drag?.id !== event.pointerId) {
      if(inspector&&event.pointerType==='mouse'&&!event.buttons) inspectAt(event.clientX,event.clientY);
      return;
    }
    if (!moved) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
      moved = true; clearInspection();
      map.setPointerCapture(event.pointerId);
    }
    panCamera((drag.x - event.clientX) / drag.scale, (drag.y - event.clientY) / drag.scale);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  map.addEventListener('pointerup', () => { cancelInspectHold(); drag = null; });
  map.addEventListener('pointercancel', () => { cancelInspectHold(); clearInspection(); drag = null; });
  map.addEventListener('pointerleave', event => { if (!moved) drag = null; if(event.pointerType==='mouse') clearInspection(); });
  map.addEventListener('contextmenu', event=>{if(inspector&&event.pointerType==='touch'&&moved)event.preventDefault();});
  map.addEventListener('wheel', event => {
    if (!view || !event.deltaY) return;
    clearInspection(); event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? map.clientHeight : 1);
    zoomCamera(Math.exp(delta * .0015), event.clientX, event.clientY);
  }, {passive: false});

  function shape(name, attrs) {
    const element = document.createElementNS('http://www.w3.org/2000/svg', name);
    for (const [k, v] of Object.entries(attrs)) element.setAttribute(k, v);
    return element;
  }

  let masterTravelFrame;
  let confirmAvailableAt = 0;
  let confirmAvailabilityTimer;

  function previousTravelPlaying() {
    return Boolean(masterTravelFrame) || performance.now() < confirmAvailableAt;
  }

  function effectRow(effect) {
    const row = document.createElement('li');
    const name = document.createElement('span');
    name.textContent = effect.name;
    const status = document.createElement('small');
    status.textContent = language === 'ru'
      ? effect.pending ? 'Ещё не действует' : effect.expired ? 'Истёк' : effect.indefinite ? 'Бессрочно' : 'Действует'
      : effect.pending ? 'Not yet active' : effect.expired ? 'Expired' : effect.indefinite ? 'Indefinite' : 'Active';
    const details = document.createElement('div');
    details.className = 'vtt-effect-row';
    details.append(name, status);
    row.append(details);
    return row;
  }

  function refreshBattleHeroes() {
    if (!master && battle && view && connected) battle.update({enabled:true,master:false,language,scope:lastViewAccess,scene:view.battleScene,heroRevision:personalAccess()===lastViewAccess?personalAccess.battleContext?.()?.revision:undefined});
  }

  function draw(next) {
    const firstView = !view;
    const openedVillage=!master&&next.villageVisitBasis&&next.villageVisitBasis!==view?.villageVisitBasis;
    const samePosition=!view||view.position&&next.position&&key(view.position)===key(next.position);
    const campVisible=heroAccess.activeTab?.()==='hexcrawl'&&document.querySelector('[data-crows-day-workspace][data-crows-day-page=camp]');
    // The guest map projection deliberately carries only crowCampPhase,
    // never private party procedures. Use that actual authority bit to keep
    // Hexcrawl selected through a same-location village projection refresh.
    // Once the rest ends, a visible receipt for the same visit also remains
    // in the workspace; a genuinely new visit outside a rest still opens World.
    const readingReceipt=campVisible&&document.querySelector('[data-crow-guest-rest-receipt],[data-crow-guest-interrupted]');
    const retainCamp=Boolean(next.mapMode==='crows'&&samePosition&&heroAccess.activeTab?.()==='hexcrawl'&&
      (next.crowCampPhase||view?.crowCampPhase||readingReceipt&&(!view||view.villageVisitNoteId===next.villageVisitNoteId)));
    const resetCamera = !view || view.rotated !== next.rotated;
    lastAppliedRevision = Math.max(lastAppliedRevision, next.revision);
    view = next;
    refreshBattleHeroes();
    if (!master) {
      updateCompendium?.(next.referenceReading, next.mapMode);
      noteScope ??= 'hex-vtt-notes:v1:' + (next.notesRoomId ?? roomPath) + ':';
      if (firstView && heroAccess.onPlayer) restoreWorkspaceSelection();
      if(openedVillage&&selectableNote(next.villageVisitNoteId)){selectedNote=next.villageVisitNoteId;heroAccess.selectPointLevel?.();}
      exportArchive.disabled = !connected;
      exportPng.disabled = !connected || !next.cells.length;
      refreshPersonalNotes({loadText:firstView||openedVillage});
      refreshGeneralPersonalNote();
      heroAccess.updateWorld?.(next);
      // A village entry is a deliberate action (initial village or GM enters).
      // Show it on the map workspace; don't interrupt a hero, chat or battle.
      if(openedVillage&&!retainCamp&&selectedNote===next.villageVisitNoteId&&['hexcrawl','world'].includes(heroAccess.activeTab?.()))heroAccess.showPoint?.();
      if(!guestPlayingTravel)personalAccess.observeWorld?.(next);
    }
    map.dataset.visibilityMode = next.visibilityMode ?? 'current';
    position.value = next.position ? key(next.position) : '—';
    const calendar = readVttCalendar(next.calendar);
    const calendarLabels = VTT_CALENDAR_LABELS[language];
    const compactCalendar = next.calendarDisplay ? compactVttCalendarDisplay(next.calendarDisplay, language)
      : calendar && compactVttCalendar(calendar, language);
    calendarSummary.children[0].textContent = compactCalendar?.date ?? '';
    calendarSummary.children[1].textContent = compactCalendar?.year ?? '';
    calendarSummary.children[2].textContent = compactCalendar?.time ?? '';
    calendarSummary.children[3].textContent=compactCalendar?.climate??'';
    // Never derive an accessible value from an unprojected date.
    const calendarName = [
      compactCalendar?.date && (language === 'ru' ? 'Дата' : 'Date'),
      compactCalendar?.year && calendarLabels.year,
      compactCalendar?.time && calendarLabels.time,compactCalendar?.climate
    ].filter(Boolean).join(', ');
    if (calendarName) calendarSummary.setAttribute('aria-label', calendarName);
    else calendarSummary.removeAttribute('aria-label');
    calendarSummary.hidden = !calendarName;
    updateDungeon(next.dungeonClockDisplay,next.dungeonInside,next.dungeonResting);
    const effects = master ? [] : next.timedEffects ?? [];
    publicEffects.hidden = !effects.length;
    if (!effects.length) resetPublicEffects();
    const active = effects.filter(effect => !effect.expired && !effect.pending);
    const archived = effects.filter(effect => effect.expired || effect.pending);
    effectSummary.children[0].textContent = active[0]?.name ?? effectsLabel();
    effectSummary.children[1].hidden = active.length < 2;
    effectSummary.children[1].textContent = '+' + (active.length - 1);
    publicEffects.querySelector('header strong').textContent = active.length ? effectsLabel() + ' · ' + active.length : effectsLabel();
    effectList.hidden = !active.length;
    effectList.replaceChildren(...active.map(effectRow));
    effectArchive.hidden = !archived.length;
    if (!archived.length) effectArchive.open = false;
    effectArchive.querySelector('summary').textContent = (language === 'ru' ? 'Архив' : 'Archive') + ' · ' + archived.length;
    archivedEffectList.replaceChildren(...archived.map(effectRow));
    widgetSettings.hidden = !master;
    const visibleParts = visibleVttCalendarParts(calendar);
    for (const input of calendarParts) input.checked = visibleParts.includes(input.dataset.calendarPart);
    const weatherId = master ? next.weather?.current : next.weather;
    const format = (master ? next.weather?.format : next.weatherFormat) ?? 'both';
    const display = master ? weatherSummary : weatherGuestSummary;
    const condition = weatherPresentation(isVttWeatherId(weatherId)?weatherId:undefined,['crows','classic'].includes(next.mapMode)?(master?calendar?.climate:next.weatherClimate):undefined);
    display.replaceChildren();
    if (condition && format !== 'text') {
      const icon = document.createElement('span');
      icon.className = 'vtt-weather-icon';
      icon.setAttribute('aria-hidden', 'true');
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
      svg.setAttribute('viewBox',VTT_WEATHER_ICON_VIEWBOX);svg.setAttribute('fill','currentColor');svg.setAttribute('fill-rule','evenodd');svg.setAttribute('focusable','false');
      path.setAttribute('d',condition.icon);svg.append(path);icon.append(svg);
      display.append(icon);
    }
    const weatherName = condition?.[language] ?? (language === 'ru' ? 'Погода' : 'Weather');
    if (!condition || format !== 'icon') display.append(weatherName);
    const effect=weatherEffect(condition?weatherId:undefined,next.mapMode==='crows',language);
    if(effect.short){const penalty=document.createElement('small');penalty.className='vtt-weather-penalty';penalty.dataset.vttWeatherPenalty='';penalty.textContent=effect.short;display.append(penalty);}
    const label=weatherName+(effect.short?' · '+effect.short:'');
    display.setAttribute('aria-label',label);weather.setAttribute('aria-label',label);
    display.title=effect.detail;
    weatherGuestDetail.textContent=effect.detail;weatherMasterDetail.textContent=effect.detail;
    weatherMasterDetail.hidden=!effect.detail;
    if(!effect.detail)weather.open=false;
    weather.classList.toggle('has-details',!!effect.detail);
    weather.hidden = master || !condition || Boolean(next.dungeonInside);
    weatherEditor.hidden = !master || !next.weather?.enabled;
    weatherControls.hidden = !master;
    if (master) {
      updateWeatherChoices(['crows','classic'].includes(next.mapMode));
      const visibleWeather = visibleVttWeatherParts(next.weather);
      for (const input of weatherParts) input.checked = visibleWeather.includes(input.dataset.vttWeatherPart);
      weatherValue.value = next.weather?.current ?? '';
    }
    get('role').textContent = `${role} · ${modeLabels[next.mapMode]} · 5–6 миль`;
    updateProgress();
    if (master) {
      const accessOpen = connected && next.playerPath !== null;
      get('share-controls').hidden = !connected;
      join.hidden = closeAccess.hidden = !accessOpen;
      get('access-closed').hidden = accessOpen;
      rotateLink.textContent = accessOpen ? 'Сменить ссылку' : 'Создать новую ссылку';
      if (accessOpen) join.href = next.playerUrl ?? next.playerPath;
      else join.removeAttribute('href');
      cancel.disabled = !connected || next.proposal === null;
      confirm.disabled = cancel.disabled || previousTravelPlaying();
      cancel.hidden = confirm.hidden = next.proposal == null;
      relocate.disabled = !connected;
      relocate.textContent = next.position ? 'Перенести отряд' : 'Выбрать стартовый гекс';
      confirmRelocation.textContent = next.position ? 'Перенести сюда' : 'Начать здесь';
      relocate.setAttribute('aria-pressed', String(relocation !== undefined));
      relocationPanel.hidden = relocation === undefined;
      const relocationCurrent=canKeepRelocation(relocation,next,true);
      confirmRelocation.disabled = !connected || !relocationCurrent;
      get('cancel-relocation').textContent = next.position ? 'Отмена' : calendarLabels.defer;
      get('relocation-destination').textContent = !relocation ? 'Выберите гекс на карте.'
        : relocationCurrent ? 'Цель: ' + key(relocation.position)
        : 'Комната изменилась. Выберите гекс заново.';
    }else{
      // The static guest places this control next to Route; it is available
      // only for the authenticated author's pending move.
      cancel.hidden=next.canCancelProposal!==true||next.proposal===null;
      cancel.disabled=!connected||cancel.hidden;
    }
    movement.hidden=directTravel(next);
    if(directTravel(next))movement.setAttribute('aria-pressed',String(directTravelAvailable(next)));
    setMoveEnabled(connected && Boolean(next.position));
    if (resetCamera) camera = master ? wholeMapFrame() : undefined;
    drawCamera();
    const projected = master && connected && masterTravelFrame?.revision === next.confirmedTravel?.revision ? masterTravelFrame : undefined;
    const frameFog = projected?.visibilityFrames?.[projected.step];
    const visibility = frameFog ? {...next.visibility, ...frameFog} : undefined;
    const fogView = visibility ? {...next,
      currentKeys:Object.keys(visibility).filter(k => k.startsWith('hex:') && visibility[k] === 'current').map(k => k.slice(4)),
      history:Object.keys(visibility).filter(k => k.startsWith('hex:') && visibility[k] === 'earlier').map(k => k.slice(4))
    } : next;
    const {defs, layer} = drawRoomMap(projected ? {...next, position:projected.position, proposal:null, proposedRoute:undefined} : next, {
      moving: mapMoving(next),
      interactivePois: !master,
      masterLayers: master ? {underMarks: drawMasterLines(next.masterLines ?? []), aboveGrid: drawMasterFog(fogView)} : undefined
    });
    if (projected) layer.querySelector('[data-party]')?.setAttribute('data-vtt-playback-position', key(projected.position));
    if (master && relocation) {
      const {x, y} = toPixel(relocation.position.q, relocation.position.r);
      layer.append(shape('polygon', {points:hexPoints(x, y, HEX_SIZE - 2), fill:'none',
        stroke:'#7dd3fc', 'stroke-width':'3', 'pointer-events':'none', 'data-relocation-target':key(relocation.position)}));
    }
    // A room revision can arrive between keyboard focus and the user's Enter.
    // Reconcile focus only to the same still-authorized interactive POI.
    const focused = document.activeElement;
    const focusedNoteId = !master && map.contains(focused)
      ? focused.closest('[data-vtt-note-id][role=button]')?.dataset.vttNoteId
      : undefined;
    map.replaceChildren(defs, layer);
    if(inspectClient) inspectAt(...inspectClient);
    if (focusedNoteId) {
      const replacement = [...layer.querySelectorAll('[data-vtt-note-id][role=button]')]
        .find(marker => marker.dataset.vttNoteId === focusedNoteId);
      replacement?.focus({preventScroll:true});
    }
  }

  function drawMasterFog({cells, currentKeys, history}) {
    const current = new Set(currentKeys);
    const seen = new Set(history);
    const fog = shape('g', {'data-master-fog': '', 'pointer-events': 'none', 'aria-hidden': 'true'});
    for (const cell of cells) {
      const k = key(cell);
      if (current.has(k)) continue;
      const {x, y} = toPixel(cell.q, cell.r);
      fog.append(shape('polygon', {
        points: hexPoints(x, y, HEX_SIZE),
        'data-fog-cell': k,
        'data-fog-state': seen.has(k) ? 'seen' : 'unseen'
      }));
    }
    return fog;
  }

  function drawMasterLines(lines) {
    const kingdoms = shape('g', {'data-master-kingdoms': '', 'pointer-events': 'none'});
    const obstacles = shape('g', {'data-master-obstacles': '', 'pointer-events': 'none'});
    for (const {kind, from: [x1, y1], to: [x2, y2], stroke} of lines) {
      const boundary = kind === 'kingdom';
      (boundary ? kingdoms : obstacles).append(shape('line', {
        x1, y1, x2, y2, stroke, 'stroke-width': 3, ...(boundary ? {'stroke-dasharray': '6 4'} : {})
      }));
    }
    return [kingdoms, obstacles];
  }

  function setMoveEnabled(enabled) {
    movement.disabled = !enabled || pendingActions>0 || guestPlayingTravel || directTravel()&&!directTravelAvailable();
  }

  async function isRevoked(response) {
    if (master || response.status !== 404) return false;
    const body = await response.json().catch(() => null);
    return body?.revoked === true;
  }


  async function playGuestTravel(response, access) {
    if (guestPlayingTravel || !view || !connected) return false;
    guestPlayingTravel = true;
    updateProgress();setMoveEnabled(false);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let pending = '';
    let step = 0;
    let revision;
    try {
      for (;;) {
        const {value, done} = await reader.read();
        if (done) return false;
        pending += decoder.decode(value, {stream:true});
        const lines = pending.split('\n');
        pending = lines.pop();
        for (const line of lines) {
          const frame = JSON.parse(line);
          if (frame.step !== step || !frame.view || revoked) return false;
          if (!step) {
            if (frame.view.revision <= view.revision || !view.position || !frame.view.position || key(frame.view.position) !== key(view.position)) return false;
            revision = frame.view.revision;
          } else {
            if (frame.view.revision < revision) return false;
            revision = frame.view.revision;
            const marker = map.querySelector('[data-party]');
            if (marker) {
              const {x, y} = toPixel(frame.view.position.q, frame.view.position.r);
              marker.setAttribute('data-vtt-party-moving', '');
              marker.setAttribute('cx', x);
              marker.setAttribute('cy', y);
              await new Promise(resolve => setTimeout(resolve, 270));
            }
          }
          if (revoked || !connected || access !== personalAccess()) return false;
          draw(frame.view);
          map.querySelector('[data-party]')?.setAttribute('data-vtt-playback-position', key(frame.view.position));
          if (frame.final) {personalAccess.observeWorld?.(frame.view);return true;}
          step++;
        }
      }
    } finally {
      guestPlayingTravel = false;
      updateProgress();setMoveEnabled(connected&&Boolean(view?.position));
      await reader.cancel().catch(() => {});
    }
  }

  async function refresh(force=false) {
    if (revoked || guestPlayingTravel || !force&&pendingActions) return;
    let access = personalAccess();
    const pollingHeaders = !master && connected && view && access === lastViewAccess
      ? {...withPersonalAccess(access), 'x-vtt-travel-after':String(view.revision)} : withPersonalAccess(access);
    let response = await request('/state', {headers:pollingHeaders});
    if (access !== personalAccess()||!force&&pendingActions) {void response.body?.cancel().catch(()=>{});return;}
    if (response.status === 304 && !master && connected) return;
    if (!master && response.headers.get('content-type')?.startsWith('application/x-ndjson')) {
      if (await playGuestTravel(response, access)) return;
      access = personalAccess();
      response = await request('/state', {headers:withPersonalAccess(access)});
      if (await isRevoked(response)) return showRevoked();
      if (!response.ok) throw new Error('Travel interrupted');
      const settled = await response.json();
      if (settled.revision >= lastAppliedRevision && !revoked && access === personalAccess()) {
        lastViewAccess = access;
        draw(settled);
      }
      return;
    }
    if (master && masterKey && !masterActivated && response.status === 404) {
      const activation = await request('/activate', {method: 'POST', headers});
      if (!activation.ok) throw new Error('Room unavailable');
      masterActivated = true;
      response = await request('/state', {headers});
    }
    if (await isRevoked(response)) return showRevoked();
    if (!response.ok) throw new Error('Room unavailable');
    if (master) masterActivated = true;
    const next = await response.json();
    if (access !== personalAccess() || next.revision < lastAppliedRevision) return;
    const changedAccess = lastViewAccess !== access;
    lastViewAccess = access;
    await applyRoomView(next, changedAccess);
  }

  function playMasterTravel(previous, next) {
    const travel = next.confirmedTravel;
    if (previous && masterTravelFrame && travel?.revision === masterTravelFrame.revision) return;
    masterTravelFrame = undefined;
    if (!previous || !travel || previous.revision >= travel.revision ||
        (!previous.position || key(previous.position) !== key(travel.from)) || travel.steps.length < 2) return;
    const places = [travel.from, ...routePositions({position:travel.from, proposedRoute:travel.steps})];
    const playback = {revision:travel.revision, step:0, position:places[0], visibilityFrames:travel.visibilityFrames};
    masterTravelFrame = playback;
    const active = () => connected && masterTravelFrame === playback && view?.confirmedTravel?.revision === playback.revision;
    const advance = () => {
      if (!active()) return;
      const destination = places[playback.step + 1];
      if (!destination) {
        masterTravelFrame = undefined;
        draw(view);
        return;
      }
      const marker = map.querySelector('[data-party]');
      if (marker) {
        const {x, y} = toPixel(destination.q, destination.r);
        marker.setAttribute('data-vtt-party-moving', '');
        marker.setAttribute('cx', x);
        marker.setAttribute('cy', y);
      }
      setTimeout(() => {
        if (!active()) return;
        playback.step++;
        playback.position = destination;
        draw(view);
        setTimeout(advance, 40);
      }, 270);
    };
    setTimeout(advance, 40);
  }

  async function applyRoomView(next, changedAccess = false) {
    if (revoked || next.revision < lastAppliedRevision) return;
    if (!connected || !view || next.revision > view.revision ||
        (next.revision === view.revision && (progress.dataset.error || changedAccess))) {
      const previous = connected ? view : undefined;
      if (!master && !connected) commandError = '';
      connected = true;
      receivedRoom = true;
      if (announceLiveResume) get('resume-notice').hidden = false;
      delete progress.dataset.error;
      if (connectionStatus !== progress) connectionStatus.textContent = '';
      if (master) {
        playMasterTravel(previous, next);
        clearTimeout(confirmAvailabilityTimer);
        const delay = next.confirmWaitMs ?? 0;
        confirmAvailableAt = performance.now() + delay;
        if (delay) {
          confirmAvailabilityTimer = setTimeout(() => {
            if (connected && view?.revision === next.revision) draw(view);
          }, delay + 1);
        }
      }
      draw(next);
      if (master) {
        const {position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, visibilityMode, calendar, timedEffects, weather} = next;
        const snapshot = {schema: 1, position, revision, rotated, mapMode, history, cells, currentKeys, routes, marks, pois, masterLines, visibilityMode,
          ...(calendar && {calendar}), ...(timedEffects && {timedEffects}), ...(weather && {weather})};
        const cache = await masterCache;
        if (!cache) {
          saveWarning.hidden = false;
        } else {
          try {
            await writeVttRoom(cache.key, snapshot);
            clearVttRoomHandoff(cache.key, revision);
            saveWarning.hidden = !editorMapSaveFailed;
          } catch {
            saveWarning.hidden = false;
            try {
              writeVttRoomHandoff(cache.key, snapshot);
            } catch {
              // The live view still contains the most recent confirmed position.
            }
          }
        }
      }
    }
  }

  function hidePlayerView(message) {
    connected = false;
    view = undefined;
    battle?.update({enabled:false,master:false,language});
    updateCompendium?.();
    exportArchive.disabled = true;
    exportPng.disabled = true;
    refreshPersonalNotes();
    heroAccess.updateWorld?.(undefined);
    personalAccess.observeWorld?.(undefined);
    position.value = '—';
    calendarSummary.hidden = true;
    updateDungeon(undefined);
    publicEffects.hidden = true;
    resetPublicEffects();
    widgetSettings.hidden = true;
    weather.hidden = true;
    weatherEditor.hidden = true;
    get('role').textContent = role;
    if (connectionStatus !== progress) progress.textContent = '';
    connectionStatus.textContent = message;
    map.replaceChildren();
    setMoveEnabled(false);
  }

  function showRevoked() {
    revoked = true;
    hidePlayerView(document.documentElement.lang === 'en' ? 'Access from this link is closed' : 'Доступ по этой ссылке закрыт');
  }

  function updateProgress() {
    const widgetSettingsDisabled = !master || !connected || Boolean(pendingActions);
    const calendar = readVttCalendar(view?.calendar);
    for (const input of calendarParts) {
      input.disabled = widgetSettingsDisabled || !canToggleVttCalendarPart(calendar, input.dataset.calendarPart);
    }
    for (const input of weatherParts) input.disabled = widgetSettingsDisabled;
    weatherRoll.disabled = weatherValue.disabled = widgetSettingsDisabled || !view?.weather?.enabled;
    const waitingForTravel = guestPlayingTravel || master && view?.proposal != null && previousTravelPlaying();
    const ru = document.documentElement.lang !== 'en';
    const turnStatus = view?.proposal == null ? '' : (ru ? 'Ход предложен' : 'Move proposed');
    map.setAttribute('aria-busy',String(Boolean(pendingActions||guestPlayingTravel)));
    setMoveEnabled(connected&&Boolean(view?.position));
    progress.textContent = commandError || (pendingActions ? (ru ? 'Отправка…' : 'Sending…')
      : waitingForTravel ? (ru ? 'Дождитесь завершения перемещения' : 'Wait for movement to finish') : turnStatus);
  }

  async function action(kind, details = {}) {
    if (revoked || !connected || guestPlayingTravel || pendingActions&&(isRouteCommand({kind})||isRelocateCommand({kind}))) return;
    commandError = '';
    pendingActions++;
    updateProgress();
    try {
      const access = personalAccess(), before=view;
      const command={kind, revision:before?.revision, ...details,
        ...(isRouteCommand({kind})&&Number.isSafeInteger(before?.routeBasis)&&{routeBasis:before.routeBasis})};
      const post=action=>request(kind.startsWith('battle-')?'/state?view=battle-scene':'/state', {method:'POST',
        headers:{...withPersonalAccess(access), 'content-type':'application/json'},body:JSON.stringify(action)});
      let response=await post(command);
      if (await isRevoked(response)) return showRevoked();
      let problem=response.status===409?await response.json().catch(()=>null):undefined;
      if(problem?.code==='room-changed'&&(isRouteCommand(command)||isRelocateCommand(command))){
        // The rejected command did not commit. Do not rebase a click made on
        // a previous position or replace a competing proposal. This plain
        // state read deliberately does not replay a movement animation.
        const current=await request('/state',{headers:withPersonalAccess(access)});
        if(await isRevoked(current))return showRevoked();
        if(current.ok&&access===personalAccess()&&!revoked){
          const fresh=await current.json();
          if(fresh.revision>=lastAppliedRevision){
            const changedAccess=lastViewAccess!==access;
            lastViewAccess=access;
            await applyRoomView(fresh,changedAccess);
            if(!revoked&&connected&&access===personalAccess()&&fresh.revision>command.revision&&(canRetryRoute(command,before,fresh)||canRetryRelocation(command,before,fresh,master))){
              response=await post({...command,revision:fresh.revision});
              if(await isRevoked(response))return showRevoked();
              problem=response.status===409?await response.json().catch(()=>null):undefined;
            }
          }
        }
      }
      if(problem?.code==='room-changed'&&['crow-institution-purchase','crow-institution-sale'].includes(kind)){
        const freshResponse=await request('/state',{headers:withPersonalAccess(access)});
        if(await isRevoked(freshResponse))return showRevoked();
        if(freshResponse.ok&&access===personalAccess()&&!revoked){
          const fresh=await freshResponse.json(),pick=(v)=>{
            const h=v?.villageServiceHeroes?.find(h=>h.id===command.id);
            const visit=v?.pois?.find(p=>p.noteId===command.village);
            const row=kind==='crow-institution-sale'?h?.sales?.find(x=>x.type===command.building&&x.entryId===command.entryId):visit?.merchandise?.find(x=>x.type===command.building&&x.id===command.offer);
            return h&&row?{row,foreign:h.foreign,gold:h.gold}:undefined;
          };
          const was=pick(before),is=pick(fresh),same=was&&is&&JSON.stringify(was.row)===JSON.stringify(is.row)&&was.foreign===is.foreign&&(kind==='crow-institution-sale'||is.gold>=command.price);
          if(fresh.revision>=lastAppliedRevision){const changed=lastViewAccess!==access;lastViewAccess=access;await applyRoomView(fresh,changed);}
          if(same&&fresh.revision>command.revision&&fresh.villageVisitBasis===command.villageVisitBasis&&fresh.routeBasis===command.routeBasis&&!fresh.dungeonInside&&connected&&!revoked){
            response=await post({...command,revision:fresh.revision});if(await isRevoked(response))return showRevoked();problem=response.status===409?await response.json().catch(()=>null):undefined;
          }
        }
      }
      if(response.ok){
        const {view:updated}=await response.json();
        if(updated&&access===personalAccess()&&updated.revision>=lastAppliedRevision){
          const changedAccess=lastViewAccess!==access;
          lastViewAccess=access;
          await applyRoomView(updated,changedAccess);
        }else await refresh(true);
        return true;
      }
      const ru=document.documentElement.lang!=='en';
      commandError=response.status===503
        ?(ru?'Не удалось сохранить состояние комнаты':'Could not save room state')
        :isRouteCommand(command)&&['room-changed','route-changed'].includes(problem?.code)
          ?(ru?'Маршрут изменился. Проверьте карту и предложите ход снова.':'The route changed. Check the map and propose again.')
          :({'crow-purchase-funds':ru?'Недостаточно золота':'Insufficient gold','crow-purchase-space':ru?'Нет места в инвентаре':'No inventory space','crow-purchase-stock':ru?'Товара нет в наличии':'Out of stock','crow-sale-space':ru?'Нет места для монет':'No inventory space for coins','crow-purchase-offer':ru?'Цена или предложение изменились':'Offer or price changed','crow-purchase-visit':ru?'Вы больше не в учреждении':'No longer visiting this institution','room-changed':ru?'Состояние изменилось, повторите действие':'State changed, try again'})[problem?.code]??(ru?'Действие не применено':'Action not applied');
      await refresh(true);
    } catch {
      commandError = 'Связь с комнатой потеряна';
      if (!master && !revoked) hidePlayerView(commandError);
    } finally {
      pendingActions--;
      if (!revoked && (connected || commandError)) updateProgress();
    }
  }

  relocate.addEventListener('click', () => {
    relocation = relocation === undefined ? null : undefined;
    movement.setAttribute('aria-pressed', 'false');
    if (view) draw(view);
  });
  get('cancel-relocation').addEventListener('click', () => {
    relocation = undefined;
    if (view) draw(view);
  });
  confirmRelocation.addEventListener('click', async () => {
    if (!pendingActions && relocation && canKeepRelocation(relocation,view,master) &&
        await action(view.position ? 'relocate-party' : 'place-party', relocationCommandFields(relocation))) {
      relocation = undefined;
      if (view) draw(view);
    }
  });

  window.addEventListener('vtt-workspace-tab-change',()=>{if(view&&directTravel())draw(view);});
  movement.addEventListener('click', () => {
    if(directTravel())return;
    relocation = undefined;
    movement.setAttribute('aria-pressed', String(movement.getAttribute('aria-pressed') !== 'true'));
    if (view) draw(view);
  });
  for (const input of weatherParts) input.addEventListener('change', () => {
    const format = toggleVttWeatherPart(view?.weather, input.dataset.vttWeatherPart);
    input.checked = visibleVttWeatherParts(view?.weather).includes(input.dataset.vttWeatherPart);
    void action('set-weather', {operation:'format', format});
  });
  weatherValue.addEventListener('change', () => {
    const chosen = weatherValue.value;
    weatherValue.value = view?.weather?.current ?? '';
    void action('set-weather', {operation:'choose', weather:chosen});
  });
  weatherRoll.addEventListener('click', () => void action('set-weather', {operation:'roll'}));

  map.addEventListener('keydown', event => {
    const id = event.target.closest('[data-vtt-note-id]')?.dataset.vttNoteId;
    if (id && ['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      openPersonalNote(id);
    }
  });
  map.addEventListener('click', event => {
    if (!view || !connected || pendingActions || guestPlayingTravel) return;
    if (master && relocation !== undefined) {
      const matrix = map.querySelector('[data-room-layer]')?.getScreenCTM();
      if (!matrix) return;
      const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const target = view.cells.find(({q,r}) => {
        const {x,y} = toPixel(q,r);
        const dx = Math.abs(point.x-x), dy = Math.abs(point.y-y);
        return dx <= getHexWidth(HEX_SIZE)/2 && dy <= HEX_SIZE-dx/Math.sqrt(3);
      });
      if (target) {
        relocation = captureRelocation({q:target.q,r:target.r},view);
        draw(view);
      }
      return;
    }
    if(!master){
      const id=event.target.closest('[data-vtt-note-id]')?.dataset.vttNoteId;
      const poi=view.pois?.find(p=>p.noteId===id);
      if(poi&&view.position&&poi.q===view.position.q&&poi.r===view.position.r){openPersonalNote(id);return;}
    }
    if (!mapMoving()) {
      const id = !master && event.target.closest('[data-vtt-note-id]')?.dataset.vttNoteId;
      if (id) openPersonalNote(id);
      else if (!master&&heroAccess.showHex) {
        const matrix=map.querySelector('[data-room-layer]')?.getScreenCTM();
        if(matrix){
          const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
          const cell=view.cells.find(({q,r})=>{const {x,y}=toPixel(q,r);const dx=Math.abs(point.x-x),dy=Math.abs(point.y-y);return dx<=getHexWidth(HEX_SIZE)/2&&dy<=HEX_SIZE-dx/Math.sqrt(3);});
          if(cell)heroAccess.showHex({q:cell.q,r:cell.r});
        }
      }
      return;
    }
    const matrix = map.querySelector('[data-room-layer]')?.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    const last = routePositions(view).at(-1) ?? view.position;
    if (!last) return;
    const direction = vectors.findIndex(([dq, dr]) => {
      const {x, y} = toPixel(last.q + dq, last.r + dr);
      const dx = Math.abs(point.x - x), dy = Math.abs(point.y - y);
      return dx <= getHexWidth(HEX_SIZE) / 2 && dy <= HEX_SIZE - dx / Math.sqrt(3);
    });
    if(direction>=0&&!master&&view.crowRange?.exhausted){
      commandError=document.documentElement.lang==='en'?'Not enough daily travel remaining':'Дневного перехода не хватает';
      updateProgress();return;
    }
    if (direction >= 0) void action('propose-route', {route: [...roomRoute(view), direction]});
  });

  confirm.addEventListener('click', () => void action('confirm'));
  cancel.addEventListener('click', () => void action('cancel'));
  rotateLink.addEventListener('click', () => void action('rotate-player-link', {expectedPlayerPath: view?.playerPath}));
  closeAccess.addEventListener('click', () => void action('close-player-access', {expectedPlayerPath: view?.playerPath}));

  async function followRoom() {
    const revisionAtStart = lastAppliedRevision;
    try {
      await refresh();
    } catch {
      if (!revoked && lastAppliedRevision === revisionAtStart) {
        progress.dataset.error = 'true';
        if (master) {
          const wasConnected = connected;
          connected = false;
          if (announceLiveResume) get('resume-notice').hidden = true;
          const cache = await masterCache;
          if (!connected) {
            const current = view ?? cache?.stored;
            if (current && (wasConnected || !view)) draw({...current, proposal: null, proposedRoute: undefined, playerPath: null});
          }
        }
        if (!master) hidePlayerView(!receivedRoom && joiningStatus ? joiningStatus.unavailable : 'Связь с комнатой потеряна');
        else if (!connected) progress.textContent = view
          ? 'Комната недоступна. Показано последнее сохранённое положение.'
          : 'Связь с комнатой потеряна';
      }
    }
    if (!revoked) setTimeout(followRoom, 200);
  }
  if (!master) window.addEventListener('vtt-locale-change', event => {
    const nextLanguage = event.detail;
    if ((nextLanguage !== 'ru' && nextLanguage !== 'en') || nextLanguage === language) return;
    language = nextLanguage;
    relabelEffects();
    if (view) draw(view);
  });
  if (joiningStatus) connectionStatus.textContent = joiningStatus.waiting;
  void followRoom();
  return personalAccess;
}
