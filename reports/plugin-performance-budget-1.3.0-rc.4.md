# Plugin Performance Budget Report

- Generated: 2026-05-27T02:54:11.408Z
- Plugin version: 1.3.0-rc.4
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 125.4ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 74.2ms | 1800ms | 4% |
| pass | Projection rebuild | 6.4ms | 1200ms | 1% |
| pass | Common consumer queries | 4.2ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 35.2ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 5.4ms | 700ms | 1% |
