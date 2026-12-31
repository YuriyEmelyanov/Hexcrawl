export const activePartyHero=(dialog,name)=>dialog.locator('.jr-crows-group:not(.jr-base) .jr-token').getByRole('button',{name,exact:true});
export async function joinPartyHero(dialog,name,ru=true,{wait=true}={}){
 const active=activePartyHero(dialog,name);
 if(await active.count())return;
 await dialog.getByRole('button',{name:ru?'Добавить героя':'Add hero',exact:true}).click();
 await dialog.getByRole('button',{name:name+(ru?' в отряд':' take'),exact:true}).click();
 if(wait)await active.waitFor();
}
export async function leavePartyHero(dialog,name,ru=true,{reject=false}={}){
 const active=activePartyHero(dialog,name);
 await active.click();
 const action=dialog.getByRole('button',{name:name+(ru?' на базу':' leave'),exact:true});
 await action.click();
 if(reject){await dialog.getByRole('status').filter({hasText:ru?'Изменение не сохранено':'Change not saved'}).waitFor();await dialog.getByRole('button',{name:ru?'Назад':'Back',exact:true}).click();await active.waitFor();}
 else await dialog.locator('.jr-crows-group:not(.jr-base)').waitFor(),await active.waitFor({state:'detached'});
}
