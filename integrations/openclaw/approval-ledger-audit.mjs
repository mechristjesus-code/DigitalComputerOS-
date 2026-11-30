/**
 * Read-only aggregate diagnostics for the OpenClaw SQLite approval ledger.
 * This module never returns approval IDs, owner IDs, payload digests, or contents.
 */
const REQUIRED_COLUMNS = [
  'approval_id', 'owner_id', 'action', 'payload_digest',
  'created_at', 'expires_at', 'consumed_at'
];

export function auditApprovalLedger(database, { now = Date.now() } = {}) {
  if (!database || typeof database.prepare !== 'function') {
    throw new TypeError('A caller-owned SQLite database connection is required.');
  }
  if (!Number.isFinite(now)) throw new TypeError('A finite audit timestamp is required.');

  const table = database.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
  ).get('openclaw_owner_approvals');

  if (!table) {
    return Object.freeze({
      ok: false, schemaValid: false, integrity: 'not_checked',
      reasonCode: 'approval_table_missing',
      counts: Object.freeze({ total: 0, consumed: 0, pending: 0, expired: 0, malformed: 0 })
    });
  }

  const columns = database.prepare('PRAGMA table_info(openclaw_owner_approvals)').all()
    .map((column) => column.name);
  const schemaValid = REQUIRED_COLUMNS.every((name) => columns.includes(name));
  if (!schemaValid) {
    return Object.freeze({
      ok: false, schemaValid: false, integrity: 'not_checked',
      reasonCode: 'approval_schema_incomplete',
      counts: Object.freeze({ total: 0, consumed: 0, pending: 0, expired: 0, malformed: 0 })
    });
  }

  const nowIso = new Date(now).toISOString();
  const row = database.prepare(`
    SELECT
      COUNT(*) AS total,
      COALESCE(SUM(CASE WHEN consumed_at IS NOT NULL THEN 1 ELSE 0 END), 0) AS consumed,
      COALESCE(SUM(CASE WHEN consumed_at IS NULL AND expires_at > ? THEN 1 ELSE 0 END), 0) AS pending,
      COALESCE(SUM(CASE WHEN expires_at <= ? THEN 1 ELSE 0 END), 0) AS expired,
      COALESCE(SUM(CASE WHEN
        approval_id IS NULL OR length(owner_id) NOT BETWEEN 1 AND 128
        OR length(action) NOT BETWEEN 1 AND 128
        OR length(payload_digest) != 64
        OR length(created_at) != 24 OR length(expires_at) != 24
        THEN 1 ELSE 0 END), 0) AS malformed
    FROM openclaw_owner_approvals
  `).get(nowIso, nowIso);

  const integrityRow = database.prepare('PRAGMA integrity_check').get();
  const integrity = integrityRow?.integrity_check ?? 'unknown';
  const counts = Object.freeze({
    total: Number(row.total), consumed: Number(row.consumed),
    pending: Number(row.pending), expired: Number(row.expired),
    malformed: Number(row.malformed)
  });
  return Object.freeze({
    ok: integrity === 'ok' && counts.malformed === 0,
    schemaValid: true,
    integrity,
    reasonCode: integrity !== 'ok' ? 'sqlite_integrity_check_failed'
      : counts.malformed ? 'malformed_approval_records' : 'ledger_healthy',
    counts
  });
}
