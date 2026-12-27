# PR #553 exact-build review · changes required

- Head: `6ca5f08f61ccfb7519a405d4479af1d646a0b46a`
- Base: `c5c1bdb8fb677c11d312fe6690c7cef8a25e8c14`
- Merge: `7913debfe994ddf2d69e105fb196663d67825672`
- Merge tree: `615d87b0836765a648e556c204809f6c4183ed04`
- Verified via remote refs and detached worktree. GitHub API attempt 2 reports successful static VTT (two players), full browser, production HTTPS, room recovery, check and world random. See ci-attempt-2.json and ci-attempt-2-jobs.json.
- Normative F1.0, acceptance JSON and owner inclusion decision content checked against agent-operations. HX-BL-086 F1.0 and disclosure UI establish chat-label access and guest filtering. The baseline reproductions compare the base of this exact PR.

| Criterion | Independent evidence | Outcome |
| --- | --- | --- |
| AC01 | place-browser.log, discovery.log, supplement.log | Classic and Crows: separated marker and field disclosure, two guest profiles, private linked card title/text absent in fresh export; reveal from GM required. |
| AC02 | place-browser.log, legacy.log, supplement.log | Classic and Crows: edits reach same recipient, second player never sees text, revoke survives both reconnects, original archive and note preserved. |
| AC07 | recovery-places-classic.log, recovery-places-crows.log, unit.log | Both profiles: live import retains current grants, cold-profile recovery creates a new invite, no personal record via old token, general link or a separate player with identical name. Reissued link on same stable ID restores the allowed record. An earlier file lacking that grant still denies it. Room-service test verifies old invite 404 on recovered authority. |
| AC13 | base-move.log, place-browser.log, legacy.log, detached-place.log | Both profiles: baseline leaks destination hex note when marker is shown after move. Exact merge keeps original place ID/text/guest note and omits the private target note even on reload/export. Same-name/type replacement gets a new ID and starts without inherited permissions or note binding. |
| AC15 | supplement.log, detached-place.log, unit.log | Genuine saved file and both in-game restore choices, both profiles. Keep-newer preserves closed new text. Replace-all restores old text and recipient rights. New record on a replacement remains detached and master-only on keep-newer. |
| AC16 | discovery.log, identity.log, crows-rename.log; movement and restore logs above | Passage opens marker only in both profiles; master explicitly opens text. Classic normal rename preserves the disclosed Name permission and identity. Crows village rename cannot be disclosed through the card (blocker). |
| AC17 | supplement.log and review-classic/review-crows screenshots | Positive authorized guest transition has no implemented authorization or UI. Master opens linked reference; guest does not see a private title or link. Master layouts 980 EN and 390 RU, public guest layout 390 RU. |

## Blockers

1. **AC16, authored settlement name omitted.** In Crows select the settlement at 2,0, enter Map tools, edit its name to Wheelhouse, save and return to the same VTT room. The map editor and master JSON store Wheelhouse at `map.toponyms.names['settlement:1:2,0'].en`. The point identity, private local note and revealed description survive. Master Place Card still shows Tiny village and exposes only Description; authored name is missing from private VTT artwork. The standard name should be usable as the separately permissioned Name field, and a rename should update that field for its existing recipients while retaining identity. App.tsx:14452-14466 writes settlement names to toponyms, while App.tsx:13082-13092 reads only editorNames for VTT author fields. Evidence crows-rename.log, crows-rename-01-editor-confirmed.png and crows-rename-02-master-place-no-name.png.
2. **AC17, authorized guest reference transition missing.** Link a reference card to a revealed point. GM opens the linked card from the point. In 390 guest card the only action is Delete note, before and after toggling the reference setting. The checkbox explicitly allows the card name in chat. HX-BL-086 does not supply a guest right to read the full card through this control. The location feature projects referenceCard only to the master, and the guest point card has no reference navigation. This conserves privacy, but cannot demonstrate AC17's positive guest transition followed by revocation. Analyst/owner should confirm which previously granted guest permission controls the allowed transition, or explicitly amend AC17. The programmer can then wire a permission-scoped guest path and verify revocation in both guest UI and fresh projection. Evidence review-{classic,crows}-guest-390-reference-chat-label-{enabled,disabled}.png, supplement.log, room-model.mjs:279-284, room-view.mjs:234-247.

## Verification notes

- Local independent build, room-preview, production HTTPS, place-browser plus supplemental browser flows, and focused unit tests 27/27. Focused place/recovery browser used the repository's loopback transport with isolated Chromium contexts. The attempt-2 native CI confirmed static VTT. A separate local native WebRTC run could not connect its first guest, so independent local WebRTC is unverified.
- Actual guest UI in static entry was RU. Master scenarios used RU and EN. No evidence that English guest layout is available in this entry.
- No positive score delta. Published model 1.3-rc8 baseline L1 236.8245900781324. Findings concern S04-C03/S04-C04. No new L2 or score assessment before blocked acceptance is resolved.
- No source edits, stand actions or GitHub mutations.
