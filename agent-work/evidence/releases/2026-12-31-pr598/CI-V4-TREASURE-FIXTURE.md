# PR #598 v4 — treasure fixture deterministic RNG

2026-12-31 05:02 UTC. Owner-private stand v4 unchanged.
Run [52902040218](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52902040218), head 2bb230cce949c70bee8ecab4d152ccca7a2927e0: six of seven mandatory jobs passed, including both previously problematic shards; independent review completed clean. Shard4 35/36 failed in pre-existing treasure fixture. The guest roll was actually 4+4→9, tier I, so no treasure by rules; the fixture expected d100=34 from a successful scout roll. The test patched global Math.random with transient [.9,.9,.335], then .335 fallback. Any earlier consumers can exhaust first two intended values.

Controlled diagnostic on same runtime consumed the two initial values before actual guest scout action, reproducing the exact 4+4→9/tier I and missing treasure. This establishes a matching nondeterministic fixture failure mechanism, not the original cloud RNG consumer. No wrong game rule was observed.

Test-only correction: clear weather, test hero Strength/Mind 4, constant .335 giving both d10 faces 4, total 12 (tier II), and d100 34. Added explicit assertions for the actual d10 faces, total and tier. Original assertions retained: owner-only result, correct cold-weather item, no other-owner leak, full backpack pending, reload, reassignment, unique portable find ids. Actual corrected browser test PASS, no app code changed.
- Exact new GitHub head 48994e655440f51b1016c40214d69cbd12a3997c, tree 9197510045f0c8a4510e407828073f25071162d6.
- New CI and exact independent review requested.
- No new deployment needed; runtime byte-identical to verified v4. No production authorization.
