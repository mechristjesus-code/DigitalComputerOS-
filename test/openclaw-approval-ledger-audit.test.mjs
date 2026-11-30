import test from 'node:test';
import assert from 'node:assert/strict';
import { auditApprovalLedger } from '../integrations/openclaw/approval-ledger-audit.mjs';
import { OPENCLAW_APPROVAL_SCHEMA } from '../integrations/openclaw/sqlite-approval-store.mjs';

let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch {}

test('ledger audit reports missing table without exposing record data', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const result = auditApprovalLedger(db, { now: Date.parse('2026-01-01T00:00:00.000Z') });
    assert.equal(result.ok, false);
    assert.equal(result.reasonCode, 'approval_table_missing');
    assert.deepEqual(result.counts, { total: 0, consumed: 0, pending: 0, expired: 0, malformed: 0 });
    assert.equal(JSON.stringify(result).includes('approvalId'), false);
  } finally { db.close(); }
});

test('ledger audit returns aggregate-only health counts', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(OPENCLAW_APPROVAL_SCHEMA);
    const insert = db.prepare(`
      INSERT INTO openclaw_owner_approvals
      (approval_id, owner_id, action, payload_digest, created_at, expires_at, consumed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const now = '2026-01-01T00:00:00.000Z';
    insert.run('00000000-0000-4000-8000-000000000001', 'owner-a', 'modify_project_files', 'a'.repeat(64), now, '2026-01-01T00:01:00.000Z', null);
    insert.run('00000000-0000-4000-8000-000000000002', 'owner-b', 'modify_project_files', 'b'.repeat(64), now, '2025-12-31T23:59:00.000Z', null);
    insert.run('00000000-0000-4000-8000-000000000003', 'owner-c', 'modify_project_files', 'c'.repeat(64), now, '2026-01-01T00:01:00.000Z', now);

    const result = auditApprovalLedger(db, { now: Date.parse(now) });
    assert.equal(result.ok, true);
    assert.equal(result.integrity, 'ok');
    assert.deepEqual(result.counts, { total: 3, consumed: 1, pending: 1, expired: 1, malformed: 0 });
    const serialized = JSON.stringify(result);
    assert.equal(serialized.includes('owner-a'), false);
    assert.equal(serialized.includes('modify_project_files'), false);
    assert.equal(serialized.includes('a'.repeat(64)), false);
  } finally { db.close(); }
});

test('ledger audit rejects an invalid clock', () => {
  assert.throws(() => auditApprovalLedger({ prepare() {} }, { now: Number.NaN }), /timestamp/);
});
