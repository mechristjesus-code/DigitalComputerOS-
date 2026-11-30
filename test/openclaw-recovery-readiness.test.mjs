import test from 'node:test';
import assert from 'node:assert/strict';
import { assessRecoveryReadiness } from '../integrations/openclaw/recovery-readiness.mjs';

const healthyLedger = () => ({
  ok: true,
  schemaValid: true,
  integrity: 'ok',
  counts: { total: 8, consumed: 3, pending: 4, expired: 1, malformed: 0 }
});
const verifiedBackup = () => ({
  ok: true,
  reasonCode: 'backup_metadata_verified',
  restoreAuthorized: false
});

test('reports owner-review readiness only when both prerequisites pass', () => {
  const result = assessRecoveryReadiness({
    ledgerAudit: healthyLedger(),
    backupVerification: verifiedBackup()
  });
  assert.equal(result.status, 'ready_for_owner_review');
  assert.equal(result.ownerReviewRequired, true);
  assert.equal(result.restoreAuthorized, false);
  assert.equal(result.executionStarted, false);
  assert.deepEqual(result.blockers, []);
});

test('fails closed for null, arrays, absent, or unhealthy audit inputs', () => {
  for (const input of [null, [], {}, { backupVerification: verifiedBackup() }]) {
    assert.equal(assessRecoveryReadiness(input).status, 'blocked');
  }
  const badLedger = healthyLedger();
  badLedger.integrity = 'corrupt';
  const result = assessRecoveryReadiness({ ledgerAudit: badLedger, backupVerification: verifiedBackup() });
  assert.equal(result.status, 'blocked');
  assert.ok(result.blockers.includes('ledger_integrity_not_ok'));
});

test('blocks malformed records, invalid counts, and inconsistent aggregates', () => {
  const malformed = healthyLedger();
  malformed.counts.malformed = 1;
  assert.ok(assessRecoveryReadiness({
    ledgerAudit: malformed, backupVerification: verifiedBackup()
  }).blockers.includes('ledger_has_malformed_records'));

  const invalid = healthyLedger();
  invalid.counts.total = -1;
  assert.ok(assessRecoveryReadiness({
    ledgerAudit: invalid, backupVerification: verifiedBackup()
  }).blockers.includes('ledger_counts_invalid'));

  const inconsistent = healthyLedger();
  inconsistent.counts.consumed = 7;
  inconsistent.counts.pending = 2;
  assert.ok(assessRecoveryReadiness({
    ledgerAudit: inconsistent, backupVerification: verifiedBackup()
  }).blockers.includes('ledger_counts_inconsistent'));

  const outOfRange = healthyLedger();
  outOfRange.counts.expired = 9;
  assert.ok(assessRecoveryReadiness({
    ledgerAudit: outOfRange, backupVerification: verifiedBackup()
  }).blockers.includes('ledger_counts_inconsistent'));
});

test('fails closed when backup is missing, unverified, or improperly authorizing', () => {
  const ledger = healthyLedger();
  assert.ok(assessRecoveryReadiness({ ledgerAudit: ledger }).blockers.includes('backup_verification_missing'));

  const failed = { ok: false, reasonCode: 'checksum_mismatch', restoreAuthorized: false };
  assert.ok(assessRecoveryReadiness({ ledgerAudit: ledger, backupVerification: failed }).blockers.includes('backup_not_verified'));

  const unsafe = { ok: true, reasonCode: 'backup_metadata_verified', restoreAuthorized: true };
  assert.ok(assessRecoveryReadiness({ ledgerAudit: ledger, backupVerification: unsafe }).blockers.includes('backup_authorization_boundary_invalid'));
  assert.equal(assessRecoveryReadiness({
    ledgerAudit: ledger, backupVerification: []
  }).status, 'blocked');
});

test('does not expose ledger details or backup metadata', () => {
  const result = assessRecoveryReadiness({
    ledgerAudit: healthyLedger(),
    backupVerification: verifiedBackup()
  });
  assert.deepEqual(Object.keys(result).sort(), [
    'blockers', 'checks', 'executionStarted', 'ownerReviewRequired',
    'reasonCode', 'restoreAuthorized', 'status'
  ].sort());
});

test('never authorizes or starts recovery on success or failure', () => {
  for (const input of [{}, null, { ledgerAudit: healthyLedger(), backupVerification: verifiedBackup() }]) {
    const result = assessRecoveryReadiness(input);
    assert.equal(result.restoreAuthorized, false);
    assert.equal(result.executionStarted, false);
  }
});
