# PR #597 — v53 private stand, 30 December 2026 20:32 UTC

Owner approved both adjustments and publication after verification on 31 Dec 01:19–01:25 Tyumen: master may view/edit any stash; players only on the current party hex; remove free-text temporary-effects row. Do not lose older saved note data. Production approval is limited to this candidate after both changes and the release gate; Crows reference PR #2 is separate.

- Exact product head `1b74e37cf6c10a691f96108601832984333856fe`, tree `316827f227612bd5691d9407c34abfe336722784`, parent approved previously-tested v52 `8124cbcddbf8c5955b63a9030b827af4883fdc7a`. Production main still v49. [Full CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52833810272) queued; [exact independent review](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#issuecomment-8233718047) requested. Five focused browser files pass and 42 focused modular checks pass. Local exact full npm check 1077/1077 modular + TSC; final build pending at time of that report (earlier exact build already passed). No production merge or deployment yet.
- Crows: master projection shows all active stashes and actual hex/locality, remote edits work; guest projection excludes remote containers and rejects forged commands; two clients, actual F5 and return to same IDs, stale 409, thrown-weapon recovery and battle workspace remain intact. Archive ownership and empty generated storage/replay preserved. Crows sheet no longer shows a separate temporary-effects row; existing ordinary notes/description preserve legacy text without duplicates, editing retires legacy field atomically; undo and reload, player/GM sync, ration refill/rollover/dungeon provenance passed. This is free text and not an implementation of mechanical timed effects.
- Classic: independently tested remote master access with two guests, restriction at distance, return, F5, clean JSON import and lost-response once-only deduction. A previous local failure was a mismatched English test label, fixed without weakening product assertions. Do not credit Crows-only character-note workflow to Classic.
- Local five browser scenarios: `crows-stash-location`, `vtt-inventory` (Classic), `crows-character-feedback`, `vtt-battle-feedback`, `hero-manual-undo`. The first concurrent run crash had no product assertion; isolated reruns passed. Prior exact v52 runtime checks were retained.

## Verified private deployment

- [Private stand](https://hexcrawl-osr-redesign.peppyhull9.chatgpt.site), version 53, site source `7cdf69ff345bd68f5f444b9ebec2c3c2f82a1559`, deployment `appgdep_6b356a3ca05481919d47990f62860bc2`, version ID `appgprj_6b2d9692a6ec8191a4ee91e82ca3e6c3~appgver_90718447269481919d4d0d824397a790`, status succeeded. Readback owner-only custom access (one account, no external visitors), version 53 and exact source.
- 1399 app source files matched, one Site-specific manifest and four absent legacy D1 files (static hosting). Source helper archive verified 586 binary-identical build files plus semantically identical generated hosting manifest. Compressed archive 30,815,904 bytes, SHA256 `8c5e058d14a2ebf85f14ef9246a2db6fc0b2067745b57bf5018c24e8c19796aa`.

| Runtime file | SHA256 |
|---|---|
| index.html | 43f3d77b677c636ec57299f96ba05b5226ce0d20035f03fb6a0ee5079f3e6683 |
| assets/editor-DfinZfBv.js | f8cee8042edd30f6955ec94bac11e2bc2a6eee5ae359a4dc9ea31c3c285266a7 |
| vtt-play.html | f59b425e3cd588b82869a50430a4629ec43a97ef8b86cb60977e20cc174e869e |
| assets/player-08htpZHs.js | 39be0a8ccb93de19f00775b0b989fc56d41308ae59fd5fcd3f0235442953ede3 |

Proceed only after exact full CI / independent review and no scope regression. Production verify actual bytes + disposable-room smoke; no real user campaign. 
