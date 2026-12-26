export const chatDiceMaxFormulaLength = 64;

const diceTerm = /^([+-]?)(\d{0,2})d(\d{1,3}|f)(?:(kh|kl)(\d{0,2}))?$/i;
const modifierTerm = /^[+-]?\d{1,2}$/;
// Match the complete candidate before validation so an invalid count, die or
// modifier cannot be treated as a smaller roll embedded inside it.
const inlineDiceTerm = String.raw`\d*d(?:\d+|f)(?:k[hl]\d*)?`;
const inlineOperators = String.raw`(?:\s*[+*/-])+\s*`;
const inlineFraction = String.raw`(?:\.\d+(?:d(?:\d+|f)(?:k[hl]\d*)?)?|,\d+(?![\dd]))`;
const inlineDiceExpression = new RegExp(
  String.raw`(?<![\p{L}\p{N}_.])(?:[+-]?\d+${inlineOperators})*(?:[+-]\s*)?${inlineDiceTerm}` +
  String.raw`(?:${inlineOperators}(?:${inlineDiceTerm}|\d+(?:${inlineFraction})?))*` +
  String.raw`(?![\p{L}\p{N}_]|${inlineFraction}|${inlineOperators}(?:\d|d(?:\d|f)))`, 'giu');

export type DiceSides = number | 'F';
type DiceGroup = {
  sign: 1 | -1;
  count: number;
  sides: DiceSides;
  keep?: {mode: 'kh' | 'kl'; count: number};
};
type DiceExpression = {formula: string; groups: DiceGroup[]; modifier: number};

export type DiceRollGroup = Pick<DiceGroup, 'sign' | 'sides'> & {faces: number[]; kept?: number[]};
export type DiceRoll = {crowTest?:import('../scripts/vtt-preview/crow-manual-check.mjs').CrowManualResult;formula: string; groups: DiceRollGroup[]; total: number};
export type InlineDiceRoll = DiceRoll & {start: number; end: number};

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
    if (count < 1 || diceCount > 20 || (sides !== 'F' && sides < 2)) return null;

    const keep = keepMode ? {mode: keepMode.toLowerCase() as 'kh' | 'kl', count: rawKept ? Number(rawKept) : 1} : undefined;
    if (keep && (keep.count < 1 || keep.count > count)) return null;
    groups.push({sign, count, sides, keep});
    normalized.push(`${operator}${count}d${sides}${keep ? keep.mode + keep.count : ''}`);
  }

  if (!groups.length || Math.abs(modifier) > 99) return null;
  return {formula: normalized.join('').replace(/^\+/, ''), groups, modifier};
}

function readInlineChatDice(text: string) {
  let previousRollEnd = -1;
  return Array.from(text.matchAll(inlineDiceExpression), match => {
    const start = match.index;
    const end = start + match[0].length;
    // A numeric comma may separate two rolls, or be part of a decimal count.
    const decimalCount = /\d,$/.test(text.slice(Math.max(0, start - 2), start)) && previousRollEnd !== start - 1;
    const dice = decimalCount ? null : parseChatDice(match[0]);
    if (dice) previousRollEnd = end;
    return {start, end, dice};
  });
}

export function parseInlineChatDice(text: string): {start: number; end: number; dice: DiceExpression}[] {
  return readInlineChatDice(text).flatMap(({start, end, dice}) => dice ? [{start, end, dice}] : []);
}

export function hasInvalidInlineChatDice(text: string): boolean {
  return readInlineChatDice(text).some(({dice}) => !dice) || /(?<![\p{L}\p{N}_.])\d+\.\d+d(?:\d+|f)/iu.test(text);
}

function randomInt(max: number): number {
  const word = new Uint16Array(1);
  const ceiling = 65_536 - 65_536 % max;
  do crypto.getRandomValues(word); while (word[0] >= ceiling);
  return word[0] % max;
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
