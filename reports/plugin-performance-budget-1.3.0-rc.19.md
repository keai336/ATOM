# Plugin Performance Budget Report

- Generated: 2026-05-29T00:52:18.139Z
- Plugin version: 1.3.0-rc.19
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 278ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 163.3ms | 1800ms | 9% |
| pass | Projection rebuild | 20.7ms | 1200ms | 2% |
| pass | Common consumer queries | 10.5ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 73.3ms | 900ms | 8% |
| pass | UICore large list and rank render smoke | 10.2ms | 700ms | 1% |
