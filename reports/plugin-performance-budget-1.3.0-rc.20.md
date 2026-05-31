# Plugin Performance Budget Report

- Generated: 2026-05-31T10:00:01.522Z
- Plugin version: 1.3.0-rc.20
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 184.6ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 115.1ms | 1800ms | 6% |
| pass | Projection rebuild | 8.9ms | 1200ms | 1% |
| pass | Common consumer queries | 5.5ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 48.4ms | 900ms | 5% |
| pass | UICore large list and rank render smoke | 6.7ms | 700ms | 1% |

