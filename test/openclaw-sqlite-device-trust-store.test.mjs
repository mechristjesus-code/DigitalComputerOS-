import test from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteDeviceTrustStore } from '../integrations/openclaw/sqlite-device-trust-store.mjs';
import { createDeviceTrustRegistry } from '../integrations/openclaw/device-trust-registry.mjs';

let DatabaseSync = null;
try {
  ({ DatabaseSync } = await import('node:sqlite'));
} catch {
  // Keep the rest of the repository suite usable on Node without node:sqlite.
}

const owner = { role: 'owner', ownerId: 'owner-sqlite-1' };
const deviceId = 'android-device-01';

test('SQLite device trust survives adapter recreation and remains owner-scoped', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const storeA = createSqliteDeviceTrustStore(db);
    const registryA = createDeviceTrustRegistry({ store: storeA, now: () => 1_800_000_000_000 });
    assert.equal(registryA.enroll({ owner, deviceId, approved: true }).ok, true);

    const storeB = createSqliteDeviceTrustStore(db);
    const registryB = createDeviceTrustRegistry({ store: storeB, now: () => 1_800_000_005_000 });
    const checked = registryB.check({ owner, deviceId });
    assert.equal(checked.ok, true);
    assert.equal(checked.device.approvedAt, 1_800_000_000_000);
    assert.equal(checked.device.lastSeenAt, 1_800_000_005_000);
    assert.equal(registryB.list({ owner }).devices.length, 1);
    assert.equal(registryB.list({ owner: { role: 'owner', ownerId: 'other-owner' } }).devices.length, 0);
    assert.equal(checked.authenticated, false);
    assert.equal(checked.executionAuthorized, false);
  } finally {
    db.close();
  }
});

test('SQLite enrollment enforces uniqueness and per-owner capacity', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const store = createSqliteDeviceTrustStore(db);
    const record = {
      ownerId: owner.ownerId, deviceId, approvedAt: 1_800_000_000_000,
      lastSeenAt: null, revokedAt: null
    };
    assert.equal(store.enrollIfAbsent(record, { maxDevices: 1 }).ok, true);
    assert.equal(store.enrollIfAbsent(record, { maxDevices: 1 }).reasonCode, 'device_already_registered');
    assert.equal(store.enrollIfAbsent({ ...record, deviceId: 'android-device-02' }, { maxDevices: 1 }).reasonCode,
      'device_limit_reached');
  } finally {
    db.close();
  }
});

test('SQLite revocation is atomic and revoked records cannot be touched or re-enrolled', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  try {
    const storeA = createSqliteDeviceTrustStore(db);
    const storeB = createSqliteDeviceTrustStore(db);
    const record = {
      ownerId: owner.ownerId, deviceId, approvedAt: 1_800_000_000_000,
      lastSeenAt: null, revokedAt: null
    };
    assert.equal(storeA.enrollIfAbsent(record, { maxDevices: 10 }).ok, true);
    assert.equal(storeA.revoke({ ownerId: owner.ownerId, deviceId, revokedAt: 1_800_000_001_000 }).ok, true);
    assert.equal(storeB.revoke({ ownerId: owner.ownerId, deviceId, revokedAt: 1_800_000_002_000 }).reasonCode,
      'device_already_revoked');
    assert.equal(storeB.touchIfActive({ ownerId: owner.ownerId, deviceId, lastSeenAt: 1_800_000_003_000 }).reasonCode,
      'device_revoked');
    assert.equal(storeB.enrollIfAbsent(record, { maxDevices: 10 }).reasonCode, 'device_already_registered');
  } finally {
    db.close();
  }
});

test('SQLite store rejects invalid connection and malformed records', { skip: !DatabaseSync }, () => {
  assert.throws(() => createSqliteDeviceTrustStore({}), /SQLite database connection/);
  const db = new DatabaseSync(':memory:');
  try {
    const store = createSqliteDeviceTrustStore(db);
    assert.throws(() => store.enrollIfAbsent({
      ownerId: '', deviceId: 'bad id', approvedAt: -1, lastSeenAt: null, revokedAt: null
    }, { maxDevices: 5 }), /enrollment record/);
  } finally {
    db.close();
  }
});
