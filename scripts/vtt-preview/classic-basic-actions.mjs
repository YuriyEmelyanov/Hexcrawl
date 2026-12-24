// Display vocabulary shared with Crows, with no Crows prerequisites, dice,
// ranges, damage, resource expenditure, state changes or derived rules.
const names=[
 ['unarmed','Рукопашная атака','Unarmed strike','quick'],
 ['grab','Захват','Grab','maneuver'],
 ['escape','Вырваться из захвата','Escape grab','maneuver'],
 ['knockback','Оттолкнуть','Knockback','maneuver'],
 ['stand','Встать','Stand up','maneuver'],
 ['flee','Бежать','Flee','action'],
 ['ready','Подготовить действие','Ready','action'],
 ['taunt','Спровоцировать','Taunt','action']
];
export const classicBasicActions=Object.freeze(names.map(([id,ru,en,group])=>Object.freeze({id,name:{ru,en},group})));
export const getClassicBasicAction=id=>classicBasicActions.find(a=>a.id===id);
export function classicBasicActionText(actor,id,language){
 const a=getClassicBasicAction(id);if(!a)return;
 return id==='unarmed'?actor+(language==='ru'?' атакует без оружия':' attacks unarmed'):actor+': '+a.name[language];
}
