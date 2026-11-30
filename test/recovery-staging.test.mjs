import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRecoveryStagingManifest } from '../lib/recovery-staging.mjs';

const backup = (files) => ({
  product: 'Digital Computer OS',
  schemaVersion: 2,
  state: { files },
});
const preview = (changes) => ({
  mode: 'preview-only',
  restoreAllowed: false,
  changes: {
    newFiles: changes.newFiles ?? [],
    replacements: changes.replacements ?? [],
    unchanged: changes.unchanged ?? [],
  },
});

test('builds a digest manifest without embedding file contents or authorizing restore', () => {
  const source = backup({ '/notes/a.txt': 'hello', '/notes/b.txt': 'world' });
  const plan = buildRecoveryStagingManifest(source, preview({
    newFiles: ['/notes/b.txt'],
    replacements: ['/notes/a.txt'],
  }), { generatedAt: new Date('2026-01-01T00:00:00.000Z') });

  assert.equal(plan.mode, 'staging-plan-only');
  assert.equal(plan.recovery.staged, false);
  assert.equal(plan.recovery.approved, false);
  assert.equal(plan.recovery.restoreAllowed, false);
  assert.equal(plan.entries.length, 2);
  assert.match(plan.entries[0].sha256, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(plan).includes('hello'), false);
  assert.equal(JSON.stringify(plan).includes('world'), false);
});

test('rejects unsafe paths and oversized files', () => {
  assert.throws(() => buildRecoveryStagingManifest(
    backup({ '/../escape': 'x' }),
    preview({ newFiles: ['/../escape'] }),
  ), /invalid virtual path/);
  assert.throws(() => buildRecoveryStagingManifest(
    backup({ '/large': 'x'.repeat(32_001) }),
    preview({ newFiles: ['/large'] }),
  ), /oversized/);
});

test('rejects mismatched or duplicate classifications', () => {
  assert.throws(() => buildRecoveryStagingManifest(
    backup({ '/a': 'x' }),
    preview({ newFiles: [] }),
  ), /does not classify every/);
  assert.throws(() => buildRecoveryStagingManifest(
    backup({ '/a': 'x' }),
    preview({ newFiles: ['/a'], unchanged: ['/a'] }),
  ), /duplicate/);
});

test('requires a non-mutating preview and enforces aggregate size', () => {
  assert.throws(() => buildRecoveryStagingManifest(
    backup({ '/a': 'x' }),
    { ...preview({ newFiles: ['/a'] }), restoreAllowed: true },
  ), /valid non-mutating/);
  const files = Object.fromEntries(Array.from({ length: 66 }, (_, index) => [
    `/file-${index}.txt`,
    'x'.repeat(32_000),
  ]));
  assert.throws(() => buildRecoveryStagingManifest(
    backup(files),
    preview({ newFiles: Object.keys(files) }),
  ), /total staging size/);
});
