import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createSnapshot, listSnapshots, readSnapshot, MAX_SNAPSHOTS } from '../lib/snapshot-store.mjs';

const makeBackup = () => ({
  product: 'Digital Computer OS',
  schemaVersion: 2,
  exportedAt: '2026-11-29T00:00:00.000Z',
  state: { files: { '/readme.txt': 'safe baseline' }, processes: [] },
});
const idFor = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');

test('snapshot store writes private immutable files and verifies SHA-256 integrity', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try {
    const created = await createSnapshot(makeBackup(), { directory, id: idFor(1) });
    assert.equal(created.integrityValid, true);
    assert.equal(created.fileCount, 1);
    const loaded = await readSnapshot(created.id, { directory });
    assert.equal(loaded.sha256, created.sha256);
    assert.deepEqual(loaded.backup, makeBackup());
    const info = await readdir(directory);
    assert.deepEqual(info, [created.id + '.json']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('snapshot IDs cannot overwrite an existing snapshot', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try {
    const first = await createSnapshot(makeBackup(), { directory, id: idFor(9) });
    const changed = makeBackup();
    changed.state.files['/readme.txt'] = 'replacement';
    await assert.rejects(createSnapshot(changed, { directory, id: idFor(9) }), /already exists/);
    assert.deepEqual((await readSnapshot(first.id, { directory })).backup, makeBackup());
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('snapshot store reports corrupted entries and blocks reads/restores', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try {
    const created = await createSnapshot(makeBackup(), { directory, id: idFor(2) });
    const file = path.join(directory, created.id + '.json');
    const envelope = JSON.parse(await readFile(file, 'utf8'));
    envelope.backup.state.files['/readme.txt'] = 'tampered';
    await writeFile(file, JSON.stringify(envelope));
    const listed = await listSnapshots({ directory });
    assert.equal(listed[0].integrityValid, false);
    await assert.rejects(readSnapshot(created.id, { directory }), /integrity check failed/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('snapshot store retains only the newest bounded history', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try {
    for (let n = 1; n <= MAX_SNAPSHOTS + 2; n += 1) {
      await createSnapshot(makeBackup(), {
        directory,
        id: idFor(n),
        now: new Date(Date.UTC(2026, 0, n)),
      });
    }
    const listed = await listSnapshots({ directory });
    assert.equal(listed.length, MAX_SNAPSHOTS);
    assert.equal(listed[0].id, idFor(MAX_SNAPSHOTS + 2));
    assert.equal(listed.at(-1).id, idFor(3));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('snapshot store rejects invalid IDs, backup data, and oversized snapshots', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dcos-snapshots-'));
  try {
    await assert.rejects(createSnapshot({}, { directory }), /valid Digital Computer OS backup/);
    await assert.rejects(readSnapshot('../escape', { directory }), /ID is invalid/);
    const large = makeBackup();
    large.state.files['/large.txt'] = 'x'.repeat(5 * 1024 * 1024);
    await assert.rejects(createSnapshot(large, { directory }), /5 MiB size limit/);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
