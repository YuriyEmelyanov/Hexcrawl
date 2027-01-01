# Crows: Harvest rest activity
Owner approved implementation 2027-01-01 17:43 Tyumen. Base c3782d4 only;
not merged with #599, #600, #601 or #602. No production authorization.
Source: supplied October PT3 Rules pp15,36, Characters p22, Reference p55.
- Ref explicitly discloses a placed opponent with 0 Stamina on the actual local
  scene (including a paused/archive scene). Dungeon scenes must also match
  the current dungeon POI. The Ref adjudicates corpse eligibility and
  confirms known creature family or selects family for custom NPCs; living,
  unplaced, hero, owned-pet, world-NPC and known human entries are ineligible (including the standard human templates used by custom NPCs, even if renamed). Custom family selection is for genuinely unknown creature entries, not a way to turn an NPC into a demon.
  Guests see only the explicitly disclosed body's ID, name, family and dice;
  not other scenes, hidden reserves, private statistics or scene identity.
- One active resting character reserves a body. Rest completion rolls 1–4d6
  by size; Organ Harvester adds Mind. Interrupted or ineligible rest yields
  nothing; the corpse remains. Actual rest completion atomically removes
  the corpse and deposits typed parts. No extra roll or second confirmation.
- Typed canonical inventory cards stack five. Existing carried ordinary
  matching stacks may be topped off, unused physical cells filled, and
  overflow goes to shared local storage named for that body. No remote
  stash, cargo or fake capacity. If all local/shared stores and inventory
  are exhausted, the rest finishes without harvest, preserving the corpse
  and avoiding an unrecorded/random reroll. Owner receipt reports dice,
  typed family and carried/overflow quantities. No invented price, no
  treasure-table/XP/dungeon-greed award. Ordinary crafting PR #601 accepts
  the same canonical Demon Part item ID; full cross-PR test remains separate.
- Material award occurs only through normal completed rest; no stand or
  campaign changes and no non-rest activity automation.
Tests: test/crowsHarvest.test.mjs and test/browser/crows-harvest.mjs.
