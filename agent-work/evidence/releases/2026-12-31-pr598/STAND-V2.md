# Crows party + transport — private stand v2, 2026-12-31 05:16 YEKT

PR #598 draft, head 8a7eca1bce797f05bfe3f71332d86e88f2b41594 tree 65bb29a1aefa3e90b39c0ada2c9f98e9f2d4ef1f (local 8b325247a7981cd7a3e5bb05b417c5eaa4c6f7b4); retargeted to main 133d91e4d5e0e35019e37a0ce54554cf0e8e4bb2 with exact prior base tree 1e424db08a24c457b852d661c17e24f1dca4f072 following PR597 merge. No production authorization for PR598.

Full CI 52851405245 on prior exact head found: shard2 random group4 zero travel duplicated action label Camp with Camp tab; shard3 private-history (nth150 timeout) and vtt-crow-basic-combat (hidden stage timeout). Corrected camp action labels only (context "Разбить" / aria "Разбить лагерь после перехода", interrupted "К отдыху" / aria "Открыть подготовку отдыха"). Same authority, guard and callbacks. Both timeouts not reproduced in full local exact and baseline browser runs; no chat/battle source changes, no weakened tests. Local Chromium 158.0.8127.0 differs from CI Chrome 151.0.7922.34, so fresh cloud CI 52867316984 remains the deciding gate. This is a private test stand, not production release.

- Final exact TSC/build and 1086/1086 unit tests; zero fail/skip/cancel, 354.36s.
- Exact local three repeated browser scripts PASS: crows-party-status-shared (forced zero range, direct guest action/cancel, distinct navigation in 3 clients), crows-r4-layout (4/11 heroes/mobile priority/layout), crows-day-procedure (interrupted rest and separate Camp tab).
- Independent final scoped review clean. No product chat/battle changes.
- Source 1403 exact application files, Site-specific manifest and four legacy unused D1 files excluded. Site source commit 7af38a981fe6d7d7c283c408a5b9e130b7e7e30d. Archive 30,824,011 bytes SHA256 ae9c732f7c0f1d69f7a1199fe5eab289c9a4ddc6e50bed9d4eea8e02802cf409. 586 exact static files plus hosting manifest. Same owner-private stand version 2 deployment succeeded and access readback confirmed one allowed owner, zero external; previous stand v1 replaced only at the separately authorized testing origin. Main production unchanged by this PR.

| Runtime | SHA256 |
| --- | --- |
| index.html | 8a51f6a54655ccd9c27b8e0a91e48d6db6d23ae260584149c1c40eb9ce2b216b |
| assets/editor-RfpAEHsl.js | a1b1ff87254a154a1c5061e48032092a87948609baf76963799dd08e30a9c62f |
| vtt-play.html | 4168ea3113e5e84da627081e26783042e942c9b465c7e3ee47d747871b5bbd0c |
| assets/player-zcLGS7wR.js | 58a3cdbfc53ca38f9fb888c958f258fd2471785f401a76709fbd447bd9861311 |
