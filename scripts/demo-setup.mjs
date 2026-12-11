import { readFile, writeFile, readdir } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import pg from 'pg';
import { assertTeamSchema } from '../lib/database.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
process.chdir(root);
const envPath = new URL('../.env', import.meta.url);
function run(command, args, env = process.env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: root, stdio: 'inherit', env, shell: false });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`${command} exited with status ${code}.`)));
  });
}
try {
  if (Number(process.versions.node.split('.')[0]) !== 24) throw new Error('Use Node.js 24 LTS, then run npm ci again.');
  let text = await readFile(envPath, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return ''; throw error;
  });
  const previous = parseEnv(text);
  // Local setup never imports data into a configured hosted/shared database.
  if (previous.DATABASE_URL) {
    const url = new URL(previous.DATABASE_URL);
    if (!['localhost', '127.0.0.1'].includes(url.hostname) || url.port !== '5437' || url.pathname !== '/computescope' || url.username !== 'computescope') {
      throw new Error('This .env points to an existing database. Use npm run doctor and npm start; local Docker setup only targets localhost:5437/computescope.');
    }
  }
  let password = previous.POSTGRES_PASSWORD;
  if (!password || password === 'replace_with_a_local_password') {
    const configuredPassword = previous.DATABASE_URL ? decodeURIComponent(new URL(previous.DATABASE_URL).password) : '';
    password = configuredPassword && configuredPassword !== 'replace_with_a_local_password' ? configuredPassword : randomBytes(24).toString('hex');
  }
  const localUrl = new URL(previous.DATABASE_URL ?? 'postgresql://computescope@127.0.0.1:5437/computescope');
  const oldPassword = decodeURIComponent(localUrl.password);
  if (oldPassword && oldPassword !== 'replace_with_a_local_password' && oldPassword !== password) {
    throw new Error('DATABASE_URL and POSTGRES_PASSWORD use different local passwords. Make them agree before starting Docker.');
  }
  localUrl.password = password;
  const url = localUrl.toString();
  const values = { POSTGRES_PASSWORD: password, DATABASE_URL: url };
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${JSON.stringify(value)}`;
    const pattern = new RegExp(`^${key}=.*$`, 'm');
    text = pattern.test(text) ? text.replace(pattern, () => line) : text.trimEnd() + '\n' + line + '\n';
  }
  await writeFile(envPath, text.trimStart(), { mode: 0o600 });
  const env = { ...process.env, ...parseEnv(text) };
  console.log('Starting the local PostgreSQL 17 database with Docker Desktop…');
  await run('docker', ['compose', 'up', '-d', '--wait', 'db'], env);
  const client = new pg.Client({ connectionString: url, connectionTimeoutMillis: 10000 });
  await client.connect();
  try {
    const { rows } = await client.query("SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema=current_schema() AND table_type='BASE TABLE'");
    if (rows[0].n === 0) await client.query(await readFile(new URL('../schema.sql', import.meta.url), 'utf8'));
    await assertTeamSchema(client);
  } finally { await client.end(); }
  console.log('Importing the pinned workload file and recorded rental snapshots…');
  await run(process.execPath, ['scripts/ingest-workloads.mjs'], env);
  const captures = (await readdir(new URL('../datasets/', import.meta.url))).filter(name => /^lium-.*\.json\.gz$/.test(name)).sort();
  for (const file of captures) await run(process.execPath, ['scripts/ingest-lium.mjs', 'datasets/' + file], env);
  await run(process.execPath, ['scripts/apply-optimizations.mjs'], env);
  await run(process.execPath, ['scripts/profile-data.mjs'], env);
  console.log('\nSetup complete. Run npm start, then open http://127.0.0.1:3000.');
  console.log('The imports can be repeated safely. Docker keeps the database in its named volume.');
} catch (error) {
  const message = String(error.message ?? error).replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[database URL hidden]');
  console.error('\nSetup stopped:', message);
  console.error('For local setup, install/start Docker Desktop. For a team database, set DATABASE_URL in .env and run npm run doctor.');
  process.exitCode = 1;
}
