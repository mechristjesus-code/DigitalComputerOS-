import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildRecoveryManagerReport } from '../lib/recovery-manager.mjs';

const backup = { product: 'Digital Computer OS', schemaVersion: 2, state: { files: { '/notes/a.txt': 'new', '/notes/b.txt': 'same' } } };
const currentState = { files: { '/notes/a.txt': 'old', '/notes/b.txt': 'same', '/notes/keep.txt': 'keep' } };

async function fixtureRoot() {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dcos-recovery-manager-'));
  for (const file of ['server.mjs', 'package.json', 'lib/computer-core.mjs', 'lib/snapshot-store.mjs', 'public/index.html']) {
    const target = path.join(root, file);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, 'fixture');
  }
  const data = path.join(root, 'data');
  await mkdir(data);
  await writeFile(path.join(data, 'system.json'), JSON.stringify({ schemaVersion: 1, processes: [], files: {} }));
  return root;
}

test('coordinates audit, preview and staging without authorizing mutation', async () => {
  const root = await fixtureRoot();
  try {
    const report = await buildRecoveryManagerReport({
      backup, currentState, root,
      generatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    assert.equal(report.mode, 'read-only-recovery-review');
    assert.equal(report.audit.mode, 'read-only');
    assert.equal(report.preview.mode, 'preview-only');
    assert.equal(report.staging.mode, 'staging-plan-only');
    assert.equal(report.preview.changes.replacements[0], '/notes/a.txt');
    assert.equal(report.preview.changes.unchanged[0], '/notes/b.txt');
    assert.equal(report.preview.changes.filesNotInBackup[0], '/notes/keep.txt');
    assert.equal(report.staging.recovery.restoreAllowed, false);
    assert.equal(report.authorization.stagingAllowed, false);
    assert.equal(report.authorization.liveStateMutationAllowed, false);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('reports audit failures without changing state files', async () => {
  const root = await fixtureRoot();
  try {
    const statePath = path.join(root, 'data', 'system.json');
    await writeFile(statePath, '{"broken":true}');
    const before = await readFile(statePath, 'utf8');
    const report = await buildRecoveryManagerReport({ backup, currentState, root });
    assert.equal(report.audit.status, 'FAIL');
    assert.equal(await readFile(statePath, 'utf8'), before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('rejects invalid timestamps and unsafe restore inputs', async () => {
  const root = await fixtureRoot();
  try {
    await assert.rejects(buildRecoveryManagerReport({
      backup, currentState, root, generatedAt: new Date('invalid'),
    }), /timestamp is invalid/);
    await assert.rejects(buildRecoveryManagerReport({
      backup: { ...backup, state: { files: { '/../escape': 'bad' } } },
      currentState, root,
    }), /invalid virtual paths/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
