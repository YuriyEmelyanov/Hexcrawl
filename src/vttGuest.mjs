import roomMarkup from '../scripts/vtt-preview/index.html?raw';
import {setupRoomView} from '../scripts/vtt-preview/room-view.mjs';
import {setupHeroAccess} from '../scripts/vtt-preview/hero-player-ui.mjs';
import './styles.css';
import '../scripts/vtt-preview/style.css';
import {bindVttEffectResize} from './vttEffectResize.ts';
import {canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
  visibleVttCalendarParts, toggleVttCalendarPart} from './vttCalendar.ts';
import {makePlayerArchive, readPlayerArchive, playerArchiveFrame} from './vttPlayerArchive.ts';
import {createMapPng} from './rendering/mapPng.ts';
import {terrainNames} from './rendering/terrainNames.ts';
import * as geometry from './rendering/baseHexArtwork.ts';
import {createRoomArtwork, roomRoute, routePositions, vectors} from './rendering/vttMapArtwork.ts';
import {terrainTextures} from './rendering/terrainBlend.ts';
import catalog from './rendering/engravingCatalog.json';
import {clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff} from './vttMapCache.ts';
import {isVttWeatherId, VTT_WEATHER, VTT_WEATHER_CHOICES, visibleVttWeatherParts, toggleVttWeatherPart} from './vttWeather.ts';
import * as heroAccess from './vttHeroAccess.ts';
import {VttP2pGuest} from './vttPeerTransport.ts';
import {chatClientIdentity, mountVttChat} from './vttChat.ts';
import {navigateVttTabs, VTT_DICE_ICON_PATH, VTT_TAB_ICON_PATHS, VTT_TAB_LABELS, VTT_PLAYER_TABS} from './vttTabs.ts';
import {bindWorkspacePanel, readWorkspacePanel, workspacePanelLabels} from './workspacePanel.ts';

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

