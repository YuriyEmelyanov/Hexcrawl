# PR #598 production verification

- Owner approved v7 on 31 December 2026 at 14:13 Tyumen, design polish separate.
- Merged c3782d4126631581f5bcf5531cd5c09bcbb1f049 at 09:14:52 UTC; tree 161751b6b36ed87b3cfe716ad3796721afaea315 identical to reviewed final tree.
- Exact check run [52931732938](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52931732938): 1093/1093 unit, 144/144 browser, all mandatory and aggregate checks green, independent review clean.
- [Production deployment 52937849211](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52937849211): success, 09:14:58–10:17:18 UTC, exact merge SHA, build/browser/deploy all successful.
- Readback public HTTPS at 2026-12-31T10:25:32.692Z: all four SHA-256 values match accepted v7.

- `index.html`: `383dbeb67a6aa120e7bb4f6ec6bd351df299ee0d84d9ac00c9ef720de154253b`
- `vtt-play.html`: `4cc043a5a05f7c23eafb3e693d04ca3c165e841107514909e294b747fdaf43ae`
- `assets/editor-BG_5tWIH.js`: `e232d6234e665a2e17d1021604c6e498d38e516186d63db7f444e60828bd41ce`
- `assets/player-Df6Okoz7.js`: `d995e2d11442062ebdca1f77735a409dbf11b6476e5e425d7f9d212e25b99951`

Private v7 runtime equivalent to final tested head (test-only alignment). User's live campaign untouched; public external guest relay was not newly verified. Historical full model profiles unchanged; scoped Crows improvement recorded separately from Classic. No new weighted score claimed.
