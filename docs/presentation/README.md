# ComputeScope presentation materials

The course guidelines require slides and a working application for the live presentation. The meeting allows 10–15 minutes for the overview and app, followed by 2–5 minutes for questions. The separate submitted video must be 2–4 minutes and narrated by a group member.

## Files

- **ComputeScope-Live-Presentation.pptx**: editable 14-slide presentation with speaker notes and source references on every slide.
- **ComputeScope-Live-Presentation.pdf**: matching PDF for presenting from Windows or macOS without relying on the installed presentation editor.
- **LIVE_RUN_OF_SHOW.md**: slide timing, app walkthrough, and answers to likely technical questions.
- **ComputeScope-Final-Report-Draft.pdf**: nine main pages plus complete query, API, and source appendices. Confirm the group roster and actual contributions before submission.
- **FINAL_REPORT_DRAFT.md**: editable text of the same report.
- **RUBRIC_CHECKLIST.md**: course requirements, verified evidence, and remaining gaps.
- **evidence.json** and **artifact-manifest.json**: displayed SQL timing values and hashes of the generated artifacts.

The narrated video guide and its printable PDF are in `../demo/`. Open `../demo/performance-recording.html` during the optimization segment.

## What the measurements mean

Q7–Q9 use the available-quote scope. Q10 uses 500 candidates in the recorded-price scope. Within each before/after pair the inputs are the same. The original Q10 run timed out at 30 seconds; the completed optimized median is 943.324 ms. Its speedup is therefore a lower bound greater than 31.80×, not a completed baseline ratio.

HTTP-cache comparisons already use optimized SQL on both sides. A repeated cache hit bypasses SQL. The 944.180 ms uncached and 2.807 ms cached Q10 HTTP measurements must remain separate from the query restructuring comparison.

Recorded-price mode uses genuine saved quotes regardless of reported stock. It supports a cost scenario and does not establish rentable capacity. The available-quote mode remains the default.

## Review before presenting

Open the deck on the presentation computer and use the PDF if a local editor renders it differently. The PPTX passed structural, layout, font-policy and embedded-note checks, and its exported PDF was visually reviewed. Native PowerPoint execution on Windows and macOS has not been verified in this environment.

The final application test receipt reports 50 passing tests on Linux, zero failures and zero skips. Native Windows/macOS CI results are separate and remain unverified until those runs complete. The rubric's target of two queries with approximately 15-second pre-optimization runtimes is not fully established: the recorded-price Q10 case provides one verified slow baseline.

Keep the application running, rehearse the exact quote-scope changes, and let every present group member explain a section they understand. Complete mentor repository access and Penn Drive video sharing before submitting the links.
