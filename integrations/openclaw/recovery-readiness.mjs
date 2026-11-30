/**
 * Read-only recovery readiness assessment.
 * This module consumes already-normalized audit/verifier results and performs
 * no database, filesystem, approval, restore, or network operations.
 */
function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function assessLedger(ledger) {
  if (!ledger || typeof ledger !== 'object') return 'ledger_audit_missing';
  if (ledger.schemaValid !== true) return 'ledger_schema_invalid';
  if (ledger.integrity !== 'ok') return 'ledger_integrity_not_ok';
  if (!ledger.counts || typeof ledger.counts !== 'object') return 'ledger_counts_missing';
  const keys = ['total', 'consumed', 'pending', 'expired', 'malformed'];
  if (keys.some((key) => !isCount(ledger.counts[key]))) return 'ledger_counts_invalid';
  if (ledger.counts.malformed !== 0) return 'ledger_has_malformed_records';
  if (ledger.ok !== true) return 'ledger_audit_not_ok';
  return null;
}

function assessBackup(backup) {
  if (!backup || typeof backup !== 'object') return 'backup_verification_missing';
  if (backup.restoreAuthorized !== false) return 'backup_authorization_boundary_invalid';
  if (backup.ok !== true) return 'backup_not_verified';
  if (backup.reasonCode !== 'backup_metadata_verified') return 'backup_verification_result_invalid';
  return null;
}

/**
 * Returns readiness for a separate owner review only. It never grants
 * restore permission; owner authorization and recovery execution are outside
 * this module's scope.
 */
export function assessRecoveryReadiness({ ledgerAudit, backupVerification } = {}) {
  const blockers = [
    assessLedger(ledgerAudit),
    assessBackup(backupVerification)
  ].filter(Boolean);

  const ready = blockers.length === 0;
  return Object.freeze({
    status: ready ? 'ready_for_owner_review' : 'blocked',
    reasonCode: ready ? 'recovery_prerequisites_verified' : 'recovery_prerequisites_incomplete',
    checks: Object.freeze({
      ledgerAuditPassed: assessLedger(ledgerAudit) === null,
      backupMetadataVerified: assessBackup(backupVerification) === null
    }),
    blockers: Object.freeze(blockers),
    ownerReviewRequired: true,
    restoreAuthorized: false,
    executionStarted: false
  });
}
