# Plugin Performance Budget Report

- Generated: 2026-05-29T00:41:45.693Z
- Plugin version: 1.3.0-rc.18
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 206.9ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 116.4ms | 1800ms | 6% |
| pass | Projection rebuild | 12.9ms | 1200ms | 1% |
| pass | Common consumer queries | 8.8ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 60.8ms | 900ms | 7% |
| pass | UICore large list and rank render smoke | 8ms | 700ms | 1% |
