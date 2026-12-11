# Team demo quickstart — existing Neon database

## 1. Get the updated code

Extract **ComputeScope-Demo-Ready.zip** and open its `ComputeScope` folder.
Alternatively, after the prepared branch is pushed to GitHub, clone or fetch
the repository and check out **`milestone-5-demo-web`**. Use that branch until
the team merges it into `main`.

The database update is already shared through Neon. GitHub distributes the
application code; it does not run the Node server for you.

## 2. Run on Windows or macOS

Install **Node.js 24 LTS**. In the project root, keep or create a private `.env`
containing the team's authorized Neon `DATABASE_URL`, including its required
TLS parameters. Get this connection from the team; credentials are excluded
from the package and Git. A SELECT-only account can run the application.

From a terminal in that folder:

```text
npm ci
npm run doctor
npm start
```

Open **http://127.0.0.1:3000** and keep the terminal running. The frontend and
API run together locally; data comes from the existing Neon database.

On Windows, use `npm.cmd` instead of `npm` if PowerShell blocks `npm.ps1`.
The same commands work in macOS Terminal. This path needs no Docker, separate
frontend build or new data import. Do not run `db:setup`, `schema.sql` or
`demo:setup` against the already populated team database.

## 3. Rehearse the important results

- **Overview:** 466,867 workload jobs and 84 organizations.
- **Market coverage / Q7:** leave **Available quotes** selected. The initial
  page includes all 84 organizations and shows **169,020 matched jobs**.
- **Budget planner / Q10:** use **Available quotes**, budget **1000**, cap
  **0.25** and **500** candidates. Set **Rows** to **500**: **69 selected jobs**.
- **Spot comparison / Q9:** available mode explains the missing spot pair.
  **Compare recorded prices** opens the labeled cost scenario.
- **Rental history / Q4:** choose a listing's History action to inspect actual
  captured observations. Multiple captures do not imply every offer changed.

For an independent read-only data check, run `npm run demo:diagnose-rentals`.
The [Neon update note](NEON_UPDATE.md) links the confirmed results and UI test
receipts. Before the meeting, rehearse on the actual presentation laptop;
Windows/macOS compatibility instructions are provided, but native runs have
not yet been verified here.

## 4. Push the prepared branch from an authenticated computer

The assistant's GitHub integration cannot currently write to the repository.
Download **ComputeScope-Demo-Ready.bundle**. In the folder containing that file,
use Git with an account authorized to push to `akashew32/ComputeScope`:

```text
git clone --branch milestone-5-demo-web ComputeScope-Demo-Ready.bundle ComputeScope-Demo
cd ComputeScope-Demo
git remote set-url origin https://github.com/akashew32/ComputeScope.git
git push -u origin milestone-5-demo-web
```

Choose a new destination folder if `ComputeScope-Demo` already exists. Let Git's
normal credential manager handle sign-in; do not put a token in the remote URL.
Open a pull request from `milestone-5-demo-web` to `main`, review it with the
team and merge it. If the remote branch has advanced, fetch and reconcile it
with the teammate's changes instead of force-pushing.

The ZIP is convenient for running the app. The bundle preserves Git history
for publishing it. Neither contains the private database credentials.
