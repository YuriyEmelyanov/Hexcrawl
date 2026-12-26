// PT3 Rules pp. 6–7, 27–28. A pair is stored as a bit (not a frozen die number),
// because the table expressly rerolls pairs already affecting the same creature.
export const miasmaFields = ['cruelty','miasmaMask','miasmaEdges','miasmaJealousOf','miasmaPermanent'] as const;
export type MiasmaState = {[k:string]:unknown};
export const miasmaPair=(n:number)=>Math.min(7,Math.floor((n-1)/2)+1);
export const miasmaBit=(pair:number)=>1<<(pair-1);
export const hasMiasma=(crow:MiasmaState|undefined,pair:number)=>!!(Number(crow?.miasmaMask??0)&miasmaBit(pair));
export const miasmaPairs=(crow:MiasmaState|undefined)=>[1,2,3,4,5,6].filter(n=>hasMiasma(crow,n));
const labels=[
 ['Уныние','Despair'],['Ненасытность','Ravenous'],['Разрушение','Destruction'],['Зависть','Jealousy'],['Вялость','Lethargy'],['Жажда насилия','Violence'],['Необратимое превращение в NPC','Permanent NPC']
];
const details=[
 ['Помощь, групповой тест или роль в пути: 1 пронзающий урон. Преимущество к собственным (не групповым) проверкам скрытности. Действует до исчезновения жестокости.',
  'Assist, group test or travel role: 1 piercing damage. Edge to personal (not group) sneak/hide tests. Ends when cruelty is gone.'],
 ['До выхода из Миазмы для отдыха нужно 2 рациона; преимущество к тестам собирательства.',
  'Until out of the Miasma, rest requires two rations; edge to forage-related tests.'],
 ['Случайный обычный предмет в рюкзаке уничтожается либо персонаж получает обычную рану, ударив твёрдый предмет. Преимущество к следующему тесту.',
  'Destroy a random mundane backpack item or take one ordinary wound by hitting a solid object. Edge on the next test.'],
 ['Выбранный мастером союзник: предоставляя ему помощь, вы получаете 1d6 пронзающего урона; когда этот союзник получает урон — преимущество к следующему тесту. Действует до исчезновения жестокости.',
  'Whenever you aid the ally chosen by the GM, take 1d6 piercing damage; when that ally takes damage, gain an edge on your next test. Lasts until cruelty is gone.'],
 ['Быстрее медленного темпа или больше 2 клеток за боевой ход: 1d6 пронзающего урона. Отдых снимает 2 раны. Действует до выхода из Миазмы.',
  'Faster than slow pace or more than 2 squares on a combat turn: 1d6 piercing damage. Rest heals two wounds. Ends when out of the Miasma.'],
 ['Преследуйте и атакуйте противников, пока воспринимаете их; +1 к урону оружием. Действует до исчезновения жестокости.',
  'Pursue and fight foes until no longer sensed; +1 weapon damage. Ends when cruelty is gone.'],
 ['Прежние эффекты и жестокость исчезают, новые эффекты Миазмы не действуют. Персонаж навсегда становится NPC мастера; отдых в Миазме снова восстанавливает использования специализаций (общий ресурс Усилия).',
  'All prior effects and cruelty end, and no new Miasma effects apply. Permanently becomes the GM’s NPC; resting in Miasma replenishes expertise uses (the shared Effort resource).']
];
export function miasmaLabel(pair:number,ru:boolean){return labels[pair-1]?.[ru?0:1]??'';}
export function miasmaDetail(pair:number,ru:boolean){return details[pair-1]?.[ru?0:1]??'';}
export function miasmaEdgeCount(crow:MiasmaState|undefined) {
 const bits=Number(crow?.miasmaEdges??0);return Number(!!(bits&1))+Number(!!(bits&2));
}
// The sheet describes effects, not the party's spatial exposure to the Miasma.
export function miasmaSheetStatus(crow:MiasmaState|undefined,ru:boolean) {
 const permanent=crow?.miasmaPermanent===1;
 const corruption=Number(crow?.cruelty??0);
 const pairs=permanent?[7]:miasmaPairs(crow);
 const pending=!permanent&&miasmaEdgeCount(crow)>0;
 const title=ru?'Миазма':'Miasma';
 const status=permanent?title+' · '+miasmaLabel(7,ru):title+' · '+
  (corruption?(ru?'Жестокость: ':'Cruelty: ')+corruption+' · ':'')+
  (pairs.length?(ru?'эффекты: ':'effects: ')+pairs.length:(ru?'нет эффектов':'no effects'));
 return {status,pairs,pending,expandable:pairs.length>0||pending};
}
export function normalizeMiasma(crow:MiasmaState, outside=false) {
 let mask=Number(crow.miasmaMask??0), edges=Number(crow.miasmaEdges??0);
 if(crow.miasmaPermanent===1){crow.cruelty=0;mask=edges=0;}
 else {
  if(!Number(crow.cruelty??0))mask&=~(miasmaBit(1)|miasmaBit(4)|miasmaBit(6));
  if(outside)mask&=~(miasmaBit(2)|miasmaBit(5));
  if(! (mask&miasmaBit(4)))edges&=~2;
  if(! (mask&miasmaBit(3)))edges&=~1;
 }
 if(mask)crow.miasmaMask=mask;else delete crow.miasmaMask;
 if(edges)crow.miasmaEdges=edges;else delete crow.miasmaEdges;
 if(!(mask&miasmaBit(4)))delete crow.miasmaJealousOf;
 return crow;
}
export function useMiasmaEdges(crow:MiasmaState) {
 if(!miasmaEdgeCount(crow))return crow;
 const next={...crow};delete next.miasmaEdges;
 next.miasmaMask=Number(next.miasmaMask??0)&~miasmaBit(3);
 return normalizeMiasma(next);
}
