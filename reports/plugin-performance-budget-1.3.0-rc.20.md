# Plugin Performance Budget Report

- Generated: 2026-05-31T11:08:59.795Z
- Plugin version: 1.3.0-rc.20
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 163ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 103.3ms | 1800ms | 6% |
| pass | Projection rebuild | 8.8ms | 1200ms | 1% |
| pass | Common consumer queries | 5.2ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 39.6ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 6.1ms | 700ms | 1% |

