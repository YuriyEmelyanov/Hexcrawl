# HX-BL-093 · AC16 integration verification

- Exact head `1a270b3bfdc20a8b584f6be4548816f14dbfcbce`, base `c5c1bdb8fb677c11d312fe6690c7cef8a25e8c14`, test merge `6909ae777b094ee3a37ba562d200972dd9ad4c29`, shared tree `65911a08949e88ec3dbf29bc46c68cc8c2202e10`.
- Product source identical to previous AC16 commit. Changed only the integration test. The generic label retained in the master projection is still compared with the editor label. Actual master marker accessibility names are checked against the authorized field when present. Guest assertions still require the generic label and prohibit private fields.
- Full local browser room/recovery run exited 0 in ten cases: classic
knave
crows
mythic
classic-generated-editor-restore
lake-start-and-return
paired-pois
trail-ferry
trail-ferry-legacy-reversed-copy
ford-legacy-reversed-copy.
- [Exact GitHub Check](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/49051150021) succeeded. world-random success, browser success, check success, engraved-map-comparison skipped. Includes full browser chain, two-player static VTT, production HTTPS and room recovery. Product implementation evidence and red/green screenshots are linked in previous programmer result.
- AC17 remains pending owner decision [PLACE-Q04](../../../interviews/HX-BL-093/PLACE/round-002.json); no independent acceptance of this SHA or deployment.
