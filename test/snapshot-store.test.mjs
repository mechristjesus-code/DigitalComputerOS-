import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSnapshot, deleteSnapshot, listSnapshots, readSnapshot, MAX_SNAPSHOTS } from '../lib/snapshot-store.mjs';

const backup = () => ({
  product: 'Digital Computer OS',
  schemaVersion: 2,
  exportedAt: new Date().toISOString(),
  state: { files: { '/notes.txt': 'hello' }, processes: [] },
});

async function withDirectory(run) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try { await run(directory); } finally { await rm(directory, { recursive: true, force: true }); }
}

test('snapshot store creates, lists, reads, and deletes an immutable backup record', async () => withDirectory(async (directory) => {
  const source = backup();
  const created = await createSnapshot({ label: 'Before update', backup: source }, directory);
  source.state.files['/notes.txt'] = 'changed';
  const records = await listSnapshots(directory);
  assert.equal(records.length, 1);
  assert.equal(records[0].id, created.id);
  assert.equal(records[0].label, 'Before update');
  const restored = await readSnapshot(created.id, directory);
  assert.equal(restored.backup.state.files['/notes.txt'], 'hello');
  assert.deepEqual(await deleteSnapshot(created.id, directory), { deleted: true, id: created.id });
  assert.deepEqual(await listSnapshots(directory), []);
}));

test('snapshot store rejects invalid labels, backup shapes, and traversal IDs', async () => withDirectory(async (directory) => {
  await assert.rejects(createSnapshot({ label: '', backup: backup() }, directory), /label/);
  await assert.rejects(createSnapshot({ label: 'valid', backup: {} }, directory), /backup/);
  await assert.rejects(readSnapshot('../escape', directory), /ID is invalid/);
  await assert.rejects(deleteSnapshot('../../escape', directory), /ID is invalid/);
}));

test('snapshot store enforces the retention ceiling without deleting existing records', async () => withDirectory(async (directory) => {
  for (let index = 0; index < MAX_SNAPSHOTS; index += 1) {
    await createSnapshot({ label: `Snapshot ${index}`, backup: backup() }, directory);
  }
  await assert.rejects(createSnapshot({ label: 'One too many', backup: backup() }, directory), /Snapshot limit reached/);
  assert.equal((await listSnapshots(directory)).length, MAX_SNAPSHOTS);
}));
