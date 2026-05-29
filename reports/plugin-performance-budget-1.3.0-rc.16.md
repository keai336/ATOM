# Plugin Performance Budget Report

- Generated: 2026-05-28T16:20:48.151Z
- Plugin version: 1.3.0-rc.16
- Strict: yes
- Sample files: 240
- Budget profile: default
- Summary: 5/5 pass, 0 fail, 203.1ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 123.2ms | 1800ms | 7% |
| pass | Projection rebuild | 12.2ms | 1200ms | 1% |
| pass | Common consumer queries | 8ms | 1200ms | 1% |
| pass | Prism tag and day aggregation | 51.9ms | 900ms | 6% |
| pass | UICore large list and rank render smoke | 7.8ms | 700ms | 1% |
