# Plugin Performance Budget Report

- Generated: 2026-05-27T04:10:46.810Z
- Plugin version: 1.3.0-rc.9
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 140.7ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 80.8ms | 1800ms | 4% |
| pass | Projection rebuild | 8.2ms | 1200ms | 1% |
| pass | Common consumer queries | 6ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 41ms | 900ms | 5% |
| pass | UICore large list and rank render smoke | 4.7ms | 700ms | 1% |
