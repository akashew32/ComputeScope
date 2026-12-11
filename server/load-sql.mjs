import { readFileSync } from 'node:fs';

// Opt in only after the owner has run npm run db:optimize-summary on this database.
export function loadSql(file) {
  const variant = process.env.SQL_VARIANT ?? 'baseline';
  if (!['baseline', 'optimized'].includes(variant)) throw new Error('SQL_VARIANT must be baseline or optimized.');
  const folder = variant === 'optimized' && /^(07|08|09|10)_/.test(file) ? 'optimized/' : '';
  return readFileSync(new URL('../sql_queries/' + folder + file, import.meta.url), 'utf8').trim().replace(/;$/, '');
}