function createPlayerTabs() {
  const room = document.querySelector('.vtt-room-card');
  const sidebar = room.querySelector('.side-panel');
  const controls = sidebar.querySelector('.vtt-game-controls');
  sidebar.id = 'vtt-side-panel';
  room.classList.add('vtt-has-panel-header');
  room.dataset.vttPanelRoot = '';

  const header = document.createElement('div');
  header.className = 'vtt-panel-header';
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
  const labels = workspacePanelLabels[document.documentElement.lang === 'en' ? 'en' : 'ru'];
  const grip = document.createElement('div');
  grip.className = 'workspace-panel-grip';
  grip.setAttribute('role','separator');
  grip.setAttribute('aria-controls',sidebar.id);
  grip.setAttribute('aria-label',labels.size);
  room.prepend(grip);
  const layout = bindWorkspacePanel(room,grip,'guest');
  let panelSide = 'left';
  function setCollapsed(value, persist = true) {
    const restore = layout.anchor();
    room.classList.toggle('is-panel-collapsed', value);
    sidebar.inert = value;
    grip.tabIndex = value ? -1 : 0;
    if (persist) layout.setCollapsed(value);
    collapse.setAttribute('aria-expanded', String(!value));
    const label = value ? 'Развернуть панель' : 'Свернуть панель';
    collapse.setAttribute('aria-label', label);
    collapse.title = label;
    desktopArrow.textContent = value === (panelSide === 'left') ? '›' : '‹';
    mobileArrow.textContent = value ? '⌃' : '⌄';
    restore();
  }
  collapse.addEventListener('click', () => setCollapsed(!room.classList.contains('is-panel-collapsed')));

  const preferences = document.createElement('details');
  preferences.className = 'workspace-panel-settings control-block';
  const preferencesTitle = document.createElement('summary');
  preferencesTitle.textContent = labels.size;
  const sideLabel = document.createElement('label');
  sideLabel.className = 'workspace-panel-side';
  sideLabel.textContent = labels.side;
  const side = document.createElement('select');
  side.append(new Option(labels.left,'left'),new Option(labels.right,'right'));
  sideLabel.append(side);
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'secondary';
  reset.textContent = labels.reset;
  preferences.append(preferencesTitle,sideLabel,reset);
  side.addEventListener('change', () => {
    panelSide = side.value === 'right' ? 'right' : 'left';
    layout.setSide(panelSide);
    setCollapsed(false,false);
  });
  reset.addEventListener('click', () => {
    layout.reset();
    panelSide = 'left';
    side.value = panelSide;
    setCollapsed(false,false);
  });
  function applyPreferences(value) {
    panelSide = value.side;
    side.value = panelSide;
    setCollapsed(value.collapsed,false);
  }
  applyPreferences(readWorkspacePanel('guest'));

  const diceToggle = document.createElement('button');
  diceToggle.type = 'button';
  diceToggle.dataset.vttDiceToggle = '';
  diceToggle.setAttribute('aria-label', 'Кубики');
  diceToggle.setAttribute('aria-expanded', 'false');
  diceToggle.title = 'Кубики';
  diceToggle.append(makePanelIcon(VTT_DICE_ICON_PATH));
  diceToggle.addEventListener('click', () => setCollapsed(false));
  const diceHost = document.createElement('div');
  diceHost.id = 'vtt-dice-panel';
  diceHost.dataset.vttDiceHost = '';
  diceHost.hidden = true;
  diceToggle.setAttribute('aria-controls', diceHost.id);
  controls.before(diceHost);

  const list = document.createElement('div');
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', 'Панель игры');
  list.className = 'vtt-tab-bar';
  const movement = controls.querySelector('#movement').closest('section');
  const heroes = controls.querySelector('#player-heroes');
  const contents = {
    hexcrawl: [movement, controls.querySelector('#point-card'), controls.querySelector('#personal-notes')],
    chat: [],
    characters: [heroes],
    settings: [preferences,controls.querySelector('#player-archive-actions')],
  };
  header.append(collapse, list, diceToggle);
  room.prepend(header);
  const tabs = VTT_PLAYER_TABS.map(key => {
    const tab = document.createElement('button');
    const panel = document.createElement('div');
    tab.type = 'button';
    tab.id = 'vtt-tab-' + key;
    tab.dataset.vttTab = key;
    tab.setAttribute('aria-label', VTT_TAB_LABELS.ru[key]);
    tab.title = VTT_TAB_LABELS.ru[key];
    tab.append(makePanelIcon(VTT_TAB_ICON_PATHS[key]));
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
  function select(key) {
    for (const entry of tabs) {
      const active = entry.key === key;
      entry.tab.setAttribute('aria-selected', String(active));
      entry.tab.tabIndex = active ? 0 : -1;
      entry.panel.hidden = !active;
    }
  }
  list.addEventListener('keydown', event => navigateVttTabs(list, event));
  select('hexcrawl');
  heroes.open = true;
  return {
    chat:controls.querySelector('#vtt-panel-chat'),
    onPlayer(id) {
      applyPreferences(layout.setScope(id ? 'player:' + id : 'guest'));
    }
  };
}

const fragment = new URLSearchParams(location.hash.slice(1));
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
  loading.replaceWith(...Array.from(template.body.children).filter(element => element.tagName !== 'SCRIPT'));
  guest = new VttP2pGuest(invite, host);
  const roomPath = '/play/' + invite;
  const chatIdentity = chatClientIdentity(host);
  const request = async (path, options) => {
    const url = new URL(path, location.origin);
    if (url.pathname === '/state' && !url.search && options?.method === 'POST' && typeof options.body === 'string') {
      const body = JSON.parse(options.body);
      if (body.kind === 'propose' || body.kind === 'propose-route') {
        const identity = await chatIdentity.catch(() => undefined);
        if (identity) options = {...options, body: JSON.stringify({...body, chatClient: identity.client})};
      }
    }
    return guest.request(new Request(url, options));
  };
  const chatHost = document.createElement('div');
  chatHost.className = 'vtt-chat-host';
  const workspace = createPlayerTabs();
  workspace.chat.append(chatHost);
  const disposeChat = mountVttChat(chatHost, location.origin, {'x-preview-room':roomPath}, chatIdentity, 'ru', false, request,
    () => guest.connected);

  window.addEventListener('pagehide', event => {
    if (!event.persisted) {
      disposeChat();
      guest.close();
    }
  });

  setupRoomView({
    setupHeroAccess, bindVttEffectResize,
    canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
    visibleVttCalendarParts, toggleVttCalendarPart, makePlayerArchive, readPlayerArchive, playerArchiveFrame,
    createMapPng, terrainNames, geometry, createRoomArtwork, roomRoute, routePositions, vectors, terrainTextures,
    clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff,
    isVttWeatherId, VTT_WEATHER, VTT_WEATHER_CHOICES, visibleVttWeatherParts, toggleVttWeatherPart,
    heroAccess: {...heroAccess, selfRegistration:true, roomIdentity:host,onPlayer:workspace.onPlayer}, catalog,
    roomPath, master: false, request,
    joiningStatus: {
      waiting: 'Ожидание подключения мастера…',
      unavailable: 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.'
    }
  });
}
