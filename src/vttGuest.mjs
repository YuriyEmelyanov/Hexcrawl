import {bindMapCloudCamera} from './rendering/mapCloudCamera.ts';
import {battleTokenUrl,mountBattleScene} from './battleSceneUi.mjs';
import {battleHeroQuick} from './battleHeroActions.mjs';
import './battle-scene.css';
import './vtt-battle-toast.css';
import {mountBattleToast} from './vttBattleToast.ts';
import {setGuestLabels, setGuestSharedLabels} from './guestLabels.ts';
import {localPoiType} from './poiDetails.ts';
import {heroCardBundle,readHeroCardBundle} from './vttHeroCards.ts';
import {mountClassicInventory} from '../scripts/vtt-preview/classic-inventory-ui.mjs';
import './crows-folio.css';
import roomMarkup from '../scripts/vtt-preview/index.html?raw';
import {setupRoomView} from '../scripts/vtt-preview/room-view.mjs';
import {setupHeroAccess} from '../scripts/vtt-preview/hero-player-ui.mjs';
import {mountPartyGuest} from './Party.tsx';
import './styles.css';
import '../scripts/vtt-preview/style.css';
import {bindVttEffectResize} from './vttEffectResize.ts';
import {canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
  visibleVttCalendarParts, toggleVttCalendarPart} from './vttCalendar.ts';
import {makePlayerArchive, readPlayerArchive, playerArchiveFrame} from './vttPlayerArchive.ts';
import {createMapPng} from './rendering/mapPng.ts';
import {terrainNames} from './rendering/terrainNames.ts';
import * as geometry from './rendering/baseHexArtwork.ts';
import {createRoomArtwork, pointPictogram, roomRoute, routePositions, vectors} from './rendering/vttMapArtwork.ts';
import {terrainTextures} from './rendering/terrainBlend.ts';
import catalog from './rendering/engravingCatalog.json';
import {clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff} from './vttMapCache.ts';
import {isVttWeatherId, VTT_WEATHER, VTT_WEATHER_ICON_VIEWBOX, VTT_WEATHER_CHOICES, weatherChoices, weatherEffect, weatherPresentation, visibleVttWeatherParts, toggleVttWeatherPart} from './vttWeather.ts';
import * as heroAccess from './vttHeroAccess.ts';
import {VttP2pGuest} from './vttPeerTransport.ts';
import {chatClientIdentity, mountVttChat} from './vttChat.ts';
import {navigateVttTabs, readWorkspaceLanguage, saveWorkspaceLanguage, workspaceTabIcon, VTT_PLAYER_TABS, VTT_TOOLBAR_LABELS, WORKSPACE_LANGUAGES, workspaceLanguageLabel, workspaceTabLabel} from './vttTabs.ts';
import {workspaceNavigation} from './workspaceNavigation.ts';
import {bindWorkspacePanel, readWorkspacePanel, workspacePanelLabels, workspacePanelToggle} from './workspacePanel.ts';
import {mountCompendium,createCompendiumItems} from './vttCompendium.ts';
import './vtt-reference-library.css';

function makePanelIcon(pathData) {
  const namespace = 'http://www.w3.org/2000/svg';
  const icon = document.createElementNS(namespace, 'svg');
  icon.setAttribute('viewBox', '0 0 24 24');
  icon.setAttribute('aria-hidden', 'true');
  icon.setAttribute('focusable', 'false');
  const path = document.createElementNS(namespace, 'path');
  path.setAttribute('d', pathData);
  icon.append(path);
  return icon;
}

