export const VTT_WEATHER = {
  clear: {ru: 'Ясно', en: 'Clear'},
  cloudy: {ru: 'Пасмурно', en: 'Cloudy'},
  windy: {ru: 'Ветер', en: 'Windy'},
  fog: {ru: 'Туман', en: 'Fog'},
  rain: {ru: 'Дождь', en: 'Rain'},
  downpour: {ru: 'Ливень', en: 'Downpour'},
  thunderstorm: {ru: 'Гроза', en: 'Thunderstorm'},
  snow: {ru: 'Снег', en: 'Snow'}
} as const;

export type VttWeatherId = keyof typeof VTT_WEATHER;
export type VttWeatherState = {enabled: boolean; current: VttWeatherId | null};
export const VTT_WEATHER_CHOICES = Object.keys(VTT_WEATHER) as VttWeatherId[];

export function isVttWeatherId(value: unknown): value is VttWeatherId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(VTT_WEATHER, value);
}

export function isVttWeatherState(value: unknown): value is VttWeatherState {
  if (!value || typeof value !== 'object' || !('enabled' in value) || !('current' in value)) return false;
  return typeof value.enabled === 'boolean' && (value.current === null || isVttWeatherId(value.current));
}

export function rollVttWeather(random = Math.random): VttWeatherId {
  return VTT_WEATHER_CHOICES[Math.floor(random() * VTT_WEATHER_CHOICES.length)];
}
