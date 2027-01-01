# Crows harvest → crafting: proposed integration acceptance

Not executed yet; no implementation or release approved. Follow-up to the [cycle 14 reproduction](./2027-01-01-crows-monster-harvest.json).

Confirmed source constraints: base c3782d4 inventory catalogue defines typed creature-part IDs for eight families, each with a five-per-slot packing limit; PR #601 head 2e9b84f includes family-specific recipes (Smoke Bomb requires one demon part and 5 progress; Truth Poison requires angel parts). A generic card or a display label is insufficient. PR #596's same-hex recovery provides a locality precedent; never expose hidden prepared scenes.

Use the existing synthetic large Demon G scenario with GM and two independent guests.
- Before GM discloses an eligible actual body in reach, guests see no eligible target; hidden scene remains private.
- Select harvest with ordinary traits; force 2d6 to 4 + 3. Complete rest; exactly seven typed Demon Parts (`crow-pt3-item-creature-part-demon`) exist, packed 5 + 2 with two free cells. With only one cell, any approved overflow design must preserve two parts as recoverable stock bound to the actual hex/corpse, never drop them or redirect to a GM-inspected remote hex. No reward on interruption; replay/reload and a second guest cannot award again.
- Subsequent rest: qualified alchemist consumes exactly one typed Demon Part on positive progress of Smoke Bomb; six remain. Demon parts do not satisfy angel requirement under otherwise matching conditions (give enough units for Truth Poison). Unknown custom creature family chosen by GM, not inferred from text.
- Preserve role privacy, inventory capacity, transaction atomicity, source provenance and existing crafting assumptions. Keep Classic and XP outside this test.

This is an acceptance proposal, not a confirmed new runtime bug or a completed test.
