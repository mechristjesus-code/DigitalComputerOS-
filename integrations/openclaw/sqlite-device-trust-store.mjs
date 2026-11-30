/**
 * Durable SQLite adapter for the OpenClaw device-trust registry.
 *
 * Accepts a caller-owned synchronous SQLite connection (for example,
 * node:sqlite DatabaseSync). It never opens a database path or closes the
 * supplied connection.
 */
export const OPENCLAW_DEVICE_TRUST_SCHEMA = `
CREATE TABLE IF NOT EXISTS openclaw_trusted_devices (
  owner_id TEXT NOT NULL CHECK(length(owner_id) BETWEEN 1 AND 128),
  device_id TEXT NOT NULL CHECK(length(device_id) BETWEEN 8 AND 96),
  approved_at INTEGER NOT NULL,
  last_seen_at INTEGER,
  revoked_at INTEGER,
  PRIMARY KEY (owner_id, device_id)
);
CREATE INDEX IF NOT EXISTS openclaw_trusted_devices_owner_idx
  ON openclaw_trusted_devices(owner_id, approved_at);
`;

const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,96}$/;

function validOwnerId(value) {
  return typeof value === 'string' && value.length > 0 && value.length <= 128;
}

function validTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function validDevice(record) {
  return record && validOwnerId(record.ownerId) &&
    typeof record.deviceId === 'string' && DEVICE_ID_PATTERN.test(record.deviceId) &&
    validTimestamp(record.approvedAt) &&
    (record.lastSeenAt === null || validTimestamp(record.lastSeenAt)) &&
    record.revokedAt === null;
}

function toDevice(row) {
  if (!row) return null;
  return {
    ownerId: row.owner_id,
    deviceId: row.device_id,
    approvedAt: row.approved_at,
    lastSeenAt: row.last_seen_at,
    revokedAt: row.revoked_at
  };
}

export function createSqliteDeviceTrustStore(database) {
  if (!database || typeof database.exec !== 'function' ||
      typeof database.prepare !== 'function') {
    throw new TypeError('A caller-owned synchronous SQLite database connection is required.');
  }

  database.exec(OPENCLAW_DEVICE_TRUST_SCHEMA);

  const selectOne = database.prepare(`
    SELECT owner_id, device_id, approved_at, last_seen_at, revoked_at
      FROM openclaw_trusted_devices
     WHERE owner_id = ? AND device_id = ?
  `);
  const selectOwner = database.prepare(`
    SELECT owner_id, device_id, approved_at, last_seen_at, revoked_at
      FROM openclaw_trusted_devices
     WHERE owner_id = ?
     ORDER BY approved_at ASC, device_id ASC
  `);

  return Object.freeze({
    enrollIfAbsent(record, { maxDevices } = {}) {
      if (!validDevice(record) || !Number.isInteger(maxDevices) ||
          maxDevices < 1 || maxDevices > 500) {
        throw new TypeError('Device enrollment record or capacity is invalid.');
      }

      // One conditional INSERT serializes capacity enforcement with enrollment.
      const inserted = database.prepare(`
        INSERT OR IGNORE INTO openclaw_trusted_devices
          (owner_id, device_id, approved_at, last_seen_at, revoked_at)
        SELECT ?, ?, ?, ?, ?
         WHERE (SELECT COUNT(*) FROM openclaw_trusted_devices WHERE owner_id = ?) < ?
        RETURNING owner_id
      `).get(
        record.ownerId, record.deviceId, record.approvedAt,
        record.lastSeenAt, record.revokedAt, record.ownerId, maxDevices
      );

      if (!inserted) {
        const existing = selectOne.get(record.ownerId, record.deviceId);
        if (existing) return { ok: false, reasonCode: 'device_already_registered' };
        const count = database.prepare(
          'SELECT COUNT(*) AS count FROM openclaw_trusted_devices WHERE owner_id = ?'
        ).get(record.ownerId).count;
        if (count >= maxDevices) return { ok: false, reasonCode: 'device_limit_reached' };
        return { ok: false, reasonCode: 'device_enrollment_rejected' };
      }

      return { ok: true, device: toDevice(selectOne.get(record.ownerId, record.deviceId)) };
    },

    get({ ownerId, deviceId } = {}) {
      if (!validOwnerId(ownerId) || typeof deviceId !== 'string' ||
          !DEVICE_ID_PATTERN.test(deviceId)) {
        throw new TypeError('Device lookup reference is invalid.');
      }
      return toDevice(selectOne.get(ownerId, deviceId));
    },

    listByOwner({ ownerId } = {}) {
      if (!validOwnerId(ownerId)) throw new TypeError('Owner ID is invalid.');
      return selectOwner.all(ownerId).map(toDevice);
    },

    revoke({ ownerId, deviceId, revokedAt } = {}) {
      if (!validOwnerId(ownerId) || typeof deviceId !== 'string' ||
          !DEVICE_ID_PATTERN.test(deviceId) || !validTimestamp(revokedAt)) {
        throw new TypeError('Device revocation request is invalid.');
      }
      const row = database.prepare(`
        UPDATE openclaw_trusted_devices
           SET revoked_at = ?
         WHERE owner_id = ? AND device_id = ? AND revoked_at IS NULL
        RETURNING owner_id, device_id, approved_at, last_seen_at, revoked_at
      `).get(revokedAt, ownerId, deviceId);
      if (row) return { ok: true, device: toDevice(row) };
      const existing = selectOne.get(ownerId, deviceId);
      if (!existing) return { ok: false, reasonCode: 'device_not_registered' };
      return { ok: false, reasonCode: 'device_already_revoked' };
    },

    touchIfActive({ ownerId, deviceId, lastSeenAt } = {}) {
      if (!validOwnerId(ownerId) || typeof deviceId !== 'string' ||
          !DEVICE_ID_PATTERN.test(deviceId) || !validTimestamp(lastSeenAt)) {
        throw new TypeError('Device last-seen update is invalid.');
      }
      const row = database.prepare(`
        UPDATE openclaw_trusted_devices
           SET last_seen_at = ?
         WHERE owner_id = ? AND device_id = ? AND revoked_at IS NULL
        RETURNING owner_id, device_id, approved_at, last_seen_at, revoked_at
      `).get(lastSeenAt, ownerId, deviceId);
      if (row) return { ok: true, device: toDevice(row) };
      const existing = selectOne.get(ownerId, deviceId);
      if (!existing) return { ok: false, reasonCode: 'device_not_registered' };
      return { ok: false, reasonCode: 'device_revoked' };
    }
  });
}
