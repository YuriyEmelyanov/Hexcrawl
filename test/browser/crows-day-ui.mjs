export const day=p=>p.locator('[data-crows-day-workspace]');
export const dayBtn=(p,name)=>day(p).getByRole('button',{name,exact:true});
export const dayText=(p,s)=>day(p).getByText(s,{exact:false}).first().waitFor();
export const dayDetails=async(p,label)=>{const camp=day(p).locator('.cp-camp-tabs button').filter({hasText:label}).first();if(await camp.count()){if(await camp.getAttribute('aria-pressed')!=='true')await camp.click();return day(p).locator('[data-camp-panel]:visible').first();}const d=day(p).locator('details.cp-disclosure').filter({has:day(p).locator('summary').filter({hasText:label})}).first();const summary=day(p).locator('summary').filter({hasText:label}).first();await summary.waitFor();if(!await summary.evaluate(s=>s.parentElement.open))await summary.click();return d;};
export const roleDialog=p=>p.getByRole('dialog',{name:'Отряд'});
export const roleField=(p,name)=>roleDialog(p).getByRole('combobox',{name:'Роль · '+name});
export const roleSave=p=>roleDialog(p).getByRole('button',{name:'Сохранить роль',exact:true});
export const rolePane=async(p,names=[])=>{
 for(const name of names){
  if(await roleField(p,name).isVisible())continue;
  await roleClose(p);
  const token=p.locator('.jr-crows-widget [data-party-role]').and(p.getByRole('button',{name:new RegExp('^'+name+' · ')}));
  if(await token.isVisible())await token.click();
  else{
   await p.locator('[data-party-widget]').click();
   await roleDialog(p).locator('.jr-roster-role').and(roleDialog(p).getByRole('button',{name:new RegExp('^'+name+' · ')})).click();
  }
  await roleField(p,name).waitFor();
 }
};
export const selectRole=async(p,name,task)=>{
 await roleField(p,name).selectOption(task);
 if(['supportMiasma','supportAll','track'].includes(task))await roleSave(p).click();
 await roleField(p,name).waitFor({state:'detached'});
};
export const openEncounterNote=async(root)=>{
 const summary=root.getByText('Записать исход',{exact:true}).first();
 if(await summary.getAttribute('aria-pressed')!=='true')await summary.click();
};
export const roleClose=async p=>{const open=p.locator('dialog.jr-dialog[open]');if(await open.isVisible()){try{await open.getByRole('button',{name:'Закрыть',exact:true}).click({timeout:1500});}catch(error){if(await open.isVisible())throw error;}}};
export const roleRow=(p,name)=>day(p).locator('[data-crow-role-row]').filter({has:p.getByRole('rowheader',{name,exact:true})});
export const roleResults=async(p,names=[])=>{await dayBtn(p,'Роли').click();for(const name of names){const result=roleRow(p,name).locator('.cp-role-result');await result.waitFor();if(await result.getAttribute('aria-expanded')!=='true')await result.click();}};
export const rollRole=async(p,name)=>{const roll=roleRow(p,name).getByRole('button',{name:'Проверить роль · '+name,exact:true});await roll.click();await roll.waitFor({state:'detached'});};
export const requestRest=async p=>{if(!await dayBtn(p,'Разбить лагерь').isVisible())await dayBtn(p,'Лагерь').click();await dayBtn(p,'Разбить лагерь').click();await p.locator('[data-crow-rest-plan-summary]').waitFor();};
export const campConditions=p=>dayDetails(p,'Условия и дозор');
export const campChecks=p=>dayDetails(p,'План проверок');
export async function setCheckbox(p,name,value){const input=day(p).getByRole('checkbox',{name,exact:true});if(await input.isChecked()!==value){await input.click();await p.waitForFunction(({name,value})=>[...document.querySelectorAll('[data-crows-day-workspace] label')].some(l=>l.textContent.trim()===name&&l.querySelector('input').checked===value),{name,value});}}
export async function disablePlan(p,predicate=()=>true){
 await campChecks(p);
 const checks=day(p).locator('.cp-plan-row input[type=checkbox]');
 for(const check of await checks.all()){
  const label=await check.locator('..').innerText();if(predicate(label)&&await check.isChecked()){await check.click();await check.evaluate(e=>e.checked);await p.waitForFunction(label=>[...document.querySelectorAll('.cp-plan-row label')].some(x=>x.textContent.trim()===label&&!x.querySelector('input').checked),label.trim());}
 }
}
