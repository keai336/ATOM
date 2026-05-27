# Plugin Performance Budget Report

- Generated: 2026-05-27T03:24:21.522Z
- Plugin version: 1.3.0-rc.6
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 154.2ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 97.8ms | 1800ms | 5% |
| pass | Projection rebuild | 7.3ms | 1200ms | 1% |
| pass | Common consumer queries | 4.5ms | 1200ms | 0% |
| pass | Prism tag and day aggregation | 38.5ms | 900ms | 4% |
| pass | UICore large list and rank render smoke | 6.1ms | 700ms | 1% |
