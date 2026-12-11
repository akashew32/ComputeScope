# ComputeScope — completed frontend and Neon data update

Items 1 and 2 are implemented: all ten API queries have connected application
features, and real additional rental captures resolve the empty available-mode
Q7 and Q10 results. The existing team Neon database has already been updated.
Teammates do not need to import the captures again to use that database.

Start with the [team demo quickstart](TEAM_DEMO_QUICKSTART.md). Use the updated
application code and the team's authorized connection in a private `.env`.

## Results verified in the existing Neon database

The actual Q7 and optimized Q10 SQL were run in Neon's SQL editor at
**December 11, 2026, 1:35 p.m. Eastern**. The
[verification receipt](testing/neon-live-verification.json) records the import,
query parameters and returned results.

| Check | Verified result |
|---|---:|
| Workload jobs | 466,867, unchanged |
| Rental observations / captures | 2,077 / 3 |
| Q7 available matched jobs | 169,020 across 39 organizations |
| Q10 candidates / selected jobs | 500 / 69 |
| Q10 total-budget / organization-cap skips | 427 / 4 |
| Q10 cumulative selected cost | $1,000.00 when rounded to cents |
| Offer revisions with multiple observations | 734 |
| Offer revisions with observed price changes | 150 |

Q10 used a **$1,000 budget, 25% organization cap and 500 candidates**. Set the
Budget planner's **Rows** selector to **500** to display all decisions and all
69 selected jobs; the selection summary describes the displayed page.

The latest source capture was received at **12:50:12 p.m. Eastern** and includes
one source-reported available exact A100 SXM4 80GB quote at **$0.999/GPU-hour**.
The import added 1,484 observations and 446 offer revisions. It did not change
workload rows, recreate the schema or invent availability. Saved availability
describes the capture time. Budget allocation is a cost-only greedy scenario,
not a GPU reservation or a capacity guarantee.

## Features and remaining interpretation

Rental search, hardware/provider summaries, real price history, workload and
organization analytics, coverage, cost exposure, spot comparison and budget
allocation all use the existing API routes. Filters, invalid inputs, empty
results and database errors were checked through the interface. See the
[11-group browser receipt](testing/browser-check.json) and
[19-group edge-case receipt](testing/browser-edge-check.json).

Q9 has no available spot/on-demand pair in the latest capture: the matching
available quote is on-demand. **Compare recorded prices** switches to an
explicitly labeled cost scenario using real captured quotes regardless of
availability. This does not establish rentable stock or mentor acceptance of
that scenario. Null prices remain unknown, never free compute.

## Delivery and evidence boundaries

The prepared branch is `milestone-5-demo-web`. At this handoff, GitHub rejected
the integration's write request with `Resource not accessible by integration`;
the command-line push also lacked authentication. The remote `main` branch
has not been updated. The quickstart includes a Git bundle push procedure for
a teammate with authorized GitHub access.

The new silent demo records the local application against a replica of the
same three-capture data verified in Neon. UI checks ran on Linux/Chromium;
native Windows/macOS runs have not been claimed. The included GitHub Actions
matrix must actually run before its results can be reported.

Existing paired benchmarks use the earlier **1,335-observation, two-capture**
fixture. They are not current Neon timings. The earlier report and slides need
their counts and claims updated by the teammates responsible for those
deliverables. Keep any new before/after benchmark dataset and inputs fixed.
