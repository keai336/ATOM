# Plugin Performance Budget Report

- Generated: 2026-05-29T00:36:45.163Z
- Plugin version: 1.3.0-rc.17
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 251.1ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 148.2ms | 1800ms | 8% |
| pass | Projection rebuild | 11.3ms | 1200ms | 1% |
| pass | Common consumer queries | 10.2ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 70.2ms | 900ms | 8% |
| pass | UICore large list and rank render smoke | 11.2ms | 700ms | 2% |
