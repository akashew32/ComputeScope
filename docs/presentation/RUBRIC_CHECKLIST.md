# Milestone 5 review checklist

This checklist follows the supplied Fall 2026 guidelines and rubric. It is not a claim that every item has passed.

## Required deliverables

| Item | Requirement | Evidence to review |
|---|---|---|
| Final code | Current application, data-cleaning and ingestion code, dependencies, local run instructions | Correct repository: https://github.com/akashew32/ComputeScope |
| Final report | 6–10 pages excluding appendices, maximum 10 main pages | Goals, group members, architecture/pages, source statistics, preprocessing, ER diagram, counts, normalization proof, queries, optimizations, challenges |
| Recorded demo | 2–4 minutes, all pages/features, narration by a group member, actual optimization effects | Play the final export and check audio/duration |
| Live presentation | Slides and working app in a 20-minute Zoom meeting | 10–15 minutes overview plus app, 2–5 minutes questions |
| Submission access | Mentor can access GitHub, Penn can access video link | Test from a second authorized account, submit URLs to Gradescope |

The posted submission instruction asks for the GitHub link. The guidelines also describe a code ZIP. Keep a clean ZIP ready and follow the current Gradescope fields.

## Rubric mapping

| Criterion | Points | What this repository must demonstrate |
|---|---:|---|
| Technical quality | 40 | Multiple joins, subqueries, aggregation, universal/existential checks, meaningful runtime; correct cleaning and entity resolution; ER diagram and 3NF/BCNF proof; robust input handling |
| Scope | 15 | At least six smaller queries plus four complex queries across both datasets; multiple distinct pages that query the database |
| Optimization | 15 | Before/after timings for all four complex queries; explain caching, indexing, restructuring, and why any method did not help |
| Live presentation and report | 10 | Clear, accurate explanations, readable slides/graphics, audible speech, consistent report |
| Video | 5 | Concise recording of core functionality |
| Look and feel | 5 | Clean, easy-to-use interface |
| Code quality | 5 | Organized files, separate components/routes/configuration, comments and documentation |
| Milestones 1–4 | 5 | Prior submissions and response to mentor feedback |

The runtime expectation is approximately 15 seconds before optimization and one second after for at least two queries (rubric p. 1). Actual measured runtimes must be reported honestly. Do not add sleeps, duplicate source data, or select deliberately wasteful queries to imitate a target.

## Evidence already present in the correct repository

- Six PostgreSQL tables with primary, unique, foreign-key, numeric and domain constraints.
- Ten numbered SQL queries. Q7–Q10 combine workload and rental data and include coverage, scenario costs, mode comparison, and recursive budget allocation.
- Exact identity mapping for reviewed A100 SXM4 80GB aliases. Unknown native labels remain available for coverage analysis.
- Two saved real Lium captures with checksum/timestamps and a pinned Alibaba source with size/checksum validation.
- Final Linux run: all 50 automated tests pass with zero failures and zero skips. Browser receipt: 11 checks, all ten query features, no page errors, and a 390-pixel responsive layout. Historical receipts remain separate from today's results.
- Existing data tooling attribution and AI assistance disclosure. Preserve this and update it accurately for the final work.

## Material limitations to explain

- The pinned workload has 466,867 jobs. The Nov. 12 and Dec. 11 Lium captures have 1,335 observations total, with 742 in the latest capture. It falls below the guidelines' recommendation of 100,000 rows per large dataset.
- Two real captures permit observed changes for unchanged offer revisions. A single-observation revision has no previous change, and two captures do not establish a long-term trend.
- An exact hardware identity match does not establish current availability, quantity feasibility, or historical cost.
- The available exact-match subset may be empty. Keep zero coverage and null costs visible, and do not call a null cost zero.
- Recorded-price Q10 has a separate populated benchmark: 500 decisions, 63 selected jobs, a 30-second baseline timeout, and a 943.324 ms optimized median. This is distinct from the empty available-quote case. Only one query currently demonstrates a baseline above 15 seconds; the rubric target of two has not been established.
- No Windows/macOS claim is complete without either an actual run on those systems or passing an OS matrix in CI. Cross-platform code and documentation reduce risk but are not equivalent to execution evidence.
- Repository visibility and mentor access need the owner's review. The guidelines describe a private repository.
- Existing data docs name historical task assignments, not a verified final contribution record. Confirm the final roster and individual work before submitting the report.

## Before the 5:30 PM live presentation

1. Run the application from a clean checkout using the same commands the grader will use.
2. Demonstrate every page, realistic filters, invalid input, empty results, and a database failure state.
3. Keep the measured performance table and its input/environment description available.
4. Open the slides and the app before joining Zoom. Keep a PDF copy of the slides ready.
5. Each group member should speak and keep their camera on, as required by the rubric.
6. Reserve 2–5 minutes for questions about normalization, joins, missing data, query plans, and timing methodology.

Sources: *CIS 5500 Project Guidelines — Fall 2026*, pp. 2–6, 10–14, 19; *CIS 5500 Project Rubric — Fall 2026*, pp. 1–4. Repository source snapshot: `1955613c1a1042a5235d1f26252386e9f3b28990` plus the final reviewed demo changes.
