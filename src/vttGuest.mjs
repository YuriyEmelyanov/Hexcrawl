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
  const request = (path, options) => guest.request(new Request(new URL(path, location.origin), options));

  window.addEventListener('pagehide', event => {
    if (!event.persisted) guest.close();
  });

  setupRoomView({
    setupHeroAccess, bindVttEffectResize,
    canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
    visibleVttCalendarParts, toggleVttCalendarPart, makePlayerArchive, readPlayerArchive, playerArchiveFrame,
    createMapPng, terrainNames, geometry, createRoomArtwork, roomRoute, routePositions, vectors, terrainTextures,
    clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff,
    isVttWeatherId, VTT_WEATHER, VTT_WEATHER_CHOICES, visibleVttWeatherParts, toggleVttWeatherPart,
    heroAccess: {...heroAccess, selfRegistration:true, roomIdentity:host}, catalog,
    roomPath: '/play/' + invite, master: false, request,
    joiningStatus: {
      waiting: 'Ожидание подключения мастера…',
      unavailable: 'Не удалось подключиться по этой ссылке. Проверьте, что мастер открыл игру, или попросите новую ссылку.'
    }
  });
}
