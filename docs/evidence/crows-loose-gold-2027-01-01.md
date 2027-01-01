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
slots (including the slot just released by the sold item). It never exceeds a physical stack cap or attributes ordinary proceeds to a previous find. A marked and an ordinary lot may occupy the same slot. Existing one-item hand slot constraints still apply. If
the entire sale payout cannot be placed, neither the item nor any gold nor
the receipt changes. Buying likewise checks currency and placement atomically;
merchant prices, existing shop stock randomness and rounding remain unchanged.

## Independent-review corrections and source identity

Both reproduced full-pack false rejections now have specific regression
coverage, using a player with two knives in one slot selling only one for
5 gc (so no new slot is freed):

1. A 250-coin row with 200 reserved as horse cargo has 50 physically carried.
   On payment the reserved 200 retain their original row ID and unchanged
   cargo allocation/receipt; the original carried position is rebound to a
   55-coin stack with a new row ID. No extra slot is required.
2. A 50-coin local stack found in a dungeon receives the same 5 gc as ordinary
   proceeds, without a new slot and without marking 55 as found. Its ordered
   coinLots sum to 55: source-marked 50 with stable sourceId, ordinary 5.
   The player sees 50 found, not 55.

An ordered mixed stack has a carried prefix and any reserved suffix. Debits
and ordinary transfers remove from the carried prefix; pet/stash transfers
move the corresponding reserved portion, preserving marks and sourceId.
If new proceeds enter a partially reserved row, separate its existing
reserved suffix first (the reservation and its ID are unchanged). Source IDs
survive splits, archive/recovery, and room backups. Portable hero export
redacts private pointId and remaps source IDs consistently inside the copy;
import labels eligibility unknown. Spent marked loose coins are retained by
source in the master inventory's spentCoinLots metadata, not on transferable
stock or in a portable hero copy. Ordinary proceeds and ordinary spent coins
carry no found-source mark. No experience is awarded here.

## Separate XP integration gate (#599)

Do not merge the XP draft into this change. Before combining exact accepted
versions, adapt its ledger to count sourceId/coinLots quantities pre/post
rather than the physical row ID or total stack quantity, plus explicit
consumption by purchase, inn, NPC hire and pending wages. Typed gc is 1 gc per
coin for XP evaluation, not a merchant price. This item deliberately has no
base shop price. A source may need mapping to the existing xpFindId; imported
copies and old spent metadata must not become a fresh or retroactive award
without the applicable existing home-return decision. Test marked 50 +
unmarked 5, partial spending, cargo movement, sold-beyond-home provenance
and one-time XP at home against the combined candidate. Current independent
PR #599's existing row-level XP code is not yet a consumer of coinLots; do
not release a combined candidate until this compatibility is independently
verified. No production authorization or score change is implied.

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
`test/browser/crows-loose-gold.mjs` (one desktop and one touch/mobile viewport), plus
`test/browser/crows-loose-gold-lots.mjs` for both independently reproduced full-pack cases.
