import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyApprovalBackup } from '../integrations/openclaw/approval-backup-verifier.mjs';

const now = Date.parse('2026-11-30T12:00:00.000Z');
const base = {
  formatVersion: 1,
  databaseId: 'openclaw-approval-ledger-prod',
  schemaId: 'openclaw-owner-approvals-v1',
  createdAt: '2026-11-29T12:00:00.000Z',
  sizeBytes: 4096,
  sha256: 'a'.repeat(64)
};
const args = () => ({
  manifest: { ...base },
  observed: { ...base },
  expected: {
    formatVersion: 1,
    databaseId: base.databaseId,
    schemaId: base.schemaId
  },
  now
});

test('accepts matching, recent backup metadata without authorizing restore', () => {
  const result = verifyApprovalBackup(args());
  assert.equal(result.ok, true);
  assert.equal(result.restoreAuthorized, false);
  assert.deepEqual(result.verifiedFields, ['formatVersion', 'databaseId', 'schemaId', 'createdAt', 'sizeBytes', 'sha256']);
});

test('rejects checksum mismatch', () => {
  const input = args();
  input.observed.sha256 = 'b'.repeat(64);
  assert.equal(verifyApprovalBackup(input).reasonCode, 'checksum_mismatch');
});

test('rejects size mismatch and oversized values', () => {
  const input = args();
  input.observed.sizeBytes++;
  assert.equal(verifyApprovalBackup(input).reasonCode, 'size_mismatch');
  const oversized = args();
  oversized.manifest.sizeBytes = 1_000_000_000_001;
  oversized.observed.sizeBytes = oversized.manifest.sizeBytes;
  assert.equal(verifyApprovalBackup(oversized).reasonCode, 'size_mismatch');
});

test('rejects unexpected database and schema identities', () => {
  const input = args();
  input.expected.databaseId = 'another-ledger';
  assert.equal(verifyApprovalBackup(input).reasonCode, 'database_or_schema_mismatch');
  const schema = args();
  schema.observed.schemaId = 'unknown-schema';
  assert.equal(verifyApprovalBackup(schema).reasonCode, 'database_or_schema_mismatch');
});

test('rejects stale and future-dated backups', () => {
  const stale = args();
  stale.manifest.createdAt = '2026-09-01T00:00:00.000Z';
  stale.observed.createdAt = stale.manifest.createdAt;
  assert.equal(verifyApprovalBackup(stale).reasonCode, 'backup_too_old');
  const future = args();
  future.manifest.createdAt = '2026-12-01T00:00:00.000Z';
  future.observed.createdAt = future.manifest.createdAt;
  assert.equal(verifyApprovalBackup(future).reasonCode, 'backup_timestamp_in_future');
});

test('rejects malformed hashes, timestamps, and missing metadata', () => {
  const hash = args();
  hash.manifest.sha256 = 'not-a-hash';
  assert.equal(verifyApprovalBackup(hash).reasonCode, 'checksum_mismatch');
  const timestamp = args();
  timestamp.manifest.createdAt = 'yesterday';
  assert.equal(verifyApprovalBackup(timestamp).reasonCode, 'timestamp_mismatch');
  assert.equal(verifyApprovalBackup({}).reasonCode, 'invalid_input');
});

test('never reports restore authorization, including failure paths', () => {
  assert.equal(verifyApprovalBackup(args()).restoreAuthorized, false);
  assert.equal(verifyApprovalBackup({}).restoreAuthorized, false);
});
