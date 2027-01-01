# Regression inventory from 2ad23ad

A1–C3 received implementation and local evidence through public 1242d24. Retain these as regressions. See [the hosted test record](HOSTED_TEST.md) for subsequent engineering and the deployment boundary. The following gap descriptions are historical.

These are testable slices. All milestone and register gates still apply.

| Requirement | Gap and expected behavior | Completion check |
|---|---|---|
| A1 UX-006, ARCH-010, LOC-006 | Trailing locale detection and coarse fallback lose nested action and rich text positions. Focus the failing input without changing edits. | Actual 422, navigate away, return to exact item and language, correct and save. |
| A2 UX-004/005/012, SEC-001 | Stale tab data and pending timers after authority changes. Keep copies opt-in, scoped and inert. | Disconnect during editing, change server revision and role, verify no stale write, explicit comparison and persistent winner. |
| A3 UX-010, PROD-009 | Full dependency, invitation and revision arrays. Bound reads without changing references. | Validated windows, scoped UUID hydration, search and paging including off-window footer and pin through bilingual reload. |
| B1 PUB-002/005/006, ARCH-013/015 | Restoration and rejoin race coverage missing. Preserve frozen inputs and private changes. | Pause actual activation, race draft edits, compare receipts, pointer, versions, identities, hashes and scoped transaction waits. |
| B2 ARCH-017, MED-002, OPS-003 | Converter failures leave PHP alive. Recover actual worker death without duplicate effects. | Kill owned worker during conversion, verify original and retry, cleanup and reader compatibility on disposable services. |
| C1 MOD-026, SEC-014 | Check concurrent receipts against withdrawal, policy and visibility at acceptance. | Overlap requests on a synthetic retained binding, verify one durable receipt or rejection and no disclosure. |
| C2 API-002, ARCH-009 | Verify wire errors as well as successful operations. | Compare schema, content type, request ID and status for stale, conflict, retry and authorization. |
| C3 PUB-007, OPS-006 | Slow reads and overlapping propagation backlog. | Measure queued progress, delay, last good public output and independent exact acknowledgements to recovery. |
| Cross-cutting T-A11Y-03 | Image overlay sample has limited states. | Extend measured state/width coverage and record any exception and retest. |
