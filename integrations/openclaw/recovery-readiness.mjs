/**
 * Read-only recovery readiness assessment.
 * This module consumes already-normalized audit/verifier results and performs
 * no database, filesystem, approval, restore, or network operations.
 */
function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function assessLedger(ledger) {
  if (!isRecord(ledger)) return 'ledger_audit_missing';
  if (ledger.schemaValid !== true) return 'ledger_schema_invalid';
  if (ledger.integrity !== 'ok') return 'ledger_integrity_not_ok';
  if (!isRecord(ledger.counts)) return 'ledger_counts_missing';

  const counts = ledger.counts;
  const keys = ['total', 'consumed', 'pending', 'expired', 'malformed'];
  if (keys.some((key) => !isCount(counts[key]))) return 'ledger_counts_invalid';
  if (keys.slice(1).some((key) => counts[key] > counts.total)
      || counts.consumed + counts.pending > counts.total) {
    return 'ledger_counts_inconsistent';
  }
  if (counts.malformed !== 0) return 'ledger_has_malformed_records';
  if (ledger.ok !== true) return 'ledger_audit_not_ok';
  return null;
}

function assessBackup(backup) {
  if (!isRecord(backup)) return 'backup_verification_missing';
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
export function assessRecoveryReadiness(input = {}) {
  const safeInput = isRecord(input) ? input : {};
  const { ledgerAudit, backupVerification } = safeInput;
  const ledgerBlocker = assessLedger(ledgerAudit);
  const backupBlocker = assessBackup(backupVerification);
  const blockers = [ledgerBlocker, backupBlocker].filter(Boolean);
  const ready = blockers.length === 0;

  return Object.freeze({
    status: ready ? 'ready_for_owner_review' : 'blocked',
    reasonCode: ready ? 'recovery_prerequisites_verified' : 'recovery_prerequisites_incomplete',
    checks: Object.freeze({
      ledgerAuditPassed: ledgerBlocker === null,
      backupMetadataVerified: backupBlocker === null
    }),
    blockers: Object.freeze(blockers),
    ownerReviewRequired: true,
    restoreAuthorized: false,
    executionStarted: false
  });
}
