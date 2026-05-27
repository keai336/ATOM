# Plugin Performance Budget Report

- Generated: 2026-05-27T02:16:28.603Z
- Plugin version: 1.3.0-rc.3
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 179ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 115ms | 1800ms | 6% |
| pass | Projection rebuild | 10ms | 1200ms | 1% |
| pass | Common consumer queries | 6.6ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 41.4ms | 900ms | 5% |
| pass | UICore large list and rank render smoke | 6ms | 700ms | 1% |
