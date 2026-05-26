# Plugin Performance Budget Report

- Generated: 2026-05-26T12:06:44.039Z
- Plugin version: 1.3.0-beta.8
- Strict: yes
- Sample files: 240
- Summary: 5/5 pass, 0 fail, 167.1ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 76.7ms | 1800ms | 4% |
| pass | Projection rebuild | 20.5ms | 1200ms | 2% |
| pass | Common consumer queries | 11.4ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 53.6ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 4.9ms | 700ms | 1% |

