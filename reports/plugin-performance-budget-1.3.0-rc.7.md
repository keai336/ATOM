# Plugin Performance Budget Report

- Generated: 2026-05-27T03:41:35.891Z
- Plugin version: 1.3.0-rc.7
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 183.2ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 111.2ms | 1800ms | 6% |
| pass | Projection rebuild | 10.1ms | 1200ms | 1% |
| pass | Common consumer queries | 6.2ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 49.7ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 6ms | 700ms | 1% |
