import type { GenerationMode } from './kingdoms.ts';
import type { Region } from '../regionDocument.ts';
import { fallbackRandomStreams, randomInt, type RandomStreams } from '../worldRandom.ts';

export const REGION_SIZE_CATEGORY_RANGES: Record<Region['sizeCategory'], [number, number]> = {
  tract: [5, 8],
  locality: [6, 10],
  small_region: [11, 20],
  region: [21, 30],
  large_region: [31, 40],
  land: [41, 50],
  vast_land: [51, 60]
};

export function rollRegionSizeInCategory(category: Region['sizeCategory'], rng: RandomStreams = fallbackRandomStreams): number {
  const [min, max] = REGION_SIZE_CATEGORY_RANGES[category];
  return randomInt(min, max, rng);
}

export function modeRegionSize(mode: GenerationMode, classic: () => number, first = false, random = Math.random): number {
  return mode === 'classic' ? classic() : first ? 11 + Math.floor(random()*2) : 1 + Math.floor(random()*12);
}
