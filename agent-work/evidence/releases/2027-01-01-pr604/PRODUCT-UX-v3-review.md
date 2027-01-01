# v3 product review (owner asked what else can be improved)
2027-01-01. Exact PR #604 ec105f3d84a5fdb8e500527c8fcdb7d32dd4e068 tree 7cdafc6b7dc593540cc1234b107476d76bb35042, immutable stand v3 runtime index d5611fd343d64816adae2433a0b5f3be229685ec988dd8e73aec47b49e44c727.

Replayed exact crows-rations browser scenario with observation-only instrumentation on 390×844 mobile guests + GM, mixed foods, interruption, reload, standard and Half Portions control. PASS, no page errors, no changes to source/candidate or stand. Both guests stayed on Hexcrawl and receipts visible in this run; prior strict test documents intermittent village refresh changing active tab, and room-view.mjs:898 automatically opens the point when villageVisitBasis changes while active tab is hexcrawl/world. Treat as potential focus race with guard, not new confirmed regression in this run.

Observed:
- Ada preparation text: “Ada · 4 ч сна · 1 из запасов”; separate ration selector and extra wound selector; no concise expected two-wound effect in top row. Guest B: “Cleo · 4 ч сна · 0.5 из запасов” followed by “Полпорции: ½ рациона”. Preparation panel 497px (Ada), 554px (B); extra nested text on mobile.
- Final receipts below new-day status, “Разбить лагерь” and generic GM explanation: “Итог вашего отдыха · 360 мин / Ada · восстановился · Рационы 1 · Сытный рацион: снято дополнительно 1”; Bram 1 and Cleo 0.5. Both verified visible privately.
- CrowsReturnXp.tsx collapsed header gives total and XP each, but player denominator only in disclosure; calculation is floor(total/100/playerCount).

Three UI proposals sent to owner, not authorized for implementation: per-hero planned consumption/effect in one concise summary (½ consistently; explicit standard vs hearty, no duplicate labels); move own/GM completed rest receipt above next-day prompt, preserve user-selected workspace during village synchronization, explicitly describe already-paid food and no recovery during interruption; show XP division in collapsed award header and resulting receipt, keeping item details optional. No mechanics changes or new features recommended; no production authorization. 
