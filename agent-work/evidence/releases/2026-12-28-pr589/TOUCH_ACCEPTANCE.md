# v45 delivery gates: mobile touch synchronization (2026-12-28 UTC)

The second attempt of [production run 52389444486](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52389444486) built successfully, passed the earlier battle pinch test, then failed at 22:55:17 UTC while reading the newly redrawn ordinary-pet token geometry (`crows-ordinary-pets.mjs:101`, touchDrag line 30, job 162076034121). No deploy took place.

[PR #590](https://github.com/YuriyEmelyanov/Hexcrawl/pull/590) head 02480a5eef9f5329c8b63e153c604cfc6ae5b468, tree 3fb87b17db7da7c5609be3021d2c01750e88779a, parent cc2d4dd73c75aa8a267f4e9608ee4197b85284c1, changes only two test files. Real touch geometry is sampled until the connected source and board both have positive bounds, with the original 15s time bound. Touch pinch moves are separated by a paint frame, and the same numerical >1.25× / reverse <.1 contract must be satisfied within a bounded wait. No pass criteria removed and no change to product, CI gates, or shipped build. Both user-visible scenarios still exercise real browser events, authorization, remote guest state and F5 where applicable.

Exact accepted v45 build verified before/after: editor SHA256 6d4f16ac09db2e6472294c9c92fcbab98705e5f5a992019bb37bf2ec09b4070b, index SHA256 844d92edbd81e54063ffe414342e1d6217a93bdeb71e32d8f8d7a769b181b634. Repeated case executions on this build: ordinary pets 3/3, battle scene 3/3, all six exit code 0. No claim that these local runs alone establish the actual hosted production result.

[Full CI](https://github.com/YuriyEmelyanov/Hexcrawl/actions/runs/52404348756) in progress as of 23:05 UTC; publication still pending.
