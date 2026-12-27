import type { CentralPoiKind, PoiKind, WaterPoiKind } from './regionDocument';
import { MYTHIC_POI } from './modes/pointsOfInterest.ts';
import { CROWS_BUILDINGS, CROWS_SETTLEMENTS } from './crowsSettlements.ts';

type Language = 'ru' | 'en';

export const CENTRAL_POI_DETAILS: Record<CentralPoiKind, { emoji: string; label: Record<Language, string> }> = {
  ...MYTHIC_POI,
  natural_place:{emoji:'◆',label:{ru:'Природное место',en:'Natural site'}},
  structure:{emoji:'▣',label:{ru:'Постройка',en:'Structure'}},
  dungeon:{emoji:'🕳️',label:{ru:'Подземелье',en:'Dungeon'}},
  capital: { emoji: '👑', label: { ru: 'Столица', en: 'Capital' } },
  city: { emoji: '🏰', label: { ru: 'Город', en: 'City' } },
  town: { emoji: '🏘️', label: { ru: 'Городок', en: 'Town' } },
  village: { emoji: '🛖', label: { ru: 'Деревня', en: 'Village' } },
  lair: { emoji: '🐾', label: { ru: 'Логово', en: 'Lair' } },
  ruins: { emoji: '🏚️', label: { ru: 'Руины', en: 'Ruins' } },
  cursed_place: { emoji: '☠️', label: { ru: 'Проклятое место', en: 'Cursed place' } },
  holy_place: { emoji: '✨', label: { ru: 'Святое место', en: 'Holy place' } }
};

export const POI_DETAILS: Record<PoiKind, { emoji: string; label: Record<Language, string> }> = {
  ...CENTRAL_POI_DETAILS,
  dungeon: { emoji: '🕳️', label: { ru: 'Подземелье', en: 'Dungeon' } },
  camp: { emoji: '⛺', label: { ru: 'Лагерь', en: 'Camp' } },
  castle: { emoji: '🏯', label: { ru: 'Замок', en: 'Castle' } },
  pasture: { emoji: '🐑', label: { ru: 'Пастбище', en: 'Pasture' } },
  cave: { emoji: '🪨', label: { ru: 'Пещера', en: 'Cave' } },
  graveyard: { emoji: '🪦', label: { ru: 'Кладбище', en: 'Graveyard' } },
  fort: { emoji: '🛡️', label: { ru: 'Форт', en: 'Fort' } },
  hut: { emoji: '🏚️', label: { ru: 'Хижина', en: 'Hut' } },
  mine: { emoji: '⛏️', label: { ru: 'Рудник', en: 'Mine' } },
  obelisk: { emoji: '🗿', label: { ru: 'Обелиск', en: 'Obelisk' } },
  tavern: { emoji: '🍺', label: { ru: 'Таверна', en: 'Tavern' } },
  tower: { emoji: '🗼', label: { ru: 'Башня', en: 'Tower' } },
  portal: { emoji: '🌀', label: { ru: 'Портал', en: 'Portal' } },
  mill: { emoji: '🌾', label: { ru: 'Мельница', en: 'Mill' } },
  monastery: { emoji: '⛪', label: { ru: 'Монастырь', en: 'Monastery' } },
  farm: { emoji: '🚜', label: { ru: 'Ферма', en: 'Farm' } },
  statue: { emoji: '🗽', label: { ru: 'Статуя', en: 'Statue' } },
  stronghold: { emoji: '🏰', label: { ru: 'Крепость', en: 'Stronghold' } },
  brewery: { emoji: '🍻', label: { ru: 'Пивоварня', en: 'Brewery' } },
  distillery: { emoji: '🥃', label: { ru: 'Винокурня', en: 'Distillery' } },
  sawmill: { emoji: '🪚', label: { ru: 'Лесопилка', en: 'Sawmill' } },
  stone_quarry: { emoji: '⛏️', label: { ru: 'Каменоломня', en: 'Stone quarry' } },
  apiary: { emoji: '🐝', label: { ru: 'Пасека', en: 'Apiary' } },
  quarry: { emoji: '🚧', label: { ru: 'Карьер', en: 'Quarry' } }
};

export const WATER_POI_DETAILS: Record<WaterPoiKind, { emoji: string; label: Record<Language, string> }> = {
  whirlpool: { emoji: '🌀', label: { ru: 'Водоворот', en: 'Whirlpool' } },
  underwater_ruins: { emoji: '🏛️', label: { ru: 'Подводные руины', en: 'Underwater ruins' } },
  lair: { emoji: '🐉', label: { ru: 'Логово', en: 'Lair' } },
  rocks: { emoji: '🪨', label: { ru: 'Скалы', en: 'Rocks' } },
  underwater_cave: { emoji: '🕳️', label: { ru: 'Подводная пещера', en: 'Underwater cave' } },
  shipwreck: { emoji: '⛵', label: { ru: 'Кораблекрушение', en: 'Shipwreck' } }
};

// Some Mythic points share an icon with a different Classic type.
// Translate only the public type caption, never a player-visible custom name.
const typeLabels = new Map<string, Record<Language, string>>();
for (const {label} of [...Object.values(POI_DETAILS), ...Object.values(WATER_POI_DETAILS)]) {
  typeLabels.set(label.ru, label);
  typeLabels.set(label.en, label);
}

for (const {ru,en} of [...Object.values(CROWS_SETTLEMENTS),...Object.values(CROWS_BUILDINGS)]) {
  const label={ru,en};
  typeLabels.set(ru,label);
  typeLabels.set(en,label);
}

export function localPoiType(label: string, language: Language) {
  return typeLabels.get(label)?.[language] ?? label;
}
