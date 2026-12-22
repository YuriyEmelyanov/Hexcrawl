# HX-BL-098 — shared tactical battle workspace (December 22, 2026)

Scope: the existing game room, in the Classic and Crows modes. No new room, procedural dungeon, 3D, line-of-sight, automatic targeting or automatic damage application.

## Delivered behavior

- Master can upload a PNG/JPEG/WebP battlefield (square grid derived from horizontal cells, adjustable scale and offset), or create a blank field by choosing horizontal and vertical counts. Blank color is the canonical world-map biome/water color of the selected hex. Fit/zoom, drag and touch placement use the same coordinates.
- Game map inspector uses the existing World/Lands/Region/Hex/Point hierarchy, plus Battle. Normal inspection changes the examined hex only, not the party location; explicit route, relocation and visibility modes retain their prior behavior. Master-only descriptions/notes stay private.
- A hex can contain multiple named independent battles. Prepare any selected hex, open the active scene to players, return to the regional map, resume, rename and delete one scene without modifying others. Remote preparation is private until explicitly shared. Scene data and map assets survive room and private game backup. Aggregate storage is bounded rather than restricted to one battle per hex.
- GM manages participants and manual turn order; authorized players move only their own heroes. Unplaced GM opponents, other scenes, their assets, statistics and actions are not projected to player clients.
- Shared freehand marks and text use authoritative player/GM colors with visible outlines. An owner may delete their own marks; GM may delete any. Registered guests cannot change another player's token/marks.
- Crows corrected October 2026 PT3 Ref bestiary: 33 animals, 39 human NPCs, 45 monsters (117 full source profiles; scenario-specific overlays are not counted as new statblocks). 284 action entries, concise original mechanical summaries in RU/EN, source pages, attacks/resistance/traits. One-click result posts to existing chat; target rolls, changes to target armor/Stamina, and special usage are manually resolved where required. Independent copies can edit their own current parameters. Generic Classic NPCs use manual action text, no Crows dice or skill mechanics.
- 117 original creature avatars and 40 original built-in hero portraits in matching ink-print style; same exact asset on sheet/roster/board. Hero avatar assigned independently of game-rule dice on generation, can be changed and exported/imported. No custom portrait upload.
- Per-map image cap 2 MiB / 4096 pixels and aggregate saved battle budget protect room backup/transport. Clear limit and replacement-geometry errors; no unbounded network download or external avatar URL.

## Local and independent acceptance evidence

- TypeScript and production Vite build passed. Full integrated Node run 778/778 (the final exact head is also checked by CI).
- Targeted core coverage: independent named scenes on same/different hex, pause/open, blank exact color and dimensions, image access, guest ownership and reserve privacy, current/max instance parameters, full profile/portrait round-trip, private backup and old single-scene migration.
- Catalog test verifies 117 unique IDs, 157 distinct WebP files and all 284 actions at five deterministic rolls. All images decoded at 256×256.
- Production-entry browser under loopback fixture: Crows upload and blank, 2 registered guest sessions, drag/tap, one-click action and chat, reserve visibility, actual mobile touch freehand and text, deletion ownership, zoom, current turn, multiple same-hex scenes, private remote prep, rename/delete, master map tabs and regressed editor workflow. Classic blank 9×6 test uses exact mountain color, manual NPC and roll-free action, pause/reopen. Hero picker: mobile tap, keyboard, guest/GM synchronization, permissions.
- Independent reviewer reproduced and reported guest reserve leak and same-hex creation update race; both fixed and retested. Existing editor map-levels browser scenario passed independently in Classic/Crows/Knave/Mythic.
- Transport browser simulated negotiated data-channel path: exact 2 MiB battle raster transfer, forwarded mark access, blocked upload from guest, existing >4 MiB streaming/reconnect/revocation. Native RTC connection unavailable in this local Chromium environment, same initial failure independently reproduced on untouched base. Do not equate simulated transport with a real internet multi-device session.
- Publication and remote CI are separate gates; no production authorization implied.

Source: authorized October 2026 Crows public playtest (PT3), Ref book pages 21–67, rules booklet. Catalog is original compact descriptions of rules/mechanical source data and original commissioned-style generated illustrations; no publisher plates embedded.
