// Woodcut-style silhouettes: tapered edges, a few cut-away highlights, and
// generous negative space. One shared filled path works at 16–32px as well as
// on larger encounter cards. Transparent cuts inherit the panel background.
export const VTT_WEATHER_ICON_VIEWBOX='0 0 64 64';
const n=(x:number)=>Number(x.toFixed(2));
const polygon=(points:readonly (readonly [number,number])[])=>
  'M'+points.map(([x,y])=>`${n(x)} ${n(y)}`).join('L')+'Z';
// Hand-cut solar disc with bold, tapered rays; scale is only geometry, not
// rendering CSS, so the exact same art is used in each interface.
const sun=(cx:number,cy:number,r:number,rays=8)=>{
  const disc=r*.53;
  let path=`M${n(cx-disc)} ${cy}a${n(disc)} ${n(disc)} 0 1 1 ${n(disc*2)} 0a${n(disc)} ${n(disc)} 0 1 1 ${n(-disc*2)} 0Z`;
  for(let i=0;i<rays;i++){
    const a=2*Math.PI*i/rays-Math.PI/2, tip=r*(i%2?.94:1);
    const at=(d:number,offset:number):[number,number]=>[cx+Math.cos(a+offset)*d,cy+Math.sin(a+offset)*d];
    path+=polygon([at(r*.65,-.19),at(tip,-.025),at(r*.89,.06),at(r*.65,.22)]);
  }
  // Two broad incised marks retain a print-like surface at larger dimensions.
  path+=polygon([[cx-disc*.62,cy-disc*.52],[cx-disc*.05,cy-disc*.76],[cx-disc*.28,cy-disc*.46],[cx-disc*.7,cy-disc*.24]]);
  return path;
};
// Continuous six-arm outline, rather than overlapping strokes (no even-odd
// cancellation at the centre). Broad angular branches survive tiny sizes.
const flake=(cx:number,cy:number,r:number)=>{
 const arm:readonly (readonly [number,number])[]=[[-4,7],[-4,14],[-12,20],[-9,24],[-4,20],[-4,29],[4,29],[4,20],[9,24],[12,20],[4,14],[4,7]];
 const points: [number,number][]=[];
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,c=Math.cos(a),s=Math.sin(a);
  for(const [x,y] of arm)points.push([cx+(x*c+y*s)*r/29,cy+(x*s-y*c)*r/29]);
 }
 return polygon(points);
};
const rainCloud='M4 28C-1 20 5 13 13 13C14 5 24 0 33 4C38 5 42 9 44 14C52 8 63 14 62 25C61 31 56 34 49 34H13C8 34 5 32 4 28Z M9 29Q22 25 36 27Q47 28 57 23L54 28Q43 32 32 30Q17 28 9 31Z M20 13Q26 6 36 11L30 12Q24 12 20 17Z';
const cloudy='M4 43C-1 33 6 24 15 24C15 12 25 6 34 9C41 10 46 15 47 20C56 16 63 23 62 34C62 46 53 51 44 51H16C9 51 6 48 4 43Z M10 44Q22 40 37 42Q49 42 57 36L54 42Q40 48 25 45Q17 45 10 47Z M19 26Q21 15 34 15L30 18Q24 18 23 25Z';
const drop=(x:number,y:number,r:number)=>`M${x} ${y}Q${n(x+r*.36)} ${n(y+r*.78)} ${n(x+r*.32)} ${n(y+r*1.03)}Q${n(x+r*.1)} ${n(y+r*1.55)} ${n(x-r*.36)} ${n(y+r*1.36)}Q${n(x-r*.85)} ${n(y+r*.98)} ${n(x-r*.39)} ${n(y+r*.55)}Z`;
const gust='M2 19Q15 7 34 12Q47 15 52 9Q56 4 49 3Q44 3 43 6L41 6Q42 -1 51 1Q64 3 60 15Q56 24 42 21Q19 15 2 22Z M4 31Q19 24 37 28Q51 31 61 24L61 29Q54 39 37 35Q16 31 4 36Z M2 44Q14 39 28 43Q42 47 44 55Q46 62 35 62Q27 61 26 55L29 55Q35 61 38 57Q41 52 28 50Q14 46 2 49Z';
const fog='M6 17Q9 10 19 10Q23 3 32 4Q40 4 45 11Q55 8 59 17Q62 25 53 28H12Q3 27 6 17Z M23 13Q30 8 36 13L29 14L25 17Z M2 34L61 32L58 37L4 38Z M9 43L63 41L61 45L5 48Z M2 53L54 50L60 55L3 58Z';
const heatLines='M5 38Q12 33 20 37T35 37T50 37L59 34L58 39Q50 45 42 41T27 41T12 42L5 44Z M4 50Q11 45 19 49T34 49T49 49L59 46L57 51Q49 57 41 53T26 53T11 54L4 56Z';
const dunes='M1 52Q15 28 29 39Q43 51 61 27L63 59H1Z M9 52Q20 41 27 46Q32 49 38 50Q25 47 15 55Z M40 53Q53 45 58 40L55 53Z';
const sandstorm='M1 18Q15 10 31 15L46 16L61 10L63 15Q44 25 29 21Q11 17 2 23Z M8 30Q17 25 34 27L61 23L60 29Q44 35 29 33Q17 31 8 35Z M2 8L10 6L14 10L7 12Z M39 6L49 4L53 8L43 10Z M3 30L7 29L8 33L3 35Z '+dunes;
const winterScene=sun(16,16,14,6)+'M1 57L17 37L29 45L42 25L63 56L61 61H1Z M17 42L10 51L19 48L23 49Z M42 32L33 47L42 43L48 46L50 43Z';
const springScene=sun(18,19,17,7)+'M4 58Q27 51 40 52L40 40Q29 36 28 27Q37 28 43 36Q49 25 58 25Q57 37 45 43L44 53Q55 53 62 58L60 61H4Z M34 31L41 39L37 36Z M53 30L46 39L49 33Z';
const autumnScene='M4 58L51 11L54 13L8 61Z M11 39Q2 31 7 23L10 24L13 16L20 20L24 7L31 12L37 3L43 14L53 9L55 22L61 21Q61 35 48 44L35 44L29 51L23 44L14 44Z M17 40L39 23L25 41Z M32 26L30 15L36 24Z M41 32L53 25L50 33Z';
const summerScene=sun(32,23,22,10)+'M1 59Q16 45 35 50Q47 46 63 56L61 61H1Z M15 57Q28 52 37 55L25 56Z';
export const VTT_WEATHER = {
  clear: {icon:sun(32,32,31), ru:'Ясно', en:'Clear'},
  cloudy: {icon:cloudy, ru:'Пасмурно', en:'Cloudy'},
  windy: {icon:gust, ru:'Ветер', en:'Windy'},
  fog: {icon:fog, ru:'Туман', en:'Fog'},
  rain: {icon:rainCloud+drop(14,39,13)+drop(34,39,13)+drop(54,39,13), ru:'Дождь', en:'Rain'},
  downpour: {icon:rainCloud+'M10 38L17 36L10 57L3 60Z M22 38L29 36L22 59L15 62Z M34 38L41 36L34 57L27 60Z M46 38L53 36L46 59L39 62Z M58 38L64 36L57 57L50 60Z', ru:'Ливень', en:'Downpour'},
  thunderstorm: {icon:rainCloud+'M29 36L45 36L36 46H48L22 64L28 50H17Z', ru:'Гроза', en:'Thunderstorm'},
  snow: {icon:flake(32,32,30), ru:'Снег', en:'Snow'},
  blizzard: {icon:'M1 10Q13 3 32 10L37 13L26 15Q13 9 1 16Z M2 25Q14 18 25 22L22 28Q12 25 2 31Z M1 43Q17 37 26 43L27 48Q13 43 1 49Z M8 56L18 53L25 58L8 60Z '+flake(45,34,18),ru:'Метель',en:'Blizzard'},
  coldSnap: {icon:'M10 11Q10 3 19 3Q29 3 29 11V39Q37 45 35 53Q34 62 20 63Q7 63 3 54Q0 44 10 38Z M15 11V42Q10 46 11 50Q11 56 20 56Q29 56 29 50Q29 46 24 42V11Q24 8 20 8Q15 8 15 11Z M18 36H22V46Q26 48 23 52Q20 55 17 51Q15 48 18 46Z '+flake(47,20,16),ru:'Похолодание',en:'Cold snap'},
  heatWave: {icon:sun(32,19,18,8)+heatLines,ru:'Жара',en:'Heat wave'},
  sandstorm: {icon:sandstorm,ru:'Песчаная буря',en:'Sandstorm'}
} as const;

