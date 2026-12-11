import { createDatabase } from '../server/database.mjs';
import { assertTeamSchema } from '../lib/database.mjs';
import { access } from 'node:fs/promises';
let db;
try {
  const major = Number(process.versions.node.split('.')[0]);
  if (major !== 24) throw new Error(`Node.js 24 is required; found ${process.version}.`);
  console.log(`Node ${process.version} on ${process.platform}/${process.arch}`);
  for (const name of ['index.html', 'app.js', 'styles.css']) await access(new URL('../web/' + name, import.meta.url));
  console.log('Web assets: present');
  db = createDatabase();
  await assertTeamSchema(db);
  const { rows } = await db.query(`SELECT current_setting('server_version') AS postgres,
    (SELECT count(*) FROM workload_jobs) AS workload_jobs,
    (SELECT count(*) FROM rental_observations) AS observations,
    (SELECT max(observed_at) FROM rental_observations) AS latest_capture`);
  console.log(JSON.stringify(rows[0], null, 2));
  if (Number(rows[0].workload_jobs) === 0 || Number(rows[0].observations) === 0) throw new Error('The schema is present but data is missing. Run the import commands in LOCAL_DEMO.md.');
  console.log('Ready. Run npm start and open http://127.0.0.1:3000 (or your configured PORT).');
} catch (error) {
  console.error('Check failed:', process.env.DATABASE_URL ? (error.code ?? error.message) : 'DATABASE_URL is missing. Run npm run demo:setup or configure .env.');
  process.exitCode = 1;
} finally { if (db) await db.end(); }
