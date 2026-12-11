# ComputeScope — frontend and rental-data update

This update addresses items 1 and 2: a complete browser interface for all ten
queries, actual interface validation/error checks, and real rental data that
resolves the zero available-match / zero-allocation demonstration.

## Use the existing Neon database

1. Extract **ComputeScope-Frontend-Neon.zip**.
2. In its `ComputeScope` folder, keep or copy your existing private `.env` with
   the team's authorized Neon `DATABASE_URL`. The ZIP does not contain credentials.
3. Use **Node.js 24 LTS** and run:

```text
npm ci
npm run demo:update-rentals
npm run demo:diagnose-rentals
npm run doctor
npm start
```

Open **http://127.0.0.1:3000**. The frontend and API run locally; the data remains
in the existing Neon database. Keep the terminal running during the demo.
On Windows, use `npm.cmd` instead of `npm` if PowerShell blocks `npm.ps1`.
The same commands work in macOS Terminal. Docker is not needed for this Neon path.

The import needs an authorized database-owner/writer connection. A read-only
guest account can run the app and diagnostic, but cannot import the captures.
Do not run `db:setup` or `schema.sql` over the existing populated database.

The updater checks the existing six-table schema and verifies all three source
captures before writes. It uses the existing transaction-based importer and
preserves history. Repeated identical imports do not create duplicates. It does
not change workload rows, recreate tables, or alter source availability.

## Expected results after import

These values were verified on the local copy with the full real workload data;
the diagnostic command checks the configured Neon database independently.

| Check | Expected value for the packaged captures |
|---|---:|
| Workload jobs | 466,867 |
| Rental observations | 2,077 |
| Source captures | 3 |
| Q7 available matched jobs | 169,020 across 39 organizations |
| Q8 available priced jobs | 169,020 across 39 organizations |
| Q10 decisions at $1,000 / 25% cap / 500 candidates | 500 |
| Q10 selected jobs in available scope | 69 |
| Q10 total-budget / organization-cap skips | 427 / 4 |
| Offer revisions with multiple observations | 734 |
| Offer revisions with observed price changes | 150 |

The new capture was received at **December 11, 2026, 12:50:12 p.m. Eastern**.
It contains a source-reported available A100 SXM4 80GB quote at
**$0.999 per GPU-hour**. Saved availability is a timestamped observation; it
does not guarantee stock later. The budget tool models spending and does not
reserve GPUs or establish concurrent capacity.

## Interface walkthrough

- Rental market: search GPUs and inspect observed availability; open History
  for real captured prices. GPU catalog and provider summaries have their own tabs.
- Workload demand: change the GPU/priority filter and inspect organization demand.
- Market coverage: the initial page shows up to 100 organizations, so the actual
  matches are visible alongside coverage gaps for this 84-organization dataset.
- Price exposure: available mode now produces actual cost estimates from the
  source-reported available quote.
- Spot comparison: available mode explains why no comparable pair exists. The
  captured matching spot quotes are unavailable. **Compare recorded prices**
  explicitly switches to a labeled scenario with both modes and real prices.
- Budget planner: leave **Available offers** selected; use 1,000 / 0.25 / 500.
  Set the Rows selector to 500 to see all decisions and all 69 selected jobs.
  Change the budget or cap, inspect the skip reasons, and export CSV.

Null prices remain unknown, not free. The recorded-price mode does not imply
mentor acceptance; confirm that interpretation for the spot comparison if needed.

## Verification included

- `docs/testing/browser-check.json`: all ten features, filters, pagination,
  CSV export and desktop/mobile navigation against the real database.
- `docs/testing/browser-edge-check.json`: 19 groups of actual UI checks for
  empty results, invalid input, database refusal, query timeout, network failure,
  recovery, stale requests, genuine price history and comparison semantics.
- `docs/testing/rental-match-diagnostics.json`: source counts and actual query results.
- `docs/testing/rental-update-replay.json`: rerunning the updater inserted zero
  rows, replayed all 2,077 observations, and left workload rows unchanged.

Browser fault tests are isolated to an ephemeral test process; they do not
modify application data. Verification here used Linux and Chromium. Native
Windows/macOS execution has not been claimed; the portability instructions and
GitHub Actions matrix are included.

## Publish the prepared Git branch

The existing workspace cannot authenticate a GitHub push. The accompanying
**ComputeScope-Frontend-Neon.bundle** preserves the completed branch. With your
own authorized GitHub login:

```text
git clone --branch milestone-5-demo-web ComputeScope-Frontend-Neon.bundle ComputeScope-Demo
cd ComputeScope-Demo
git remote set-url origin https://github.com/akashew32/ComputeScope.git
git push -u origin milestone-5-demo-web
```

Review and merge the branch with the team. The repository's remote main branch
is not changed by downloading this package.

## Hand off to the teammates doing items 3–8

The previously generated benchmarks, report, slides and silent recording refer
to the earlier two-capture dataset. The latest capture changes the counts and
Q7/Q10 results. Give your teammates the current diagnostic and
`docs/rental-match-resolution.md` when they update those deliverables. The new
data should be held fixed for any new before/after performance comparison.
