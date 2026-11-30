const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,96}$/;
const DEFAULT_MAX_DEVICES_PER_OWNER = 100;
const MAX_DEVICES_PER_OWNER = 500;

const denied = (reasonCode) => ({
  ok: false,
  reasonCode,
  trusted: false,
  authenticated: false,
  executionAuthorized: false
});

function validOwner(owner) {
  return Boolean(owner && owner.role === 'owner' &&
    typeof owner.ownerId === 'string' &&
    owner.ownerId.length > 0 && owner.ownerId.length <= 128);
}

function validDeviceId(deviceId) {
  return typeof deviceId === 'string' && DEVICE_ID_PATTERN.test(deviceId);
}

function validStore(store) {
  return store &&
    typeof store.enrollIfAbsent === 'function' &&
    typeof store.get === 'function' &&
    typeof store.listByOwner === 'function' &&
    typeof store.revoke === 'function' &&
    typeof store.touchIfActive === 'function';
}

/**
 * Owner-controlled device trust service.
 *
 * The injected store must implement atomic enrollment, revocation, and
 * last-seen updates. The included in-memory adapter is a test/reference
 * implementation only; it is not durable or suitable for multi-process use.
 * This service never authenticates a transport or authorizes agent execution.
 */
export function createDeviceTrustRegistry({
  store,
  now = Date.now,
  maxDevicesPerOwner = DEFAULT_MAX_DEVICES_PER_OWNER
} = {}) {
  if (!validStore(store)) throw new TypeError('A compatible device trust store is required');
  if (typeof now !== 'function') throw new TypeError('now must be a function');
  if (!Number.isInteger(maxDevicesPerOwner) ||
      maxDevicesPerOwner < 1 || maxDevicesPerOwner > MAX_DEVICES_PER_OWNER) {
    throw new TypeError('maxDevicesPerOwner is outside the allowed range');
  }

  return Object.freeze({
    enroll({ owner, deviceId, approved } = {}) {
      if (!validOwner(owner)) return denied('owner_authentication_required');
      if (!validDeviceId(deviceId)) return denied('invalid_device_id');
      if (approved !== true) return denied('explicit_owner_approval_required');

      const timestamp = now();
      if (!Number.isFinite(timestamp)) return denied('invalid_clock');
      try {
        const result = store.enrollIfAbsent({
          ownerId: owner.ownerId,
          deviceId,
          approvedAt: timestamp,
          lastSeenAt: null,
          revokedAt: null
        }, { maxDevices: maxDevicesPerOwner });
        if (!result || result.ok !== true) return denied(result?.reasonCode || 'enrollment_rejected');
        return {
          ok: true,
          reasonCode: 'device_trust_enrolled',
          device: { ...result.device },
          trusted: true,
          authenticated: false,
          executionAuthorized: false
        };
      } catch {
        return denied('device_trust_store_error');
      }
    },

    revoke({ owner, deviceId } = {}) {
      if (!validOwner(owner)) return denied('owner_authentication_required');
      if (!validDeviceId(deviceId)) return denied('invalid_device_id');
      const timestamp = now();
      if (!Number.isFinite(timestamp)) return denied('invalid_clock');
      try {
        const result = store.revoke({ ownerId: owner.ownerId, deviceId, revokedAt: timestamp });
        if (!result || result.ok !== true) return denied(result?.reasonCode || 'revocation_rejected');
        return {
          ok: true,
          reasonCode: 'device_trust_revoked',
          device: { ...result.device },
          trusted: false,
          authenticated: false,
          executionAuthorized: false
        };
      } catch {
        return denied('device_trust_store_error');
      }
    },

    check({ owner, deviceId } = {}) {
      if (!validOwner(owner)) return denied('owner_authentication_required');
      if (!validDeviceId(deviceId)) return denied('invalid_device_id');
      const timestamp = now();
      if (!Number.isFinite(timestamp)) return denied('invalid_clock');
      try {
        const current = store.get({ ownerId: owner.ownerId, deviceId });
        if (!current) return denied('device_not_registered');
        if (current.revokedAt !== null) return denied('device_revoked');
        const updated = store.touchIfActive({
          ownerId: owner.ownerId,
          deviceId,
          lastSeenAt: timestamp
        });
        if (!updated || updated.ok !== true) return denied(updated?.reasonCode || 'device_not_active');
        return {
          ok: true,
          reasonCode: 'device_trust_active',
          device: { ...updated.device },
          trusted: true,
          authenticated: false,
          executionAuthorized: false
        };
      } catch {
        return denied('device_trust_store_error');
      }
    },

    list({ owner } = {}) {
      if (!validOwner(owner)) return denied('owner_authentication_required');
      try {
        const devices = store.listByOwner({ ownerId: owner.ownerId });
        if (!Array.isArray(devices)) return denied('device_trust_store_error');
        return {
          ok: true,
          devices: devices.map((device) => ({ ...device })),
          authenticated: false,
          executionAuthorized: false
        };
      } catch {
        return denied('device_trust_store_error');
      }
    }
  });
}

/** Process-local reference adapter for tests; use a durable atomic store in production. */
export function createInMemoryDeviceTrustStore() {
  const records = new Map();
  const keyFor = (ownerId, deviceId) => JSON.stringify([ownerId, deviceId]);

  return Object.freeze({
    enrollIfAbsent(record, { maxDevices }) {
      const key = keyFor(record.ownerId, record.deviceId);
      if (records.has(key)) return { ok: false, reasonCode: 'device_already_registered' };
      const count = [...records.values()].filter((item) => item.ownerId === record.ownerId).length;
      if (count >= maxDevices) return { ok: false, reasonCode: 'device_limit_reached' };
      const stored = { ...record };
      records.set(key, stored);
      return { ok: true, device: { ...stored } };
    },
    get({ ownerId, deviceId }) {
      const record = records.get(keyFor(ownerId, deviceId));
      return record ? { ...record } : null;
    },
    listByOwner({ ownerId }) {
      return [...records.values()]
        .filter((record) => record.ownerId === ownerId)
        .map((record) => ({ ...record }));
    },
    revoke({ ownerId, deviceId, revokedAt }) {
      const record = records.get(keyFor(ownerId, deviceId));
      if (!record) return { ok: false, reasonCode: 'device_not_registered' };
      if (record.revokedAt !== null) return { ok: false, reasonCode: 'device_already_revoked' };
      record.revokedAt = revokedAt;
      return { ok: true, device: { ...record } };
    },
    touchIfActive({ ownerId, deviceId, lastSeenAt }) {
      const record = records.get(keyFor(ownerId, deviceId));
      if (!record) return { ok: false, reasonCode: 'device_not_registered' };
      if (record.revokedAt !== null) return { ok: false, reasonCode: 'device_revoked' };
      record.lastSeenAt = lastSeenAt;
      return { ok: true, device: { ...record } };
    }
  });
}
