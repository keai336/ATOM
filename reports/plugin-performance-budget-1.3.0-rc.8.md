# Plugin Performance Budget Report

- Generated: 2026-05-27T04:03:16.621Z
- Plugin version: 1.3.0-rc.8
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 119.4ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 67.5ms | 1800ms | 4% |
| pass | Projection rebuild | 6.6ms | 1200ms | 1% |
| pass | Common consumer queries | 3.9ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 36.3ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 5.1ms | 700ms | 1% |
