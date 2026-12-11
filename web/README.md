# ComputeScope browser interface

The Node application serves this directory at its root URL. Start the repository with `npm start` and open the address printed by the server. The UI uses the same origin as the API; no frontend build, CDN, separate framework server, or client-side database credentials are needed.

## Feature map

| View | Query | Interaction |
| --- | --- | --- |
| Overview | 02, 03, 05, 06 | Data-derived totals, GPU-hour bars, reported-availability breakdown, leading organizations |
| Rental offers | 01 | GPU/provider/availability/currency/price filters; offer-history link |
| GPU catalog | 02 | Reviewed-name and VRAM filters |
| Providers | 03 | Provider search and three-state availability counts |
| Price history | 04 | Offer revision and date range; actual saved points; price changes |
| GPU workload summary | 05 | Native GPU and trace-priority filters |
| Organization demand | 06 | Exact organization ID filter |
| Market coverage | 07 | Coverage and explicit mapping/quote gaps |
| Price exposure | 08 | Low/median/high scenarios and unpriced jobs |
| Spot comparison | 09 | Comparable subset and missing pricing modes |
| Budget planner | 10 | Total budget, organization fraction, candidate count, selected/skipped decisions |

Queries 07–10 have an explicit quote-scope selector. **Available quotes** is the default and retains the original eligibility rule. **Recorded prices (cost scenario)** uses real saved quotes regardless of reported availability, with a visible notice that rentable capacity is not established. This mode does not change underlying observations.

## Shared behavior

- Filters use existing API parameters. All views display loading, error, and empty results without manufacturing rows.
- Tables support server-side pagination; counts label the current result page. CSV export includes the current page's original fields and protects spreadsheet formula prefixes.
- Details preserve complete source fields, including identifiers and exact numeric strings. Nullable cost is shown as “Not priced”; unknown stock remains “Unknown.”
- Browser timings include transport and JSON parsing. When provided, server timing and cache headers are visible in Query details. These are not presented as controlled before/after optimization measurements.
- Refresh and Run uncached send `Cache-Control: no-cache`. Normal requests can use the server's bounded cache.
- Navigation uses URL hashes so each feature can be bookmarked. The layout adapts to narrow screens and uses keyboard-accessible native forms, buttons, tables, and dialogs.
- Invalid API inputs retain the entered filters and show a review action. Database disconnections, query timeouts, and network failures have distinct messages and a retry action. A failed request clears its old rows so they cannot be mistaken for fresh results.
- When spot comparison has organization rows but no comparable jobs, the page explains the missing pricing mode instead of showing zero-dollar savings. Available-only mode offers an explicitly labeled recorded-price comparison.

The application requires a populated PostgreSQL database. Opening `index.html` directly as a file cannot reach the same-origin API; use the project startup instructions.

## Browser verification

`python scripts/browser-check.py` exercises real data and the main interactions.
`python scripts/browser-edge-check.py` exercises validation, empty results,
database disconnection and timeout handling, recovery, and stale-request
protection through the actual interface. Both require Python Playwright and a
running populated database. The edge checker launches its own temporary API
server and uses read-only fault cases; it never changes stored application data.
Its receipt identifies the test-only budget-empty wrapper and browser network
failure separately from ordinary real-data requests.

## Demo route

The Demo guide button lists a timed walkthrough covering all ten queries. It is a preparation aid; the required recorded submission still needs a group member's narration and measured optimization discussion.
