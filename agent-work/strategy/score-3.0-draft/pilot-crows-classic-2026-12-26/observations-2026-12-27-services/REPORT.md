# Model 3.0 • Settlement and accepted service • observation batch 13

Published baseline PR #582 only, merge 5ea59e642ce4fc7711b3925bbbf25d52e218bc6b, source candidate 7150e2211935e52858359b657768ed925c68aa48, exact published editor SHA256 d44047a0d477b3da9c2395adc41ff9087d3238ac7e50b7f64f60d614bd1f4f8b. Private PR583/v36 is ready but not published and receives no credit here.

| Profile | Full PASS | Partial | Not run |
|---|---:|---:|---:|
| Crows | 71 | 39 | 61 |
| Classic | 39 | 26 | 106 |
| Total | 110 | 65 | 167 |

Previous 108/64/170; +2 full (one promotion), +2 new partial (net +1). 10 actual browser journeys rechecked (seven existing plus three strengthened/custom), 26/26 targeted source unit tests. No human duration or frequency measurement; weighted points remain null, readiness NOT_ESTABLISHED. Controlled relay only, not public WAN proof.

## What was proven

- Crows eligible entered inn: guest selects lodging 5gc, pre-confirm balance 13 and STA3. GM declines the draft: 13gc, 3 STA, two rations untouched. Guest selects again, GM confirms; exact 13→8gc, 3→7 STA, two rations remain (meal included); F5 verifies all three values, exit removes service list. Existing private smithy text request never debits or alters inventory, even with concurrent leave and rebase. W06.3 full *for accepted lodging*, not generic merchant or smithy fulfillment. R05.1 remains partial: no physical item trade confirmed.
- Crows rest repair: two damaged gear instances are actually present. Owner selects Light armor, checks AD1/5 before confirm; final armor5/5, separate Shield AD2 unchanged, private 360-minute receipt and 1 ration, both exact states persist after F5. Other owner cannot see or select repair target, concurrent guest choices rebase after 409; no general automatic repair from ordinary rest. R05.2 full for selected rest repair (no paid smithy repair credit).
- GM manual settlement edit: two villages, smithy L3 and L2, one L3→4, other unchanged, L5 absent, geography unchanged; real native save→reload retains edited value. W02.2 partial: no price, purchase operation or automatic debit. Village cycle actual 0/20→20/20→0/20, no time jump, choice 0→−1 prosperity, GM-only receipt, cancel and F5; W05.1 partial (no arbitrary event affecting building with linked history). W05.3 still partial; rewind does not reset cycle anchor and does not prove general reversible historical world changes.
- Readable world and GM notes (desktop/mobile); guest only public description, compact two-tab workspace; redisclosure and revocation for both profiles, private note stays owner-only. Existing cases kept, no duplicate points.

## Current pilot measurement map

Counts are full/partial/not-run, not a percent score or applicability-weighted result.

| Domain | Crows | Classic |
|---|---:|---:|
| Geography | 13/4/11 | 13/4/11 |
| World | 6/8/10 | 3/4/17 |
| Hexcrawl | 17/7/3 | 4/4/19 |
| Dungeons | 0/2/22 | 0/0/24 |
| Battle | 9/6/9 | 8/4/12 |
| Characters | 12/6/2 | 5/5/10 |
| Resources | 14/6/4 | 6/5/13 |

Crows 61 not-run: 18 APPLICABLE, 24 PARTIAL_APPLICABILITY, 19 UNKNOWN. Classic 106 not-run: 103 APPLICABLE, 3 UNKNOWN. 342 rows total, not a sum of scores: outcomes and applicability distinct. Some Crows cases concern genuinely unimplemented procedures, while others are plausible manual variants not yet tested. No untested case gets zero or a failure by assumption.

## Product decision pending (not automatic priority weights)

Highest immediate Crows play value: the already accepted unpublished dungeon procedure, then evidence-based gap of generic services (one approved operation with effective price/recipient/selected item, debit/output, refusal, replay-safe receipt). Lodging and wages demonstrate an existing pattern to reuse; ordinary camp repair already works, so do not build it again. Combat target application is another concrete friction: eligible attack produces result but GM must navigate and manually compute/enter new vitality; one accepted targeted outcome can remove bookkeeping while preserving adjudication. Classic can reuse a neutral transaction receipt/ownership/selected target shell, not Crows resource rules. The numeric prioritization still requires normative manual workload and actual session frequency; do not make those up or grant the new PR before verifying live.
