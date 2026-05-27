# Plugin Performance Budget Report

- Generated: 2026-05-26T15:39:17.974Z
- Plugin version: 1.3.0-rc.1
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 148.6ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 88.2ms | 1800ms | 5% |
| pass | Projection rebuild | 8.3ms | 1200ms | 1% |
| pass | Common consumer queries | 5.3ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 41.3ms | 900ms | 5% |
| pass | UICore large list and rank render smoke | 5.5ms | 700ms | 1% |
