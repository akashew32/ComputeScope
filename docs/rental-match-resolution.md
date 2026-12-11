# Rental matches and history: items 1–2 handoff

## What caused the empty demonstrations

The original November 12 capture had 593 rental observations. Its 31 exactly
matched `A100-SXM4-80GB` offers were all marked unavailable by the source.
Queries 7–10 require an exact hardware mapping, a USD price, the latest stored
capture and offer revision, and explicitly true availability in their default
scope. Available H100, RTX, or A100 PCIe offers cannot satisfy an exact A100
SXM4 80GB workload requirement. Zero available matches was the correct answer
for that saved market state, not evidence that the SQL never worked.

The 16:00 UTC December 11 capture added genuine price history and spot quotes,
but all 15 exactly matched A100 offers were still unavailable. Its recorded
prices made a labeled scenario possible; that alone did not fix the default
available-only demonstration or establish mentor approval for a scenario.

## A later real capture resolves the available-match gap

The packaged `datasets/lium-2026-12-11T17-50.json.gz` is a fresh response from
the same public source, saved at **December 11, 2026, 17:50:12.769 UTC**
(12:50:12.769 p.m. Eastern). The source generated it at
17:49:50.804737 UTC. It includes 742 offers and 15 exact A100 SXM4 80GB quotes.
One of those quotes is explicitly available:

| Source field | Captured value |
|---|---|
| Source offer ID | `f3df0ca8-fe3d-4f94-8782-9703943edeab` |
| Exact GPU | NVIDIA A100 SXM4 80GB |
| GPUs in the listing | 1 |
| Rental mode | on-demand |
| Region label | MD, retained as reported |
| Price | USD 0.999 per GPU-hour |
| Availability | true |

The raw uncompressed response SHA-256 is
`3166d057f0cfd80fd1ae30bf91c5aecc823959c3cf25081a271982ab8cc2ef7e`.
The adjacent metadata file preserves the source URL, timestamps, hash and byte
count. No availability value or GPU identity was altered to create a match.

After all three packaged captures are imported, the rental observation count
is **2,077** across **three source captures**. Workload rows remain **466,867**;
**169,020** jobs use the reviewed exact A100 mapping. The checked local run,
recorded in `docs/testing/rental-match-diagnostics.json`, returned:

| Feature | Available-only scope | Recorded-price scope |
|---|---:|---:|
| Q7 jobs with an eligible exact quote | 169,020 across 39 organizations | 169,020 across 39 organizations |
| Q8 priced jobs | 169,020 across 39 organizations | 169,020 across 39 organizations |
| Q9 jobs with both pricing modes | 0 | 169,020 across 39 organizations |
| Q10 decisions for 500 candidates | 500 | 500 |
| Q10 selected jobs | 69 | 63 |
| Q10 skipped for total budget / organization cap | 427 / 4 | 434 / 3 |

The budget run uses $1,000 total and a 25% organization cap. Both runs display
$1,000.00 cumulative selected cost after two-decimal rounding. This is a greedy
allocation, so different quote prices can change which jobs fit and how many
are selected; it does not maximize job count. Run the diagnostics below to
obtain current results from your own configured database.

This available listing enables the default Q7 coverage and Q10 budget scenario
without relaxing availability. It does not mean that 169,020 jobs could run
concurrently on one GPU. The allocation models spending against a deterministic
candidate list; it does not reserve hardware, enforce capacity or schedule jobs.
Saved availability describes the source at capture time, not a promise of stock
at the time of the presentation.

## Upgrade an existing team database safely

Use the current application checkout, Node.js 24, and the team's existing
`DATABASE_URL` in the ignored `.env`. Keep credentials out of screenshots,
messages and commits. From the project directory:

```text
npm ci
npm run demo:update-rentals
npm run demo:diagnose-rentals
```

`demo:update-rentals` verifies every packaged capture and sidecar before any
write, checks the expected six-table schema, and imports captures in receipt-time
order. Each capture is an atomic transaction. Already imported identical rows
are replayed; conflicts fail rather than overwrite history. The command does
not drop tables, recreate the schema, change workload rows, infer availability,
or download a different market state. If a later capture fails, earlier
completed captures remain committed and have their own receipts; rerunning
safely replays them.

