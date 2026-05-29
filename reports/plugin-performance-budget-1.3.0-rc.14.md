# Plugin Performance Budget Report

- Generated: 2026-05-28T14:36:42.846Z
- Plugin version: 1.3.0-rc.14
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 201.4ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 117.5ms | 1800ms | 7% |
| pass | Projection rebuild | 11.5ms | 1200ms | 1% |
| pass | Common consumer queries | 7.9ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 58.2ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 6.3ms | 700ms | 1% |
