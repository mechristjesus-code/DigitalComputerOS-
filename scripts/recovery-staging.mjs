import { readFile } from 'node:fs/promises';
import { buildRecoveryStagingManifest } from '../lib/recovery-staging.mjs';

const [backupPath, previewPath] = process.argv.slice(2);
if (!backupPath || !previewPath) {
  console.error('Usage: node scripts/recovery-staging.mjs BACKUP.json PREVIEW.json');
  process.exit(2);
}

try {
  const backup = JSON.parse(await readFile(backupPath, 'utf8'));
  const preview = JSON.parse(await readFile(previewPath, 'utf8'));
  const manifest = buildRecoveryStagingManifest(backup, preview);
  console.log(JSON.stringify(manifest, null, 2));
} catch (error) {
  console.error('Recovery staging plan failed:', error.message);
  process.exitCode = 1;
}
