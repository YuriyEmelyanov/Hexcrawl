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
