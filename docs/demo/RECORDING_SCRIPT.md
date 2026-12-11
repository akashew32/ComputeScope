# ComputeScope: 3 minute 40 second demo

One or more **group members must narrate**. The quoted paragraphs below are the read-aloud script. The recording must show the actual running application and remain between 2 and 4 minutes. Speak naturally, pause briefly while results load, and stop by 3:40.

## Before recording

Start the app using the root README. Keep the browser at 100% zoom and use a 1440×900 viewport if possible. Confirm “Database connected.” Open the measured-performance page in a second tab: `docs/demo/performance-recording.html`. Close private tabs and keep credentials off screen.

Use the genuine recorded data. **Available quotes** requires reported availability. **Recorded prices** uses actual saved quotes regardless of stock status, so it is a cost scenario and does not establish rentable capacity. Show that distinction when switching modes.

## 0:00–0:20 — Overview

**Show:** Overview, workload count, organizations, capture date.

“ComputeScope connects real GPU rental quotes with a large workload trace. We can compare saved listings, understand organization demand, and estimate costs when the hardware matches exactly. The application uses six PostgreSQL tables, a Node API, and this browser interface.”

## 0:20–1:00 — Rental market

**Show:** Offers, filter GPU to A100, open a row’s History, then GPU catalog and Providers. Open Query details briefly or export one CSV.

“Rental search is Query One. It selects each listing’s newest saved version and observation. Filters compare prices and reported availability while preserving unknown values. Query Two summarizes reviewed hardware, and Query Three groups listings by provider. Query Four uses SQL LAG to compare successive observations of the same offer revision. We have two real captures. A revision with only one observation has no previous price change.”

## 1:00–1:30 — Workload demand

**Show:** GPU summary, change priority, then Organizations and an organization filter.

“Queries Five and Six aggregate jobs by hardware, priority, and organization. They calculate counts, duration statistics, and GPU-hours from requested GPUs times duration. We assume the request applies to the whole job and keep workers separate. The trace’s Spot label is workload priority, independently of rental pricing mode.”

## 1:30–2:10 — Coverage and cost analysis

**Show:** Market coverage in Available quotes, then choose Recorded prices and apply. Visit Price exposure in Recorded prices. Point at priced and unpriced jobs.

“Query Seven groups demand before joining quote summaries, preventing multiple offers from multiplying workload counts. Available mode requires an available quote. I’m switching to Recorded prices, which uses actual saved quotes regardless of stock. This is a cost scenario. Query Eight compares low, median, and high quote costs, then ranks jobs within organizations to measure spending concentration. Unmatched jobs stay visible, and missing costs remain unpriced.”

## 2:10–2:45 — Spot comparison and budget planner

**Show:** Spot comparison in Recorded prices. Open Budget planner. Show the empty Available quotes state, select Explore recorded prices, run, and change the budget or organization fraction.

“Query Nine compares spot and on-demand costs on the same matched jobs and reports missing modes. Query Ten uses a recursive common table expression. Organizations take turns, and a job is selected only when both the total budget and its organization’s cap allow it. Skipped jobs consume no budget. Recorded-price mode gives us real cost candidates, while the banner makes clear that this does not reserve GPUs.”

## 2:45–3:25 — Verified optimizations

**Show:** `performance-recording.html`. Point first to the left SQL table, then the populated Q10 comparison, then the HTTP-cache table.

“Covering indexes help workload filters. Q8’s rewrite lets PostgreSQL plan its two branches independently, reducing its measured median from 935 to 70 milliseconds. Q7 improves from 440 to 292, and Q9 from 388 to 301. The populated budget query originally timed out at thirty seconds. Materializing its shortlist once brings five hundred decisions down to 943 milliseconds. Separately, a thirty-second response cache reduces that optimized HTTP request from 944 to 2.8 milliseconds. Cache hits skip SQL. These are seven-run medians, and the different scopes are labeled.”

## 3:25–3:40 — Close

**Show:** Return to Overview or the selected/skipped budget results.

“ComputeScope keeps the data’s dates, assumptions, and missing matches visible. The repository includes the application, reproducible ingestion, tests, and measured performance evidence.”

## What the timing claims mean

- SQL table: all-organizations available-quote mode, except the separate recorded-price Q10 highlight. The zero-row available-Q10 result is not the populated budget benchmark.
- Populated Q10: $1,000 total budget, 0.25 organization fraction, 500 candidates. The original timed out at 30,000 ms; no completed baseline median exists. The optimized median is 943.324 ms and all 500 decisions match an independent exact-decimal reference. The speedup is a lower bound greater than 31.80×.
- HTTP cache: both sides already use optimized SQL. Uncached 944.180 ms versus cached 2.807 ms for the 500-candidate recorded-price request. Every measured cached response was a HIT with identical JSON hash.
- Measurements ran on local Linux with PostgreSQL 17.6 and Node 24.24.0. They do not establish native Windows/macOS performance or hosted latency.

## Final export and submission

Watch the final video, confirm audible member narration and a duration under four minutes, and upload it through a Penn Google Drive account. Make the link accessible to **University of Pennsylvania**, test access, and submit the video and repository links to Gradescope. Confirm that the project mentor can access the current repository.

Sources: *CIS 5500 Project Guidelines — Fall 2026*, pp. 10–12; *CIS 5500 Project Rubric — Fall 2026*, pp. 1–4; query sources and `docs/data-contract.md`; `performance/results/query-benchmark.json`, `budget-benchmark.json`, and `http-benchmark.json`.
