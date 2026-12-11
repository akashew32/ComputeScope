# Recorded-price scenario API addendum

Q7, Q8, Q9 and Q10 accept an optional `quote_scope` query parameter:

| Value | Quote selection | Meaning |
|---|---|---|
| `available` (default) | Exact GPU, USD, non-null price, latest stored capture and offer revision, explicitly available | The original query behavior. This is stored availability, not a live capacity guarantee. |
| `recorded` | Same rules, with the availability requirement removed | A cost or coverage scenario using actual recorded prices. An unavailable or unknown-availability listing may supply a price. |

An empty or unknown value is rejected with HTTP 400. Repeating the parameter is
also rejected. The other six feature routes do not accept this parameter. All
existing numeric and organization inputs remain bound PostgreSQL parameters.

Supported requests include:

```text
GET /api/organizations/market-coverage?quote_scope=recorded
GET /api/organizations/price-exposure?quote_scope=recorded&organization_id=14
GET /api/organizations/spot-comparison?quote_scope=recorded
GET /api/budget-allocation?quote_scope=recorded&budget_usd=1000&organization_budget_fraction=0.25&candidate_limit=500&limit=500
```

Response columns retain their original names. In particular, `matched_jobs`
means jobs with an eligible quote under the requested scope; it does not mean
that those jobs can be provisioned. Cost columns are scenarios and remain null
for unpriced organizations. Spot savings compare only jobs with both pricing
modes. The allocation is a deterministic greedy cost simulation and does not
reserve GPUs.

The UI must show the selected scope next to the resulting analysis and preserve
it when refreshing, paging or exporting a result. Changing scope creates a
different response-cache key. Default API calls continue to use `available`.

`performance/results/query-benchmark.json` measures the original available
scope. `performance/results/http-benchmark.json` separately measures both scopes
with optimized SQL, and compares uncached HTTP with response-cache HITs. Do not
assign the available-scope empty-Q10 timing to a nonempty recorded-price budget
run.
