# Crows: combined private candidate, 2027-01-01

Owner authorization: Jan 1 at 17:45 Tyumen, «Объединяй». Only the joint private acceptance candidate is authorized; the original draft PRs and their private stands remain unchanged. Production stays at `c3782d4126631581f5bcf5531cd5c09bcbb1f049`.

Exact independent sources:
- #599 return treasure XP: `5e71822eb82ed370ef2c6237f3974bede2733805` (all 11 changed blobs compared to GitHub by SHA).
- #600 loose gold: `91518c64edc15facf413cb5dc4089bdf41ce24b6`, tree `3843935765e6f744b56dccdd0f0d89561ca39d48`.
- #601 crafting: `2e9b84f05aeb4cbe2326c49e2eb1fd482f3029a7`, tree `56d65871beb18d86a3ec6abd745bd1fa72921de8`.
- #602 persistent private Lost: `ec3257ffafd480e38e8533626497ad009047df15`, tree `ed7da4aaab9ce546d9fedca7ac49f78345aaf668`.
- #603 harvesting, **revised human NPC exclusion**: `fe4236efbaaef565c86978e0482572419d2981f7`, tree `b527657217b1facd04647b3c05ac0a2c0d702952`.

## Semantic overlap repairs
- XP belongs to the individual loose-coin lots, not the physical stack. The private XP ID survives splitting, custody, cargo partition, purchase/wage/hire payment and master restore. Paid proceeds are separate plain lots even when sharing the same 250-coin slot. The purse still caps at 500. Settlement clears the XP tag on the actual local prefix, not any remote reserved suffix. Foreign purchase spending counts the recovered original amount; purchase and sale proceeds do not become fresh finds. No XP IDs are transferred in a portable personal export or guest projection.
- Crafted, purchased and harvested output cannot merge into a pending XP-marked stock row. The manual road oil flask stays separate from four crafted flasks. Leaving the original in a remote stash and returning with crafted items shows no XP; bringing it home later shows one original at 5 gc once. Excluding a pending source from an ordinary replenishment prevents falsely crediting newly added stock.
- Integrated camp completion processes pending Miasma and crafting first, then completed harvest and private Lost end-of-day recovery. An interruption leaves the body, craft material and Lost untouched. A craft skip is a valid explicit completion, with no premature harvest or second roll. Guest views retain the Lost privacy contract, harvest body disclosure and own crafting/receipt boundaries. Revised Harvest refuses human category, profile or template (including renamed commoner) while unknown genuine monsters remain adjudicable.
- Public static recipe data stays accessible to raw clients; server mechanics remain private. All five browser scripts and the new integrated harvest/craft script remain registered.

## Evidence at the source merge
- 121/121 focused authority regressions passed on the revised five-way source: XP, commerce/currency, craft, harvest, Lost, rest/day, portable, stash and village NPCs. Includes real authority commands for the human NPC exclusion, same-rest craft skip / delayed Lost and harvest, actual foreign purchase and sale, and actual four-flask rest then remote original retrieval.
- TypeScript check and Vite production-layout build passed on the revised combined source.
- Real local GM + two browser guests on the immediately preceding merged runtime: interrupted harvest produces nothing; 4+3=7 demon parts after completion; reload; alchemy spends exactly 1 and produces four oil flasks, six parts remain; both heroes' XP unchanged, body absent. Final revised-build browser batch is separately logged in PR acceptance; independent combined review and full CI are required before any private stand deployment.
- No production changes, no stand replacement, and no new publication authorization. This candidate still requires independent combined acceptance, full CI, and owner's review on one isolated private stand.
