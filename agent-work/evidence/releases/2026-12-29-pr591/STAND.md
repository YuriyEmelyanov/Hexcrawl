# v46 — saved games, private stand verification (2026-12-29 06:04 UTC)

- [PR #591](https://github.com/YuriyEmelyanov/Hexcrawl/pull/591): head `1195fb881bb75fbd282327a51468dd8b8d3370bc`, tree `bbb69e2faef2ccaf9fd3e570fee295c36df6a4e5`; baseline production `fa07eb976097607a6456fda2c24075f6d12be5e2`. 14 changed files.
- [Private test stand](https://hexcrawl-osr-redesign.peppyhull9.chatgpt.site): saved version 46, deployment succeeded, source `aed1f8aacf0945004214d796b8860aba529f292d`. Readback owner-only, custom allowlist 1, groups 0, external visitors 0. Archive 587 entries: 586 exact build files plus hosting manifest. Before upload verified source directories and entrypoints match PR and all build files match archive.
- Exact final dist index SHA256 `51b4cbf1c1fa17ee6e8f13fb324607868f0726b4d3e88fab7e0ceb213e31efbc`; editor-BcJt1pDO.js `3941caf53eeb2220085c38af63615caafa9f510e31449477d749558d83ac3531`.
- Exact final build and TypeScript check passed. Pre-polish npm run check 1065/1065; exact focused static room 30/30. [Final CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52460388926) still in progress at verification; not declaring full acceptance.
- Exact final build, real Chromium local separate master/guest browser contexts:
  - Crows desktop 1363/mobile 390: two independent rooms from same map; names persisted; original state, guest invitation and hero preserved; inactive room invite copied without switching; cancelled deletion no effect; confirmed deletion revokes access and stale revival rejected. 
  - Explicit backup recovery restores name/position with fresh access and preserves other game.
  - Classic legacy authority-only room recovered with original state/invitation, active deletion survives reload.
  - New-game safety desktop RU/mobile EN: cancel no changes, confirm independent room, original guest reconnect on reopen.
  - Resume workspace RU/EN and startup redesign 1180/390 passed.
- Browser profile local storage, not account sync; only hosted activated room online. Explicit delete confirmation; private file backups unaffected. No public deploy, no customer's campaign touched. WAN separate networks and human timed workflow not measured. Stand verified through deployment+version readback and byte-equivalent archive; no claim of separate Internet guest join on stand.
