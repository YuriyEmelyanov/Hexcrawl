# Classic: neutral inventory and physical stash feedback

Owner-approved 2027-01-01 common improvement scope; baseline published main
`1c95c3a2e27f819cf5a394ce7cc80f57785a7348`, tree
`1554b47b04fcd82e7c573092a81a6607aacc1419` (local exact tree `7c3b37a`).

## Reused, not copied

- Classic and Crows already share physical stash access policy: GM may manage
  located remote stashes; guests only access the actual party hex and appropriate
  ownership. Classic already has personal/shared stash creation, pack and pet
  slot controls, canonical and custom items, physical transfer and save/restore.
  The server rules and inventory schema are unchanged.
- Classic has no Crows camp/rest procedure: its expedition projection uses
  neutral travel speed/time and route history, not Crows day state, roles, rest
  authority, rations, wounds, Miasma, crafting or XP. No artificial camp receipt
  or ruleset-specific resource logic was introduced. The existing time and
  expedition entry points remain available; the actual Classic neutral route
  test also checks that Crows-only state is not rendered.

## Verified gap and correction

Prior recorded evidence: GitHub `b89a28f4e38137939bec23fca0475f90408521cd`
(Classic stash source selection after travel). Exact current baseline reproduced
with a real GM + two mobile guest contexts: an armed stash-to-pack move became
inaccessible at the actual next hex but remained armed; 2 destination buttons,
0 normal add buttons, 0 cancel buttons, failed movement, no stock loss. GM
remote stash and foreign denial were already correct. No runtime source was
changed prior to this reproduction.

- A selected item must still exist at the exact projected holder and slot. If
  that identity/access is lost, cancel only the local armed transfer and show
  why; preserve valid cross-tab selection. A visible one-click cancel remains
  available while the source is on another sheet tab. A stale empty-slot picker
  closes when its projected destination disappears or becomes occupied.
- Present occupied/free **physical slots** for each already authorized Classic
  holder, not quantity/weight or a Crows encumbrance rule. Keep the existing
  manual slot-resize mechanism; disable known full transfer destinations and
  retain existing exact-stack semantics for canonical items. A foreign recipient
  still uses their privacy-safe player alias and unknown capacity, never a new
  disclosure. The server remains the final authority for every operation.
- Explicit empty state when no stash is visible. No remote guest access was
  added. The GM's existing remote edit authority uses the same physical holder.

## Verification

Baseline reproduction `/tmp/hc-classic-parity-baseline.log`: exact failure as
above. 65 focused authority and presentation tests pass; TypeScript and Vite
build pass. Strict actual test registered in browser CI:
`test/browser/classic-stash-selection.mjs` (GM, two actual guest contexts RU/EN,
physical movement, cancellation, capacity/transfer, return/reload, privacy).
Strict actual candidate run `/tmp/hc-classic-parity-browser3.log` passed all
assertions (including the old armed source scenario, capacity, GM remote edit,
foreign alias privacy, stale destination picker, physical stash return). Existing
Classic/Crows browser regression outcomes are recorded before final draft.
No main, production or stand changes by developer; independent acceptance and
complete CI still required.
