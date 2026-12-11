# ComputeScope measured query performance

Measured 2026-12-11T16:04:31.484Z; 7 measured runs after one warmup. Node v24.24.0; PostgreSQL 17.6 on x86_64-pc-linux-gnu, compiled by gcc (Ubuntu 7.5.0-3ubuntu1~18.04) 7.5.0, 64-bit.

{"workload_jobs":466867,"organizations":84,"rental_offers":1026,"rental_observations":1335,"captures":2}

| Query | Rows | Before median ms | After median ms | Speedup | Latency reduction | Equal results |
|---|---:|---:|---:|---:|---:|:---:|
| Q05-all | 12 | 1116.877 | 1148.280 | 0.97× | -2.8% | yes |
| Q06-all | 84 | 619.332 | 534.735 | 1.16× | 13.7% | yes |
| Q07-all | 84 | 439.974 | 291.562 | 1.51× | 33.7% | yes |
| Q08-all | 84 | 935.202 | 70.210 | 13.32× | 92.5% | yes |
| Q09-all | 84 | 387.867 | 300.929 | 1.29× | 22.4% | yes |
| Q10-all | 0 | 3.733 | 3.044 | 1.23× | 18.5% | yes |
| Q06-organization | 1 | 31.670 | 0.455 | 69.60× | 98.6% | yes |
| Q07-organization | 1 | 33.910 | 2.732 | 12.41× | 91.9% | yes |
| Q08-organization | 1 | 886.140 | 3.123 | 283.75× | 99.6% | yes |
| Q09-organization | 1 | 40.600 | 2.481 | 16.36× | 93.9% | yes |

Organization filter: 14 (27 jobs), chosen as the median-size organization.

- Local PostgreSQL measurements, not hosted latency or guaranteed Windows/macOS performance.
- Warm-cache measurements; PostgreSQL and OS caches are not flushed.
- Scenario queries preserve missing quotes and may return null costs or no candidates.
- Rows are compared in the original deterministic query order. Result hashes must match.

Full execution plans, per-run measurements, hashes and index sizes are in the JSON companion. Negative reductions are regressions and are not hidden. Index changes from this benchmark are rolled back.
