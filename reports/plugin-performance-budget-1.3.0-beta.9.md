# Plugin Performance Budget Report

- Generated: 2026-05-26T12:54:24.446Z
- Plugin version: 1.3.0-beta.9
- Strict: yes
- Sample files: 240
- Summary: 5/5 pass, 0 fail, 162.6ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 70.8ms | 1800ms | 4% |
| pass | Projection rebuild | 20.5ms | 1200ms | 2% |
| pass | Common consumer queries | 12.4ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 53.8ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 5.1ms | 700ms | 1% |

