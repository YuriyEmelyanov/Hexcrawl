# Crows: standard crafting on completed rest

Owner accepted the rest-crafting proposal on 2027-01-01 (12:45 Tyumen).
Source: supplied October PT3 Rules booklet pp. 15, 36 and Character booklet
gear, alchemy, armor and standard weapons tables pp. 32–34, 36, 41;
inventory cards p. 6 (unfinished item footprint and stack).

- 57 ordinary recipes use canonical inventory cards; the three typed
  ordinary raw material variants use existing generic artwork. Older
  canonical generic material finds only match an exact known material label.
- A player chooses an eligible recipe (or their carried unfinished project,
  or assists a qualified resting teammate). Explicitly choose whether
  surplus points make additional copies. A helper contributes points to
  the owner, not to their own inventory. Materials, tool/expertise, stat
  requirement and physical destination capacity are checked by authority,
  not inferred from arbitrary custom item names, and never pulled from
  remote stash or carrier custody.
- At completed rest, after encounters and existing Miasma decisions,
  the actor or GM may roll; the actor confirms the numeric outcome or
  optionally spends one Effort for +4. Crits allow another roll, doom
  adds no points. Single edge/bane ±2, double ±4. Each resolved roll is
  recorded in the existing GM event history; the owner's own outcome is
  present on their rest receipt. The room remains in its completion phase
  until all chosen crafters resolve. An actor or GM may skip a craft without spending materials or Effort (including when required gear is lost, or GM skips an archived/transferred actor). Skipping the owner cancels the group; skipping only a helper preserves the owner's points. The already elapsed rest is completed once, never rolled back. All rest/crafting commands use the
  current room revision, actor permission, day serial and roll index.
- First positive progress consumes materials atomically. Partial progress
  is physically carried as unfinished equipment with the source item's
  slot/stack size; completed outputs are canonical typed items. Further
  points on a carried project do not charge its material a second time.
  If conditions change while resolving or no room is available, no
  partial debit/output transaction commits. Optional surplus stops when
  materials/space run out.
- Standard material and output-count traits, alternative craft stat and
  crit threshold, ordinary smithing double points, same-project second
  roll and known fine/masterwork tool bonus are supported. Advanced
  gear upgrades, enchantments, effects modifying finished items, choice
  of two *different* recipes with double-work traits, and separate
  two-hour activity without a rest remain GM-adjudicated. No claim of
  total trait or town downtime implementation. Material use for "any"
  recipes excludes the exceptional elemental part by default; its
  adjudication remains manual rather than automatically consuming it.
- Crafting does not create treasure or dungeon-find provenance. No
  publication or merge into the XP return candidate.

Tests: `test/crowsCrafting.test.mjs`, `test/browser/crows-crafting.mjs`.
