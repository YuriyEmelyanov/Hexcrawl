// One vocabulary for the Crows sheet and its battlefield HUD.
const labels={armor:['Защита','Armor defense'],stamina:['Выносливость','Stamina'],wounds:['Раны','Wounds']};
const shapes={armor:'M12 2.5 21 6v6.2C21 17.4 16.9 20.7 12 23 7.1 20.7 3 17.4 3 12.2V6z',
 stamina:'M13.5 2 4.5 14h6l-1 8L20 9h-6z',
 wounds:'M12 2C10 6 5.5 11 5.5 15.5a6.5 6.5 0 0 0 13 0C18.5 11 14 6 12 2z'};
export const crowWoundCapacity=10;
// Normal, hunger and exhaustion each use a single backpack slot.
export function crowWoundCount(crow){
 let current=0;
 for(let i=1;i<=crowWoundCapacity;i++)if([1,2,3].includes(Number(crow?.['wound'+i])))current++;
 return current;
}
export function crowVitalIcon(kind,ru){
 const ns='http://www.w3.org/2000/svg',label=labels[kind][ru?0:1];
 const wrap=document.createElement('span');
 wrap.className='crow-vital-icon';wrap.dataset.crowVitalIcon=kind;
 wrap.title=label;wrap.setAttribute('role','img');wrap.setAttribute('aria-label',label);
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','19');svg.setAttribute('height','19');
 svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 path.setAttribute('d',shapes[kind]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');
 path.setAttribute('stroke-width','2.1');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
 svg.append(path);wrap.append(svg);return wrap;
}
export function crowVitalArrow(){
 const arrow=document.createElement('span');arrow.className='crow-vital-arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='→';return arrow;
}

// Conditions use the same outlined vocabulary as the vital HUD.
export const crowConditions=Object.freeze([
 ['Blessed','Благословлён','M12 2v3M12 19v3M2 12h3M19 12h3M12 6l1.8 4.2L18 12l-4.2 1.8L12 18l-1.8-4.2L6 12l4.2-1.8z'],
 ['Grabbed','Схвачен','M9 8l2-2a4 4 0 0 1 6 6l-3 3a4 4 0 0 1-6-1M15 16l-2 2a4 4 0 0 1-6-6l3-3a4 4 0 0 1 6 1'],
 ['Prone','Сбит с ног','M2 20h20M8 16h6l6 2M8 16l-3 3M5 10a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5z'],
 ['Vulnerable','Уязвим','M12 3 21 6v6c0 5-4 8-9 10-5-2-9-5-9-10V6zM13 5l-4 7 6 2-4 7'],
 ['Unconscious','Без сознания','M3 9c5 7 13 7 18 0M6 13l-2 3M12 14v4M18 13l2 3'],
 ['Weakened','Ослаблен','M4 5l8 6 8-6M4 12l8 6 8-6']
].map(Object.freeze));
export const crowConditionIds=crowConditions.map(([id])=>id);
export const crowConditionName=(id,ru)=>{const entry=crowConditions.find(row=>row[0]===id);return entry?.[ru?1:0]??id;};
export const crowActiveConditions=crow=>crowConditionIds.filter(id=>crow?.[id]===1);
export function crowConditionIcon(id,ru){
 const ns='http://www.w3.org/2000/svg',entry=crowConditions.find(row=>row[0]===id);
 const wrap=document.createElement('span');wrap.className='crow-condition-icon';wrap.dataset.crowConditionIcon=id;
 wrap.title=crowConditionName(id,ru);wrap.setAttribute('aria-hidden','true');
 const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','19');svg.setAttribute('height','19');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 for(const [key,value] of Object.entries({d:entry?.[2]??'',fill:'none',stroke:'currentColor','stroke-width':'2.1','stroke-linecap':'round','stroke-linejoin':'round'}))path.setAttribute(key,value);
 svg.append(path);wrap.append(svg);return wrap;
}
