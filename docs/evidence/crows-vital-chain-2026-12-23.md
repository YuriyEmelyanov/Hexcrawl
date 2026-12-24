# Crows: shared vital chain and token HUD, 23 December 2026

Owner direction: shield (armor defense), lightning (Stamina), blood drop (Wounds). In Play, the three values appear in that order with arrows. About retains text and matching symbols. Wounds count occupied wound slots (normal, hunger, exhaustion), not a newly editable HP field; capacity is 10. Armor defense totals worn armor and held shields only; each actual piece remains individually editable. Classic fields are unchanged. NPC/monster profiles without a backpack wound state do not receive invented wound values.

## Mobile reproduction

A 390 × 650 CSS-pixel viewport, 20 × 15 cells, named hero Mora with one sword action, armor + shield, adjacent multi-action Demon G. A comparable fixture on the v118 tree (c1e5c495820efc03a5ada84a96ce5ef30700b022) covered 52,592 of approximately 99,287 square pixels (53%) when the hero was selected. A click on the adjacent demon was intercepted by the hero defense control.

Candidate: identical 18.2px cell size and 364 × 272.77px map bounds, hero overlay 22,690 pixels (22.9%), Demon G 27,004 pixels (27.2%). Both selected tokens remain physically clickable, adjacent demon selection succeeds, list scrolls internally. Verified from a new disposable game, not access to the owner's actual saved room. No claim that tokens are larger after this change; pinching/zoom remains unchanged.

The regression fixture `test/browser/vtt-crow-vital-chain.mjs` also tests mixed wound types, updates from the sheet, total armor 5/10 and individual armor edit to aggregate 6/10, same symbols/order, localized hover labels, no camera change. Existing quick action, folio, equipment, private/chat and battlefield scenarios retain their own assertions.
