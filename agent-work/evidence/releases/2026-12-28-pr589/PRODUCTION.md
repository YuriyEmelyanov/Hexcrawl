# Crows v45 public production — verified 2026-12-29 00:31 UTC

Owner approved (02:28 Yekaterinburg time). Accepted exact #589 head 41beabe0992cd4113070e6019e3abf1b57a440db, app tree 8223d8b4a8398eca7cacd59f76d0d96e50253f89. Production attempts #1/#2 were blocked by two existing mobile browser tests. See [retry](DEPLOY_RETRY.md) and [touch acceptance](TOUCH_ACCEPTANCE.md). #590 changed only two browser test files (no product or criteria changes), 6/6 dedicated runs passed, full CI 1064/1064 and 137/137, extra/world checks green. Merged main fa07eb976097607a6456fda2c24075f6d12be5e2, tree 3fb87b17db7da7c5609be3021d2c01750e88779a.

[Production deployment 52408051008](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52408051008) succeeded. Its own unsharded production-browser run passed including ordinary pets at 00:03:33 and battle pinch at 00:12:32, followed by build upload and deploy. Module log 1064 tests, 1064 pass, 0 fail. Full separate PR check 52404348756 proves 137/137 browser commands. Optional engraved-map comparison skipped in PR CI.

Public HTTPS readback from app.hexcrawl.ru:
- index SHA256 844d92edbd81e54063ffe414342e1d6217a93bdeb71e32d8f8d7a769b181b634
- assets/editor-f2cfMIJO.js SHA256 6d4f16ac09db2e6472294c9c92fcbab98705e5f5a992019bb37bf2ec09b4070b
Both match the exact accepted stand. Browser loaded this asset, restored the existing isolated nine-hex smoke map (not owner's campaign), entered play, generated a new independent hero, saw three empty magic wearable slots, added him to party, rolled Minor d100=40 → Miner's Pick packed to hero, verified inventory item in character tab. Settings showed Open access (closed), no share or owner campaign changes.

Observed residual: before forming a party, the generic treasure button was enabled but server refused the roll, with generic connection/not-saved message. With an active party the same operation succeeded. This is a usability/validation defect to fix, no false claim of zero issues. Special magic item effects still need manual resolution; actual different-network WAN remains unverified. Broader representative human play and normative time not measured.
