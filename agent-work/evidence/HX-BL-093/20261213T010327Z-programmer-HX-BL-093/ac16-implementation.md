# HX-BL-093 · AC16

- Before: exact base of the correction, draft head 6ca5f08, Crows name set in the editor then missing in the same VTT room. [Before](before-crows-same-hex-980.png).
- After: same map and location show private Name field for the GM. [After](after-crows-same-hex-980.png). The recipient sees the renamed point and the other player does not. Reconnect and fresh archive keep the allowed name, place ID and original personal note in Classic and Crows.
- `npm run check` passed (614 tests and Vite). New browser place-card test fails against pre-fix Crows and passes on corrected tree. GitHub browser suite, native static VTT and HTTPS passed. Room recovery's master map assertion at test/browser/vtt-room-preview.mjs:244 compares accessibility names to the editor's generic icon label. The master now sees the authorized settlement name (e.g. Istun). Fix that comparison without changing guest scope or ignoring geometry, icon, fill or source labels.
- [Check](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/49049289898) and [required job](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/49049289898/job/150874183986). Consistent scope: no change to AC17.
