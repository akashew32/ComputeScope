// Read-only verification of the exact-hardware quote gap and the recorded-price
// demonstration. Uses the same route functions as the application.
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { withDatabase, fail } from '../lib/database.mjs';
import { saveReceipt } from '../lib/receipts.mjs';
import { getWorkloadMarketCoverage, getOrganizationPriceExposure } from '../server/routes-workloads.mjs';
import { getSpotComparison, getBudgetAllocation } from '../server/routes-scenarios.mjs';

const sum = (rows, field) => rows.reduce((total, row) => total + Number(row[field] ?? 0), 0);

export async function diagnoseRentalMatches(db) {
    await db.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    try {
      await db.query("SET LOCAL statement_timeout = '30s'");
      const counts = (await db.query(`SELECT
        (SELECT COUNT(*)::int FROM workload_jobs) AS workload_jobs,
        (SELECT COUNT(*)::int FROM rental_observations) AS rental_observations,
        (SELECT COUNT(*)::int FROM rental_offers) AS offer_revisions,
        (SELECT COUNT(DISTINCT (o.source_name,r.observed_at))::int
         FROM rental_offers o JOIN rental_observations r USING (offer_id)) AS source_captures`)).rows[0];
      const captures = (await db.query(`SELECT o.source_name, r.observed_at,
        MIN(r.source_updated_at) AS source_updated_at, COUNT(*)::int AS observations,
        COUNT(*) FILTER (WHERE o.gpu_model_id IS NOT NULL)::int AS exactly_mapped,
        COUNT(*) FILTER (WHERE o.gpu_model_id IS NOT NULL AND r.available IS TRUE)::int AS available_exact
        FROM rental_offers o JOIN rental_observations r USING (offer_id)
        GROUP BY o.source_name,r.observed_at ORDER BY r.observed_at,o.source_name`)).rows;
      const latestQuotes = (await db.query(`WITH latest_captures AS (
        SELECT o.source_name,MAX(r.observed_at) AS observed_at FROM rental_offers o
        JOIN rental_observations r USING (offer_id) GROUP BY o.source_name
      ) SELECT o.source_name, g.name AS exact_gpu, o.rental_mode,
        COUNT(*)::int AS recorded_quotes,
        COUNT(*) FILTER (WHERE r.available IS TRUE)::int AS available_quotes,
        COUNT(*) FILTER (WHERE r.available IS FALSE)::int AS unavailable_quotes,
        COUNT(*) FILTER (WHERE r.available IS NULL)::int AS unknown_quotes,
        MIN(r.price_per_gpu_hour)::text AS minimum_usd_per_gpu_hour,
        MAX(r.price_per_gpu_hour)::text AS maximum_usd_per_gpu_hour
        FROM rental_offers o JOIN rental_observations r USING (offer_id)
        JOIN gpu_models g USING (gpu_model_id)
        JOIN latest_captures c ON c.source_name=o.source_name AND c.observed_at=r.observed_at
        WHERE r.currency='USD' AND r.price_per_gpu_hour IS NOT NULL
          AND o.revision=(SELECT MAX(x.revision) FROM rental_offers x
            WHERE x.source_name=o.source_name AND x.source_offer_id=o.source_offer_id)
        GROUP BY o.source_name,g.name,o.rental_mode ORDER BY o.source_name,g.name,o.rental_mode`)).rows;
      const workloadMappings = (await db.query(`SELECT t.native_gpu_name,
        g.name AS exact_gpu, COUNT(*)::int AS jobs FROM workload_jobs j
        JOIN workload_gpu_types t USING (native_gpu_name)
        LEFT JOIN gpu_models g USING (gpu_model_id)
        GROUP BY t.native_gpu_name,g.name ORDER BY COUNT(*) DESC,t.native_gpu_name`)).rows;
      const historySql = (await readFile(new URL('../sql_queries/04_offer_history.sql', import.meta.url), 'utf8')).trim().replace(/;$/, '');
      const history = (await db.query(`SELECT
        COUNT(DISTINCT offer_id) FILTER (WHERE previous_observed_at IS NOT NULL)::int AS revisions_with_history,
        COUNT(DISTINCT offer_id) FILTER (WHERE price_change_pct <> 0)::int AS revisions_with_price_change
        FROM (${historySql}) h`)).rows[0];
      history.examples = (await db.query(`SELECT offer_id,gpu,revision,observed_at,
        previous_observed_at,price_per_gpu_hour,price_change_pct,currency
        FROM (${historySql}) h WHERE price_change_pct <> 0
        ORDER BY offer_id,observed_at LIMIT 5`)).rows;
      const scopes = {};
      for (const scope of ['available', 'recorded']) {
        const params = new URLSearchParams({ quote_scope: scope });
        const coverage = (await getWorkloadMarketCoverage(db, params, 10000, 0)).rows;
        const exposure = (await getOrganizationPriceExposure(db, params, 10000, 0)).rows;
        const comparison = (await getSpotComparison(db, params, 10000, 0)).rows;
        const allocation = (await getBudgetAllocation(db,
          new URLSearchParams({ quote_scope: scope, budget_usd: '1000', organization_budget_fraction: '0.25', candidate_limit: '500' }), 500, 0)).rows;
        scopes[scope] = {
          coverage: { organizations: coverage.length, matched_jobs: sum(coverage, 'matched_jobs'), organizations_with_matches: coverage.filter(r => Number(r.matched_jobs) > 0).length },
          exposure: { organizations: exposure.length, priced_jobs: sum(exposure, 'priced_jobs'), organizations_with_cost: exposure.filter(r => r.lowest_quote_scenario_usd !== null).length },
          comparison: { organizations: comparison.length, comparable_jobs: sum(comparison, 'comparable_jobs'), organizations_with_both_modes: comparison.filter(r => Number(r.comparable_jobs) > 0).length },
          allocation: { budget_usd: '1000.00', organization_budget_fraction: '0.25', candidate_limit: 500,
            decisions: allocation.length, selected: allocation.filter(r => r.selected).length,
            skipped_total_budget: allocation.filter(r => r.decision === 'total_budget').length,
            skipped_organization_cap: allocation.filter(r => r.decision === 'organization_cap').length,
            final_spend_usd: allocation.at(-1)?.cumulative_selected_cost_usd ?? null,
            remaining_budget_usd: allocation.at(-1)?.remaining_budget_usd ?? null,
            examples: allocation.slice(0, 3) }
        };
      }
      await db.query('COMMIT');
      return { counts, captures, latestQuotes, workloadMappings, history, scopes,
        interpretation: {
          scope: 'Counts describe the configured database at this run, not another hosted database.',
          available: 'Explicitly available, priced USD, exact hardware, latest source capture and offer revision.',
          recorded: 'Actual recorded quotes regardless of stock status; cost scenario only, not reservable capacity.',
          approval: 'Scenario implementation does not establish mentor approval.',
          history: 'Only observed points within the same offer revision; no synthetic intervening prices.'
        }
      };
    } catch (error) {
      await db.query('ROLLBACK');
      throw error;
    }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    if (process.argv.length !== 2) throw new Error('Usage: node --env-file-if-exists=.env scripts/diagnose-rental-matches.mjs');
    await saveReceipt('rental-match-diagnostics', await withDatabase(diagnoseRentalMatches));
  } catch (error) { fail(error); }
}
