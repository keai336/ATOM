# Plugin Performance Budget Report

- Generated: 2026-05-26T13:31:08.881Z
- Plugin version: 1.3.0-beta.10
- Strict: yes
- Sample files: 240
- Summary: 5/5 pass, 0 fail, 161.8ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 73.1ms | 1800ms | 4% |
| pass | Projection rebuild | 18.5ms | 1200ms | 2% |
| pass | Common consumer queries | 12.2ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 53.5ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 4.5ms | 700ms | 1% |