function createPlayerTabs(roomScope, navigationChanged) {
  const room = document.querySelector('.vtt-room-card');
  const sidebar = room.querySelector('.side-panel');
  const controls = sidebar.querySelector('.vtt-game-controls');
  const mapViewport = room.querySelector('.map-viewport');
  const connectionStatus = document.createElement('p');
  connectionStatus.id = 'vtt-connection-status';
  connectionStatus.setAttribute('role','status');
  sidebar.id = 'vtt-side-panel';
  room.classList.add('vtt-has-panel-header');
  room.dataset.vttPanelRoot = '';

  const header = document.createElement('div');
  header.className = 'vtt-panel-header';
  header.dataset.workspaceShell = '';
  const collapse = document.createElement('button');
  collapse.type = 'button';
  collapse.className = 'side-panel-toggle';
  collapse.setAttribute('aria-controls', sidebar.id);
  const desktopArrow = document.createElement('span');
  desktopArrow.className = 'side-panel-toggle__desktop';
  desktopArrow.setAttribute('aria-hidden', 'true');
  const mobileArrow = document.createElement('span');
  mobileArrow.className = 'side-panel-toggle__mobile';
  mobileArrow.setAttribute('aria-hidden', 'true');
  collapse.append(desktopArrow, mobileArrow);
  const labels = workspacePanelLabels[language];
  const toolbarLabels = VTT_TOOLBAR_LABELS[language];
  const grip = document.createElement('div');
  grip.className = 'workspace-panel-grip';
  grip.setAttribute('role','separator');
  grip.setAttribute('aria-controls',sidebar.id);
  grip.setAttribute('aria-label',labels.size);
  room.prepend(grip);
  const layout = bindWorkspacePanel(room,grip,'guest', side => {
    panelSide = side;
    updateToggle(room.classList.contains('is-panel-collapsed'));
  });
  let panelSide = 'left';
  function setCollapsed(value, persist = true) {
    const restore = layout.anchor();
    room.classList.toggle('is-panel-collapsed', value);
    sidebar.inert = value;
    // Keep the single live status reachable even when the workspace is
    // collapsed: an offline guest has a deliberately blank projected map.
    if (value && connectionStatus.parentNode !== mapViewport) mapViewport.append(connectionStatus);
    else if (!value && connectionStatus.parentNode !== controls.parentNode) controls.before(connectionStatus);
    grip.tabIndex = value ? -1 : 0;
    if (persist) layout.setCollapsed(value);
    updateToggle(value);
    restore();
  }
  function updateToggle(collapsed) {
    const control = workspacePanelToggle(panelSide, collapsed, language);
    collapse.setAttribute('aria-expanded', String(!collapsed));
    collapse.setAttribute('aria-label', control.label);
    collapse.title = control.title;
    desktopArrow.textContent = control.desktopArrow;
    mobileArrow.textContent = control.mobileArrow;
  }
  collapse.addEventListener('click', () => setCollapsed(!room.classList.contains('is-panel-collapsed')));

  function applyPreferences(value) {
    panelSide = value.side;
    setCollapsed(value.collapsed,false);
  }
  applyPreferences(readWorkspacePanel('guest'));

  const diceWidget=document.createElement('button');
  diceWidget.type='button';diceWidget.className='vtt-dice-widget';diceWidget.dataset.vttDiceWidget='';
  diceWidget.setAttribute('aria-controls','vtt-dice-widget-panel');diceWidget.setAttribute('aria-expanded','false');
  const diceIcon=document.createElement('img');diceIcon.src='/workspace/dice.svg';diceIcon.alt='';diceWidget.append(diceIcon);
  const diceWidgetCaption=document.createElement('small');diceWidgetCaption.dataset.diceWidgetCaption='';diceWidget.append(diceWidgetCaption);
  room.querySelector('.vtt-map-widgets').prepend(diceWidget);
  const diceSetting=document.createElement('label'),diceCheck=document.createElement('input'),diceCaption=document.createElement('span');
  diceCheck.type='checkbox';diceCheck.dataset.vttDiceWidgetSetting='';
  try{diceCheck.checked=localStorage.getItem('hexcrawl-ui-dice-widget')!=='off';}catch{diceCheck.checked=true;}
  diceWidget.hidden=!diceCheck.checked;
  diceCheck.addEventListener('change',()=>{diceWidget.hidden=!diceCheck.checked;try{localStorage.setItem('hexcrawl-ui-dice-widget',diceCheck.checked?'on':'off');}catch{}});
  diceSetting.append(diceCheck,diceCaption);
  const list = document.createElement('div');
  list.setAttribute('role', 'tablist');
  const narrow = matchMedia('(max-width:900px)');
  const setOrientation = () => list.setAttribute('aria-orientation',narrow.matches ? 'horizontal' : 'vertical');
  narrow.addEventListener('change',setOrientation);
  setOrientation();
  list.setAttribute('aria-label', toolbarLabels.panel);
  list.className = 'vtt-tab-bar';
  const movement = controls.querySelector('#movement').closest('section');
  const heroes = controls.querySelector('#player-heroes');
  // The guest uses precisely the projected artwork, never the master's map.
  const worldEmpty = document.createElement('p');
  worldEmpty.dataset.vttWorldEmpty = '';
  const worldDetails=document.createElement('section');
  worldDetails.className='guest-world-detail world-folio';
  const worldLevels=document.createElement('div');
  worldLevels.className='editor-detail-tabs';
  worldLevels.setAttribute('role','tablist');
  const levelKeys=['world','realm','region','hex','poi','battles','notes'];
  let worldLevel='hex',worldProjection,worldHex;
  const levelEntries=levelKeys.map(key=>{
    const button=document.createElement('button'),panel=document.createElement('div'),summary=document.createElement('p');
    button.type='button';button.id='guest-detail-tab-'+key;button.dataset.guestMapDetail=key;
    button.setAttribute('role','tab');panel.id='guest-detail-'+key;panel.className='editor-detail-panel';panel.setAttribute('role','tabpanel');
    button.setAttribute('aria-controls',panel.id);panel.setAttribute('aria-labelledby',button.id);
    // Area hierarchy is not granted by current projection; keep it explicitly unavailable.
    button.disabled=key==='realm'||key==='region';
    button.addEventListener('click',()=>selectWorldLevel(key));
    panel.append(summary);worldLevels.append(button);return {key,button,panel,summary};
  });
  const worldPanel=levelEntries.find(e=>e.key==='world').panel;
  const worldName=document.createElement('p'),worldDescription=document.createElement('p');
  worldName.dataset.guestWorldName='';worldName.className='guest-world-name';
  worldDescription.dataset.guestWorldDescription='';worldDescription.className='readable-prose';
  worldPanel.prepend(worldName,worldDescription);
  const pointPanel=levelEntries.find(e=>e.key==='poi').panel;
  pointPanel.append(worldEmpty,controls.querySelector('#point-card'),controls.querySelector('#personal-notes'));
  levelEntries.find(e=>e.key==='notes').panel.append(controls.querySelector('#general-note-card'));
  worldDetails.append(worldLevels,...levelEntries.map(e=>e.panel));
  worldLevels.addEventListener('keydown',event=>navigateVttTabs(worldLevels,event));
  const sameHex=(a,b)=>a&&b&&a.q===b.q&&a.r===b.r;
  const localTerrain=cell=>cell?(terrainNames[cell.water??cell.biome]?.[language]??cell.water??cell.biome??'—'):'—';
  function drawWorldDetails(){
    const ru=language==='ru',names=ru?['Мир','Земли','Регион','Гекс','Точка','Бои','Заметки']:['World','Lands','Region','Hex','Point','Battles','Notes'];
    const world=worldProjection?.world;
    worldName.textContent=world?.name??'';worldName.hidden=!world?.name;
    worldDescription.textContent=world?.description??'';worldDescription.hidden=!world?.description;
    const cells=worldProjection?.cells??[];
    const cell=cells.find(c=>sameHex(c,worldHex))??cells.find(c=>sameHex(c,worldProjection?.position));
    worldHex=cell?{q:cell.q,r:cell.r}:undefined;
    const points=cell?(worldProjection?.pois??[]).filter(p=>sameHex(p,cell)):[];
    for(const [index,entry] of levelEntries.entries()){
      entry.button.textContent=names[index];entry.button.setAttribute('aria-selected',String(entry.key===worldLevel));entry.button.tabIndex=entry.key===worldLevel?0:-1;entry.panel.hidden=entry.key!==worldLevel;
      entry.summary.textContent=entry.key==='world'?(ru?'Гексов в видимом фрагменте: ':'Hexes in visible fragment: ')+cells.length:
        entry.key==='hex'?(cell?localTerrain(cell)+(points.length?' · '+(ru?'Точек: ':'Points: ')+points.length:''):(ru?'Выберите видимый гекс.':'Select a visible hex.')):
        entry.key==='battles'?(worldProjection?.battleScene&&sameHex(worldProjection.battleScene.hex,cell)?worldProjection.battleScene.name??(ru?'Текущий бой':'Current battle'):(ru?'Нет доступных боёв в этом гексе.':'No accessible battles in this hex.')):'';
      entry.summary.hidden=entry.key==='poi'||entry.key==='notes';
    }
    worldLevels.setAttribute('aria-label',ru?'Уровень карты':'Map detail');
  }
  function selectWorldLevel(key){worldLevel=key;drawWorldDetails();}
  const contents = {
    world: [worldDetails],
    hexcrawl: [controls.querySelector('#progress'), movement],
    battle: [],
    chat: [],
    characters: [heroes],
    reference: [],
    settings: [controls.querySelector('#player-archive-actions')],
  };
  header.append(collapse, list);
  room.prepend(header);
  const tabs = VTT_PLAYER_TABS.map(key => {
    const tab = document.createElement('button');
    const panel = document.createElement('div');
    tab.type = 'button';
    tab.id = 'vtt-tab-' + key;
    tab.dataset.vttTab = key;
    tab.setAttribute('aria-label', workspaceTabLabel(key,language));
    tab.title = workspaceTabLabel(key,language);
    const image=document.createElement('img');image.src=workspaceTabIcon(key);image.alt='';image.className='workspace-generation-icon';
    image.setAttribute('aria-hidden','true');
    image.style.cssText='width:34px;height:34px;object-fit:contain;pointer-events:none';
    tab.append(image);
    tab.setAttribute('role', 'tab');
    panel.id = 'vtt-panel-' + key;
    panel.className = 'vtt-tab-panel';
    panel.setAttribute('role', 'tabpanel');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('aria-labelledby', tab.id);
    panel.append(...contents[key]);
    list.append(tab);
    controls.append(panel);
    tab.addEventListener('click', () => {
      select(key);
      setCollapsed(false);
    });
    return {key, tab, panel};
  });
  const languageLabel = document.createElement('div');
  languageLabel.className = 'workspace-language-setting';
  const languageCaption = document.createElement('span');
  const languagePicker = document.createElement('div');
  languagePicker.className = 'workspace-language-switch';
  languagePicker.setAttribute('role','group');
  const languageButtons = WORKSPACE_LANGUAGES.map(([value, name]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.dataset.workspaceLanguage = value;
    button.lang = value;
    button.title = name;
    button.textContent = value.toUpperCase();
    button.addEventListener('click', () => selectLanguage(value));
    languagePicker.append(button);
    return [value,button];
  });
  languageLabel.append(languageCaption,languagePicker);
  const chatProfile=document.createElement('div');
  chatProfile.className='vtt-chat-profile-host';
  const guestSettings=controls.querySelector('#vtt-panel-settings');
  guestSettings.classList.add('guest-settings-panel');
  diceSetting.classList.add('guest-settings-dice');
  guestSettings.prepend(languageLabel,chatProfile,diceSetting);
  function relabel() {
    const localized = VTT_TOOLBAR_LABELS[language];
    worldEmpty.textContent = language === 'ru' ? 'Выберите точку интереса на карте.' : 'Select a point of interest on the map.';
    drawWorldDetails();
    diceWidget.setAttribute('aria-label',localized.dice);
    diceWidget.title = localized.dice;diceCaption.textContent=localized.dice;
    list.setAttribute('aria-label',localized.panel);
    grip.setAttribute('aria-label',workspacePanelLabels[language].size);
    languageCaption.textContent = workspaceLanguageLabel(language);
    languagePicker.setAttribute('aria-label',languageCaption.textContent);
    for (const [value,button] of languageButtons) button.setAttribute('aria-pressed',String(value === language));
    for (const {key,tab} of tabs) {
      tab.setAttribute('aria-label',workspaceTabLabel(key,language));
      tab.title = workspaceTabLabel(key,language);
    }
    updateToggle(room.classList.contains('is-panel-collapsed'));
  }
  relabel();
  function selectLanguage(value) {
    if (language === value) return;
    language = value;
    document.documentElement.lang = language;
    saveWorkspaceLanguage(language);
    relabel();
    setGuestSharedLabels(document,language);
    window.dispatchEvent(new CustomEvent('vtt-locale-change',{detail:language}));
  }
  let activeTab = 'hexcrawl', battleWorkspace=false, battleModeListener;
  let navigation;
  let playerEpoch = 0;
  let playerId;
  let explicitTab = false;
  function select(key, remember = true) {
    if (remember) {
      explicitTab = true;
      navigation?.capture(activeTab, sidebar.scrollTop);
      key = navigation?.select(key) ?? key;
    }
    activeTab = key;
    if(key==='battle'||key==='world'||key==='hexcrawl')battleWorkspace=key==='battle';
    for (const entry of tabs) {
      const active = entry.key === key;
      entry.tab.setAttribute('aria-selected', String(active));
      entry.tab.tabIndex = active ? 0 : -1;
      entry.panel.hidden = !active;
    }
    battleModeListener?.(battleWorkspace);
    window.dispatchEvent(new CustomEvent('vtt-workspace-tab-change',{detail:activeTab}));
    const scoped = navigation;
    const offset = scoped?.offset(activeTab) ?? 0;
    requestAnimationFrame(() => {
      if (scoped === navigation && key === activeTab) sidebar.scrollTop = offset;
    });
  }
  sidebar.addEventListener('scroll', () => navigation?.capture(activeTab, sidebar.scrollTop), {passive:true});
  list.addEventListener('keydown', event => navigateVttTabs(list, event));
  const opensCharacters = new URLSearchParams(location.search).get('panel') === 'characters';
  select(opensCharacters ? 'characters' : 'hexcrawl', false);
  explicitTab = opensCharacters;
  if (opensCharacters) setCollapsed(false,false);
  heroes.open = true;
  return {
    showPoint() { select('world'); selectWorldLevel('poi'); setCollapsed(false); },
    selectPointLevel(){selectWorldLevel('poi');},
    updateWorld(projection){worldProjection=projection;drawWorldDetails();},
    showHex(hex){worldHex=hex;select('world');selectWorldLevel('hex');setCollapsed(false);},
    chat:controls.querySelector('#vtt-panel-chat'),
    chatProfile,
    compendium:controls.querySelector('#vtt-panel-reference'),
    openCharacters() {select('characters'); setCollapsed(false);},
    openChat() {select('chat'); setCollapsed(false);list.querySelector('[aria-selected=true]')?.focus();},
    backToMap() {select('world'); list.querySelector('[aria-selected=true]')?.focus();},
    openBattle() {select('battle');setCollapsed(false);},
    battleWorkspace:()=>battleWorkspace,
    activeTab:()=>activeTab,
    onBattleMode(listener){battleModeListener=listener;},
    onPlayer(id) {
      if (id && id === playerId) return;
      const epoch = ++playerEpoch;
      const wasVerified = !!playerId;
      playerId = id;
      navigation = undefined;
      navigationChanged(undefined);
      applyPreferences(layout.setScope(id ? 'player:' + id : 'guest'));
      if (!id || wasVerified) {
        explicitTab = false;
        select('hexcrawl', false);
      }
      if (!id) return;
      void roomScope.then(opaqueId => {
        if (epoch !== playerEpoch || !opaqueId) return;
        navigation = workspaceNavigation('guest:' + opaqueId + ':' + id, VTT_PLAYER_TABS);
        navigationChanged(navigation);
        if (explicitTab) navigation.select(activeTab);
        else battleWorkspace=navigation.battleView();
        select(explicitTab ? activeTab : navigation.active(), false);
      });
    }
  };
}

