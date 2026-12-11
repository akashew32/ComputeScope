# Query performance

## Historical one-capture measurements

The receipts on this page measured the earlier **593-observation, one-capture**
fixture. They are preserved with their original data and SQL hashes. The shared
Neon database now has **2,077 observations and three captures**: Q7 matches
169,020 jobs and Q10 selects 69 of 500 candidates at the default available-quote
settings. These historical timings do not measure that populated current market.
See [the hosted verification](../testing/neon-live-verification.json).

This summary-based benchmark reports server execution time. The separate
[two-capture demo measurements](../performance.md) report client-observed
database and HTTP time. The fixtures, SQL variants and timing methods differ.
The current root Q8/Q10 SQL also includes later fixes; reproductions must create
a **fresh baseline and optimized receipt pair**, rather than compare changed SQL
with these historical receipts.

Measured December 11, 2026 on an exact local copy of the six hosted tables.
These are local PostgreSQL results, not timings from the hosted Neon database.

| Query | Before (ms) | After (ms) | Speedup | Result rows |
| --- | ---: | ---: | ---: | ---: |
| 07: workload market coverage | 68.457 | 0.506 | 135.3x | 84 |
| 08: organization price exposure | 373.294 | 0.405 | 921.7x | 84 |
| 09: spot/on-demand comparison | 71.976 | 0.457 | 157.5x | 84 |
| 10: budget allocation | 336.647 | 0.361 | 932.5x | 0 |

Each number is the median database **execution** time from five
`EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` runs, following one EXPLAIN warm-up.
Both versions used warm-cache measurements, the same six base tables and the
same inputs. Planning times are recorded separately. These numbers exclude
HTTP, network, JSON serialization and materialized-view maintenance.
They are not cold-cache timings or a populated budget-allocation benchmark.

The unfiltered queries ran without pagination. Query 10 used a $1,000 budget,
a 0.25 per-organization budget fraction and a 500-candidate limit.
The benchmark recorded PostgreSQL 17.11 in local Docker, 128 MiB shared buffers,
4 MiB work memory, two workers per parallel gather and JIT enabled for both runs.
The script alternated query order across samples and checked unchanged base-table
fingerprints, recorded PostgreSQL settings and version between the two receipts.

## Data and correctness

The copied tables contain 1 provider, 1 canonical GPU model, 593 rental offers,
593 observations, 6 workload GPU types and 466,867 workload jobs across
84 organizations. The rental data has one snapshot, from November 12.
The workload summary contains 127 organization/GPU-type groups.

The root SQL files are in `sql_queries/`; the summary-based versions are in
`sql_queries/optimized/`. The historical root Q8/Q10 files have since been updated.
For all four queries, the recorded benchmark checked identical
ordered output rows and PostgreSQL response types. The result hashes also match
the before receipts. Synthetic fixtures are used only in the correctness tests,
not in these timing measurements. Those tests cover priced matches, unmapped
types, missing/foreign-currency prices, old snapshots, offer revisions, zero
prices, empty inputs, budget rejection and API filtering/pagination.

In that historical one-capture fixture, there were no available exact rental matches for the workload data.
Query 07 reports zero matched jobs; Queries 08 and 09 retain the organizations
but have no priced/comparable jobs; Query 10 returns no candidates. In particular,
the fast Query 08 result benefits from skipping unpriced jobs, and Query 10's
timing measures an empty allocation. Rebenchmark after usable matching data is
added before making claims about pricing or allocation under a populated market.

## Why the plans improved

- **07 and 09:** `workload_demand_summary` stores job counts and GPU-hours by
  organization and native GPU type. The original plans aggregate 466,867 jobs
  per request; the optimized plans read 127 summary rows. GPU mappings and rental
  observations are still joined live, so missing mappings and availability retain
  their original meanings.
- **08:** organization totals come from the summary, and only priced jobs enter
  the ranking and percentile calculation. The original `job_scenarios` CTE
  materializes every job and spills 1,124 temporary blocks in the captured plan.
  The optimized plan avoids that spill on this snapshot. This is not evidence
  that ranking a large set of priced jobs will also take less than a millisecond.
- **10:** eligible organizations come from the summary. An indexed LATERAL query
  takes at most the candidate limit from each organization's ordered queue before
  the global round-robin ranking. An organization cannot contribute more than K
  jobs to the first K global positions, so this preserves the candidate order.
  The bounded candidates CTE is explicitly materialized for the recursive allocator.
  On this empty-market snapshot, the captured baseline plan spends about 330 ms
  in JIT compilation; the final optimized plan does not invoke JIT. The allocation
  queue index is present but its inner scan is not executed with no eligible jobs,
  so the measured speedup cannot be attributed to that index.

