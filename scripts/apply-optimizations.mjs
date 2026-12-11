import { readFile } from 'node:fs/promises';
import { withDatabase, fail } from '../lib/database.mjs';
try {
  await withDatabase(async client => {
    await client.query(await readFile(new URL('../performance/001-query-indexes.sql', import.meta.url), 'utf8'));
    console.log('ComputeScope analytical indexes are present.');
  });
} catch (error) { fail(error); }
