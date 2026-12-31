# PR #598 v4 — CI fixture synchronization follow-up

2026-12-31 04:32 UTC. Existing owner-private stand v4 is unchanged.

Run [52898468827](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52898468827) on `ebbbfadd7cc910405115e30cc2a5806062abfe33`: six of seven mandatory jobs passed; browser shard 2 passed 35/36, failed before the role-widget test proper, while adding first hero to party. Log: both heroes remained at base, “Изменение не сохранено” and generic room refusal. The newly added deterministic pet fixture waited for the guest receipt but not the GM polling projection.

Controlled browser diagnostic on exact v4 build: held GM GET projection after both heroes were visible, guest added cat, then GM attempted attendance. Local authority returned HTTP 409 {"error":"Action not applied"}, matching the CI visible refusal, no attendance change. Released held projection, explicitly observed newly created pet in GM sheet and both attendance commands succeeded. This establishes a reproducible stale-view failure path, not proof of the original CI's exact response code. The safety rejection is intentional and prevents applying a stale attendance request.

Only test fixture changed: explicitly wait for the real pet to appear on the GM sheet before issuing attendance requests. No retries, sleeps, removed assertions, or runtime changes. Exact corrected test completed all four layout viewports, real independent roles, movement, private results, lost decision, and reload (exit 0). No Site redeployment needed because runtime is byte-identical.
- Test-only GitHub head `2bb230cce949c70bee8ecab4d152ccca7a2927e0`, tree `ef72804b2b8aea34e70089975307d77cc4fc8c85`.
- Fresh [Check 52902040218](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52902040218) and exact independent review requested.
- No production approval or publication.