The small summary is scanned sequentially in these plans; its unique index
enforces one row per organization/type. The main measured improvement for 07-09
is precomputation and avoided work, not an index scan over the full workload.
See PostgreSQL's explanations of [materialized views](https://www.postgresql.org/docs/17/rules-materializedviews.html),
[CTE materialization](https://www.postgresql.org/docs/17/queries-with.html#QUERIES-WITH-CTE-MATERIALIZATION)
and [JIT decisions](https://www.postgresql.org/docs/17/jit-decision.html).

## Refresh cost and freshness

A separately measured refresh plus `ANALYZE` took **152.128 ms** (one local run,
SQL round-trip wall time). The summary and its index use 49,152 bytes (48 KiB).
The allocation queue index uses 29,843,456 bytes (about 28.46 MiB).
These costs are recorded in [refresh.json](refresh.json) and are excluded from
the request-time table above.

Run `npm run db:refresh` as the owner after inserting, updating or deleting
workload jobs. Until refreshed, the summary represents the previous job data.
Rental changes and GPU mapping changes are read live and do not require refresh.
This tradeoff suits the pinned, infrequently imported workload trace. A frequently
changing workload would need a different refresh schedule or maintenance strategy.

## Using the optimized API

An owner configures their private `DATABASE_URL`, then runs:

```sh
npm run db:optimize-summary
```

This creates and populates the summary, creates the allocation index and grants
the existing `computescope_guest` SELECT on the summary. Restore the usual guest
connection before starting the API:

```sh
SQL_VARIANT=optimized npm start
```

On Windows or macOS, the portable equivalent is to set `SQL_VARIANT=optimized`
in the ignored `.env` and run `npm start`.

The default is `SQL_VARIANT=baseline`, selecting the current root SQL including
the later Q8/Q10 fixes. The four routes keep the same parameters,
response fields and pagination. The rental-data update did not install this
optional summary on the shared database. The historical local benchmark database was already
optimized. On the machine where it was prepared, its ignored `.env.benchmark`
selects that database and port 3001:

```sh
node --env-file=.env.benchmark server/app.mjs
```

## Reproducing the measurements

Use Node.js 24 and a fresh disposable PostgreSQL 17 database. The source
`DATABASE_URL` can be the existing read-only guest. For example, create another
local container on port 5439, leaving any existing database alone:

```sh
docker run -d --rm --name computescope-benchmark-fresh \
  -p 127.0.0.1:5439:5432 \
  -e POSTGRES_USER=benchmark -e POSTGRES_PASSWORD=local-benchmark-only \
  -e POSTGRES_DB=computescope_benchmark postgres:17-alpine
docker exec computescope-benchmark-fresh pg_isready -U benchmark -d computescope_benchmark
export BENCHMARK_DATABASE_URL='postgresql://benchmark:local-benchmark-only@127.0.0.1:5439/computescope_benchmark'
```

Once PostgreSQL is ready, run in this order. Capture the baseline **before**
installing the summary/indexes. The new receipts go under ignored `data/` so the
checked-in December 11 measurements are preserved.

```sh
npm run benchmark:copy
npm run benchmark:summary -- --variant baseline --runs 5 --output data/benchmarks/baseline.json
DATABASE_URL="$BENCHMARK_DATABASE_URL" npm run db:optimize-summary -- --receipt data/benchmarks/setup.json
npm run benchmark:summary -- --variant optimized --runs 5 --baseline data/benchmarks/baseline.json --output data/benchmarks/optimized.json
DATABASE_URL="$BENCHMARK_DATABASE_URL" npm run db:refresh -- --receipt data/benchmarks/refresh.json
TEST_DATABASE_URL="$BENCHMARK_DATABASE_URL" npm test
```

The copy command requires an empty local target, copies all columns without
transforming or multiplying rows, and uses a read-only repeatable-read source
transaction. The benchmark commands themselves are read-only. Stop the disposable
container with `docker stop computescope-benchmark-fresh` when finished.

Raw samples, data fingerprints, SQL hashes, settings and full representative plans
are in [baseline.json](baseline.json) and [optimized.json](optimized.json).

## Course timing guidance

The PDF's 15-second-before/1-second-after examples are not reached on this data.
An earlier December 3 staff answer required two baselines of at least 15 seconds
for full credit, and a December 5 answer preferred cold baselines. The newer
[December 10 clarification](https://edstem.org/us/courses/101481/discussion/8614583)
allows consistent warm comparisons when cold timings are difficult and describes
the thresholds as guidelines, with methods and speedups being graded. We use that
newer guidance and state the method explicitly; this is not a claim that the
literal runtime thresholds were met. The [refresh-cost guidance](https://edstem.org/us/courses/101481/discussion/8592340)
also asks for maintenance cost separately, which is included above.
