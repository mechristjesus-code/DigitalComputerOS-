import { readFile } from 'node:fs/promises';import { buildRestorePreview } from '../lib/restore-preview.mjs';
const [backupPath,statePath]=process.argv.slice(2);if(!backupPath||!statePath){console.error('Usage: node scripts/restore-preview.mjs BACKUP.json CURRENT-STATE.json');process.exit(2);}
try{const backup=JSON.parse(await readFile(backupPath,'utf8'));const current=JSON.parse(await readFile(statePath,'utf8'));console.log(JSON.stringify(buildRestorePreview(backup,current),null,2));}catch(e){console.error('Preview failed:',e.message);process.exitCode=1;}
