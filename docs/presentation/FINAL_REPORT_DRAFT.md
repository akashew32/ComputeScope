ComputeScope

GPU rental analysis with workload context

CIS 4500 / 5500 final report | December 11, 2026

Review draft: confirm the final group roster and contribution record before submission. The technical results below use the current six-table repository and recorded local measurements.

Problem and goals

ComputeScope connects saved GPU rental listings with a large workload trace. The target user wants to compare rental prices, understand an organization's GPU demand, and determine how much of that demand has a defensible price scenario. These questions require both source integration and explicit treatment of missing matches. A quote for a related GPU name is insufficient evidence that the requested hardware is available.

The application provides rental search, reviewed hardware and provider summaries, offer history, workload summaries, organization demand, exact-match coverage, cost exposure, spot/on-demand comparisons, and a budget shortlist. Q7-Q10 offer a default available-quote scope and an explicitly labeled recorded-price scenario scope. Each feature maps to one of ten SQL queries. Four complex queries combine both datasets. The interface exposes capture dates and missing-data states so that a user can interpret each result. [1-4]

Data and implementation

The local database contains 466,867 Alibaba jobs and 1,335 Lium rental observations from two real captures. A reviewed A100 SXM4 80GB identity connects the sources. PostgreSQL stores six relations, and the Node.js application serves validated GET requests and the browser interface. The implementation preserves the original source capture times and records ingestion receipts. [1-3]

Main findings

A query-planning change and covering workload indexes improve several measured queries. For all organizations, Q8's median time falls from 935.202 ms to 70.210 ms on the measured local dataset. Recorded-price Q10 with 500 candidates changes from a 30-second timeout to a completed median of 943.324 ms after materializing its candidate shortlist. Other gains depend on input and filter. Q5 is slightly slower after indexing, and the report preserves that outcome. [5]

Group members and contributions

