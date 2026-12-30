# Crows party + transport — separate private test stand, 2026-12-31 03:18 YEKT

## Scope and gate

PR #598 (draft). Base PR #597 exact dac308cd17877629cd5533da13a02c24e4b02b7b. Final PR head 183ff8c5dd0a9ccd4b0ccc2e498257ba1919d278, tree c4a29a126f8064edc424d9b03344e518e6bf9b46. Local equivalent 8402ea8ee0a4bed7e5c652206bd6218f41f7f00f. Only final change from runtime-accepted 7b99cd6dd2b433cd21325c27daad75e7d7e507ee is test/browser/workspace-local-tab-parity.mjs restored to original Classic expectation; Crows tab is "Питомцы и транспорт" while Classic remains "Питомцы". No product source difference.

User authorized separate private staging, not production. Previous approved stand is retained; new stand owner-only (custom allowlist 1, no external/group) with successful deployment, version 1. No real campaign altered. Production unchanged. Cloud Actions start delays official incident; exact check 52851405245 pending, optional HX-FB-001 skipped. Full CI is not yet complete; no merge/production authorization.

## Verified local acceptance

- TypeScript, Vite build, Classic dependency graph, private VTT asset bundle (67 explicit assets + import graph) PASS.
- 1086/1086 unit tests, 0 failures/cancelled/skipped, 362.35s for exact runtime.
- 16/16 focused real Chromium scenarios on final exact runtime: crows-party-status-shared, crows-day-procedure, crows-r4-layout, crows-party-widget-compact, crows-transport-current, vtt-roster, crows-role-widget, crows-player-pace, crows-widget-rail, party-journey, crows-folio, crows-portable, crows-stash-location, crows-pet-cargo, crows-dungeon-rest, workspace-local-tab-parity (test-only correction passed 320/390/844/1363).
- Independent review found P1 cross-location cargo (guest/GM), P2 foreign-away vehicle synthetic projection, P2 premature private-role readiness; all reproduced/fixed, final re-review 45/45, then scoped final re-review clean (duplicate travel roll + short rest mobile status).
- Shared status in widget and panel, role action authority, public pending boolean not private outcomes, GM encounters & direct confirm, guest route/camp, rest interruption and no double billing, co-located cargo, legacy snapshot/portable remap, actual six PT3 vehicle catalogue plus camel, individual draggable widget. Classic unchanged in relevant UI and tests.
- Scope limitations: automatic vehicle awards from treasure and camel multi-day feeding trait not implemented; base own cargo unload surfaced, direct base load supported server but not additional sheet UI. Full GitHub CI not yet verified.

## Private static artifact

Site-specific static manifest; four unused D1 migration files excluded as the previous stand. 1403 exact application source files. Source snapshot commit 84b841b6c274c9e73ae99b37124f425c50382386. Archive bytes 30,824,674, SHA256 be870229b838154700917b89959a667e5e497d10a0afe2a16b096b446be39f4b. 586 content files exactly matched build; 1 additional hosting manifest.

| Runtime | SHA256 |
| --- | --- |
| index.html | 82905eda31ccc32ad2aaaf758bfe9df9e3e49dad87128f52b9b65eff03eec877 |
| assets/editor-BgIbc3Bp.js | 6b4901f0a6bf9cce890f8c9016222a514c1425a57c6b2865a93636ed1934736c |
| vtt-play.html | bd35c31d3eeb5783080fed1495017957a4d1d6c7a55f472483a81dd3f199c848 |
| assets/player-XcsrJQMh.js | dfcb787af6866d134a17d329ad93b42fbce1197d4be433e999e3c39e60670d31 |
