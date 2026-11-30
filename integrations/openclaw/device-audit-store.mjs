export function createDeviceAuditStore(database) {
  if (!database || typeof database.exec !== 'function' || typeof database.prepare !== 'function') {
    throw new TypeError('A synchronous SQLite connection is required.');
  }
  database.exec(`
    CREATE TABLE IF NOT EXISTS openclaw_device_audit (
      event_id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('inventory.viewed','device.enrolled','device.revoked')),
      device_id TEXT,
      occurred_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS openclaw_device_audit_owner_idx
      ON openclaw_device_audit(owner_id, event_id DESC);
  `);
  const insert = database.prepare(`
    INSERT INTO openclaw_device_audit (owner_id, event_type, device_id, occurred_at)
    VALUES (?, ?, ?, ?)
  `);
  const select = database.prepare(`
    SELECT event_id, event_type, device_id, occurred_at
      FROM openclaw_device_audit
     WHERE owner_id = ?
     ORDER BY event_id DESC
     LIMIT ?
  `);
  return Object.freeze({
    append({ ownerId, eventType, deviceId = null, occurredAt = Date.now() } = {}) {
      if (typeof ownerId !== 'string' || !ownerId || ownerId.length > 128 ||
          !['inventory.viewed','device.enrolled','device.revoked'].includes(eventType) ||
          (deviceId !== null && (typeof deviceId !== 'string' || deviceId.length > 96)) ||
          !Number.isSafeInteger(occurredAt) || occurredAt < 0) {
        throw new TypeError('Invalid device audit event.');
      }
      const result = insert.run(ownerId, eventType, deviceId, occurredAt);
      return Number(result.lastInsertRowid);
    },
    list({ ownerId, limit = 50 } = {}) {
      if (typeof ownerId !== 'string' || !ownerId || ownerId.length > 128 ||
          !Number.isInteger(limit) || limit < 1 || limit > 100) {
        throw new TypeError('Invalid device audit query.');
      }
      return select.all(ownerId, limit).map((row) => ({
        eventId: Number(row.event_id),
        eventType: row.event_type,
        deviceId: row.device_id,
        occurredAt: row.occurred_at
      }));
    }
  });
}
