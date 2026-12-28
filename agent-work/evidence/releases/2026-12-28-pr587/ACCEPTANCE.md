# Crows role selection — live-session blocker fixed, not released

2026-12-28: owner screenshot showed a resolved scout and safe guide, two other party members with no role. First committed result incorrectly locked all assignment actions, including GM. Fix is per-member lock until start of travel encounters; already resolved results cannot be changed/rerolled and pace stays locked. Late support cannot modify a committed roll; unresolved targets remain eligible. The default label no longer falsely implies help.

PR [#587](https://github.com/YuriyEmelyanov/Hexcrawl/pull/587), head `35f2735764d1d76da2f75814d7bc6ec646699b99`, tree `f673daac9b9fb0297fc73833b7fc325a6f7a0c27`, main base `b873f3757cfd781fa88e8269f65d97b9f1979923`.

- [CI 52324975376](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52324975376) success: 1046/1046 tests, 134/134 browser commands (33+34+33+34), extra, world random and aggregate passed. Optional engraved-map comparison skipped as configured.
- Four-PC deterministic regression: guide/scout commit, two previously unassigned PCs receive new roles, support before pending hunt; committed records exact, no reroll; permission/privacy and travel lock checked. Stale revision retry preserves other person's roll. Real two independent guest browser contexts, GM and guest select/change still-unresolved roles after first roll; first result preserved. Not a real WAN test.
- No production/stand release, no modification to active campaign. Private v42 NPC stand #44 remains unchanged. Merge/release scoped to owner's next authorization. No Model 3.0 score inferred. Rest-duration UX defect subsequently reported, separate work.
