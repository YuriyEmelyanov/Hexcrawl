# PR #597 — private stand v52, 29 Dec 2026 10:54 UTC

- Candidate: `4c787083ef92b1e1271ec7beb8b7be8ec6b86b8e`, tree `f0baa75ebbcbd58358da63f484042620aabb47fe`, based on v49. Full [CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52504986814) pending; exact new [review requested](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#issuecomment-8183052065). Previous v51 review found no issues, but v51 CI 138/140 and is superseded.
- [Private stand](https://hexcrawl-osr-redesign.peppyhull9.chatgpt.site), version 52, source `901ed949c895dd73040603e441d853374f3c88b6`, deployment `appgdep_6b33914a102c8191a60271609055172c`, succeeded; owner-only custom access verified. Site source compared against candidate: 1399 app source files matched, hosting manifest site-specific, 4 legacy D1 files absent by design. Archive verified all 586 built files + manifest, 30,816,464 bytes SHA256 `2dade53b9c9648ff7471c5e647d498650372ea64c0a6ec50438bd04ef69bbab8`. Source build hashes:

| File | SHA256 |
|---|---|
| index.html | cc691e88d2d4c2f501a6495b3854fd0aef48905a83da0a5ef8442092b41d971c |
| assets/editor-BCoAsrjo.js | 527cc64ca2e2cbd5b1229b8cb741c90f8a8a1525fc4257be4ddc7c3f3f0c743b |
| vtt-play.html | 47953e257d75565e0b04ee052efa0ae67d2ec48d2d3c987c5b1e7b86ff1e8d68 |
| assets/player-CjiYyNnk.js | e0ccb5c2224e00f9db7d9100516f13980fffd78fb5ea6bb1a99510d02830f23f |

## Defect and evidence

Actual v51 reproduced in Chromium: hold GM manual +1 request at revision 2, accept actual second player registration, release. Authority returns 409 without a definitive stale code, one request, visible generic error, cycle stays 0/20; campaign date unchanged. On v52: same action produces [409 rev2, 200 rev3], cycle 1/20 once. Rebase only after definitive stale rejection on same game/map and wholly unchanged calendar; conflict with real parallel cycle change produces one 409/no retry, concurrent action remains. Lost response after accepted +1 and -1 each results in one POST and authoritative readback, not duplicate mutation. No attribution of the specific CI failure to weather or specific actual registration; this is a reproduced valid mechanism.

- 19/19 focused calendar modules; TSC and build PASS.
- Browser full cycle: +4/-4, independent date change, 20/20 → 0/20, growth choice, cancel, GM-only event, backup JSON, F5 and rewind PASS. Calendar-settings race: old toggle/manual date same-calendar [409,200], actual conflict [409]; cycle new [409,200], conflict only [409]; lost-response + and - one 200 each. 
- Previous random-weather fixture failures resolved without changing product rules: fixed explicit normal weather preconditions; 8 movement and 2 dedicated weather scenarios passed local and movement tests passed final v51 CI. Separate reference-linked-navigation waits for ready document rather than bypassing disabled startup Load through setInputFiles; original local replay and three corrected runs PASS, exact v52 build repeat PASS. All privacy/linked card and scroll assertions retained.
- Model 3.0: evidence for safe master calendar/village-cycle correction and continuity; not a new whole-criterion score or labor calibration. Crows-specific and common reference test remain separate. No real user campaign, no WAN verification and no production publication. Production remains v49 pending explicit approval and all release checks.

## Final release gate — 29 Dec 2026 11:34 UTC

- Exact candidate `8124cbcddbf8c5955b63a9030b827af4883fdc7a`, tree `0a4d9d6041d160204dd4ebc2adc230ac5b3fe056`. The only change since deployed source is the `guest-hex-inspector.mjs` fixture opting into normal weather. Actual severe weather diagnostic correctly blocked a legal target; clear restored it. Original long-press/tap, privacy and locale assertions preserved; all three local runs PASS. Specific CI weather was not logged. No runtime change or site rebuild needed.
- Full [CI exact head](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52508909321) completed success: **1074/1074 modular, 140/140 browser (35/35 all four shards)**, world-random and browser-extra success; optional engraved-map-comparison skipped. [Independent exact-head review](https://github.com/YuriyEmelyanov/Hexcrawl/pull/597#issuecomment-8183872342) no findings.
- Recommended for publication; waiting for fresh owner decision. Production v49 unchanged. Original five scoped PRs #592–596 superseded by #597; every changed path present in combined candidate, targeted regression scenarios retained, no separate merge.