Do not run `schema.sql` over the existing database. If a database already has
newer captures but lacks an older packaged capture, the importer may reject
that out-of-order addition; review the receipts rather than force an overwrite.

Restart the application after import to clear its short response cache:

```text
npm start
```

The two commands write sanitized receipts under `data/receipts/`. The
diagnostic is read-only and runs within a consistent database snapshot. It
reports counts, capture times, latest eligible quotes, exact mappings, real
history examples, and Q7–Q10 outcomes for both available and recorded scopes.
These results apply only to the database configured for that run. Preparing
this update locally does not update the team's hosted database automatically.

## Demonstrate the four connected features

1. **Market coverage / Q7:** keep `Available offers` selected. The exactly
   mapped A100 workload now has a source-reported available USD quote. Unmapped
   GPU types remain visible as coverage gaps.
2. **Cost exposure / Q8:** use available scope to see costs based on that
   available quote. Switch explicitly to recorded-price scope to compare the
   wider real price range; unavailable listings remain unavailable.
3. **Spot comparison / Q9:** the captured available A100 quote is on-demand.
   The four spot quotes are recorded but unavailable, so available-only mode
   correctly has no both-mode comparison. Recorded-price scope can compare
   actual on-demand and spot quotes as a labeled cost scenario. The cheapest
   recorded spot quote is $0.65/hour; the cheapest recorded on-demand quote is
   $0.50/hour. Negative spot savings are a valid result, not an error to hide.
4. **Budget planner / Q10:** start with available scope, a $1,000 budget, a
   25% organization cap and 500 candidates. It now has eligible jobs. Change
   the budget and cap to demonstrate selected jobs and explicit skip reasons.

For recorded-price examples, say: “This is a cost scenario using real saved
quotes, including listings that were unavailable. It does not establish
rentable capacity.” The implementation and this disclosure do not establish
mentor acceptance of scenario-based comparisons; the team should confirm that
interpretation if it is part of the grading concern.

## Demonstrate genuine history

Across all three imported captures, the diagnostic found **734 offer revisions
with multiple observations** and **150 with a recorded price change**.
The first two captures already share 340 source offer IDs. Of these, 309 have
unchanged configurations, and 147 have an observed price change within the
same offer revision. For example, source offer
`838ed2b6-8f4f-45ca-a0ed-093f36124d0b` reports an H100 80GB HBM3 price changing
from $1.49/hour to $1.99/hour. Query 4 compares the observations using `LAG`.

Use a returned `history.examples[].offer_id` from the diagnostics, or open
History from a rental row that has more than one observation. Database-generated
offer IDs can differ across deployments; source IDs and capture provenance are
the stable references. For the H100 example, this read-only lookup obtains the
correct offer ID in the current database:

```sql
SELECT offer_id, revision, native_gpu_name
FROM rental_offers
WHERE source_name = 'lium'
  AND source_offer_id = '838ed2b6-8f4f-45ca-a0ed-093f36124d0b'
ORDER BY revision;
```

Use the returned ID in the History page's offer filter. The chart connects
observed points only. It does not
claim a continuous historical series or fabricate intermediate observations.

## Scope of this update

This handoff addresses the frontend and missing-match/history demonstration.
Previously recorded performance results, slides and video used the earlier
two-capture dataset. The third capture changes query inputs and results; keep
that dataset distinction explicit when teammates update their performance or
presentation work. No new before/after optimization claim is made here.

## Evidence

- `datasets/lium-2026-11-12.json.gz` and its metadata sidecar.
- `datasets/lium-2026-12-11.json.gz` and its metadata sidecar.
- `datasets/lium-2026-12-11T17-50.json.gz` and its metadata sidecar.
- `lib/lium.mjs`: exact matching, availability validation and immutable replay.
- `sql_queries/07_workload_market_coverage.sql` and
  `sql_queries/10_budget_allocation_scenario.sql`: default eligibility rules.
- `docs/api/quote-scope.md`: available/recorded interpretation.
- `docs/testing/rental-match-diagnostics.json`: observed query results after the
  three-capture local import; this is not a hosted-database deployment receipt.
- Source definitions: <https://docs.lium.io/developers/public-nodes-feed>.
- Source endpoint: <https://lium.io/api/public/v1/nodes?include_rented=true>.
