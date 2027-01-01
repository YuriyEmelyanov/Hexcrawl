# Crows: physical currency in the character inventory

Owner approval: 1 January 2027, 12:44 Tyumen, reply to the documented loose-gold
trade reproduction. Base release c3782d4126631581f5bcf5531cd5c09bcbb1f049.
Related tasks HX-BL-103/239. No Classic monetary rules or XP rules in scope.

## Rule and implementation

October PT3 Character Booklet, page 31 (Money): up to 250 loose coins or one
purse containing up to 500 gc in an inventory slot. The loose-coins picker entry
is derived from this rule, not presented as an original physical PDF card.
Its canonical ID is `crow-pt3-item-gc` and its art reuses the established coin
silhouette. Search for gold coins (or gc/зм) and **select the catalogue item**;
typed stacks support 1–250. Ordinary custom names/icons remain ordinary stock.
The previous explicit uncontained `gc` catalogue tag with width 1, stack 250
and a valid quantity upgrades to the canonical ID on read, without changing
ID, quantity, slot or receipt. An untagged manual item named gc is ambiguous and
is not automatically converted; the existing authoritative nested purse rows
do not require conversion.

The same live carried balance serves shop purchases, inn lodging, NPC hiring
and pending wages. It counts physically positioned loose coins and nested
coins of a positioned purse, not stashes or cargo reserved on a creature or
vehicle. Debit uses loose stacks first (smallest first) so it can free space.
A sale credits the purses, then the actual carried loose stacks, then free
slots (including the slot just released by the sold item). It neither exceeds
a physical stack cap nor merges ordinary proceeds into a previously
source-marked find. Existing one-item hand slot constraints still apply. If
the entire sale payout cannot be placed, neither the item nor any gold nor
the receipt changes. Buying likewise checks currency and placement atomically;
merchant prices, existing shop stock randomness and rounding remain unchanged.

## Acceptance

- User-visible picker/cart: 12 typed loose coins pay a 12 gc purchase with no
  purse, freeing the occupied cell; a same-name custom row is not currency.
- A 499 purse and 249 loose stack receive 6 gc as 500 + 250 + 4; in a full
  pack the last stack uses the sold item's exact slot.
- A full pack cannot partially sell a still-occupied stack when the payout
  exceeds its remaining currency capacity. No partial payment, quantity
  change, or receipt on failure. Complete sale freeing the slot succeeds.
- No-purse sales, nested purse balances, remote cargo exclusion, carry and
  stack limits, legacy migrations, lookup, owner isolation, durable receipts,
  reload, and portable export.
- Inn payment, actual village NPC hiring/re-hiring and pending wage payment
  run in both original purse and typed loose-money unit fixtures.

Tests: `test/crowsInstitutionPurchase.test.mjs`, paired loose scenarios in
`crowsDayProcedure.test.mjs`, `crowsRestR4.test.mjs`, `crowsVillageNpcs.test.mjs`,
and real desktop GM/two player browser
`test/browser/crows-loose-gold.mjs` (one desktop and one touch/mobile viewport).
