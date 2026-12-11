# ComputeScope

## Milestone 5 web application

The complete browser interface covers all ten SQL/API features: rental search,
GPU catalog, provider comparison, offer history, workload demand, organization
analytics, market coverage, price exposure, spot/on-demand comparison and budget
scenarios. It runs from the same Node server as the API, with no frontend build.

**Use the existing team Neon database:** follow the
[Windows/macOS teammate quickstart](docs/TEAM_DEMO_QUICKSTART.md). The shared
database was updated and verified on December 11 at 1:35 p.m. Eastern. Keep your
authorized connection in the ignored `.env`, then run:

```text
npm ci
npm run doctor
npm start
```

Use Node.js 24. On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.
Open **http://127.0.0.1:3000**. Existing Neon users do not need Docker or another
data import. For a separate local database, use the
[local demo guide](LOCAL_DEMO.md); its `demo:setup` command requires Docker Desktop.

**Frontend and rental-match update:** the three packaged real captures contain
2,077 observations. The December 11, 12:50 p.m. Eastern capture includes an
explicitly available exact A100 SXM4 80GB quote, so default Q7 matching and Q10
budget selection now have results. The existing team Neon database already has
these captures; [the verification receipt](docs/testing/neon-live-verification.json)
records 169,020 Q7 matched jobs and 69 Q10 selections. To add these captures to a
different existing database, use its authorized owner connection in `.env`, then run
`npm run demo:update-rentals`. This does not recreate the schema or change the
workload data. See the [items 1–2 handoff](docs/rental-match-resolution.md) for
verified results, real history examples and the remaining spot-scenario caveat.

Recorded-price mode is an explicit cost scenario that can include unavailable
quotes; available-only matching remains the default. See the
[quote-scope API notes](docs/api/quote-scope.md),
[measured performance evidence](docs/performance.md), and
[demo narration script](docs/demo/RECORDING_SCRIPT.md).

---

GPU rental listings from Lium and Alibaba workload data, using PostgreSQL. The ten application queries are in [`sql_queries/`](sql_queries/).

## Populate the database

Requires Node.js 24, npm and PostgreSQL 17 or later. From the repository root, run `npm ci` and create an ignored `.env` file:

```dotenv
DATABASE_URL=postgresql://OWNER:PASSWORD@HOST:5432/DATABASE?sslmode=verify-full
```

Use a separate database with this project's six-table schema. Run these commands in order:

```sh
npm run db:setup
npm run ingest:workloads
npm run demo:update-rentals
npm run data:profile
```

Run `db:setup` only for a new empty database. The workload importer downloads and verifies the pinned Alibaba CSV used in the original project: **466,867 jobs**. The compressed Lium files contain **2,077 real observations** across three captures on November 12 and December 11, 2026; sidecars preserve their original timestamps and checksums. Repeating these imports does not add duplicates.

For local PostgreSQL setup, see [the data guide](docs/data/README.md). For a new live rental capture, run `npm run capture:lium`, then pass its printed JSON path to `npm run ingest:lium -- PATH`.

## Query performance

Queries 07-10 have optional optimized versions in `sql_queries/optimized/`.
An owner runs `npm run db:optimize-summary` after importing the data, then the API can
use them by setting `SQL_VARIANT=optimized` in the ignored `.env` and running
`npm start`. Run `npm run db:refresh` after changing workload jobs. The default
`baseline` setting selects the root SQL files, which already include the demo's
Q8/Q10 fixes; it needs no materialized-view setup. `npm run db:optimize` separately
installs the covering indexes used by the frontend branch's benchmark workflow.
See [the measurements and reproduction steps](docs/performance/README.md)
for the team's historical one-capture timings and execution plans. The separate
[demo performance evidence](docs/performance.md) uses the earlier two-capture
fixture. Neither set is a new benchmark of the three-capture hosted database.

## Guest access

Add a new `GUEST_PASSWORD` of at least 16 characters to the private `.env`, then run:

```sh
npm run db:guest
```

This creates `computescope_guest` with SELECT access to the six project tables. It refuses to reset an existing account. The hosted milestone database is `neondb` at `ep-young-leaf-bbqj3ov7.c-15.us-east-1.aws.neon.tech`, port 5432. The guest password is in the private course submission.

In DataGrip or another PostgreSQL client, enter those connection details and enable TLS with certificate verification. With psql 16 or later:

```sh
psql "host=ep-young-leaf-bbqj3ov7.c-15.us-east-1.aws.neon.tech port=5432 dbname=neondb user=computescope_guest sslmode=verify-full sslrootcert=system" -W -f sql_queries/01_rental_prices.sql
```

If your client has no system CA bundle, supply a trusted CA certificate file instead; see [Neon's connection guide](https://neon.com/docs/connect/connect-securely). Run the remaining numbered files the same way. Queries 07-10 are complex workload/price scenarios; they retain missing matches, and Query 10 returns no candidates when no exact-matched rental is available.

## Checks

`npm test` runs the parser and acquisition checks. Set `TEST_DATABASE_URL` to a disposable database and `WORKLOAD_TEST_FILE` to the pinned CSV to include the database and full-import tests. See [the data contract](docs/data-contract.md) for matching and price assumptions.
