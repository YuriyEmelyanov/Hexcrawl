# v42 — owner-private test stand

Verified 2026-12-28 15:15:57 UTC, not production.

- PR #586 head `3d7680a5ab647c0feb9bdb0da2bb483ff6babde7`, exact tree `2d53213298ef934c5563c563071aba5dc403bfc5`; main remains `b873f3757cfd781fa88e8269f65d97b9f1979923`.
- [CI 52317903073](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52317903073): 1,046/1,046 unit, 135/135 browser (33+34+34+34), extra, world random and aggregate success; optional engraved comparison skipped as configured. Prior failed run 52313725921 preserved: NPC portrait selector collision and redundant pencil in folio fixed in app.
- Actual loopback GM + two guests: resident type and portrait creation/change, legacy matched and unplaced contact preserved, relationship and benefit edits, relink with previous known person preserved, second guest cannot see private benefit, reload and backup. Existing canonical benefit reminder remains after relationship-only edit and reassign. Human portraits reused. Independent acceptance no blocker; minor scroll fixed, retested.
- Private stand source `854a15820b9a746d4bc5140d06b09489780d30b2`, version #44, deployment `appgdep_6b327d271d208191a5df7f0d8bba6cec` succeeded. 586 dist asset hashes matched locally; archive SHA256 `454703fe4498b20399851c95e05cbce3f0505d2ecb2c9d45d7c9a4f1d6980d5e`, editor asset SHA256 `d39f7815e4b1028efef3b510e19a444cbe97c34ee76f20e896d644103eb13120`. Owner-only audience confirmed before deployment.
- Not a production release; real campaign, WAN and actual automated contact benefit effect not verified. No calibrated score increase claimed. Live reported role-lock defect is independent and remains in production pending a separate fix.
