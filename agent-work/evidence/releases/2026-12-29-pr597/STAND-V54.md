# PR #597 — private stand v54, 30 December 2026 20:43 UTC; final raw-preview candidate

Owner approved both fixes and publication only after successful verification (31 Dec 01:19–01:25 Tyumen). Prior v53 notes migration was blocked by independent P2 [review](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#discussion_r5102752931): old valid notes + temporary effect (+ description) could exceed the ordinary text limit. Fixed a bounded 14,504-character combined note capacity and then tightened the imported/saved/authority representation to enforce the same combined bound; preserves all prior valid v52 fields, deduplicates paragraphs, invalid mixed import rejected atomically without truncation. Other text field and request limits unchanged. Actual desktop and mobile maximum-record edit, one-keystroke change, F5, exact one-step undo, player and GM sync, rations, miasma passed. Real malformed portable import shows rejection, hero count unchanged; ordinary portable guest+GM export/import, retry/reload, archive/restore passed on isolated repeat and exact v52 baseline (initial timeout not reproduced). 

## Exact static candidate and deployment

- Source product head `99a56d6d446792692439376b7a54129b12b02ed6`, tree `b27be90f7c628386ad46dca5dc8f6ac7619442ca`, [independent review clean](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#issuecomment-8234046380). 
- [Private stand](https://hexcrawl-osr-redesign.peppyhull9.chatgpt.site) version 54, site source `f08b09bc197ad568a087133f6ae748b5cca12f1f`, deployment `appgdep_6b356ce0b320819198c2cd6ab01c2b15`, saved version `appgprj_6b2d9692a6ec8191a4ee91e82ca3e6c3~appgver_bcf7b2730a5881918dc6305ed8c94f55`. Deployment success and readback exact version, owner-only custom access (one account, zero external visitors). 1400 app files source-matched, own manifest and four absent legacy D1 files (static site). Compressed archive 30,815,932 bytes SHA256 `d58d8caa0f1ec99c81ef2370c2522d03780f11f83ca022d0057063938fa4fe7f`, 586 binary-identical build files plus semantically identical generated hosting manifest.

| Runtime file | SHA256 |
| --- | --- |
| index.html | 2a52a834505a91cab43f0fa4531ae06e9d129e984e1132094197cde41ddee10f |
| assets/editor-Cd8sViH3.js | 74757b62de986828230598987687ba6b20c5ba4bd3af3ca17f3c8034be317e63 |
| vtt-play.html | 4bfd50f17fbb192f9e1aa436f633929e182979697fff5b7469024148d292408f |
| assets/player-D0QVPwrM.js | 5d69ee8e031a259f6c6a67b13feabc98f2e7d5c4cc6a1f69ba657d5c35e78d61 |

## Raw-preview fix and final gate (31 Dec 01:45 Tyumen)

Full suite of the prior candidate found a dev/raw preview module import of TypeScript, despite passing bundled runtime. Separate fix moves shared bounded notes helper into raw-browser-safe whitelisted `.mjs` with declaration; both recursive master/player raw module graphs and actual loopback Chromium module evaluation passed (2/2). Current exact release candidate **`dac308cd17877629cd5533da13a02c24e4b02b7b` tree `1e424db08a24c457b852d661c17e24f1dca4f072`**. Local full **1079/1079** modules, zero failed, skipped or cancelled; TSC and Vite build passed. Exact bundled character desktop+mobile and portable browser tests passed. Direct per-file SHA256 comparison of new build vs deployed private v54 static checkout shows **586/586 identical, no missing/extra/changed**; no repeat deployment of identical static runtime needed. Site source still 99a56 equivalent for static runtime; do not claim raw-preview deployed to a static Site.

[Exact full CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52836315018) and [independent re-review](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#issuecomment-8234108532) remain pending. No production merge or deployment. Previous v52, v53, and interim candidates superseded. Current production v49 remains until exact CI and independent review clear. User approval explicitly covers this two-fix release, not standalone Crows guide. Previous v53 stash evidence, negative guest authority tests and Classic/Crows split retained. 
