# Crows rest UI: concrete recipe blockers and immediate harvest result

Owner approved 2027-01-01 19:24 Tyumen. Exact private combined PR604 tree
63169f444418c19c50d73be49b94cd6c5cf34447. No live/staging changes.

Crafting:
- The existing recipe select retains every eligible actionable choice. An
  unavailable recipe is shown in the same list, disabled, with its first
  specific authoritative blocker: the missing expertise or tool, exact
  required/current stat, exact own carried ingredient deficit (e.g. missing
  1 iron bar), or output space. The selected recipe shows its precise blocker
  immediately if a prerequisite changes before rest, including a removed carried unfinished item or a collaborator's abandoned project. A stale selection remains identifiable as disabled with the exact selected key, but contains no foreign item or character details. No generic checklist,
  hidden hero inventory, new workflow, or extra gameplay confirmation.
- The calculation uses the existing physically carried rows, canonical typed
  materials, traits and exact preflight. Existing project ingredients are
  not charged a second time. No unavailable option can be submitted by the
  editor or accepted by authority. Helpers' private ineligible projects are
  not exposed.
- Guest sees only the actor's options. Master may inspect dependent inputs.
  Presentation-only blocker metadata is excluded from GM rebase comparison;
  authoritative eligible-choice and existing debit checks are unchanged.

Harvest:
- Existing compact immediate completed-rest receipt shows the same typed
  body/roll/quantity/carried/local-stash text to GM as the guest's own result.
  Previous-day history no longer has to be opened for harvest. No new
  receipts, rolls, state mutation or guest access to anyone else's outcome.

Validation: added exact deficit and authority/privacy assertions in
test/crowsCrafting.test.mjs plus actual two-mobile-guest expectations in
test/browser/crows-crafting.mjs, test/browser/crows-crafting-unavailable.mjs and test/browser/crows-harvest.mjs.
