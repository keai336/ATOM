# Plugin Performance Budget Report

- Generated: 2026-05-26T15:39:17.978Z
- Plugin version: 1.3.0-rc.1
- Strict: yes
- Sample files: 1000
- Budget profile: scaled
- Summary: 5/5 pass, 0 fail, 618.6ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 455ms | 2500ms | 18% |
| pass | Projection rebuild | 51.4ms | 1200ms | 4% |
| pass | Common consumer queries | 13.9ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 92ms | 900ms | 10% |
| pass | UICore large list and rank render smoke | 6.3ms | 700ms | 1% |
