/** Compare only the actor's current, authorized card and carried inventory.
 * Safe to advance a rejected activation's optimistic room revision only when
 * these exact inputs are unchanged. Never retries an unconfirmed response. */
export function sameCrowActivationInputs(id, beforeCards, beforeInventory, afterCards, afterInventory) {
  const card = beforeCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
  const fresh = afterCards?.find(card=>card.id===id&&!card.archived&&card.crow?.edition==='PT3');
  if (!card || !fresh || !beforeInventory || !afterInventory) return false;
  const stock = rows=>rows.filter(row=>row.holder===id).sort((a,b)=>a.id.localeCompare(b.id));
  return JSON.stringify(card)===JSON.stringify(fresh) && JSON.stringify(stock(beforeInventory))===JSON.stringify(stock(afterInventory));
}

/** A Classic text action names the active owner and the exact reusable item.
 * Rebase only a confirmed conflict when those inputs still match. The room
 * handler rechecks the scene, actor permissions and original receipt. */
export function sameClassicActivationInputs(entryId, beforeCards, beforeHolders, afterCards, afterHolders) {
  function inputs(cards, holders) {
    for (const pack of holders ?? []) {
      if (pack.kind !== 'pack') continue;
      const slot = pack.slots.find(({entry})=>entry.id===entryId&&entry.holder===pack.id&&entry.quantity>0);
      if (!slot) continue;
      const card = cards?.find(card=>card.id===pack.id&&!card.archived&&!card.crow);
      if (card) return {card, slot};
    }
  }
  const before=inputs(beforeCards,beforeHolders),after=inputs(afterCards,afterHolders);
  return Boolean(before&&after&&JSON.stringify(before)===JSON.stringify(after));
}

export function sameClassicBasicInputs(heroId,beforeCards,afterCards){
 const before=beforeCards?.find(c=>c.id===heroId&&!c.archived&&!c.crow);
 const after=afterCards?.find(c=>c.id===heroId&&!c.archived&&!c.crow);
 return !!before&&!!after&&before.name===after.name;
}
