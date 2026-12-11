# Recorded-price budget allocation performance

Measured 2026-12-11T16:15:44.258Z. Same default budget $1000, organization fraction 0.25 and 500 candidate jobs.

- Original recorded500: HTTP 504 at the 30,000 ms SQL timeout; no completed median.
- Explicitly materialized shortlist: **943.324 ms median**, seven runs after one warmup, 500 returned decisions (63 selected).
- Speedup lower bound: greater than 31.802× against the timeout threshold.
- Original/optimized three-candidate results match; all 500 optimized decisions match an independent exact-decimal BigInt simulation.

- Original500-candidate available-scope timing is not comparable: it returned zero rows.
- The original recorded500 query hit the existing 30000ms application SQL timeout. No completed original500 median is claimed.
- These timings cover a cost-only recorded-price scenario, not available GPU capacity or an optimal scheduler.

Plans, per-run timings and hashes are retained in the JSON companion; the original HTTP error is retained separately.
