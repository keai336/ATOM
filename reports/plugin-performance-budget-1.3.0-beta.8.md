# Plugin Performance Budget Report

- Generated: 2026-05-26T12:23:09.409Z
- Plugin version: 1.3.0-beta.8
- Strict: yes
- Sample files: 240
- Summary: 5/5 pass, 0 fail, 177ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 83.5ms | 1800ms | 5% |
| pass | Projection rebuild | 19.3ms | 1200ms | 2% |
| pass | Common consumer queries | 12.3ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 56.4ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 5.5ms | 700ms | 1% |

