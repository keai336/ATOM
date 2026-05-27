# Plugin Performance Budget Report

- Generated: 2026-05-27T14:27:56.954Z
- Plugin version: 1.3.0-rc.11
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 132.2ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 77ms | 1800ms | 4% |
| pass | Projection rebuild | 7.4ms | 1200ms | 1% |
| pass | Common consumer queries | 4.2ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 37.7ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 5.9ms | 700ms | 1% |
