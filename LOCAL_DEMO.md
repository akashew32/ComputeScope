# Run ComputeScope on Windows or macOS

Use **Node.js 24 LTS**. The web interface and API run together at
`http://127.0.0.1:3000`; there is no separate frontend build or web server.
The same source and npm commands work in Windows PowerShell/Command Prompt,
macOS Terminal, and Linux. A database connection is required.

## Option A: a complete local copy with Docker Desktop

Install Node.js 24 from <https://nodejs.org/en/download> and Docker Desktop from
<https://www.docker.com/products/docker-desktop/>. Start Docker Desktop and wait
for its engine to be ready. Open a terminal in this repository's root folder.

```text
npm ci
npm run demo:setup
npm run doctor
npm start
```

Open **http://127.0.0.1:3000** in Chrome, Edge, Firefox or Safari. Keep the server
terminal open during the presentation. Press Ctrl+C in that terminal to stop it.

`demo:setup` creates a local `.env` with a generated database password, starts
PostgreSQL 17 on port **5437**, imports the pinned 466,867-job workload CSV and
all three committed rental snapshots, and creates the analytical indexes. It does
not erase an existing database. Imports are idempotent. The initial run needs
internet access for the Docker image and approximately 23 MB workload CSV;
subsequent runs reuse the verified CSV. The compressed rental captures are
already included. Once setup succeeds, the presentation can run offline.

Docker keeps the database in its named volume. On a later day, start it with:

```text
docker compose up -d --wait db
npm start
```

### Windows notes

If PowerShell blocks `npm.ps1`, use **`npm.cmd`** in place of `npm`, or run the
commands in Command Prompt. You do not need to change the execution policy.
After setup, double-click **Start-ComputeScope.cmd** to launch the app.
Use Docker Desktop's Linux-container engine for the PostgreSQL image.

### macOS notes

After setup, you can run **Start-ComputeScope.command** from Terminal. If an
unzipped copy lost executable permissions, run:

```text
chmod +x Start-ComputeScope.command
./Start-ComputeScope.command
```

`npm start` works without the launcher. Use Docker Desktop for your Mac's
processor architecture. The app itself has no platform-specific native npm
dependencies.

## Option B: connect to the team's existing PostgreSQL database

The existing team Neon database was updated and verified on December 11, 2026,
at 1:35 p.m. Eastern: 2,077 observations, three captures, 169,020 Q7 matched jobs
and 69 Q10 selections at the default settings. Normal teammate startup needs
the updated code and your private connection, with no additional data import.
See [the teammate quickstart](docs/TEAM_DEMO_QUICKSTART.md).

Create an untracked `.env` in the repository root with the authorized connection
string supplied by the team. Preserve any TLS parameters that account requires.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@HOST:5432/DATABASE
PORT=3000
API_HOST=127.0.0.1
CACHE_TTL_MS=30000
```

Then run:

```text
npm ci
npm run doctor
npm start
```

The application pool requests read-only database sessions. Schema creation,
imports and index creation are separate owner-account operations. Do not run
`db:setup` over an existing populated database. `demo:setup` deliberately refuses
to seed a configured remote database.

For a different database still in the old 593-observation / one-capture state, use an authorized
database-owner connection in `.env` and run `npm run demo:update-rentals`.
It verifies and imports the three packaged captures without recreating the
schema or modifying workload rows. Run `npm run demo:diagnose-rentals` to check
the exact matches, allocations and history in that database, then restart the
app. An existing read-only guest account can run diagnostics but cannot import.
See `docs/rental-match-resolution.md` for the precise data and expected results.

## Verify before the presentation

```text
npm test
npm run doctor
npm run smoke
```

`npm test` covers parsing, acquisition, API validation, web serving, cache
behavior and scenario logic. Database integration tests are skipped unless
`TEST_DATABASE_URL` identifies a disposable database. The full pinned-file
integration test also requires `WORKLOAD_TEST_FILE`; its setup is described in
the existing data documentation. Unit tests passing with skips is not a claim
that database integration ran.

`smoke` starts a temporary local API server and calls every feature against your
configured database. It also checks static-file protection, request validation,
cache hits and forced refresh. It writes a result receipt to
`docs/testing/local-smoke.json`. It can run while your presentation server is
already open because it uses a different temporary port.

Optional browser testing (Python and Playwright required):

```text
python -m pip install playwright
python -m playwright install chromium
python scripts/browser-check.py
python scripts/browser-edge-check.py
```

On macOS, use `python3` if that is the Python command installed. The browser
check navigates every view, changes filters and budgets, downloads CSV, and
checks a 390-pixel mobile layout. It uses the app already running on port 3000.
The edge check starts a separate local test server against the same database.
It exercises invalid inputs, real empty results, a refused database connection,
a read-only query timeout and recovery through the actual interface. Its fault
injection is isolated to that test process and does not change application data.

## A reliable demo route

1. **Overview:** workload volume, GPU-hour demand and saved rental supply.
2. **Rental market:** search a GPU; inspect price, availability and offer history.
   Show the GPU catalog and provider tabs.
3. **Workload demand:** filter HP/Spot priority; inspect an organization.
4. **Market coverage:** explain exact matching and uncovered workloads.
5. **Price exposure / Spot comparison:** show why missing prices remain unknown.
   Switch Quotes to use to **Recorded prices (cost scenario)** to explore actual
   recorded prices regardless of the saved availability flag. The page labels
   this assumption; these calculations do not establish rentable capacity.
6. **Budget planner:** start with available offers, adjust the budget and
   organization share cap, and show selected/skipped decisions. With the latest
   packaged capture, $1,000 / 25% / 500 candidates selects 69 jobs. This is a
   cost-only greedy scenario, not a scheduler or reservation. Recorded prices
   remain an explicit alternative for comparing assumptions.
7. **Query details:** explain the SQL and request timing. Use Run uncached, then
   repeat the same request to demonstrate the short-lived server cache.

The source files preserve three real Lium capture times (November 12 and
two observations on December 11, 2026). There is one reviewed exact workload-to-market GPU identity.
Do not describe all rental labels as exact matches or saved quotes as live stock.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| `node` or `npm` not recognized | Install Node.js 24, then open a new terminal. |
| Docker command/engine unavailable | Start Docker Desktop; rerun `demo:setup`. |
| Port 5437 already used | Stop the conflicting local database or use an existing database connection. Do not delete Docker volumes as a quick fix. |
| Database connection fails | Run `npm run doctor`; confirm Docker is running and the `.env` password matches the database's original setup. |
| Port 3000 already used | Add `PORT=3001` to `.env`, restart and open that port. |
| Webpage opens but data does not load | Use the URL printed by `npm start`, not a double-clicked HTML file. |
| A scenario has no rows | Available-only mode requires an exact available USD quote. Read the explanation or explicitly choose recorded-price mode. |
| Recently imported data is not visible | Press Refresh or wait at most 30 seconds for the default server-cache TTL. |

## What was actually tested

The dated receipts in `docs/testing/` and `performance/results/` identify the
environment and data used. Local verification in this workspace runs on Linux;
do not describe it as a native Windows/macOS run. The included GitHub Actions
matrix runs unit and HTTP/web tests on Windows, macOS and Ubuntu once pushed
and executed. Check its actual run status before claiming those platforms
passed. A short rehearsal on the laptop used for the meeting remains useful.