[Confirm final group member names and each member's contributions before submission.]

Main report: 9 pages. Appendices contain complete queries, the API specification and source references. Repository: https://github.com/akashew32/ComputeScope


---


1. Architecture and application features



The application uses Node.js 24, native HTTP handlers, node-postgres, PostgreSQL 17, and a browser interface built with HTML, CSS and JavaScript. Database population runs separately from the read-only request path. The application pool limits connections, applies a statement timeout, and uses bound query values. Errors return HTTP status codes without exposing database credentials. [3]

| Feature | Database purpose |

| --- | --- |

| Rentals (Q1) | Select latest offer version and observation, then filter saved prices and availability. |

| GPU catalog (Q2) | Summarize reviewed hardware, VRAM, listings and lowest recorded USD quote. |

| Providers (Q3) | Summarize marketplace listings and available/unavailable/unknown counts. |

| History (Q4) | Compare observations of the same offer revision using LAG. |

| Workloads (Q5) | Summarize counts, requested GPU-hours and duration percentiles by native GPU/priority. |

| Organizations (Q6) | Compare demand and priority mix by organization. |

| Coverage (Q7) | Measure how much demand has an eligible exact-hardware quote. |

| Price exposure (Q8) | Calculate low/median/high quote scenarios and spend concentration. |

| Spot comparison (Q9) | Compare rental modes over the same matched jobs. |

| Budget allocation (Q10) | Build a deterministic cost shortlist under two budget limits. |

Request and display behavior

Every SQL query route accepts bounded pagination. Text searches use literal, case-insensitive matching. Organization identifiers use exact matching. Unknown or repeated parameters return 400. Wrong methods return 405. Unknown routes return 404. The interface presents loading, empty-result and error states instead of substituting fabricated values. Numeric and bigint database values remain strings in JSON to preserve precision. [3]

Architecture: browser request > input validation and bounded cache > parameterized SQL on PostgreSQL > JSON result > rendered tables and charts. A cache hit skips SQL and must be interpreted separately from database execution.


---


2. Data sources, cleaning and population



| Source | Population and use |

| --- | --- |

| Alibaba pinned GPU trace | 466,867 unique jobs, 84 organizations, 6 native GPU types. Requests, durations and priorities describe demand. |

| Lium public nodes feed | 593 observations captured Nov. 12 plus 742 captured Dec. 11, 2026. 1,335 total observations across 1,026 offer revisions. |

The Alibaba importer pins release 3858992ca41bf92082e6d6522ddf0bebd14e838b and verifies a 23,055,929-byte CSV with SHA-256 113ccee4c28f5c3bbaaca974cd164b9280b7d4c39e53b745443b28eea05e03dd. Lium capture sidecars retain the source URL, receipt time, source generation time, byte count and hash. The latest receipt time is 2026-12-11T16:00:57.240Z. [1-2]

Cleaning and conflict handling

The parsers validate positive GPU counts, nonnegative finite prices, decimal bounds, supported currency codes, positive workload GPU requests and durations, and HP/Spot priority values. They reject conflicting duplicates instead of silently overwriting them. Workload imports run atomically. Re-importing the same source retains the original identities and timestamps. [2]

A per-node rental price is divided by the valid GPU count to obtain USD per GPU-hour. Inconsistent per-node and per-GPU amounts reject the capture. Unknown availability remains SQL NULL. A changed native GPU label, exact model, GPU count, rental mode or region creates another offer revision, preserving older observations. [2]

Entity resolution and overlap

Only reviewed aliases for NVIDIA A100 SXM4 80GB connect the sources initially. A generic A100, PCIe model or another memory size does not qualify. The 169,020 A100-SXM4-80GB jobs have a possible exact identity match in the observed rental data. This is 36.20% of all jobs, calculated as 169,020 / 466,867. It does not establish availability or a usable quote. Other native labels remain present and unmapped. [1-2]

Interpretation limits

Workload times are relative seconds, without verified alignment to rental capture dates. Cost calculations therefore represent saved-price scenarios. They assume gpu_request is a whole-job quantity and do not multiply workers. Trace Spot is workload priority, separate from rental mode. The schema lacks minimum billing and available physical quantity. Two snapshots provide sparse history, and the rental dataset remains below the course's 100,000-row recommendation. [1-2, 6]


---


3. Relational design and normalization



[ER diagram: providers ← rental_offers ← rental_observations; gpu_models ← rental_offers; gpu_models ← workload_gpu_types ← workload_jobs]

| Relation | Rows | Candidate key(s) |

| --- | --- | --- |

| providers | 1 | provider_id; name |

| gpu_models | 1 | gpu_model_id; name |

| rental_offers | 1,026 | offer_id; (source_name, source_offer_id, revision) |

| rental_observations | 1,335 | (offer_id, observed_at) |

| workload_gpu_types | 6 | native_gpu_name |

| workload_jobs | 466,867 | job_id |

Normalization argument: the intended dependency in each relation is its candidate key determining all remaining attributes. A provider or exact GPU name identifies one entity. An offer revision identifies one stored configuration. An observation key identifies one quote at one capture. A native trace label identifies its reviewed mapping. A job ID identifies its workload facts. Attributes are atomic, and the stated nontrivial dependencies have candidate-key determinants, satisfying BCNF and therefore 3NF. [2, 4]

This proof concerns intended business dependencies, not accidental constants in one dataset. If a future source model makes source_name permanently determine provider_id or adds source-only attributes, those dependencies require a source relation. Mapping history likewise requires a separate temporal model. The current constraints enforce keys and references but cannot by themselves prove every semantic dependency. [4]


---


4. Query design: demand, coverage and exposure



Q5: summarize workload demand

Q5 groups jobs by native GPU type and trace priority, joins reviewed hardware metadata, and calculates job counts, participating organizations, mean requested GPUs, mean duration, the 95th-percentile duration and scenario GPU-hours. The UI lets a user inspect which hardware and priority groups drive demand. The metric preserves the explicit whole-job request assumption. [4]

```sql
SUM(gpu_request * duration_seconds / 3600.0)
PERCENTILE_CONT(0.95) WITHIN GROUP (ORDER BY duration_seconds)
```

Q7: retain uncovered demand

Q7 selects each source's latest stored capture, restricts offers to the latest revision, exact identity, USD pricing and explicit availability, and aggregates those quotes by GPU. It separately groups workload demand by organization and native type. A LEFT JOIN retains every demand group. Aggregating before the join prevents a workload group from multiplying once for every rental quote. The query reports matched jobs and GPU-hours, unmapped labels, mapped types without available quotes, and a universal coverage check. [4]

```sql
FROM demand_by_type d
LEFT JOIN market_by_gpu m ON m.gpu_model_id = d.gpu_model_id
BOOL_AND(m.gpu_model_id IS NOT NULL)
```

Q8: price exposure and concentration

Q8 calculates the lowest, median and highest matching quote for each exact GPU. It computes per-job cost under those rates, then uses ROW_NUMBER and a partitioned COUNT to rank priced jobs within each organization. Aggregation calculates each cost scenario, the 95th-percentile job cost, and the share of spending attributable to the most expensive 10% of priced jobs. A separate total-job branch and final LEFT JOIN retain organizations with no eligible prices. A NULL cost means unpriced. Optional quote_scope=recorded uses real latest saved prices regardless of reported stock, so it represents a price scenario without an availability claim. [4]

```sql
ROW_NUMBER() OVER (PARTITION BY organization_id
  ORDER BY lowest_cost DESC, job_id) AS cost_rank
SUM(lowest_cost) FILTER (WHERE cost_rank <= CEIL(priced_jobs * 0.10))
```

The optimized Q8 marks job_scenarios NOT MATERIALIZED. PostgreSQL can plan its priced-job and total-job uses independently and push filters into each branch. The benchmark verifies output equivalence and preserves the original SQL. [5]


---


5. Query design: mode comparison and allocation



Q9: compare the same job population

Q9 computes the lowest available spot and on-demand rental rates for each exact GPU. It groups workload demand by organization and native type, joins the two rates, and marks whether both modes are present. Cost and savings calculations use only that common comparable population. Separate counters preserve spot-only, on-demand-only and neither-mode jobs. BOOL_AND checks complete mode coverage, and an array explains missing types. [4]

```sql
spot_rate IS NOT NULL AND on_demand_rate IS NOT NULL AS both_modes
SUM(gpu_hours * spot_rate) FILTER (WHERE both_modes)
SUM(gpu_hours * on_demand_rate) FILTER (WHERE both_modes)
```

Using the same population prevents an apparent saving caused simply by omitting expensive jobs from one mode. Trace priority remains independent of rental pricing mode. The comparison does not model spot interruption or retry cost. [4]

Q10: recursive budget shortlist

Q10 selects jobs with an eligible exact available USD quote and calculates each job's cheapest scenario cost. Within each organization, it ranks HP jobs first and then uses relative submission time and job ID. A second ordering interleaves organizations by queue position, giving them a deterministic round-robin turn. [4]

A recursive CTE carries cumulative selected cost and a JSONB map of spending by organization. For each candidate it tests the total budget and the organization's allowed fraction of that budget. A selected job updates both states. A skipped job changes neither balance. The default inputs are a $1,000 budget, a 25% organization cap and at most 500 candidates. [4]

```sql
CASE
 WHEN spent_usd + scenario_cost > budget_usd THEN 'total_budget'
 WHEN organization_spent + scenario_cost >
      budget_usd * organization_budget_fraction THEN 'organization_cap'
 ELSE 'selected'
END
```

This is a greedy cost shortlist rather than an optimal schedule. It does not reserve hardware or enforce simultaneous capacity. In the available-quote benchmark, Q10 returns zero eligible candidates. The optional recorded-price scope deliberately uses real latest saved quotes regardless of stock status, allowing cost-only allocation scenarios. On 500 real eligible candidates, the original query times out at 30 seconds. Explicitly materializing the sorted candidate shortlist reduces the completed median to 943.324 ms. All 500 decisions agree with an independent exact-decimal reference, including 63 selected jobs. Synthetic test fixtures remain separate from real demo data. [4-5]

Remaining queries

Q1 provides saved listing search, Q2 reviews hardware, Q3 summarizes providers, Q4 calculates offer history with LAG, and Q6 aggregates organization demand. Complete executable SQL for all ten queries appears in Appendix A. [4]


---


6. Measured query performance



Benchmark environment: PostgreSQL 17.6, Node.js v24.24.0, Linux x64, Intel Xeon Platinum 8573C host with 9 logical CPUs exposed to the process. Inputs contain 466,867 jobs, 1,026 offer revisions and 1,335 observations from two captures. The run records a stable transaction snapshot, one warmup and seven measured repetitions per case. Q7-Q9 use default available-quote scope. Q10 uses recorded-price scope with a $1,000 budget, 25% organization cap and 500 eligible candidates. Completed values are medians of client-observed database query duration. The Q10 baseline is a timeout lower bound, not a completed median. It does not measure browser rendering or a cache hit. PostgreSQL and OS caches remain warm. [5]

| Case | Before ms | After ms | Change |

| --- | --- | --- | --- |

| Q07 available | 439.974 | 291.562 | 1.51x |

| Q08 available | 935.202 | 70.210 | 13.32x |

| Q09 available | 387.867 | 300.929 | 1.29x |

| Q10 recorded (500) | >30,000 (timeout) | 943.324 | >31.80x |

Indexing

Two covering workload indexes support organization/native-type filters and native-type/priority grouping. Included columns provide needed request, duration and priority values without requiring every heap tuple when the visibility map permits an index-only scan. Index maintenance consumes storage and slows future writes. Full-table aggregation can still favor a sequential scan. Q5-all changed from 1,116.877 to 1,148.280 ms, a 2.8% regression, so indexing did not improve every case. [5]

Query restructuring

Q8 uses NOT MATERIALIZED for job_scenarios. The planner can independently optimize the totals branch and priced-job branch, avoiding a large shared intermediate when eligible quotes are empty. Q8-all improves 13.32x in this measured case. With future quote coverage, duplicated work may change the tradeoff. The original and optimized SQL remain in the repository. [5]

Q10 benefits from the opposite choice: MATERIALIZED candidates computes its expensive sorted shortlist once and reuses it during recursion. The original 500-candidate query hit the 30,000 ms SQL timeout. The optimized median is 943.324 ms, giving a speedup lower bound greater than 31.80x. [5]

Filter selectivity and cache semantics

Organization 14 has 27 jobs and was selected by median organization size, not by best speedup. Q7 falls from 33.910 to 2.732 ms, Q8 from 886.140 to 3.123 ms, and Q9 from 40.600 to 2.481 ms. These results apply to that input. The response cache can eliminate SQL for repeated requests within its bounded lifetime. HTTP cache-hit timing must be reported separately, together with the expiry policy. [5]

Q7-Q9 before/after hashes match. Original and optimized Q10 match for three candidates, and all 500 optimized decisions match an independent exact-decimal reference. Full runs and plans remain available. The separate empty available-mode Q10 comparison (3.733 to 3.044 ms) is not comparable to the populated recorded-price scenario. One query demonstrates a baseline above 15 seconds; two such queries have not been established. [5-6]


---


7. HTTP response caching



Both sides below use optimized SQL and the same populated database. One local HTTP server bypasses caching, and the other uses a bounded 30-second response cache. Each case receives one warmup and seven measured repetitions. Every measured cached response is a verified HIT with an identical JSON hash. Durations include the localhost HTTP response and JSON parsing, while excluding browser rendering and external network delay. [5]

| Feature and quote scope | Rows | Uncached ms | Cache HIT ms |

| --- | --- | --- | --- |

| Q01 rental market | 100 | 13.231 | 3.857 |

| Q02 exact GPU catalog | 1 | 8.172 | 2.527 |

| Q03 provider summary | 1 | 8.363 | 2.907 |

| Q04 observed offer history | 2 | 2.743 | 1.146 |

| Q05 workload summary | 12 | 1437.441 | 2.119 |

| Q06 organization demand | 84 | 451.744 | 2.442 |

| Q07 available-quote coverage | 84 | 447.150 | 4.101 |

| Q08 available-quote cost scenario | 84 | 82.231 | 0.907 |

| Q09 available-quote mode comparison | 84 | 442.480 | 2.424 |

| Q10 available-quote budget scenario | 0 | 5.350 | 1.593 |

| Q07 recorded-price coverage | 84 | 364.881 | 1.554 |

| Q08 recorded-price cost scenario | 84 | 1577.635 | 0.912 |

| Q09 recorded-price mode comparison | 84 | 501.185 | 1.240 |

| Q10 recorded-price budget scenario (500 candidates) | 500 | 944.180 | 2.807 |

A cache HIT skips SQL. A changed filter, process restart, expired TTL or explicit no-cache request executes the database path again. The cache bounds entries and serialized bytes, and only caches successful read-only responses. New captures can remain invisible until expiry or bypass. This makes the latency/freshness tradeoff explicit. [3, 5]

Recorded-price Q10 returns 500 decisions, including 63 selected jobs. Its optimized uncached HTTP median is 944.180 ms, distinct from the 943.324 ms database-only request median. The cached HTTP median is 2.807 ms. Neither result establishes live availability or rentable quantity. [5]


---


8. Challenges, validation and limitations



Challenges and design responses

Source naming ambiguity required explicit entity resolution. Quote fan-out required demand aggregation before cross-source joins. Conflicting replays required atomic ingestion with identity/value checks. Offer configuration changes required immutable observation history tied to a revision. The browser must retain the distinction between missing, zero, unavailable and unknown values. [2-4]

Validation

The final Linux run passes all 50 automated tests with zero failures and zero skips, including the full pinned workload import, replay and conflict checks. Integration tests use disposable schemas rather than the shared project database. The full workload test uses the pinned source file. The optimization test checks that original and rewritten Q8 agree on priced, unpriced, unknown-mapping and zero-price cases. Benchmark equality hashes and full plans provide additional evidence on the populated dataset. The current browser receipt records 11 checks with no page errors, including all ten features, filters, offer history, scope changes, budget edits, pagination, query details and CSV export. A 390-pixel mobile layout check reports no page overflow. [2, 5]

The application targets Windows and macOS through Node and Docker-based local setup. The current benchmark executes on Linux. A successful Linux run does not establish execution on either desktop OS. Use the repository's platform test matrix and repeat the documented setup on each target OS before claiming verified compatibility. [5]

Remaining scope limits

The rental dataset contains 1,335 observations and remains below the recommended scale. Two captures do not establish a long-term trend. Only one reviewed exact GPU identity currently connects the datasets. The measured available-quote subset yields no eligible budget candidates, so several scenario costs remain unpriced. Recorded-price mode expands scenario coverage using genuine saved quotes while explicitly making no availability claim. Minimum billing, free GPU quantity, concurrency and interruption risk are outside this schema. Broader reviewed mapping and additional genuine captures would make these analyses more informative. [1-2]

Code provenance and AI assistance

Existing data documentation states that parsers and source constants adapt work from the earlier dalessioso/cis-5500 implementation at e9ca6fe for this six-table schema. Codex assisted implementation and automated checks. For this final sprint, AI assistance also produced browser UI, server integration, portability scripts, benchmark tooling, presentation material and this report draft. The team must review the code, confirm attribution and individual contributions, and explain the submitted behavior. [2, 6]

Reproduction and submission

Use the root README to install dependencies, configure an ignored .env, start a new isolated database, import the pinned workload and both committed capture/sidecar pairs, and launch the app. Preserve source receipts and the benchmark JSON. The final submission needs a current repository accessible to the mentor, a clean code ZIP if requested, the final report, and a narrated 2-4 minute recording on Penn Google Drive shared to the University of Pennsylvania. The live Zoom slot uses the slides and running app. [6]

Final submission checks: complete the group roster and contributions; record target-platform test results; verify mentor repository access and Penn video sharing.


---


Appendix A. Complete application SQL



These are the ten executable query files present in the application checkout when this report was built. The main report explains Q5 and Q7-Q10 in detail. SQL formatting is condensed only for the report; the repository files remain the authoritative executable source.

01_rental_prices.sql

```sql
-- List each offer's newest revision and latest recorded quote, keeping unknown values.
-- Configuration cost assumes the per-GPU hourly price applies to every GPU in the offer.
SELECT o.offer_id, p.name AS provider, COALESCE(g.name, o.native_gpu_name) AS gpu,
       g.vram_gb, o.gpu_count, o.rental_mode, o.region,
       r.price_per_gpu_hour,
       r.price_per_gpu_hour * o.gpu_count AS price_per_config_hour,
       r.currency, r.available AS reported_available, r.observed_at,
       r.source_updated_at, o.source_name, o.source_url
FROM rental_offers o
JOIN providers p ON p.provider_id = o.provider_id
LEFT JOIN gpu_models g ON g.gpu_model_id = o.gpu_model_id
LEFT JOIN rental_observations r ON r.offer_id = o.offer_id
    AND r.observed_at = (
        SELECT MAX(observed_at) FROM rental_observations
        WHERE offer_id = o.offer_id
    )
WHERE o.revision = (
    SELECT MAX(revision) FROM rental_offers
    WHERE source_name = o.source_name AND source_offer_id = o.source_offer_id
)
ORDER BY r.currency NULLS LAST, r.price_per_gpu_hour NULLS LAST, o.offer_id;
```


---


02_gpu_catalog.sql

```sql
-- Summarize each GPU's newest listing revisions and latest recorded USD quotes.
SELECT g.gpu_model_id, g.name, g.vram_gb,
       COUNT(o.offer_id) AS listing_count,
       COUNT(DISTINCT o.provider_id) AS provider_count,
       MIN(CASE WHEN r.currency = 'USD' THEN r.price_per_gpu_hour END)
           AS lowest_recorded_usd_per_gpu_hour,
       MAX(r.observed_at) AS last_observed_at
FROM gpu_models g
LEFT JOIN rental_offers o ON o.gpu_model_id = g.gpu_model_id
    AND o.revision = (
        SELECT MAX(revision) FROM rental_offers
        WHERE source_name = o.source_name AND source_offer_id = o.source_offer_id
    )
LEFT JOIN rental_observations r ON r.offer_id = o.offer_id
    AND r.observed_at = (
        SELECT MAX(observed_at) FROM rental_observations
        WHERE offer_id = o.offer_id
    )
GROUP BY g.gpu_model_id, g.name, g.vram_gb
ORDER BY g.name, g.gpu_model_id;
```


---


03_provider_summary.sql

```sql
-- Summarize newest listings and their last reported availability for each provider.
SELECT p.provider_id, p.name, p.website,
       COUNT(o.offer_id) AS listing_count,
       COUNT(DISTINCT o.gpu_model_id) AS matched_gpu_models,
       COUNT(CASE WHEN r.available IS TRUE THEN 1 END) AS reported_available_offers,
       COUNT(CASE WHEN r.available IS FALSE THEN 1 END) AS reported_unavailable_offers,
       COUNT(CASE WHEN o.offer_id IS NOT NULL AND r.available IS NULL THEN 1 END)
           AS availability_unknown_offers,
       MIN(CASE WHEN r.currency = 'USD' THEN r.price_per_gpu_hour END)
           AS lowest_recorded_usd_per_gpu_hour,
       MAX(r.observed_at) AS last_observed_at
FROM providers p
LEFT JOIN rental_offers o ON o.provider_id = p.provider_id
    AND o.revision = (
        SELECT MAX(revision) FROM rental_offers
        WHERE source_name = o.source_name AND source_offer_id = o.source_offer_id
    )
LEFT JOIN rental_observations r ON r.offer_id = o.offer_id
    AND r.observed_at = (
        SELECT MAX(observed_at) FROM rental_observations
        WHERE offer_id = o.offer_id
    )
GROUP BY p.provider_id, p.name, p.website
ORDER BY p.name, p.provider_id;
```


---


04_offer_history.sql

```sql
-- Show recorded price changes within each offer revision, comparing matching currencies only.
WITH history AS (
    SELECT r.*,
           LAG(price_per_gpu_hour) OVER (PARTITION BY offer_id ORDER BY observed_at) AS previous_price,
           LAG(currency) OVER (PARTITION BY offer_id ORDER BY observed_at) AS previous_currency,
           LAG(observed_at) OVER (PARTITION BY offer_id ORDER BY observed_at) AS previous_observed_at
    FROM rental_observations r
)
SELECT h.offer_id, p.name AS provider, COALESCE(g.name, o.native_gpu_name) AS gpu,
       o.revision, o.gpu_count, o.rental_mode, o.region,
       h.observed_at, h.previous_observed_at, h.price_per_gpu_hour, h.currency,
       h.available AS reported_available,
       CASE WHEN h.currency = h.previous_currency AND h.previous_price > 0
            THEN 100.0 * (h.price_per_gpu_hour - h.previous_price) / h.previous_price
       END AS price_change_pct,
       h.source_updated_at, o.source_name, o.source_url
FROM history h
JOIN rental_offers o ON o.offer_id = h.offer_id
JOIN providers p ON p.provider_id = o.provider_id
LEFT JOIN gpu_models g ON g.gpu_model_id = o.gpu_model_id
ORDER BY h.offer_id, h.observed_at;
```


---


05_workload_summary.sql

```sql
-- Smaller query: summarize trace demand by native GPU label and job priority.
-- GPU-hours assume gpu_request is the whole-job request; workers are not multiplied.
SELECT j.native_gpu_name,
       g.name AS exact_gpu_model,
       j.job_type AS trace_priority,
       COUNT(*) AS jobs,
       COUNT(DISTINCT j.organization_id) AS organizations,
       ROUND(AVG(j.gpu_request), 4) AS mean_requested_gpus,
       ROUND(AVG(j.duration_seconds) / 3600.0, 4) AS mean_duration_hours,
       ROUND((PERCENTILE_CONT(0.95) WITHIN GROUP
           (ORDER BY j.duration_seconds) / 3600.0)::numeric, 4) AS p95_duration_hours,
       ROUND(SUM(j.gpu_request * j.duration_seconds / 3600.0), 4)
           AS scenario_requested_gpu_hours
FROM workload_jobs j
JOIN workload_gpu_types t ON t.native_gpu_name = j.native_gpu_name
LEFT JOIN gpu_models g ON g.gpu_model_id = t.gpu_model_id
GROUP BY j.native_gpu_name, g.name, j.job_type
ORDER BY scenario_requested_gpu_hours DESC, j.native_gpu_name, j.job_type;
```


---


06_organization_demand.sql

```sql
-- Smaller query: compare organizations' workload volume, priority mix and demand.
-- GPU-hours assume gpu_request is the whole-job request; trace times are relative seconds.
SELECT organization_id,
       COUNT(*) AS jobs,
       COUNT(*) FILTER (WHERE job_type = 'HP') AS hp_jobs,
       COUNT(*) FILTER (WHERE job_type = 'Spot') AS spot_priority_jobs,
       COUNT(DISTINCT native_gpu_name) AS native_gpu_types,
       ROUND(SUM(gpu_request * duration_seconds / 3600.0), 4)
           AS scenario_requested_gpu_hours,
       ROUND(AVG(worker_count), 2) AS mean_workers,
       MIN(submit_time_seconds) AS first_submit_relative_seconds,
       MAX(submit_time_seconds) AS last_submit_relative_seconds
FROM workload_jobs
GROUP BY organization_id
ORDER BY scenario_requested_gpu_hours DESC, organization_id;
```


---


07_workload_market_coverage.sql

```sql
-- Complex query: which organizations have an observed rental match for all their GPU types,
-- and how much job demand remains uncovered? Aggregate before joining to avoid fan-out.
-- A match means exact hardware + priced USD quote + explicitly available in that source's
-- latest stored capture. It does not establish quantity feasibility or live availability.
-- GPU-hours assume gpu_request is the whole-job request; workers are not multiplied.
WITH latest_captures AS (
    SELECT o.source_name, MAX(r.observed_at) AS observed_at
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    GROUP BY o.source_name
), market_by_gpu AS (
    SELECT o.gpu_model_id,
           COUNT(*) AS quoted_offers,
           COUNT(DISTINCT p.provider_id) AS quoted_providers
    FROM rental_offers o
    JOIN providers p ON p.provider_id = o.provider_id
    JOIN rental_observations r ON r.offer_id = o.offer_id
    JOIN latest_captures c
      ON c.source_name = o.source_name AND c.observed_at = r.observed_at
    WHERE o.gpu_model_id IS NOT NULL
      AND r.available IS TRUE
      AND r.currency = 'USD'
      AND r.price_per_gpu_hour IS NOT NULL
      AND o.revision = (
          SELECT MAX(x.revision) FROM rental_offers x
          WHERE x.source_name = o.source_name AND x.source_offer_id = o.source_offer_id
      )
    GROUP BY o.gpu_model_id
), demand_by_type AS (
    SELECT j.organization_id, j.native_gpu_name, t.gpu_model_id,
           COUNT(*) AS jobs,
           SUM(j.gpu_request * j.duration_seconds / 3600.0) AS gpu_hours
    FROM workload_jobs j
    JOIN workload_gpu_types t ON t.native_gpu_name = j.native_gpu_name
    GROUP BY j.organization_id, j.native_gpu_name, t.gpu_model_id
)
SELECT d.organization_id,
       SUM(d.jobs)::bigint AS total_jobs,
       COALESCE(SUM(d.jobs) FILTER (WHERE m.gpu_model_id IS NOT NULL), 0)::bigint
           AS matched_jobs,
       ROUND(100.0 * COALESCE(SUM(d.jobs) FILTER (WHERE m.gpu_model_id IS NOT NULL), 0)
           / NULLIF(SUM(d.jobs), 0), 2) AS matched_job_pct,
       ROUND(SUM(d.gpu_hours), 4) AS scenario_total_gpu_hours,
       ROUND(100.0 * COALESCE(SUM(d.gpu_hours)
           FILTER (WHERE m.gpu_model_id IS NOT NULL), 0)
           / NULLIF(SUM(d.gpu_hours), 0), 2) AS matched_gpu_hour_pct,
       BOOL_AND(m.gpu_model_id IS NOT NULL) AS all_requested_types_have_a_quote,
       ARRAY_AGG(d.native_gpu_name ORDER BY d.native_gpu_name)
           FILTER (WHERE d.gpu_model_id IS NULL) AS unmapped_native_gpu_types,
       ARRAY_AGG(d.native_gpu_name ORDER BY d.native_gpu_name)
           FILTER (WHERE d.gpu_model_id IS NOT NULL AND m.gpu_model_id IS NULL)
           AS mapped_types_without_available_usd_quotes,
       MIN(m.quoted_offers) FILTER (WHERE m.gpu_model_id IS NOT NULL)
           AS fewest_offers_for_a_matched_type,
       MIN(m.quoted_providers) FILTER (WHERE m.gpu_model_id IS NOT NULL)
           AS fewest_providers_for_a_matched_type
FROM demand_by_type d
LEFT JOIN market_by_gpu m ON m.gpu_model_id = d.gpu_model_id
GROUP BY d.organization_id
ORDER BY matched_job_pct, total_jobs DESC, d.organization_id;
```


---


08_organization_price_exposure.sql

```sql
-- Complex query: compare organizations' cheapest, median-quote and highest-quote cost
-- scenarios, and measure how concentrated cheapest-scenario spending is in their top 10% jobs.
-- Prices come from each source's latest stored capture, not the historical job's execution date.
-- gpu_request is assumed to be the whole-job request. Fractional requests are priced linearly;
-- worker multiplication, minimum billing, quantity constraints and other charges are excluded.
WITH latest_captures AS (
    SELECT o.source_name, MAX(r.observed_at) AS observed_at
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    GROUP BY o.source_name
), rates AS (
    SELECT o.gpu_model_id,
           MIN(r.price_per_gpu_hour) AS lowest_rate,
           (PERCENTILE_CONT(0.5) WITHIN GROUP
               (ORDER BY r.price_per_gpu_hour))::numeric AS median_rate,
           MAX(r.price_per_gpu_hour) AS highest_rate
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    JOIN latest_captures c
      ON c.source_name = o.source_name AND c.observed_at = r.observed_at
    WHERE o.gpu_model_id IS NOT NULL
      AND r.available IS TRUE
      AND r.currency = 'USD'
      AND r.price_per_gpu_hour IS NOT NULL
      AND o.revision = (
          SELECT MAX(x.revision) FROM rental_offers x
          WHERE x.source_name = o.source_name AND x.source_offer_id = o.source_offer_id
      )
    GROUP BY o.gpu_model_id
), job_scenarios AS NOT MATERIALIZED (
    SELECT j.job_id, j.organization_id,
           j.gpu_request * j.duration_seconds / 3600.0 * r.lowest_rate AS lowest_cost,
           j.gpu_request * j.duration_seconds / 3600.0 * r.median_rate AS median_quote_cost,
           j.gpu_request * j.duration_seconds / 3600.0 * r.highest_rate AS highest_cost
    FROM workload_jobs j
    JOIN workload_gpu_types t ON t.native_gpu_name = j.native_gpu_name
    LEFT JOIN rates r ON r.gpu_model_id = t.gpu_model_id
), ranked_priced_jobs AS (
    SELECT s.*,
           ROW_NUMBER() OVER (PARTITION BY organization_id
               ORDER BY lowest_cost DESC, job_id) AS cost_rank,
           COUNT(*) OVER (PARTITION BY organization_id) AS priced_jobs
    FROM job_scenarios s
    WHERE lowest_cost IS NOT NULL
), cost_summary AS (
    SELECT organization_id,
           COUNT(*) AS priced_jobs,
           SUM(lowest_cost) AS lowest_total,
           SUM(median_quote_cost) AS median_quote_total,
           SUM(highest_cost) AS highest_total,
           (PERCENTILE_CONT(0.95) WITHIN GROUP
               (ORDER BY lowest_cost))::numeric AS p95_job_cost,
           SUM(lowest_cost) FILTER (WHERE cost_rank <= CEIL(priced_jobs * 0.10))
               AS top_tenth_cost
    FROM ranked_priced_jobs
    GROUP BY organization_id
), organization_totals AS (
    SELECT organization_id, COUNT(*) AS total_jobs
    FROM job_scenarios
    GROUP BY organization_id
)
SELECT t.organization_id, t.total_jobs,
       COALESCE(c.priced_jobs, 0) AS priced_jobs,
       t.total_jobs - COALESCE(c.priced_jobs, 0) AS unpriced_jobs,
       ROUND(100.0 * COALESCE(c.priced_jobs, 0) / t.total_jobs, 2) AS priced_job_pct,
       ROUND(c.lowest_total, 2) AS lowest_quote_scenario_usd,
       ROUND(c.median_quote_total, 2) AS median_quote_scenario_usd,
       ROUND(c.highest_total, 2) AS highest_quote_scenario_usd,
       ROUND(c.highest_total - c.lowest_total, 2) AS quote_spread_scenario_usd,
       ROUND(c.p95_job_cost, 2) AS p95_lowest_quote_job_usd,
       ROUND(100.0 * c.top_tenth_cost / NULLIF(c.lowest_total, 0), 2)
           AS top_10_pct_jobs_share_of_scenario_spend_pct
FROM organization_totals t
LEFT JOIN cost_summary c ON c.organization_id = t.organization_id
ORDER BY c.lowest_total DESC NULLS LAST, t.organization_id;
```


---


09_spot_on_demand_comparison.sql

```sql
-- Complex query: compare spot and on-demand scenarios on the SAME matched workload subset,
-- while exposing organizations' mode-specific coverage gaps instead of dropping them.
-- Trace job_type is priority, not rental mode. Spot interruption/retry risk is not modeled.
-- Latest stored available USD quotes, exact GPU mapping, whole-job gpu_request assumption;
-- no worker multiplication, quantity/billing feasibility claim or historical spending claim.
WITH latest_captures AS (
    SELECT o.source_name, MAX(r.observed_at) AS observed_at
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    GROUP BY o.source_name
), mode_rates AS (
    SELECT o.gpu_model_id,
           MIN(r.price_per_gpu_hour) FILTER (WHERE o.rental_mode = 'spot') AS spot_rate,
           MIN(r.price_per_gpu_hour) FILTER (WHERE o.rental_mode = 'on-demand')
               AS on_demand_rate
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    JOIN latest_captures c
      ON c.source_name = o.source_name AND c.observed_at = r.observed_at
    WHERE o.gpu_model_id IS NOT NULL
      AND r.available IS TRUE
      AND r.currency = 'USD'
      AND r.price_per_gpu_hour IS NOT NULL
      AND o.revision = (
          SELECT MAX(x.revision) FROM rental_offers x
          WHERE x.source_name = o.source_name AND x.source_offer_id = o.source_offer_id
      )
    GROUP BY o.gpu_model_id
), demand AS (
    SELECT j.organization_id, j.native_gpu_name, t.gpu_model_id,
           COUNT(*) AS jobs,
           SUM(j.gpu_request * j.duration_seconds / 3600.0) AS gpu_hours
    FROM workload_jobs j
    JOIN workload_gpu_types t ON t.native_gpu_name = j.native_gpu_name
    GROUP BY j.organization_id, j.native_gpu_name, t.gpu_model_id
), comparison AS (
    SELECT d.*, r.spot_rate, r.on_demand_rate,
           r.spot_rate IS NOT NULL AND r.on_demand_rate IS NOT NULL AS both_modes
    FROM demand d
    LEFT JOIN mode_rates r ON r.gpu_model_id = d.gpu_model_id
), organization_comparison AS (
    SELECT organization_id,
           SUM(jobs)::bigint AS total_jobs,
           COALESCE(SUM(jobs) FILTER (WHERE both_modes), 0)::bigint AS comparable_jobs,
           COALESCE(SUM(jobs) FILTER
               (WHERE spot_rate IS NOT NULL AND on_demand_rate IS NULL), 0)::bigint
               AS spot_only_jobs,
           COALESCE(SUM(jobs) FILTER
               (WHERE spot_rate IS NULL AND on_demand_rate IS NOT NULL), 0)::bigint
               AS on_demand_only_jobs,
           COALESCE(SUM(jobs) FILTER
               (WHERE spot_rate IS NULL AND on_demand_rate IS NULL), 0)::bigint
               AS jobs_with_neither_mode,
           BOOL_AND(both_modes) AS both_modes_cover_every_requested_type,
           SUM(gpu_hours * spot_rate) FILTER (WHERE both_modes) AS comparable_spot_cost,
           SUM(gpu_hours * on_demand_rate) FILTER (WHERE both_modes)
               AS comparable_on_demand_cost,
           ARRAY_AGG(native_gpu_name ORDER BY native_gpu_name)
               FILTER (WHERE NOT both_modes) AS types_missing_a_comparable_mode
    FROM comparison
    GROUP BY organization_id
)
SELECT organization_id, total_jobs, comparable_jobs,
       ROUND(100.0 * comparable_jobs / total_jobs, 2) AS comparable_job_pct,
       spot_only_jobs, on_demand_only_jobs, jobs_with_neither_mode,
       both_modes_cover_every_requested_type, types_missing_a_comparable_mode,
       ROUND(comparable_spot_cost, 2) AS comparable_spot_scenario_usd,
       ROUND(comparable_on_demand_cost, 2) AS comparable_on_demand_scenario_usd,
       ROUND(comparable_on_demand_cost - comparable_spot_cost, 2)
           AS spot_savings_scenario_usd,
       ROUND(100.0 * (comparable_on_demand_cost - comparable_spot_cost)
           / NULLIF(comparable_on_demand_cost, 0), 2) AS spot_savings_pct
FROM organization_comparison
ORDER BY spot_savings_scenario_usd DESC NULLS LAST, organization_id;
```


---


10_budget_allocation_scenario.sql

```sql
-- Complex query: simulate a deterministic round-robin job shortlist under a total budget
-- and a per-organization spending cap. Skipped jobs do not consume either budget.
-- Within each organization: HP first, then relative submit time, then job ID.
-- This is a greedy COST-ONLY scenario, not an optimal scheduler or a reservation of GPUs.
-- Each job uses its cheapest exact-GPU available USD quote in the source's latest stored
-- capture, assumes gpu_request is whole-job demand, and ignores workers, billing minimums,
-- concurrent capacity, retry risk and other charges. It is not historical expenditure.
-- Edit params below. The first 500 eligible candidates are considered by default.
WITH RECURSIVE params AS (
    SELECT 1000.00::numeric AS budget_usd,
           0.25::numeric AS organization_budget_fraction,
           500::bigint AS candidate_limit
), latest_captures AS (
    SELECT o.source_name, MAX(r.observed_at) AS observed_at
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    GROUP BY o.source_name
), rates AS (
    SELECT o.gpu_model_id, MIN(r.price_per_gpu_hour) AS lowest_rate
    FROM rental_offers o
    JOIN rental_observations r ON r.offer_id = o.offer_id
    JOIN latest_captures c
      ON c.source_name = o.source_name AND c.observed_at = r.observed_at
    WHERE o.gpu_model_id IS NOT NULL
      AND r.available IS TRUE
      AND r.currency = 'USD'
      AND r.price_per_gpu_hour IS NOT NULL
      AND o.revision = (
          SELECT MAX(x.revision) FROM rental_offers x
          WHERE x.source_name = o.source_name AND x.source_offer_id = o.source_offer_id
      )
    GROUP BY o.gpu_model_id
), organization_queues AS (
    SELECT j.job_id, j.organization_id, g.name AS gpu_model,
           j.gpu_request * j.duration_seconds / 3600.0 * r.lowest_rate AS scenario_cost,
           ROW_NUMBER() OVER (PARTITION BY j.organization_id
               ORDER BY CASE WHEN j.job_type = 'HP' THEN 0 ELSE 1 END,
                        j.submit_time_seconds, j.job_id) AS organization_position
    FROM workload_jobs j
    JOIN workload_gpu_types t ON t.native_gpu_name = j.native_gpu_name
    JOIN gpu_models g ON g.gpu_model_id = t.gpu_model_id
    JOIN rates r ON r.gpu_model_id = g.gpu_model_id
), ordered_candidates AS (
    SELECT q.*,
           ROW_NUMBER() OVER (ORDER BY organization_position, organization_id, job_id)
               AS position
    FROM organization_queues q
), candidates AS MATERIALIZED (
    SELECT c.*
    FROM ordered_candidates c
    CROSS JOIN params p
    WHERE c.position <= p.candidate_limit
      AND p.budget_usd >= 0
      AND p.organization_budget_fraction BETWEEN 0 AND 1
      AND p.candidate_limit > 0
), allocation AS (
    SELECT 0::bigint AS position,
           NULL::text AS job_id, NULL::text AS organization_id, NULL::text AS gpu_model,
           NULL::numeric AS scenario_cost,
           0::numeric AS spent_usd,
           '{}'::jsonb AS organization_spend,
           FALSE AS selected,
           'start'::text AS decision
    UNION ALL
    SELECT c.position, c.job_id, c.organization_id, c.gpu_model, c.scenario_cost,
           a.spent_usd + CASE WHEN d.decision = 'selected' THEN c.scenario_cost ELSE 0 END,
           CASE WHEN d.decision = 'selected'
                THEN JSONB_SET(a.organization_spend, ARRAY[c.organization_id],
                    TO_JSONB(s.organization_spent + c.scenario_cost), TRUE)
                ELSE a.organization_spend END,
           d.decision = 'selected',
           d.decision
    FROM allocation a
    JOIN candidates c ON c.position = a.position + 1
    CROSS JOIN params p
    CROSS JOIN LATERAL (
        SELECT COALESCE((a.organization_spend ->> c.organization_id)::numeric, 0)
            AS organization_spent
    ) s
    CROSS JOIN LATERAL (
        SELECT CASE
            WHEN a.spent_usd + c.scenario_cost > p.budget_usd THEN 'total_budget'
            WHEN s.organization_spent + c.scenario_cost
                > p.budget_usd * p.organization_budget_fraction THEN 'organization_cap'
            ELSE 'selected'
        END AS decision
    ) d
)
SELECT a.position, a.job_id, a.organization_id, a.gpu_model,
       ROUND(a.scenario_cost, 2) AS scenario_cost_usd,
       a.selected, a.decision,
       ROUND(a.spent_usd, 2) AS cumulative_selected_cost_usd,
       ROUND(p.budget_usd - a.spent_usd, 2) AS remaining_budget_usd,
       ROUND(COALESCE((a.organization_spend ->> a.organization_id)::numeric, 0), 2)
           AS organization_selected_cost_so_far_usd,
       ROUND(p.budget_usd * p.organization_budget_fraction, 2)
           AS organization_cap_usd
FROM allocation a
CROSS JOIN params p
WHERE a.position > 0
ORDER BY a.position;
```


---


Appendix B. Final API specification



All application query endpoints use GET with no body and return {data: [...], meta: {query_id, returned_rows, limit, offset}}. Default limit is 100 (allowed 1-1,000), and default offset is 0 (allowed 0-1,000,000). PostgreSQL numeric and bigint values are JSON strings, booleans remain booleans, timestamps are ISO strings, and missing values remain null. Responses preserve SQL column names. [3]

| Query/path | Optional request filters |

| --- | --- |

| 01 /api/rentals | gpu, provider: text; available: true/false/unknown; currency: uppercase 3-letter code; max_price: nonnegative decimal, requires currency |

| 02 /api/gpus | name: text; min_vram_gb: nonnegative decimal |

| 03 /api/providers | name: text |

| 04 /api/offers/:offerId/history | offerId: required positive integer path value; since/until: ISO timestamp with timezone |

| 05 /api/workloads/summary | native_gpu_name: text; trace_priority: HP or Spot |

| 06 /api/organizations/demand | organization_id: exact text |

| 07 /api/organizations/market-coverage | organization_id: exact text; quote_scope: available (default) or recorded |

| 08 /api/organizations/price-exposure | organization_id: exact text; quote_scope: available (default) or recorded |

| 09 /api/organizations/spot-comparison | organization_id: exact text; quote_scope: available (default) or recorded |

| 10 /api/budget-allocation | quote_scope: available (default) or recorded; budget_usd: decimal, default 1000; organization_budget_fraction: decimal 0-1, default .25; candidate_limit: integer 1-10000, default 500 |

Text filters accept 1-100 nonblank characters without control characters. Substring searches escape percent, underscore and backslash as literals. Decimal inputs allow at most 12 integer digits and 6 fractional digits. Unknown, repeated or invalid parameters return 400. The health endpoint GET /api/health checks database reachability. Unknown paths return 404, unsupported methods 405, query timeout 504, and unavailable database 503. Unexpected failures return a sanitized 500. [3]


---


Appendix B. Response field reference



Q1

offer_id, provider, gpu, vram_gb, gpu_count, rental_mode, region, price_per_gpu_hour, price_per_config_hour, currency, reported_available, observed_at, source_updated_at, source_name, source_url

Q2

gpu_model_id, name, vram_gb, listing_count, provider_count, lowest_recorded_usd_per_gpu_hour, last_observed_at

Q3

provider_id, name, website, listing_count, matched_gpu_models, reported_available_offers, reported_unavailable_offers, availability_unknown_offers, lowest_recorded_usd_per_gpu_hour, last_observed_at

Q4

offer_id, provider, gpu, revision, gpu_count, rental_mode, region, observed_at, previous_observed_at, price_per_gpu_hour, currency, reported_available, price_change_pct, source_updated_at, source_name, source_url

Q5

native_gpu_name, exact_gpu_model, trace_priority, jobs, organizations, mean_requested_gpus, mean_duration_hours, p95_duration_hours, scenario_requested_gpu_hours

Q6

organization_id, jobs, hp_jobs, spot_priority_jobs, native_gpu_types, scenario_requested_gpu_hours, mean_workers, first_submit_relative_seconds, last_submit_relative_seconds

Q7

organization_id, total_jobs, matched_jobs, matched_job_pct, scenario_total_gpu_hours, matched_gpu_hour_pct, all_requested_types_have_a_quote, unmapped_native_gpu_types, mapped_types_without_available_usd_quotes, fewest_offers_for_a_matched_type, fewest_providers_for_a_matched_type

Q8

organization_id, total_jobs, priced_jobs, unpriced_jobs, priced_job_pct, lowest_quote_scenario_usd, median_quote_scenario_usd, highest_quote_scenario_usd, quote_spread_scenario_usd, p95_lowest_quote_job_usd, top_10_pct_jobs_share_of_scenario_spend_pct

Q9

organization_id, total_jobs, comparable_jobs, comparable_job_pct, spot_only_jobs, on_demand_only_jobs, jobs_with_neither_mode, both_modes_cover_every_requested_type, types_missing_a_comparable_mode, comparable_spot_scenario_usd, comparable_on_demand_scenario_usd, spot_savings_scenario_usd, spot_savings_pct

Q10

position, job_id, organization_id, gpu_model, scenario_cost_usd, selected, decision, cumulative_selected_cost_usd, remaining_budget_usd, organization_selected_cost_so_far_usd, organization_cap_usd

Array fields contain native GPU labels or null. Scenario amounts and percentages may be null when no eligible quoted population exists. Q10 decision is selected, total_budget, or organization_cap. Q4 price_change_pct is null without a valid earlier same-currency nonzero quote. The application API specification and source define exact column semantics.


---


Appendix C. Sources and reproducibility



[1] Local population receipt

data/receipts/population-profile-2026-12-11T16-03-46.022Z-aa99379e.json. Counts measured Dec. 11, 2026. The report preserves its complete captured population, not just the latest snapshot.

[2] Data sources and contract

docs/data-contract.md; lib/acquisition.mjs; lib/lium.mjs; lib/workloads.mjs; datasets/lium-2026-11-12.json.gz.metadata.json; datasets/lium-2026-12-11.json.gz.metadata.json.

[3] Application API

server/app.mjs; server/database.mjs; server/routes-workloads.mjs; server/routes-scenarios.mjs; server/README.md; docs/api/teammate-1.md; browser source under web/; docs/testing/browser-check.json and docs/testing/full-tests-linux.txt, measured Dec. 11, 2026.

[4] Database and queries

schema.sql and sql_queries/01_rental_prices.sql through 10_budget_allocation_scenario.sql in https://github.com/akashew32/ComputeScope.

[5] Measured performance

performance/results/http-benchmark.json and .md, measured 2026-12-11T16:18:03.969Z; performance/results/query-benchmark.json and .md, measured 2026-12-11T16:04:31.484Z; performance/results/budget-benchmark.json and .md, measured 2026-12-11T16:15:44.258Z; docs/performance.md; scripts/benchmark-queries.mjs; performance/001-query-indexes.sql.

[6] Course requirements

CIS 5500 Project Guidelines - Fall 2026, pp. 4, 6, 10-14 and 19; CIS 5500 Project Rubric - Fall 2026, pp. 1-4. The supplied assignment specifies Gradescope repository and video links.

Alibaba source

https://github.com/alibaba/clusterdata/blob/3858992ca41bf92082e6d6522ddf0bebd14e838b/cluster-trace-v2026-spot-gpu/README.md

Lium source and definitions

https://lium.io/api/public/v1/nodes?include_rented=true and https://docs.lium.io/developers/public-nodes-feed

PostgreSQL CTE optimization

https://www.postgresql.org/docs/17/queries-with.html#QUERIES-WITH-CTE-MATERIALIZATION

PostgreSQL index-only scans

https://www.postgresql.org/docs/17/indexes-index-only-scans.html

Regenerate the results

Use a new disposable database populated with the pinned workload CSV and the two real rental captures. Follow docs/performance.md to run scripts/benchmark-queries.mjs. It records one warmup, seven repetitions, output hashes and plans, and rolls back its temporary index changes. Apply the reviewed additive indexes separately for the application. Never re-run schema.sql over a populated shared database.