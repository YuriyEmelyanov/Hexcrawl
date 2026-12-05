export const VTT_WEATHER = {
  clear: {icon:'☀️', ru: 'Ясно', en: 'Clear'},
  cloudy: {icon:'☁️', ru: 'Пасмурно', en: 'Cloudy'},
  windy: {icon:'🌬️', ru: 'Ветер', en: 'Windy'},
  fog: {icon:'🌫️', ru: 'Туман', en: 'Fog'},
  rain: {icon:'🌧️', ru: 'Дождь', en: 'Rain'},
  downpour: {icon:'🌧️', ru: 'Ливень', en: 'Downpour'},
  thunderstorm: {icon:'⛈️', ru: 'Гроза', en: 'Thunderstorm'},
  snow: {icon:'❄️', ru: 'Снег', en: 'Snow'}
} as const;

export type VttWeatherId = keyof typeof VTT_WEATHER;
export const VTT_WEATHER_FORMATS = ['icon', 'text', 'both'] as const;
export type VttWeatherFormat = typeof VTT_WEATHER_FORMATS[number];
export type VttWeatherState = {enabled: boolean; current: VttWeatherId | null; format?: VttWeatherFormat};
export const isVttWeatherFormat = (value: unknown): value is VttWeatherFormat =>
  VTT_WEATHER_FORMATS.some(format => format === value);
export const VTT_WEATHER_PARTS = ['icon', 'text'] as const;
export type VttWeatherPart = typeof VTT_WEATHER_PARTS[number];

export function visibleVttWeatherParts(weather: VttWeatherState | undefined): readonly VttWeatherPart[] {
  if (!weather?.enabled) return [];
  return weather.format === undefined || weather.format === 'both' ? VTT_WEATHER_PARTS : [weather.format];
}

export function toggleVttWeatherPart(weather: VttWeatherState | undefined, part: VttWeatherPart): VttWeatherFormat | null {
  const parts = visibleVttWeatherParts(weather);
  return parts.includes(part) ? parts.find(value => value !== part) ?? null : parts.length ? 'both' : part;
}
export const VTT_WEATHER_CHOICES = Object.keys(VTT_WEATHER) as VttWeatherId[];

export function isVttWeatherId(value: unknown): value is VttWeatherId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(VTT_WEATHER, value);
}

export function isVttWeatherState(value: unknown): value is VttWeatherState {
  if (!value || typeof value !== 'object' || !('enabled' in value) || !('current' in value)) return false;
  return (!('format' in value) || isVttWeatherFormat(value.format)) && typeof value.enabled === 'boolean' && (value.current === null || isVttWeatherId(value.current));
}

export function rollVttWeather(random = Math.random): VttWeatherId {
  return VTT_WEATHER_CHOICES[Math.floor(random() * VTT_WEATHER_CHOICES.length)];
}
