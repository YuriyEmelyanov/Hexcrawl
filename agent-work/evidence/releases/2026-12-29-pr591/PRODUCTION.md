# v49 — production acceptance, 29 Dec 2026

**Published and verified:** [app.hexcrawl.ru](https://app.hexcrawl.ru), 08:37 UTC deployment completed; direct HTTPS readback and production browser smoke from 08:40 UTC. User explicitly approved v49 before merge.

- [PR #591](https://github.com/YuriyEmelyanov/Hexcrawl/pull/591), accepted head `17b6d7acab18248536ec1d03e7091d951c25272b`; main merge `d457a96ebe2b7716825b011f82b6fb65b7725c81`; both have tree `3a08f7d3cd8f113a3214864c8504fdb33ffd2d98`.
- [Exact-head CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52468415950): 1066/1066 modules and 138/138 main browser scenarios (34+35+34+35); browser-extra and world-random succeeded; optional engraved comparison skipped.
- [Production deployment](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52473171122): build and deploy succeeded; production module log 1066 pass, 0 fail; production browser verification succeeded.
- HTTPS cache-busted readback: index SHA256 `b319173b29d30e5cd8d066ebfa64b73e905ff913a45c6c66578cba55ec4b342e`; editor-wFJFiHED.js SHA256 `853629edb819793e2fc3f9f6c9e169c86d21aef131ffbdfca5d5857ef69b4179`. Both equal [v49 stand](STAND-V49.md).

## Real published UI smoke
Public Chrome loaded editor-wFJFiHED.js. Used the cloud test profile's disposable nine-hex fixture, not the owner's campaign.
1. Created a separate new Crows game, confirmed 2,-1 start; renamed to Проверка релиза v49. Active row warm background, inactive transparent; signed actions, single global import, no per-row restore.
2. Widgets: auto path/time checked by default, dungeon duration 30 minutes visible inside its group, shared rotation/coordinates above tabs.
3. Village cycle +4 reached 4/20; date remained 6 Aug; reload preserved 4/20; -1 reached 3/20 with unchanged date.
4. Created another separate game at 1,-1; three test-profile rows, different invite. Returned to named v49 game, position 2,-1, cycle 3/20 and exact original invitation preserved.
5. Clean local headless browser could not load public origin (ERR_EMPTY_RESPONSE); actual cloud Chrome did. This is a test-environment limitation, not a production app error. No live WAN guest session, no user's game accessed.

## Scope of verification
Exact stand and CI cover desktop/mobile, Classic recovery, named games, selected exports/renewal, identity-based global import and explicit deletion/recovery. Known and unseen player proposals permitted before actual EN exhaustion; afterward blocked; master may override red warning. Production smoke covered the listed UI only, not a new whole multiplayer run. Import follows its own backup identity: current matched room opens with existing link, missing room recovers separately with new invitation. Explicit matched rollback is a separate choice; preserving newer notes is not preserving all later state. No normative human minutes or weighted score inferred.
