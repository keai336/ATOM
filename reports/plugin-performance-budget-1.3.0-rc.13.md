# Plugin Performance Budget Report

- Generated: 2026-05-27T16:59:56.985Z
- Plugin version: 1.3.0-rc.13
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 146.6ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 85.6ms | 1800ms | 5% |
| pass | Projection rebuild | 9.5ms | 1200ms | 1% |
| pass | Common consumer queries | 4.8ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 40.4ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 6.3ms | 700ms | 1% |
