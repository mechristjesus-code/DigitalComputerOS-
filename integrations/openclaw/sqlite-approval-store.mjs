/**
 * SQLite persistence adapter for the OpenClaw owner-approval service.
 *
 * Pass a caller-owned node:sqlite DatabaseSync-compatible connection. This
 * module deliberately does not open files, choose paths, or close the database.
 */
export const OPENCLAW_APPROVAL_SCHEMA = `
CREATE TABLE IF NOT EXISTS openclaw_owner_approvals (
  approval_id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL CHECK(length(owner_id) BETWEEN 1 AND 128),
  action TEXT NOT NULL CHECK(length(action) BETWEEN 1 AND 128),
  payload_digest TEXT NOT NULL CHECK(length(payload_digest) = 64),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  consumed_at TEXT
);
CREATE INDEX IF NOT EXISTS openclaw_owner_approvals_expiry_idx
  ON openclaw_owner_approvals(expires_at);
`;

function validIso(value) {
  if (typeof value !== 'string') return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString() === value;
}

function validApproval(record) {
  return record && typeof record === 'object'
    && typeof record.approvalId === 'string' && /^[0-9a-f-]{36}$/i.test(record.approvalId)
    && typeof record.ownerId === 'string' && record.ownerId.trim().length > 0 && record.ownerId.length <= 128
    && typeof record.action === 'string' && record.action.length > 0 && record.action.length <= 128
    && typeof record.payloadDigest === 'string' && /^[a-f0-9]{64}$/.test(record.payloadDigest)
    && validIso(record.createdAt) && validIso(record.expiresAt)
    && record.consumedAt === null;
}

export function createSqliteApprovalStore(database) {
  if (!database || typeof database.exec !== 'function' || typeof database.prepare !== 'function') {
    throw new TypeError('A caller-owned synchronous SQLite database connection is required.');
  }

  database.exec(OPENCLAW_APPROVAL_SCHEMA);

  return Object.freeze({
    insertApproval(record) {
      if (!validApproval(record)) throw new TypeError('Approval record is invalid.');
      const result = database.prepare(`
        INSERT OR IGNORE INTO openclaw_owner_approvals
          (approval_id, owner_id, action, payload_digest, created_at, expires_at, consumed_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL)
      `).run(
        record.approvalId, record.ownerId, record.action, record.payloadDigest,
        record.createdAt, record.expiresAt
      );
      return result.changes === 1;
    },

    consumeApprovalOnce({ approvalId, ownerId, action, payloadDigest, consumedAt } = {}) {
      if (typeof approvalId !== 'string' || typeof ownerId !== 'string'
        || typeof action !== 'string' || !/^[a-f0-9]{64}$/.test(payloadDigest ?? '')
        || !validIso(consumedAt)) {
        throw new TypeError('Approval consumption request is invalid.');
      }
      // A single conditional UPDATE is the atomic compare-and-consume operation.
      // SQLite serializes writers; the second consumer sees consumed_at != NULL.
      const row = database.prepare(`
        UPDATE openclaw_owner_approvals
           SET consumed_at = ?
         WHERE approval_id = ?
           AND owner_id = ?
           AND action = ?
           AND payload_digest = ?
           AND consumed_at IS NULL
           AND expires_at > ?
        RETURNING approval_id
      `).get(consumedAt, approvalId, ownerId, action, payloadDigest, consumedAt);
      return Boolean(row);
    }
  });
}
