# Known Issues & Notes

1. **Missing external plan file:** `/mnt/user-data/uploads/playtest_fix_plan.md` was not present on this Windows environment; implementation followed the phase specifications and verified directly against the `main2` codebase.
2. **Playwright E2E tests:** Only Vitest unit/simulation tests (`12` suites, `92` tests) were run in this pass; Playwright browser E2E (`npm run test:e2e`) was not executed.
3. **Workshop `runBuildingCode` compatibility:** In Chapter 6, `runBuildingCode` (`craft repair kit`) still falls back to `withdraw('materials', 2)` when `workshop.stock.materials < 2` so existing Chapter 6 scripts/tests continue to pass without requiring pre-hauling before the lesson starts, while passive `tickEconomy` production uses the Workshop's input/output buffers from Chapter 5+.
4. **No new dependencies or accounts:** Zero npm packages or external accounts were added.
