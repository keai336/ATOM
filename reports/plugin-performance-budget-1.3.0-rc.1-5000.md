# Plugin Performance Budget Report

- Generated: 2026-05-26T15:39:17.961Z
- Plugin version: 1.3.0-rc.1
- Strict: yes
- Sample files: 5000
- Budget profile: scaled
- Summary: 5/5 pass, 0 fail, 10557ms total

| Status | Check | Elapsed | Max | Budget |
|---|---|---:|---:|---:|
| pass | Synthetic vault parse and index | 9261.9ms | 12500ms | 74% |
| pass | Projection rebuild | 894.5ms | 6000ms | 15% |
| pass | Common consumer queries | 52.7ms | 4000ms | 1% |
| pass | Prism tag and day aggregation | 343.1ms | 4000ms | 9% |
| pass | UICore large list and rank render smoke | 4.8ms | 700ms | 1% |
