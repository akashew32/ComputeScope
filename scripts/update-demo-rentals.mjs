// Add the packaged, verified source captures to an existing team database.
// No schema creation, DROP/TRUNCATE, availability overrides, or workload edits.
import { readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { readCapture } from '../lib/acquisition.mjs';
import { importLium } from '../lib/lium.mjs';
import { withDatabase, fail } from '../lib/database.mjs';
import { saveReceipt } from '../lib/receipts.mjs';
import { diagnoseRentalMatches } from './diagnose-rental-matches.mjs';

try {
  if (process.argv.length !== 2) throw new Error('Usage: npm run demo:update-rentals');
  const directory = new URL('../datasets/', import.meta.url);
  const files = (await readdir(directory)).filter(name => /^lium-[A-Za-z0-9T._-]+\.json\.gz$/.test(name));
  if (!files.length) throw new Error('No packaged Lium captures were found in datasets/.');
  const captures = [];
  // Verify every sidecar, raw hash, schema and timestamp before any DB write.
  for (const name of files) {
    const file = fileURLToPath(new URL(name, directory));
    captures.push({ file: name, ...await readCapture(file) });
  }
  captures.sort((a, b) => a.metadata.observedAt.localeCompare(b.metadata.observedAt) || a.file.localeCompare(b.file));
  const imports = [];
  const diagnostics = await withDatabase(async db => {
    for (const capture of captures) {
      const result = await importLium(db, capture.payload, { observedAt: capture.metadata.observedAt });
      imports.push({ file: capture.file, ...result });
      // Each capture is its own atomic transaction. Preserve a receipt if a
      // later capture fails; a rerun safely replays earlier committed captures.
      await saveReceipt('lium-demo-update', { file: capture.file, capture: capture.metadata, result });
    }
    return diagnoseRentalMatches(db);
  });
  await saveReceipt('rental-match-diagnostics', { imports, ...diagnostics });
  console.log('Rental update verified. Restart the application to clear its short-lived response cache.');
  console.log('These are saved source observations. They do not guarantee that capacity is still available now.');
} catch (error) { fail(error); }
