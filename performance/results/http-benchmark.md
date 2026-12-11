# ComputeScope HTTP response-cache benchmark

Measured 2026-12-11T16:18:03.969Z; 7 measured repetitions after one warmup for each configuration.

**Comparison: optimized-SQL uncached HTTP versus cached HTTP.** These are not pre-optimization SQL timings. Both servers query the same database. Every cached measured response was a verified HIT and matched the uncached JSON hash.

| Feature | Rows | Uncached median ms | Cached median ms | Speedup | Equal JSON |
|---|---:|---:|---:|---:|:---:|
| Q01 rental market | 100 | 13.231 | 3.857 | 3.43× | yes |
| Q02 exact GPU catalog | 1 | 8.172 | 2.527 | 3.23× | yes |
| Q03 provider summary | 1 | 8.363 | 2.907 | 2.88× | yes |
| Q04 observed offer history | 2 | 2.743 | 1.146 | 2.39× | yes |
| Q05 workload summary | 12 | 1437.441 | 2.119 | 678.36× | yes |
| Q06 organization demand | 84 | 451.744 | 2.442 | 184.99× | yes |
| Q07 available-quote coverage | 84 | 447.150 | 4.101 | 109.03× | yes |
| Q08 available-quote cost scenario | 84 | 82.231 | 0.907 | 90.66× | yes |
| Q09 available-quote mode comparison | 84 | 442.480 | 2.424 | 182.54× | yes |
| Q10 available-quote budget scenario | 0 | 5.350 | 1.593 | 3.36× | yes |
| Q07 recorded-price coverage | 84 | 364.881 | 1.554 | 234.80× | yes |
| Q08 recorded-price cost scenario | 84 | 1577.635 | 0.912 | 1729.86× | yes |
| Q09 recorded-price mode comparison | 84 | 501.185 | 1.240 | 404.18× | yes |
| Q10 recorded-price budget scenario (500 candidates) | 500 | 944.180 | 2.807 | 336.37× | yes |

- The before column already includes the applied SQL/index optimizations.
- Repeated identical requests measure a warmed response cache; changed filters, a restart or an expired TTL require SQL again.
- Available mode restricts quotes to listings explicitly available in the latest stored capture, which still is not live stock.
- Recorded mode uses the latest stored exact-hardware USD quote regardless of availability. It is a price scenario, not available capacity.
- Localhost measurements exclude remote-hosting network delay and browser rendering. Native Windows/macOS timings are not measured here.

The JSON companion includes full per-run timings, cache/server timing headers, counts, PostgreSQL version, index names and response hashes.
