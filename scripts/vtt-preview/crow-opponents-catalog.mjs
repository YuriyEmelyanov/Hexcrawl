import animals from './crow-opponents-animals.mjs';
import humans from './crow-opponents-humans.mjs';
import monsters from './crow-opponents-monsters.mjs';

const footprint = {tiny:1,small:1,medium:1,large:2,huge:3,'holy-shit':4};
export const crowPT3Opponents = Object.freeze([...animals,...humans,...monsters].map(p=>Object.freeze({
  ...p,sizeClass:p.size,size:footprint[p.size],token:`/crows/opponents/${p.id}.webp`
})));
const byId = new Map(crowPT3Opponents.map(p=>[p.id,p]));
export const getCrowOpponent = id => byId.get(id);
export const listCrowOpponents = () => crowPT3Opponents;
