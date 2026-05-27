# Plugin Performance Budget Report

- Generated: 2026-05-26T15:27:43.806Z
- Plugin version: 1.3.0-rc.0
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 124.8ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 74.9ms | 1800ms | 4% |
| pass | Projection rebuild | 6.8ms | 1200ms | 1% |
| pass | Common consumer queries | 3.9ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 34.1ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 5.1ms | 700ms | 1% |
