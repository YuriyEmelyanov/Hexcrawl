# v124 follow-up: launch and browser CI recovery (2026-12-24)

PR 575, Check 51441370961 failed three browser entry scenarios. No production publication.

## Reproduced defects

- Raw master/guest HTTP preview returned 404 for the transitive `crow-test-modifiers.mjs` import and two stylesheet imports. Chromium consequently could not initialize `hero-player-ui.mjs` and the raw master join link remained hidden; the separate HTTPS production player waited for its initial party position. The raw asset server now exposes the missing allowlisted files and the test checks the entire served static dependency graph on both origins, not only direct entry scripts.
- A remote player changing the room while the Add Pet form was open rebuilt its DOM, resetting the chosen species and name. The pet sheet test previously occasionally matched the owner name in a select option, hiding the real problem. Deterministic two-player regression demonstrated elephant changing to donkey on the original code. Preserve the form and focus across remote revisions, save with the current owner/revision, and identify the pet by its actual name.
- Different room keys already have separate editing locks. A second master tab can open the same room and a different room can open while the first room's edit lock is held. A legacy connection that holds the v1 room IndexedDB schema open prevents migration to v2. A user confirmed closing another open game tab resolves their launch symptom; the precise cause on their device wasn't instrumented. The test deliberately holds the old schema open. Distinguish storage-busy from edit-lock-busy; release timed-out waits, close late open handles, bound local request waits, abort stalled storage transactions instead of allowing an unseen late write. No automatic stealing, deleting games or replacing a room key; explicit retry after release. Normal v2 migration/asset persistence is preserved.

## Focused acceptance

- Baseline CI raw room and HTTPS startup failure reproduced locally; after raw module exposure, full `vtt-room-preview.mjs` and `vtt-production-preview.mjs` passed (before the pet-form and root storage changes were integrated).
- Pet test deterministic baseline failure and fixed browser pass (before root storage integration).
- Multi-tab browser: fresh launch, same-room resume, busy edit lock timeout, retry with original room/party, same-room second master, independent new room with first room locked, legacy v1 holder conflict and retry, later upgrade confirms abandoned open did not leak a connection. Pass.
- Binary asset-store browser regression passed (v1→v2 migration with exact bytes, token-only update no rewrite, stale write rejected, image replacement/deletion).
- Full integrated CI required; local scoped passes are not a full release gate.
