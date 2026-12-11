# ComputeScope live presentation

The supplied guidelines require slides for the final Zoom meeting. Plan **about 12 minutes** for the overview and working application, then **2–5 minutes** for questions. The meeting is already scheduled for **5:30 PM today**. Keep the actual application open alongside the slides.

| Slide | Time | What to explain |
|---|---:|---|
| 1. ComputeScope | 0:15 | One sentence on the problem: connect saved GPU quotes to workload demand. |
| 2. Coverage question | 0:30 | Why quote identity and workload identity need to match exactly. |
| 3. Two sources | 0:45 | 466,867 jobs, 1,335 observations, two real captures, narrow reviewed overlap. |
| 4. Cleaning | 0:45 | Price normalization, replay timestamps, unknown values, source checksums. |
| 5. ER diagram | 1:00 | Six relations, primary and alternate keys, foreign keys, stated normalization dependencies. |
| 6. Architecture | 0:30 | Browser, validated Node API, read-only PostgreSQL connection. |
| 7. Q1–Q6 | 0:30 | Connect each feature to its query. Save detailed clicks for the demo. |
| 8. Q7–Q8 | 1:00 | Aggregate before joining, retain unmatched demand, universal coverage, ranking. |
| 9. Q9–Q10 | 1:00 | Same-job mode comparison, round-robin recursive allocation, budget state. |
| 10. Performance | 1:00 | Measured medians, indexes, Q8 rewrite, exact scope, cache timing distinction. |
| 11. Materialization choices | 0:45 | Explain why Q8 uses NOT MATERIALIZED and Q10 uses MATERIALIZED. |
| 12. Live walkthrough | 3:30 | Switch to the app and follow the sequence below. |
| 13. Challenges | 0:30 | Explain conservative matching and remaining data/feasibility limits. |
| 14. Questions | 2–5:00 | Keep the app visible and answer design/input questions. |

## Live application route

1. **Overview**: point at saved capture dates and dataset context.
2. **Rental market**: Offers, GPU catalog, Providers, and Price history. Filter for a GPU and open an actual offer. Show one CSV export or query-details control briefly.
3. **Workload demand**: GPU summary and Organizations. Change a filter and explain GPU-hours.
4. **Market coverage**: first use available quotes. Then choose **Recorded prices** and apply the filter. Explain that this uses actual saved quotes regardless of stock and therefore represents a cost scenario.
5. **Cost analysis**: Price exposure and Spot comparison. Use Recorded prices deliberately and point at the scenario banner. Both-mode gaps can remain.
6. **Budget planner**: show why available-quote mode can be empty, then use **Explore recorded prices**. Run the scenario and show actual selected and skipped rows, cumulative cost, and remaining budget. Change the budget or organization cap.
7. Return to performance results. Q7–Q9 use available quotes. Recorded-price Q10 with 500 candidates timed out at 30 seconds before materialization and now completes in a 943.324 ms median. Its separate optimized HTTP request takes 944.180 ms uncached and 2.807 ms on a verified cache hit. Explain why the timeout is a lower bound, and distinguish SQL optimization from repeated-request caching.

## Answers to likely questions

**Why only one reviewed GPU model?**

The initial identity mapping is conservative. Only explicit A100 SXM4 80GB aliases have a reviewed shared identity. Other labels remain available for demand and coverage analysis. Similar names do not prove equivalent hardware.

**How do you avoid double counting?**

Aggregate demand to organization and native GPU type first, then join the reduced quote relation. A raw job-to-many-offers join would multiply demand. The cost query chooses rates at the GPU level before multiplying each job's GPU-hours.

**What does “unpriced” mean?**

There is no eligible quote under the selected scope. NULL is not a zero-dollar cost. The UI shows the job denominator and matching coverage beside scenario amounts.

**Why is available mode empty while recorded-price mode has costs?**

Availability is an explicit eligibility condition. Recorded-price mode intentionally removes that condition but keeps real latest captured quotes, exact hardware and USD prices. It evaluates a price scenario and does not claim rentable capacity.

**Is this historical spending?**

No. The trace has relative times and no verified alignment to current rental quotes. The formula is a saved-price scenario. It assumes the requested GPU amount applies to the whole job and keeps workers separate.

**How does the budget allocation work?**

Rank each organization's jobs by HP priority, submission time and job ID, then interleave organizations by queue position. A recursive CTE carries total spending and a per-organization JSONB balance. A skip consumes no budget. The algorithm is deterministic and greedy, and it does not reserve physical GPUs.

**Why did Q8 improve?**

Its intermediate job_scenarios CTE is referenced twice. NOT MATERIALIZED lets PostgreSQL plan the totals and priced branches independently. This avoids constructing and scanning the entire shared intermediate when the available-price branch is empty. The result depends on data and filters. Both versions produce identical ordered output hashes in the recorded benchmark.

**Why does Q10 use MATERIALIZED while Q8 uses NOT MATERIALIZED?**

Q10 repeatedly accesses the same sorted and bounded candidate shortlist during its recursion. Materializing it once avoids recalculating that shortlist for each candidate. The original 500-candidate recorded-price query timed out at 30 seconds; the optimized median is 943.324 ms after one warmup and seven measured runs. All 500 decisions match an independent exact-decimal reference. Q8 benefits from planning two uses independently because their filters differ. The appropriate choice depends on the query plan and measured input.

**Why did indexing not help Q5?**

Full aggregations still touch a large fraction of jobs. PostgreSQL can favor a sequential scan, and index work or ordinary run variation can outweigh the benefit. The measured table retains Q5's 2.8% slowdown.

**What does a cache hit measure?**

It measures a repeated HTTP request served from a bounded application cache without executing SQL. It must be separated from database query time and from the first uncached request. The default TTL is 30 seconds, bounded to 128 entries and 16 MiB. A changed input produces a different cache key, and the explicit uncached control bypasses the cache. The recorded benchmark checks both the HIT header and identical JSON payload hashes.

**Did you test Windows and macOS?**

Describe only completed evidence. The benchmark ran on Linux. The application uses portable Node scripts and documented Docker setup. Passing local Linux tests is not proof of execution on Windows or macOS; refer to the actual platform CI or local run status.

## Group participation

Each present group member should take a speaking section and keep their camera on, as specified in the rubric. Assign sections based on actual contributions and understanding. The report's final roster and contribution record need the group's confirmation.

Sources: supplied guidelines p. 12, rubric pp. 1–4, current `schema.sql`, query sources, `docs/data-contract.md`, and performance receipts.
