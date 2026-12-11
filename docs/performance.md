# Performance evidence and reproducible optimization

This project measures three different changes: workload covering indexes, a
query-planning change in Q8, and bounded API-response caching. Database query
timings and whole HTTP-request timings are different measurements and must be
presented separately. A cache hit does not execute SQL.

## Database optimizations

`performance/001-query-indexes.sql` adds two indexes without changing table
definitions, constraints or data:

- `(organization_id, native_gpu_name)` includes the workload values needed by
  organization demand, coverage and spot comparison. An organization filter can
  read that organization's rows directly, and an index-only scan can avoid heap
  reads when the table's visibility map permits it.
- `(native_gpu_name, job_type)` includes organization, GPU request and duration.
  This covers the workload summary's filtering and grouping inputs.

Indexes consume storage and add work to future inserts. They do not guarantee
that every query improves: PostgreSQL can still choose a sequential scan for an
all-organizations aggregate. The benchmark retains slower results as well as
faster ones and reports index sizes.

Q8 originally references `job_scenarios` twice, for organization totals and
priced-job statistics. The optimized version marks that CTE `NOT MATERIALIZED`.
The planner can optimize those two uses independently and push restrictions
through them. For the saved capture with no eligible exact available quotes,
this can avoid constructing and scanning a large intermediate result just to
discover that every price is unknown. It also preserves all organizations in
the separate totals branch. With different future data, duplicated computation
is possible; the result is a measured choice for this workload, not a universal
rule.

The original and optimized Q8 text are retained in
`performance/baseline/08_organization_price_exposure.sql` and
`performance/optimized/08_organization_price_exposure.sql`. The application can
use the optimized text in `sql_queries/08_organization_price_exposure.sql` after
equivalence checks pass.

## Q10: materialize a shortlist used repeatedly by recursion

The recorded-price scope exposed a separate bottleneck that the empty
available-price scope could not reveal. With 500 real eligible job candidates,
the original Q10 hit the application's 30,000 ms SQL timeout. The preserved HTTP
failure is `performance/results/recorded-budget-original-timeout.log`.

Q10 now declares `candidates AS MATERIALIZED`. This computes the expensive
ranked shortlist once before reusing it through recursive allocation steps. It
does not change the round-robin order, cost calculation, budget comparisons or
handling of skipped jobs. Q8 benefits from independent planning of two CTE
uses; Q10 benefits from reusing a costly intermediate result. The choice depends
on how the query consumes the CTE.

On the recorded 500-candidate scenario, seven runs after one warmup produced a
**943.324 ms median**, returning all 500 decisions. The original run did not
finish within 30 seconds, so there is no completed original median. The observed
timeout gives a speedup lower bound greater than 31.80× for this input. This is
separate from the 3.733 ms original *available-scope* Q10 measurement, which
returned zero rows.

`scripts/benchmark-budget.mjs` retains the original plan without executing it
again, compares original and optimized results on three candidates, and checks
all 500 optimized output rows against an independent exact-decimal BigInt budget
simulation. This verifies every selected/skipped decision and running balance
without using floating-point comparisons. The schema permits zero-dollar
quotes; the arithmetic preserves zero costs as zero, and an integration fixture
checks that zero-cost jobs fit a zero-dollar budget. The original and optimized
Q10 text are preserved under `performance/baseline/` and
`performance/optimized/`.

Run the budget benchmark with the same local database configuration:

```text
node --env-file=.env scripts/benchmark-budget.mjs
```

The JSON companion `performance/results/budget-benchmark.json` contains the
per-run timings, plans, result hashes, decision counts and exact-reference
verification. The earlier query benchmark continues to use the preserved
original Q10 in both phases, keeping its index comparison reproducible.

Technical references: PostgreSQL 17 documentation on
[CTE materialization](https://www.postgresql.org/docs/17/queries-with.html#QUERIES-WITH-CTE-MATERIALIZATION)
and [index-only scans](https://www.postgresql.org/docs/17/indexes-index-only-scans.html).

## Reproduce the database benchmark on Windows or macOS

Use a new, disposable PostgreSQL database populated from the verified workload
CSV and the committed rental capture. Do not use a shared hosted database for
benchmarking. The database should not yet have the two ComputeScope covering
indexes.

Create an untracked `.env.benchmark` in the repository root:

```dotenv
DATABASE_URL=postgresql://LOCAL_USER:LOCAL_PASSWORD@127.0.0.1:5437/LOCAL_DATABASE
BENCHMARK_ISOLATED_DATABASE=1
BENCHMARK_REPETITIONS=7
```

The following Node command is the same in PowerShell, Command Prompt, macOS
Terminal and Linux:

```text
node --env-file=.env.benchmark scripts/benchmark-queries.mjs
```

The script first vacuums/analyzes the workload table so both phases use current
statistics and a populated visibility map. It then opens a stable transaction
snapshot, runs the original queries, adds the two indexes, and runs the optimized
queries. Every query receives one warmup and seven measured repetitions by
default. The reported median uses client-observed duration around a real `pg`
query; an additional `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` supplies planning,
execution and page-read evidence separately. PostgreSQL/OS caches are not
flushed, so these are warm-cache results.

The one-organization cases select the organization at the median position after
sorting organizations by job count, then ID. The selected ID and its job count
are recorded. No organization is silently selected because it gives the best
speedup.

Each phase hashes the ordered result rows with SHA-256. A mismatch fails the
run. `tests/performance.test.mjs` additionally compares Q8 on isolated test
fixtures with real priced branches, an unpriced organization, an unknown GPU
mapping, a zero-dollar quote, and an all-unpriced dataset. These fixtures are
test data only and are never included in the application demo.

The script writes `performance/results/query-benchmark.json` and a readable
Markdown table. The JSON retains individual runs, SQL hashes, full plans, row
hashes, environment, row counts and index sizes. It rolls the index changes
back even after a failed benchmark. It never drops an existing index.

## Interpret the numbers honestly

- The observed source timestamps remain visible in the application. Timings do
  not make a saved rental capture into live availability.
- Zero matching jobs is an analytical result. Unknown costs remain `null`, not
  zero, and an empty budget shortlist is not a functioning allocation example.
- An empty-result Q10 benchmark measures its actual early-exit workload. It
  does not measure the cost of recursively evaluating 500 eligible candidates.
- Local Linux measurements demonstrate the implementation in this environment.
  They do not establish Windows/macOS execution or hosted-network performance.
- A single timing improvement does not establish statistical significance or a
  speed guarantee. Use the complete repeated measurements and the same inputs.

## Applying the indexes

After preserving the baseline evidence, run the additive SQL using a writable
owner account against the intended database. The command is idempotent by index
name. A shared database should receive this as a reviewed migration rather than
re-running `schema.sql`. Query execution itself can continue using the existing
read-only application account.
