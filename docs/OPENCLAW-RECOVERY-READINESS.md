# OpenClaw Stage 2.8 — Recovery Readiness

## Purpose
Combine the existing read-only approval-ledger audit and backup metadata verification into one fail-closed readiness report.

## API
`assessRecoveryReadiness({ ledgerAudit, backupVerification })`

The assessment requires:
- ledger audit `ok === true`, valid schema, SQLite integrity `ok`, valid nonnegative aggregate counts, and zero malformed records;
- backup verification `ok === true`, reason `backup_metadata_verified`, and `restoreAuthorized === false`.

## Results
- `ready_for_owner_review`: prerequisites passed; this is not restore authorization.
- `blocked`: one or more prerequisites are missing, malformed, or failed. The report provides bounded reason codes only.

## Security boundary
- Pure in-memory evaluation only; no SQLite, filesystem, network, session, owner-identity, or approval-store access.
- Does not create or consume an owner approval.
- Does not restore, mutate, delete, or execute anything.
- Always returns `restoreAuthorized: false` and `executionStarted: false`.
- Owner review and a separately designed, independently authorized recovery executor remain out of scope.

## Validation
Node tests cover successful preflight, missing inputs, failed integrity, malformed counts, failed backup verification, authorization-boundary violations, and non-disclosure of source details.
