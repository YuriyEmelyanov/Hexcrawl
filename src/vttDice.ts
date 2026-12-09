export const chatDiceMaxFormulaLength = 64;

const standardDice = new Set([4, 6, 8, 10, 12, 20, 100]);
const diceTerm = /^([+-]?)(\d{0,2})d(\d{1,3}|f)(?:(kh|kl)(\d{0,2}))?$/i;
const modifierTerm = /^[+-]?\d{1,2}$/;

export type DiceSides = number | 'F';
type DiceGroup = {
  sign: 1 | -1;
  count: number;
  sides: DiceSides;
  keep?: {mode: 'kh' | 'kl'; count: number};
};
type DiceExpression = {formula: string; groups: DiceGroup[]; modifier: number};

export type DiceRollGroup = Pick<DiceGroup, 'sign' | 'sides'> & {faces: number[]; kept?: number[]};
export type DiceRoll = {formula: string; groups: DiceRollGroup[]; total: number};

export function parseChatDice(input: unknown): DiceExpression | null {
  if (typeof input !== 'string' || input.length > chatDiceMaxFormulaLength) return null;
  const terms = input.trim().replace(/\s*([+-])\s*/g, '$1').split(/(?=[+-])/);
  const groups: DiceGroup[] = [];
  const normalized: string[] = [];
  let diceCount = 0;
  let modifier = 0;

  for (const term of terms) {
    const dice = diceTerm.exec(term);
    if (!dice) {
      if (!modifierTerm.test(term)) return null;
      modifier += Number(term);
      normalized.push(term);
      continue;
    }

    const [, operator, rawCount, rawSides, keepMode, rawKept] = dice;
    const sign = operator === '-' ? -1 : 1;
    const count = rawCount ? Number(rawCount) : 1;
    const sides = rawSides.toLowerCase() === 'f' ? 'F' : Number(rawSides);
    diceCount += count;
    if (count < 1 || diceCount > 20 || (sides !== 'F' && !standardDice.has(sides))) return null;

    const keep = keepMode ? {mode: keepMode.toLowerCase() as 'kh' | 'kl', count: rawKept ? Number(rawKept) : 1} : undefined;
    if (keep && (keep.count < 1 || keep.count > count)) return null;
    groups.push({sign, count, sides, keep});
    normalized.push(`${operator}${count}d${sides}${keep ? keep.mode + keep.count : ''}`);
  }

  if (!groups.length || Math.abs(modifier) > 99) return null;
  return {formula: normalized.join('').replace(/^\+/, ''), groups, modifier};
}

function randomInt(max: number): number {
  const byte = new Uint8Array(1);
  const ceiling = 256 - 256 % max;
  do crypto.getRandomValues(byte); while (byte[0] >= ceiling);
  return byte[0] % max;
}

export function rollChatDice(dice: DiceExpression, random = randomInt): DiceRoll {
  let total = dice.modifier;
  const groups = dice.groups.map(({sign, count, sides, keep}) => {
    const faces = Array.from({length: count}, () => sides === 'F' ? random(3) - 1 : random(sides) + 1);
    const indices = faces.map((_, index) => index);
    const kept = keep && indices.sort((a, b) => keep.mode === 'kh' ? faces[b] - faces[a] : faces[a] - faces[b])
      .slice(0, keep.count);
    total += sign * (kept ?? indices).reduce((sum, index) => sum + faces[index], 0);
    return {sign, sides, faces, ...(kept && {kept})};
  });
  return {formula: dice.formula, groups, total};
}
