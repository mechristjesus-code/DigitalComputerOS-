import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const original = process.cwd();
const temp = await mkdtemp(path.join(os.tmpdir(), 'dcos-test-'));
process.chdir(temp);
const core = await import(pathToFileURL(path.resolve(original, 'lib/computer-core.mjs')).href + `?test=${Date.now()}`);
test.after(async () => { process.chdir(original); await rm(temp, { recursive: true, force: true }); });

test('snapshot is clearly simulated and exposes virtual baseline files', async () => {
  const snapshot = await core.getSnapshot();
  assert.equal(snapshot.system.mode, 'SIMULATED');
  assert.ok(snapshot.processes.length >= 4);
  assert.ok(snapshot.system.fileCount >= 2);
});
test('safe command interpreter supports help/status/list and rejects shell syntax', async () => {
  assert.match((await core.runSafeCommand('help')).output, /Approved commands/);
  assert.match((await core.runSafeCommand('status')).output, /SIMULATED/);
  assert.match((await core.runSafeCommand('process list')).output, /kernel/);
  await assert.rejects(core.runSafeCommand('cat /etc/passwd'), /No host shell/);
  await assert.rejects(core.runSafeCommand('process stop kernel'), /cannot be stopped/);
});
test('virtual file CRUD and path traversal protection', async () => {
  await core.writeVirtualFile('/projects/test.txt', 'hello');
  assert.equal((await core.readVirtualFile('/projects/test.txt')).content, 'hello');
  assert.ok((await core.listFiles()).some((f) => f.path === '/projects/test.txt'));
  await assert.rejects(core.writeVirtualFile('/../outside.txt', 'x'), /Path traversal/);
  await core.deleteVirtualFile('/projects/test.txt');
  await assert.rejects(core.readVirtualFile('/projects/test.txt'), /not found/);
});
test('process catalog and backup import/export', async () => {
  await core.controlProcess('notes', 'launch');
  assert.ok((await core.getSnapshot()).processes.some((p) => p.id === 'notes' && p.status === 'running'));
  const backup = await core.exportBackup();
  await core.writeVirtualFile('/projects/change.txt', 'data');
  const result = await core.importBackup(backup);
  assert.equal(result.restored, true);
  assert.ok(!(await core.listFiles()).some((f) => f.path === '/projects/change.txt'));
  await assert.rejects(core.importBackup({ product: 'other' }), /not recognized/);
});
