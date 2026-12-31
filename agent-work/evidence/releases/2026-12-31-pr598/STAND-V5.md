# PR #598 owner-private test stand v5, 2026-12-31

## Exact application revision and acceptance

Draft head `c9926c98d4967ef954c79ab69936c8db44839a51`, tree `c5a78ffa690c36a21e6eea8dcdb0bfe93643e400`, base main `133d91e4d5e0e35019e37a0ce54554cf0e8e4bb2`. Local commit `15948e2eb66ca29d7e84bd50f1402b705e69731a`, exact same tree verified through GitHub blob/tree hashes. No production authorization or merge.

- Converted NPCs: [independent P2](https://github.com/YuriyEmelyanov/Hexcrawl/pull/598#discussion_r5106237881). Old browser full 13+ conversion, ownership revocation, reload and replacement recruitment reproduced impossible role count 2/2; fixed eligibility while preserving pace and privacy. Converted NPC may still be explicitly assigned by GM; guest sees only pending bit, not role or roll. Unit coverage and actual miasma browser flow passed.
- Shared legacy transport: [independent P2](https://github.com/YuriyEmelyanov/Hexcrawl/pull/598#discussion_r5106338748). Actual nextRoom fixture failed on old code because shared vehicle retained hero cargo when hero went to base. Now departure is refused only for changing holder with cargo on unowned unparked vehicle; unrelated hero may leave, unload permits departure, old stranded save can recover by rejoining. Inventory IDs/quantities preserved, own vehicles unchanged. Targeted transport/custody tests 14/14.
- Earlier browser transport fixture stale owner projection: controlled old build held guest A response and showed stale Ada stock (the diagnostic release timed out; no cargo mutation); corrected fixture observes guest A canoe absence and Ada base state. Same original assertions pass.
- Local full suite first run: 1081 actual tests passed, geometryPlan.test.mjs process failed without assertion detail (not proven resource cause); isolated same exact file 9/9 passed, giving 1090 actual individual tests across runs. Exact TSC and build passed. Exact cloud [check](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52909359710/job/163803004710) succeeded independently.
- All 9 exact focused browser workflows passed: crows-transport-current, crows-miasma, crows-party-status-shared, crows-rest-target-reservation, crows-party-widget-compact, crows-role-widget, crows-treasure-flow, crows-integrated-day, crows-vehicle-home-delete. Actual master/guest controlled transport, realm persistence, roles and rest. This does not claim public relay connectivity.
- [Exact independent review](https://github.com/YuriyEmelyanov/Hexcrawl/pull/598#issuecomment-8245438370) no major issues at c9926c98.
- [Full CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52909359710) 6 of 7 required jobs succeeded at publication; browser shard 1 running. Final aggregate pending.

## Deployed owner-private stand

Same existing owner-private Site, version 5, succeeded at 05:48 UTC. Access verified custom owner allowlist one, zero external visitors and zero groups; live URL unchanged. 1405 application source files byte-identical to draft, Site-specific manifest and four unused legacy SQL/journal files excluded from equality as prior. Exact uploaded archive verified 587 files, including 586 built runtime files byte-identical to local dist and the matching Site manifest. Source commit `a02ce2fee09b7485c4440d9ce1eee285ea422e01`, readback same. Local gzip SHA256 `d235076a6169c7dd572963ad068be167c09ceca84ebc72d5590887fc3d7afe2d`; platform storage content hash separately `sha256:bff7043ce2a9208cefb3bd3cfd05deb50bc9d440e2e318d7045d324bf15ee158` (not asserted equal to local compressed archive).

Runtime file SHA256:
- index.html `a49daa97242c6324dc0218a624958e34a8928fd2b3c905ba2438e67ec50da16e`
- vtt-play.html `e7ddb54e626337d0fa5dabd201ada2f995b3736c76861558a321cbfc7fc19dad`
- editor-D6OqpBqE.js `3968da4ca4768d3d30e1d6ab1aef40522d143b54ca25a8c87b3ed46eb464961b`
- player-CizFB_47.js `9009cf0f2d6f82ab7d2ec6f14f7a3d1b4b8fe6981538177320eee891fa5a04f7`

Owner notified of private v5, exact tests and pending final CI. No production changes. Native external relay not verified by local fixtures.
