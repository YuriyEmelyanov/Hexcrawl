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
import {navigateVttTabs, VTT_TAB_LABELS, VTT_TABS} from './vttTabs.ts';

function createPlayerTabs() {
  const controls = document.querySelector('.vtt-game-controls');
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
    settings: [controls.querySelector('#player-archive-actions')],
  };
  controls.append(list);
  const tabs = VTT_TABS.map(key => {
    const tab = document.createElement('button');
    const panel = document.createElement('div');
    tab.type = 'button';
    tab.id = 'vtt-tab-' + key;
    tab.dataset.vttTab = key;
    tab.textContent = VTT_TAB_LABELS.ru[key];
    tab.setAttribute('role', 'tab');
    panel.id = 'vtt-panel-' + key;
    panel.className = 'vtt-tab-panel';
    panel.setAttribute('role', 'tabpanel');
    tab.setAttribute('aria-controls', panel.id);
    panel.setAttribute('aria-labelledby', tab.id);
    panel.append(...contents[key]);
    list.append(tab);
    controls.append(panel);
    tab.addEventListener('click', () => select(key));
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
  return controls.querySelector('#vtt-panel-chat');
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
  createPlayerTabs().append(chatHost);
  const disposeChat = mountVttChat(chatHost, location.origin, {'x-preview-room':roomPath}, chatIdentity, 'ru', false, request);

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
    heroAccess: {...heroAccess, selfRegistration:true, roomIdentity:host}, catalog,
    roomPath, master: false, request,
    joiningStatus: {
      waiting: 'Ожидание подключения мастера…',
      unavailable: 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.'
    }
  });
}
