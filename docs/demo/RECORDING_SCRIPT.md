# ComputeScope: updated 3 minute 40 second demo

**Pair with:** `ComputeScope-Demo-Updated-Silent.mp4`. The supplied video deliberately has no audio. Read only the quoted paragraphs below when adding a group member's narration. The course submission requires narration and must remain under four minutes.

**Recording basis:** Actual local application, using the same three imported rental captures and workload data verified in the existing Neon database. The footage is not a recording of requests to Neon. Results reflect saved observations, not a continuous live stock check.

## 0:00-0:18 | Overview

**Show:** Overview counts and navigation.

> ComputeScope connects GPU rental prices with real workload demand. Our PostgreSQL database contains 466,867 jobs and 2,077 rental observations across three captures. Ten queries support this interface, from rental search to cost comparisons and budget planning.

## 0:18-0:32 | Rental search - Q1

**Show:** Offers; filter GPU to A100 and apply.

> Query One retrieves each offer's latest saved version and observation. Here I filter A100 listings. We can also filter provider, price, currency, and reported availability.

## 0:32-0:48 | Price history - Q4

**Show:** History for offer revision 3, RTX 4070 Ti SUPER: $0.22 to $0.20 per GPU-hour, then unchanged at $0.20.

> Query Four tracks one offer revision over time. SQL LAG compares each price with its previous observation. This listing fell from twenty-two to twenty cents per GPU-hour across our genuine captures.

## 0:48-0:58 | GPU catalog - Q2

**Show:** GPU catalog.

> Query Two summarizes reviewed hardware. Exact model matching keeps different GPU variants separate, so a similar name never becomes an assumed equivalent.

## 0:58-1:08 | Providers - Q3

**Show:** Providers.

> Query Three groups listings by provider, showing marketplace coverage and available offers. Unknown prices remain missing, instead of becoming free rentals.

## 1:08-1:24 | Workload analysis - Q5

**Show:** Workload GPU summary; apply HP priority.

> Query Five aggregates workload counts, durations, and GPU-hours. Changing priority updates the analysis. GPU-hours use requested GPUs times job duration; the workload's Spot priority is separate from a rental's pricing mode.

## 1:24-1:39 | Organizations - Q6

**Show:** Organizations; filter to organization 14.

> Query Six groups demand by organization. This filter isolates one organization, helping us understand which hardware and workload sizes drive its demand before estimating rental costs.

## 1:39-1:57 | Market coverage - Q7

**Show:** Available quotes; all organizations. Point to matched jobs and unmatched rows.

> Query Seven now matches 169,020 jobs across 39 organizations using an available, exact-model quote. It aggregates demand before joining prices, avoiding duplicated workload counts. Unsupported hardware remains visibly unmatched.

## 1:57-2:15 | Price exposure - Q8

**Show:** Available-quote price exposure.

> Query Eight estimates low, median, and high costs and ranks jobs within each organization to show spending concentration. When only one eligible quote exists, these estimates coincide. Missing matches stay unpriced, making coverage limits visible.

## 2:15-2:35 | Spot comparison - Q9

**Show:** Explain the empty available comparison; switch to Recorded prices around 2:20.

> Query Nine compares spot and on-demand prices for the same jobs. No available spot quote matches today, so the interface explains the gap. Recorded prices enables a clearly labeled cost scenario; saved quotes do not prove current capacity.

## 2:35-2:57 | Budget planner - Q10

**Show:** Available quotes, $1,000 total budget, 25% organization cap, 500 candidates; show all 500 rows so the selected count reads 69.

> Query Ten uses a recursive common table expression to allocate a budget across organizations in turns. With a thousand-dollar budget and a twenty-five-percent organization cap, 69 of 500 candidates are selected. Every decision shows why a job was selected or skipped.

## 2:57-3:12 | Change the budget and inspect SQL

**Show:** Change budget to $500 and cap to 20%; apply. Open Query details around 3:05.

> Reducing the budget and cap recalculates those decisions. Materializing the candidate shortlist avoids rebuilding it during recursion. This is a cost allocation scenario; it does not reserve GPUs or guarantee concurrent capacity.

## 3:12-3:32 | Measured optimizations

