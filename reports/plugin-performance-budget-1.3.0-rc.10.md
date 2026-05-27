# Plugin Performance Budget Report

- Generated: 2026-05-27T12:08:23.103Z
- Plugin version: 1.3.0-rc.10
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 135ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 78.5ms | 1800ms | 4% |
| pass | Projection rebuild | 6.4ms | 1200ms | 1% |
| pass | Common consumer queries | 4.8ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 40.5ms | 900ms | 5% |
| pass | UICore large list and rank render smoke | 4.8ms | 700ms | 1% |
