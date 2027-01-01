# Crows Half Portions — fresh forage and interrupted camp acceptance

Proposed test, not yet executed or approved for implementation. Extends cycle 15 packed-stock reproduction ([evidence](./2027-01-01-crows-half-portions.json)).

Verified exact published source c3782d4, crow-day-procedure.mjs:
- campPreview L225–253 uses unclaimed personal forage/hunt food before carried stock.
- validateRole L55–74 requires integer food/parts/claimed; the claim-to-pack action L797–807 subtracts the same claimed from earned whole units. Rest debit quantities also currently require integers.
- confirm camp L935–953 records feeding and forage claimed before any encounter interruption, retaining fed markers to prevent repeated payment.

Counterexample: a naive 0.5 requirement tries to set claimed=0.5, violating contract; letting a whole unit be claimed after consuming half creates 1.5 units from one. Do not fix by globally allowing fractional inventory or moving feeding after interruption.

Extend the two-guest fixture: Half Portions owner with one unclaimed fresh forage ration, zero packed, ordinary control with one packed ration. Interrupt after food debit but before recovery; reconnect and resume same camp. Assert exactly one half charge, preserved fed marker, one recovery only after actual completion; no subsequent whole claim from that partially consumed source. Preserve remainder as exactly half if rules/GM allow; otherwise explicitly account for discard/spoilage, not another charge. Integer half-units at food boundaries, ordinary control and generic inventory remain unchanged. Resolve Starvation, hunger and remaining fresh food under October PT3 source before implementation; do not infer exemption, spoilage or pet-feed behavior.

No new reproduced defect, PR, source change, score or production action.