export type VttWeatherId = keyof typeof VTT_WEATHER;
export const VTT_WEATHER_FORMATS = ['icon', 'text', 'both'] as const;
export type VttWeatherFormat = typeof VTT_WEATHER_FORMATS[number];
export type VttWeatherState = {enabled: boolean; current: VttWeatherId | null; format?: VttWeatherFormat; startsAt?:number; expiresAt?:number};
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
// Classic's eight equiprobable outcomes and legacy intervals remain unchanged.
export const VTT_WEATHER_CHOICES = ['clear','cloudy','windy','fog','rain','downpour','thunderstorm','snow'] as const;
export const CROWS_WEATHER_CHOICES: readonly VttWeatherId[]=[...VTT_WEATHER_CHOICES,'blizzard','coldSnap','heatWave','sandstorm'];
export function weatherChoices(crows:boolean):readonly VttWeatherId[]{return crows?CROWS_WEATHER_CHOICES:VTT_WEATHER_CHOICES;}
export function crowsWeatherAdjustment(weather:unknown):number {
  return ['thunderstorm','blizzard','sandstorm'].includes(String(weather))?-2:['rain','downpour'].includes(String(weather))?-1:0;
}
// PT3 The Ref pp. 2–3: only the explicit role banes are automatic.
// The sandstorm paragraph repeats ‘blizzard’; leave that ambiguous case to the GM.
export function crowsWeatherRoleBanes(weather:unknown,group:unknown):0|1|2 {
  if(!['guide','scout','tracker'].includes(String(group)))return 0;
  return weather==='blizzard'?2:weather==='thunderstorm'?1:0;
}
// Damage and spoilage remain GM-adjudicated.
const crowsWeatherDetails:Partial<Record<VttWeatherId,{ru:string;en:string}>>={
 blizzard:{ru:'На ходу и на стоянке: каждый час без зимней одежды или укрытия Сила RR I/II/III: 4d6/3d6/2d6 пронзающего урона; −2 за каждую предыдущую проверку до тепла или смены погоды. Двойная помеха проводнику, разведчику и следопыту.',en:'Moving or stationary: hourly STR RR I/II/III without winter gear or shelter: 4d6/3d6/2d6 piercing; −2 per prior check until warmth or weather changes. Double bane for guides, scouts and trackers.'},
 coldSnap:{ru:'На ходу и на стоянке: каждый час без зимней одежды или укрытия Сила RR I/II/III: 3d6/2d6/1d6 пронзающего урона; −2 за каждую предыдущую проверку до тепла или смены погоды.',en:'Moving or stationary: hourly STR RR I/II/III without winter gear or shelter: 3d6/2d6/1d6 piercing; −2 per prior check until warmth or weather changes.'},
 heatWave:{ru:'При прохождении более двух гексов за день — Сила RR I/II/III: 2d6/1d6/0 пронзающего урона.',en:'After travelling more than two hexes in a day, STR RR I/II/III: 2d6/1d6/0 piercing.'},
 rain:{ru:'Несущие рационы проверяют Разум I/II/III: теряют от плесени (1d6+1)/1/0 рационов.',en:'Ration carriers test Mind I/II/III: spoilage costs (1d6+1)/1/0 rations.'},
 downpour:{ru:'Сокращает дневной путь как дождь.',en:'Reduces daily range as rain.'},
 thunderstorm:{ru:'Несущие рационы проверяют Разум I/II/III: теряют 2d6/1d6/0 рационов. Помеха проводнику, разведчику и следопыту.',en:'Ration carriers test Mind I/II/III: lose 2d6/1d6/0 rations. Bane for guides, scouts and trackers.'},
 sandstorm:{ru:'Сокращает дневной путь. Проверки ролей — по решению мастера.',en:'Reduces daily range. Role checks are adjudicated by the GM.'}
};
const normalWeather={
 winter:{icon:winterScene,ru:'Ясно, снежно',en:'Clear, snowy'},
 spring:{icon:springScene,ru:'Мягкая погода',en:'Mild weather'},
 autumn:{icon:autumnScene,ru:'Прохладно',en:'Cool weather'},
 summer:{icon:summerScene,ru:'Солнечно',en:'Sunny'},
 desert:{icon:sun(40,15,14,7)+dunes,ru:'Ясно, сухо',en:'Clear, dry'}
} as const;
export function weatherPresentation(weather:VttWeatherId|undefined,climate?:unknown) {
 if(!weather)return undefined;
 if(weather==='clear'&&typeof climate==='string'&&Object.prototype.hasOwnProperty.call(normalWeather,climate))return normalWeather[climate as keyof typeof normalWeather];
 return VTT_WEATHER[weather];
}
export function weatherEffect(weather:VttWeatherId|undefined,crows:boolean,language:'ru'|'en') {
 const adjustment=crows?crowsWeatherAdjustment(weather):0;
 return {adjustment,short:adjustment?'−'+Math.abs(adjustment)+(language==='ru'?' гекс/день':' hex/day'):'',detail:crows&&weather?crowsWeatherDetails[weather]?.[language]??'':''};
}