**Show:** Updated performance evidence card.

> These earlier, two-capture benchmarks use fixed inputs. Q8 improved from 935 to 70 milliseconds. Populated Q10 went from a thirty-second timeout to 943 milliseconds. Separately, its HTTP cache reduced 944 to 2.8 milliseconds. These are local measurements, not Neon timings.

## 3:32-3:40 | Close

**Show:** Return to Overview.

> ComputeScope connects all ten queries while keeping source dates, missing data, and scenario assumptions visible.

---

## Recording notes - do not read aloud

- Runtime target: **3:40**. Start narration with the first frame; pause naturally between sections. The video contains no generated or prerecorded voice.
- Query numbering follows the application. The history page is shown before the catalog and providers to make the walkthrough flow naturally.
- In Q7, use the all-organization results. In Q10, set the page size to 500: the card says **Selected on this page**, so a smaller page does not display the overall 69 selected jobs.
- **Available quotes** means available in the latest saved source capture. The matching quote was observed on December 11, 2026 at 17:50 UTC, at $0.999 per GPU-hour. It is not a live inventory guarantee.
- Q9's **Recorded prices** mode uses genuine saved prices regardless of stock status. It must be described as a cost scenario. Do not describe unavailable spot offers as currently rentable.
- The three-capture results were independently verified in the existing Neon production database at December 11, 2026, 18:35 UTC: 466,867 jobs; 2,077 observations; three captures; Q7 169,020 matched jobs across 39 organizations; Q10 500 decisions and 69 selected jobs under the stated defaults.
- The recording runs the actual local app against a replica of that imported data. It does not demonstrate hosted Neon request latency.

## What the performance card measures

The earlier benchmark fixture contains **466,867 jobs, 1,335 rental observations, and two captures**. The updated footage uses **2,077 observations and three captures**. Do not relabel the earlier timings as a fresh benchmark of the updated database.

| Measurement | Before | After | Scope and limitation |
| --- | ---: | ---: | --- |
| Q7 database request | 439.974 ms | 291.562 ms | All organizations, available quotes; 84 result rows |
| Q8 database request | 935.202 ms | 70.210 ms | Same scope; rewrite permits independent planning of branches |
| Q9 database request | 387.867 ms | 300.929 ms | Same scope; 84 result rows, with missing comparison modes represented |
| Q10 populated database request | 30,000 ms timeout | 943.324 ms | Recorded prices, 500 candidates, $1,000 budget, 25% cap; 63 selected in that earlier fixture |
| Q10 HTTP request | 944.180 ms | 2.807 ms | Optimized SQL on both sides; uncached request versus verified response-cache HIT |

- SQL timings are median client-observed database request times. Completed comparisons used one warmup and seven measured runs with warm PostgreSQL/OS caches. The original populated Q10 timed out, so it has **no completed baseline median**; its speedup is a lower bound greater than 31.80 times.
- The available-quote Q10 measurement in the original query benchmark returned zero candidates. It is not the populated allocation benchmark and is intentionally omitted from the demo card.
- Q8 uses `NOT MATERIALIZED` for independent branch planning. Q10 uses `MATERIALIZED` to compute its candidate shortlist once. Covering indexes support workload filters.
- All 500 optimized Q10 decisions matched an independent exact-decimal reference on the benchmark fixture. The response cache had matching JSON hashes and verified cache HITs. A cache HIT skips SQL; its 2.807 ms is not SQL execution time.
- Tests ran on local Linux, PostgreSQL 17.6, and Node.js 24.24.0. They do not establish native Windows/macOS performance or hosted-network latency.

## Evidence and final export

Repository evidence: `docs/testing/neon-live-verification.json`; `docs/testing/rental-match-diagnostics.json`; `performance/results/query-benchmark.json`; `performance/results/budget-benchmark.json`; `performance/results/http-benchmark.json`; query SQL files; `docs/data-contract.md`.

Before submission, add one or more group members' narration, watch the complete export, and keep it between two and four minutes. Upload using Penn Google Drive, permit University of Pennsylvania access, and submit the link to Gradescope. The silent file alone does not satisfy the narration requirement in the supplied Milestone 5 instructions.
