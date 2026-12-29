# v51 private stand — review fix, supersedes v50

Independent [review finding](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#discussion_r5084088123) confirmed on 5992d2e: empty generated recoverable-weapon holders silently exhausted 100 shared stash limit. Do not merge that old head. Current [PR #597](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597) head 65576527278775fc21c7ea8662f7d6cb8d2780d3, tree 49ebb456cc6c01f4b6352b9a92e3f47d87f1b547. [Exact CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52494055844) running.

## Fix
Ordinary named/local stashes continue to count even when empty. Auto-created thrown-weapon holders consume a slot only with physical inventory, assets or stored pets; one historical generated holder per hex reused on later throws. Empty historical holder IDs stay for receipt integrity, remain invisible, and cannot be refilled through stale direct actions past real limit. Both ordinary creation and throw enforce the same occupied limit; malformed overfull saved room is rejected; no deletion of ordinary stores or real items. No invented tactical landing cell.

26/26 targeted module tests + TSC passed. Deterministic scenario 99 ordinary + empty generated, throw/recover across separate hexes, duplicate request replay, serialiseRoom→restoreRoom, confirmedMasterBackup/recover, ordinary 100th allowed / 101st rejected, true-full throw refused both new/same hex without consuming item. Count includes actual assets and pets. Vite build succeeded. Repeat integrated five browser files all passed: vtt-battle-feedback; crows-stash-location; crows-character-feedback; crows-institution-commerce; vtt-saved-games desktop 1363/mobile390/Classic authority recovery. Earlier v50's remaining 8-file acceptance [here](STAND-V50.md); v51 exact full CI in progress.

## Private stand readback
1399 app source files matched, static site's legacy migrations intentionally absent. Archive 30,817,936 bytes SHA256 4fa8777d144b89a87928208e0fff40d9d231695dd5561f910accf6468768158d, all 586 files and manifest matched.
- index.html SHA256 47a605ed828201f0c988f00e8ae8cb57a462fe4f87d93ca9a279290e804dc860.
- editor-CX1pohtG.js SHA256 c4bc835d2f9882b42db488485dfa77f8884af76dc23ef5e021e9608f31dee84b.
- vtt-play.html SHA256 5d274bffb85d673c18ecbca1dc5b4950c5a51c5755edb7135d80bb069e764a20.
- player-DocwgzHx.js SHA256 070b46791e9e440c9c48f18b1ac4c387edd9d1744d21096fbeb277bf990a46ef.

[Private stand v51](https://hexcrawl-osr-redesign.peppyhull9.chatgpt.site) deployment succeeded 09:48:48 UTC. Version appgprj_6b2d9692a6ec8191a4ee91e82ca3e6c3~appgver_6febc42676548191b1ce8e16e50c87ae; deployment appgdep_6b3381f37a68819182d5e782051434af; source e2f2dba0c8f226e06840d3ffec8af87c82e7535b, readback version51; owner allowlist one, no external. No production change or user campaign interaction. Model R03.2/R01.1 and Crows R02.2 component regression guarded, not new weighted score; no normative time/WAN.
