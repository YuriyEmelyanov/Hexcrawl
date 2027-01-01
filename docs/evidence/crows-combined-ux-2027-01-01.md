# Combined Crows UX follow-up, 2027-01-01

Owner approval 19:24 Tyumen: all three usability changes on the unified private candidate. No production authorization. Prior combined #604 accepted baseline `caa004acb7bbf37a02a5015d05b204f79c7451cd` / tree `63169f444418c19c50d73be49b94cd6c5cf34447`; full CI 53143885461 passed.

Exact independently developed sources, both starting on that baseline:
- Craft exact concrete blockers and immediate harvest receipt, including stale selected recipe/help correction: `f5a53f4fd11b9e9bda7d78fe94a0023a353116bf` / tree `151cb367f62700a2728344627c7c5485d0b88185`.
- GM-only actual Lost map route chooser and preview, including rest/day serial guard: `61930e5f982eb2c613658d63a559f3c204afde64` / tree `c46e9262453d3349387e3728f1bcdf0e9cef0891`.

19 changed paths, disjoint source changes, clean merge. Every merged source path was compared to its respective developer's exact Git blob. No edits to those merged paths during integration.

## Acceptance boundaries
- Unavailable craft recipes remain visibly disabled with the exact missing tool, specialization, stat, material count or space reason. A previously selected project/helper that becomes unavailable retains the selection and concrete reason rather than vanishing or leaking another hero's details.
- Harvest results are immediately visible in the completed rest overview to the GM without opening history; guest receipt remains own-only. No extra harvest, effect, materials, XP or visibility change.
- Private Lost manual path is selectable on adjacent existing map hexes, up to original proposal length. Requested route, rolled private preview and actual draft are distinct. GM-only draft never mutates authoritative position or player proposal until one valid confirm. Invalid/stale/reloaded contexts discard draft, and every rest phase disables local selection, roll and confirm; a new day requires fresh selection. No Classic or navigation authority changes.

## Integrated build and checks
- 152/152 focused authority and retry tests (return XP, currency, craft, harvest, Lost, day/rest, portable, stash and NPC), TypeScript and production-layout Vite build passed.
- Exact developer tests passed, including own-only stale-recipe reconnect, immediate GM/own harvest receipt, exact GM + 2-player private Lost map route with two divergent consecutive clicks, preserved proposed route, held early camp and pending craft lock, and new-day draft reset. Independent review and actual combined browser checks are part of final PR acceptance.
- Build SHA256: index `b1cc5947bbf3401431148a3a8b917c91232a8820e5eb3e0522df5a82c5b0372a`; vtt-play `f644c3937f7fcbda407db3608a60eec183d2ec31dd4b61a51d1805b145ebba9d`; editor `a27b5e5255608633a532855988a345d7fdd73cbf43175a158654789dc0c6b89a`; player `cd1b728f8fb32c47ec4178533b6a76fd5e937577f178023df9cb7a8ecc9942f5`; Crows folio `992d5898fc4f8ae9cdfd0a1c4ab63199ce98dda2d2782ea8d88c838aae8ecfa6`.
- Existing private stand remains unchanged until exact CI green and independent acceptance; no publication or main merge.
