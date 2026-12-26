import {setupHeroAccess} from '/hero-player-ui.mjs';
import * as heroAccess from '/vtt-hero-access.mjs';
import {setupRoomView} from './room-view.mjs';
import {bindVttEffectResize} from './vtt-effect-resize.mjs';
import {canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS, visibleVttCalendarParts, toggleVttCalendarPart} from '/vtt-calendar.mjs';
import {makePlayerArchive, readPlayerArchive, playerArchiveFrame} from '/vtt-player-archive.mjs';
import {createMapPng} from '/map-png.mjs';
import {terrainNames} from '/terrain-names.mjs';
import * as geometry from '/base-hex-artwork.mjs';
import {createRoomArtwork, pointPictogram, roomRoute, routePositions, vectors} from '/vtt-map-artwork.mjs';
import {terrainTextures} from '/terrain-blend.mjs';
import {clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff} from '/vtt-map-cache.mjs';
import {isVttWeatherId, VTT_WEATHER, VTT_WEATHER_ICON_VIEWBOX, VTT_WEATHER_CHOICES, weatherChoices, weatherEffect, weatherPresentation, visibleVttWeatherParts, toggleVttWeatherPart} from '/vtt-weather.mjs';

const catalog = await fetch('/engraving-catalog.json').then(response => response.json());
setupRoomView({
  setupHeroAccess, bindVttEffectResize,
  canToggleVttCalendarPart, compactVttCalendar, compactVttCalendarDisplay, readVttCalendar, VTT_CALENDAR_LABELS,
  visibleVttCalendarParts, toggleVttCalendarPart, makePlayerArchive, readPlayerArchive, playerArchiveFrame,
  createMapPng, terrainNames, geometry, createRoomArtwork, pointPictogram, roomRoute, routePositions, vectors, terrainTextures,
  clearVttRoomHandoff, readVttRoom, readVttRoomHandoff, vttRoomCacheKey, writeVttRoom, writeVttRoomHandoff,
  isVttWeatherId, VTT_WEATHER, VTT_WEATHER_ICON_VIEWBOX, VTT_WEATHER_CHOICES, weatherChoices, weatherEffect, weatherPresentation, visibleVttWeatherParts, toggleVttWeatherPart, heroAccess, catalog
});
