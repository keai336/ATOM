# Plugin Performance Budget Report

- Generated: 2026-05-28T16:14:34.195Z
- Plugin version: 1.3.0-rc.15
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 203.2ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 123.3ms | 1800ms | 7% |
| pass | Projection rebuild | 7.6ms | 1200ms | 1% |
| pass | Common consumer queries | 8.6ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 57.3ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 6.4ms | 700ms | 1% |
