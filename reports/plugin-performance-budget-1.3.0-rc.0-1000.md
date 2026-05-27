# Plugin Performance Budget Report

- Generated: 2026-05-26T15:27:59.331Z
- Plugin version: 1.3.0-rc.0
- Strict: yes
- Sample files: 1000
- Budget profile: scaled
- Summary: 5/5 pass, 0 fail, 454.9ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 323.6ms | 2500ms | 13% |
| pass | Projection rebuild | 44ms | 1200ms | 4% |
| pass | Common consumer queries | 9ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 74ms | 900ms | 8% |
| pass | UICore large list and rank render smoke | 4.3ms | 700ms | 1% |
