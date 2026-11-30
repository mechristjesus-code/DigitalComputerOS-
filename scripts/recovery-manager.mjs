import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { buildRecoveryManagerReport } from '../lib/recovery-manager.mjs';

const args = process.argv.slice(2);
const [backupPath, currentPath, ...rest] = args;
let root = process.cwd();
for (let i = 0; i < rest.length; i += 1) {
  if (rest[i] === '--root' && rest[i + 1]) {
    root = path.resolve(rest[i + 1]);
    i += 1;
  } else {
    console.error(`Unknown argument: ${rest[i]}`);
    process.exit(2);
  }
}
if (!backupPath || !currentPath) {
  console.error('Usage: node scripts/recovery-manager.mjs BACKUP.json CURRENT-STATE.json [--root PROJECT_ROOT]');
  process.exit(2);
}

try {
  const [backupText, currentText] = await Promise.all([
    readFile(path.resolve(backupPath), 'utf8'),
    readFile(path.resolve(currentPath), 'utf8'),
  ]);
  const report = await buildRecoveryManagerReport({
    backup: JSON.parse(backupText),
    currentState: JSON.parse(currentText),
    root,
  });
  console.log(JSON.stringify(report, null, 2));
  if (report.status === 'FAIL') process.exitCode = 1;
} catch (error) {
  console.error('Recovery review failed:', error.message);
  process.exitCode = 1;
}