const fragment = new URLSearchParams(location.hash.slice(1));
let language = readWorkspaceLanguage(new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'ru');
document.documentElement.lang = language;
const invite = fragment.get('room');
const host = fragment.get('host');
const loading = document.getElementById('vtt-loading');
let guest;

window.addEventListener('hashchange', event => {
  const updated = new URLSearchParams(location.hash.slice(1));
  if (updated.get('room') === invite && updated.get('host') === host) return;
  event.stopImmediatePropagation();
  guest?.close();
  location.reload();
});

if (!/^[\w-]{22}$/.test(invite ?? '') || !/^[0-9a-f]{64}$/.test(host ?? '')) {
  loading.textContent = 'Ссылка на комнату недействительна. Попросите мастера отправить новую.';
} else {
  const template = new DOMParser().parseFromString(roomMarkup, 'text/html');
  setGuestLabels(template,language);
  loading.replaceWith(...Array.from(template.body.children).filter(element => element.tagName !== 'SCRIPT'));
  guest = new VttP2pGuest(invite, host);
  const roomPath = '/play/' + invite;
  let chatIdentity, chatAccess, stopChat, chatScope, battleToast;
  let chatSelection = 0;
  const request = async (path, options) => {
    const url = new URL(path, location.origin);
    if (url.pathname === '/state' && !url.search && options?.method === 'POST' && typeof options.body === 'string') {
      const body = JSON.parse(options.body);
      if (body.kind === 'propose' || body.kind === 'propose-route') {
        const identity = await chatIdentity?.catch(() => undefined);
        if (identity) options = {...options, body: JSON.stringify({...body, chatClient: identity.client})};
      }
    }
    const view = url.searchParams.get('view');
    if (view === 'game-history' || view === 'roll-history' || (view === 'chat' && options?.method === 'POST')) {
      if (chatAccess) options = {...options,headers:{...options?.headers,'x-vtt-hero-access':chatAccess}};
    }
    return guest.request(new Request(url, options));
  };
  const chatHost = document.createElement('div');
  chatHost.className = 'vtt-chat-host';
  const workspace = createPlayerTabs(vttRoomCacheKey(host + ':' + invite).catch(() => undefined),
    navigation => updateCompendium.setNavigation(navigation));
  const updateCompendium = mountCompendium(workspace.compendium, document.documentElement.lang === 'en' ? 'en' : 'ru');
  updateCompendium();
  window.addEventListener('vtt-locale-change',event=>{
    if(event.detail==='en'||event.detail==='ru') updateCompendium.setLanguage(event.detail);
  });
  workspace.chat.append(chatHost);
  const movement = document.getElementById('movement');
  const movementControls = document.createElement('div');
  movementControls.className = 'controls';
  const rosterToggleHost = document.createElement('span');
  rosterToggleHost.style.display = 'contents';
  movement.before(movementControls);
  const cancelMove=document.getElementById('cancel');
  cancelMove.hidden=true;
  movementControls.append(movement,cancelMove,rosterToggleHost);
  const mountRoster = send => {
    const party=mountPartyGuest(rosterToggleHost,send,language);
    return {
      update(data){
        party.update(data);
      },
      dispose(){party.dispose();}
    };
  };
  const mountChat = scope => {
    if (chatScope === scope) return;
    stopChat?.();
    battleToast?.clear();
    chatScope = scope;
    chatIdentity = chatClientIdentity(scope,host);
    stopChat = mountVttChat(chatHost, location.origin, {'x-preview-room':roomPath}, chatIdentity, language, false, request,
      () => guest.connected,undefined,events=>battleToast?.show(events),workspace.chatProfile);
  };
  const setChatAccess = (access, verifiedPlayer) => {
    if (chatSelection && access === chatAccess && !verifiedPlayer) return;
    const selection = ++chatSelection;
    if (access !== chatAccess) {
      stopChat?.();
      battleToast?.clear();
      stopChat = chatScope = chatIdentity = undefined;
      chatAccess = access;
    }
    if (!access) {mountChat(host + ':guest');return;}
    void crypto.subtle.digest('SHA-256',new TextEncoder().encode(access)).then(digest => {
      if (selection !== chatSelection) return;
      const fingerprint = Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
      const bindingKey = 'hexcrawl-chat-player:' + host + ':' + fingerprint;
      let player = verifiedPlayer;
      try {
        if (player) localStorage.setItem(bindingKey,player);
        else player = localStorage.getItem(bindingKey);
      } catch { /* The verified player can still use their chat in this tab. */ }
      mountChat(host + (player ? ':player:' + player : ':access:' + fingerprint));
    }).catch(() => {
      if (selection === chatSelection) mountChat(host + ':tab:' + crypto.randomUUID());
    });
  };
  setChatAccess(undefined);

  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      chatSelection++;
      stopChat?.();
      guest.close();
    }
  });

  const mapCloudSvg=document.getElementById('map');if(mapCloudSvg?.parentElement)bindMapCloudCamera(mapCloudSvg.parentElement,mapCloudSvg);
  setupRoomView({
    poiTypeLabel: label => localPoiType(label, language),
    setupHeroAccess, bindVttEffectResize,
    canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
    visibleVttCalendarParts, toggleVttCalendarPart, makePlayerArchive, readPlayerArchive, playerArchiveFrame,
    createMapPng, terrainNames, geometry, createRoomArtwork, pointPictogram, roomRoute, routePositions, vectors, terrainTextures,
    clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff,
    isVttWeatherId, VTT_WEATHER, VTT_WEATHER_ICON_VIEWBOX, VTT_WEATHER_CHOICES, weatherChoices, weatherEffect, weatherPresentation, visibleVttWeatherParts, toggleVttWeatherPart,
    heroAccess: {...heroAccess, selfRegistration:true, roomIdentity:host,onPlayer:workspace.onPlayer,showPoint:workspace.showPoint,selectPointLevel:workspace.selectPointLevel,updateWorld:projection=>{chatHost.dataset.vttChatCrows=String(projection?.mapMode==='crows');workspace.updateWorld(projection);},showHex:workspace.showHex,activeTab:workspace.activeTab,
      onChatAccess:setChatAccess,mountRoster,classicCardBundle:heroCardBundle,readClassicCardBundle:readHeroCardBundle,mountClassicStock:host=>mountClassicInventory(host,
        (locale,onPick)=>createCompendiumItems('classic',locale,{onPick})),openCharacters:workspace.openCharacters,backToMap:workspace.backToMap,openChat:workspace.openChat}, catalog,
    roomPath, master: false, request, updateCompendium,
    mountBattle({world,send,loadImage,heroContext,sendHero}) {
      const board=document.createElement('div'), panel=document.createElement('div');
      board.hidden=panel.hidden=true;
      world.before(board);
      document.getElementById('vtt-panel-battle').prepend(panel);
      const controller=mountBattleScene(board,panel,{world,send,loadImage,tokenUrl:battleTokenUrl,openBattle:workspace.openBattle,openWorld:workspace.backToMap,
        heroQuick:(participant,scene)=>{
          if(participant.kind!=='hero'||!participant.canMove||!participant.heroId)return undefined;
          const context=heroContext?.();
          if(!context)return undefined;
          const card=context.cards.find(card=>card.id===participant.heroId);
          return battleHeroQuick(card,context.inventory,language,context.classicInventory,{master:false,revision:context.revision,battleSceneId:scene.id,battleSceneStatus:scene.status,actionRecord:context.actionRecords?.find(r=>r.heroId===card?.id),send:sendHero});
        }});
      const toast=mountBattleToast(board,chatHost,workspace.openChat);
      battleToast=toast;
      let current, lastSharedId;
      workspace.onBattleMode(open=>{if(current)controller.update({...current,workspaceOpen:open});});
      return {update(input){
          current=input;
          const shared=input.enabled&&input.scene?.status==='active'?input.scene.id:undefined;
          if(shared&&shared!==lastSharedId){lastSharedId=shared;workspace.openBattle();}
          if(!shared)lastSharedId=undefined;
          toast.setScene(shared);controller.update({...input,workspaceOpen:workspace.battleWorkspace()});
        },dispose(){workspace.onBattleMode(undefined);toast.dispose();if(battleToast===toast)battleToast=undefined;controller.dispose();}};
    },
    joiningStatus: {
      waiting: 'Ожидание подключения мастера…',
      unavailable: 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.'
    }
  });
}
