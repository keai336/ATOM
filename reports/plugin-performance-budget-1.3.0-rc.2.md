# Plugin Performance Budget Report

- Generated: 2026-05-26T16:52:21.198Z
- Plugin version: 1.3.0-rc.2
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 119.7ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 70.2ms | 1800ms | 4% |
| pass | Projection rebuild | 6.9ms | 1200ms | 1% |
| pass | Common consumer queries | 4ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 33.6ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 5ms | 700ms | 1% |
