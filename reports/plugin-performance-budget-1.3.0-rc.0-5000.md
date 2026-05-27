# Plugin Performance Budget Report

- Generated: 2026-05-26T15:27:43.898Z
- Plugin version: 1.3.0-rc.0
- Strict: yes
- Sample files: 5000
- Budget profile: scaled
- Summary: 5/5 pass, 0 fail, 9555.5ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 8168.4ms | 12500ms | 65% |
| pass | Projection rebuild | 937.2ms | 6000ms | 16% |
| pass | Common consumer queries | 46.7ms | 4000ms | 1% |
| pass | Prism tag and day aggregation | 397ms | 4000ms | 10% |
| pass | UICore large list and rank render smoke | 6.2ms | 700ms | 1% |
