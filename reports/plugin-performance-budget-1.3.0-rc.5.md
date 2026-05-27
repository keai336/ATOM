# Plugin Performance Budget Report

- Generated: 2026-05-27T03:10:44.401Z
- Plugin version: 1.3.0-rc.5
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 181.4ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 104.7ms | 1800ms | 6% |
| pass | Projection rebuild | 10.3ms | 1200ms | 1% |
| pass | Common consumer queries | 7.7ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 50.8ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 7.9ms | 700ms | 1% |
