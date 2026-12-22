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
