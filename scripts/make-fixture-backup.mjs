import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-fixture-'));
const previous = process.cwd();
try {
  process.chdir(temp);
  const core = await import(pathToFileURL(path.join(root, 'lib/computer-core.mjs')).href);
  await core.getSnapshot();
  const backup = await core.exportBackup();
  const output = path.join(root, 'test-artifacts/state-fixture.json');
  await mkdir(path.dirname(output), { recursive: true });
  await writeFile(output, JSON.stringify(backup, null, 2));
  console.log(`Wrote disposable simulator fixture backup to ${output}`);
} finally { process.chdir(previous); await rm(temp, { recursive: true, force: true }); }
