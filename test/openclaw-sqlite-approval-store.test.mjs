import test from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteApprovalStore } from '../integrations/openclaw/sqlite-approval-store.mjs';

let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  // Node versions without the built-in SQLite module retain the rest of the suite.
}

test('SQLite approval store persists and consumes a record exactly once', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const first = createSqliteApprovalStore(db);
    const second = createSqliteApprovalStore(db);
    const record = {
      approvalId: '8b0b4e5d-8c3a-4f8b-9a3c-123456789abc',
      ownerId: 'owner-1',
      action: 'modify_project_files',
      payloadDigest: 'a'.repeat(64),
      createdAt: '2026-11-30T12:00:00.000Z',
      expiresAt: '2026-11-30T12:01:00.000Z',
      consumedAt: null
    };
    assert.equal(first.insertApproval(record), true);
    assert.equal(second.insertApproval(record), false);
    const input = {
      approvalId: record.approvalId,
      ownerId: record.ownerId,
      action: record.action,
      payloadDigest: record.payloadDigest,
      consumedAt: '2026-11-30T12:00:10.000Z'
    };
    assert.equal(first.consumeApprovalOnce(input), true);
    assert.equal(second.consumeApprovalOnce(input), false);
    assert.equal(db.prepare('SELECT consumed_at FROM openclaw_owner_approvals WHERE approval_id = ?').get(record.approvalId).consumed_at, input.consumedAt);
  } finally {
    db.close();
  }
});

test('SQLite approval store rejects wrong owner, action, digest, and expired records', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const store = createSqliteApprovalStore(db);
    const record = {
      approvalId: '9b0b4e5d-8c3a-4f8b-9a3c-123456789abc',
      ownerId: 'owner-1',
      action: 'modify_project_files',
      payloadDigest: 'b'.repeat(64),
      createdAt: '2026-11-30T12:00:00.000Z',
      expiresAt: '2026-11-30T12:01:00.000Z',
      consumedAt: null
    };
    assert.equal(store.insertApproval(record), true);
    const base = {
      approvalId: record.approvalId, ownerId: record.ownerId,
      action: record.action, payloadDigest: record.payloadDigest,
      consumedAt: '2026-11-30T12:01:00.000Z'
    };
    assert.equal(store.consumeApprovalOnce({ ...base, ownerId: 'other-owner' }), false);
    assert.equal(store.consumeApprovalOnce({ ...base, action: 'delete_project_files' }), false);
    assert.equal(store.consumeApprovalOnce({ ...base, payloadDigest: 'c'.repeat(64) }), false);
    assert.equal(store.consumeApprovalOnce(base), false);
  } finally {
    db.close();
  }
});
