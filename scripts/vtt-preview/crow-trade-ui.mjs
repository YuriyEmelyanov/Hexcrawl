// One recipient choice. The room finds the receiving hero's first legal
// location; the sender neither sees nor changes the recipient's layout.
export function createCrowTradePicker({ru,entry,recipients,send}) {
  const valid=recipients.filter(target=>target.id!==entry.holder);
  if(!valid.length||!entry.quantity||entry.containedIn)return;
  const tr=(r,e)=>ru?r:e;
  const form=document.createElement('div');
  form.dataset.crowTradePicker='';
  const label=document.createElement('label');
  label.textContent=tr('Кому передать','Recipient');
  const select=document.createElement('select');
  select.required=true;
  const placeholder=document.createElement('option');
  placeholder.value='';
  placeholder.textContent=tr('Выбрать игрока','Choose a player');
  select.append(placeholder);
  valid.forEach((target,index)=>{
    const option=document.createElement('option');
    option.value=String(index);
    // Foreign aliases already start with the player name.
    option.textContent=target.heroName.startsWith(target.playerName+' · ')
      ? target.heroName : target.playerName+' · '+target.heroName;
    select.append(option);
  });
  const button=document.createElement('button');
  button.type='button';
  button.textContent=tr('Передать','Give');
  button.disabled=true;
  select.onchange=()=>{button.disabled=select.value==='';};
  form.append(label,button);
  label.append(select);
  button.onclick=event=>{
    event.stopPropagation();
    if(button.disabled||select.value==='')return;
    const target=valid[Number(select.value)];
    if(!target)return;
    void send({kind:'inventory-transfer',entryId:entry.id,holder:target.id,
      quantity:entry.quantity,recipientPlayerId:target.playerId});
  };
  return form;
}