export function isVttWeatherId(value: unknown): value is VttWeatherId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(VTT_WEATHER, value);
}

// Expiration is expressed in the game calendar's minutes, not wall-clock time.
// Retain the saved outcome so rewinding the calendar also restores the weather.
export function weatherAt(weather:VttWeatherState|undefined,minute:number|undefined,climate?:unknown) {
 if(!weather)return undefined;
 const outside=typeof minute==='number'&&(typeof weather.expiresAt==='number'&&minute>=weather.expiresAt||typeof weather.startsAt==='number'&&minute<weather.startsAt);
 return outside||weather.current===null&&climate?{...weather,current:climate?'clear' as const:null}:weather;
}
export function isVttWeatherState(value: unknown): value is VttWeatherState {
  if (!value || typeof value !== 'object' || !('enabled' in value) || !('current' in value)) return false;
  return (!('format' in value) || isVttWeatherFormat(value.format)) && (!('startsAt' in value)||typeof value.startsAt==='number'&&Number.isSafeInteger(value.startsAt)) && (!('expiresAt' in value)||typeof value.expiresAt==='number'&&Number.isSafeInteger(value.expiresAt)) && typeof value.enabled === 'boolean' && (value.current === null || isVttWeatherId(value.current));
}

export function rollVttWeather(random = Math.random,crows=false): VttWeatherId {
  const choices=weatherChoices(crows);
  return choices[Math.floor(random() * choices.length)];
}
