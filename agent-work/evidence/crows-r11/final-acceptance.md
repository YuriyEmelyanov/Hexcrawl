# Crows follow-up acceptance — 26 December 2026

**Decision:** candidate only. No replacement of owner-review stand v23, no production deployment or merge. This is a supplemental targeted acceptance, not a new complete 100-case UX score. Public production was byte-matched independently to the earlier release, and the old stash race was reproduced; do not compare a private earlier candidate as if it were production.

## Candidate and scope
- Frozen v23: source 236741847883ad4c761bce25b4c6db485527b631, product e638a44c720099df3787aea3c5e469ae6a54c6ee.
- Final local candidate 72530aa30b8cebb8d37865541465789ae2ffcee0 (after exact 09892a83ffee088aca862705d38b4a96ae288f8f).
- Crows: direct party pace selection (normal default, locks at first meaningful role/move; hides on rest); local stashes with no phantom global stash; explicit POI visit, visible buildings and authority-derived service options/prosperity; paid inn and GM shelter/food/protection decisions; compact persistent Miasma state; route forecast only on public known route.
- Common: safe map edit revision recovery preserving unrelated changes and refusing genuine route/map conflict; readable long prose, privacy and click edit retained. Classic regression covered separately.
- Campaign tables are a separate user-local data artifact, not new runtime mechanics and not included in this repository.

## Browser evidence, exact checkpoints and limitations
- R7 86ce63e: stash create/update and local-only availability G06/G07/G09; concurrent role and pace edits, direct mobile/desktop movement and F5; actual entered village services. The same earlier production stash race happened on byte-matched production, not a comparison of identical UX semantics.
- R8 720d25e: independent Miasma compact 390px/active effect/recovery/F5 and Classic shell, village entry/exit. Independent no-inn sheltered food and hungry extra ration cases; cancellation first-click regression found and fixed.
- R9 2610529: independent four rest paths passed: actual owner single-click cancellation twice [409,200], no debits on cancel, later receipts exactly 5gc and one supplied ration, F5 no double debit; no-inn, held stale visit (409), hungry extra ration all passed. Zero JS errors.
- Arbitrary POI: real cave adds inn V + smithy IV, P10, unchanged marker, explicit visit, both institutions available, guest F5 retained, delete both + save revokes visit without converting cave. Water POI tested in model, not browser authoring. Generated standalone type/level unchanged, own P -10..10; maps with legacy missing P default neutral.
- Guest service request after entered standalone inn: 200, no auto debit; GM edit P10→9 and save removes capstone live and shows new exact stake bound. Actual own paid inn 5gc once; ordinary lodging food no extra ration, Ravenous hunger extra accounted.
- Map save race browser: explicit stale room-changed after guest request retries same immutable edit exactly once when map/route authority matches; genuine separate route proposal is preserved and local draft stays unsaved. No ambiguous retry, no room route overwritten.
- R10 guest movement 9141759: real eligible known tap one click, mixed unknown path no predictive display, return to known endpoint and hover no forecast, known exhausted tap sent zero POST, F5 and pace lock. Independent reviewer found hidden road oracle on known adjacent hexes. After fix, exact 09892a8 model reproduces hidden vs absent identical projected remaining, route delta, segments and refusal. Disclosed road gets bonus; GM actual hidden-road move succeeds. No browser claim for hidden-road oracle itself.
- Exact 09892a8 desktop/mobile readable prose: normal 400, no underline/italics, pre-wrap, line-height ≥1.45, click edit, exact text retained, 390×844 no horizontal overflow, private notes absent in guest, zero JS errors.
- Test-only issues reported separately: browser fixture weather randomly zero movement, selector mismatch, portable UUID rekey mismatch (expected portable behavior) and startup before dist ready. Corrected harness and repeated. Native external RTC not established in controlled test harness; user separately confirmed two players from different networks in v23.
- The final follow-up guard makes guest artwork projection only when an actual pending route and map exists. It does not change established route calculation or UI behavior.

## Regression
- First full integrated 4c01cde: 984/986; fixed obsolete unused raw client service module (authority-only projected terms; test verifies 404 and complete browser static module graph) and travel replay with absent authority position (no stale visit exposure).
- Second exact 09892a8: 986/987; one synthetic hero fixture with absent cells/position exposed unnecessary artwork projection when no route. Fixed and 64/64 targeted tests passed.

- Third exact 72530aa: TypeScript + Vite build PASS; full unit suite 987/987 PASS, zero failures/skips, elapsed 409.768s.

- Exact final browser rerun 72530aa: crows-guest-range and world-readable-prose 2/2 PASS, both exit 0; independent review of secret route model on 09892a8 remains applicable.
