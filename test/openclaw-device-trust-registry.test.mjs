import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDeviceTrustRegistry,
  createInMemoryDeviceTrustStore
} from '../integrations/openclaw/device-trust-registry.mjs';

const owner = { role: 'owner', ownerId: 'owner-1' };
const otherOwner = { role: 'owner', ownerId: 'owner-2' };
const deviceId = 'android-device-01';

function setup(options = {}) {
  let timestamp = 1_800_000_000_000;
  const store = createInMemoryDeviceTrustStore();
  const registry = createDeviceTrustRegistry({
    store,
    now: () => timestamp,
    ...options
  });
  return { registry, store, advance: (ms) => { timestamp += ms; } };
}

test('enrollment requires trusted owner identity and explicit approval', () => {
  const { registry } = setup();
  assert.equal(registry.enroll({ owner: { role: 'user', ownerId: 'owner-1' }, deviceId, approved: true }).reasonCode,
    'owner_authentication_required');
  assert.equal(registry.enroll({ owner, deviceId, approved: false }).reasonCode,
    'explicit_owner_approval_required');
  assert.equal(registry.enroll({ owner, deviceId, approved: true }).trusted, true);
});

test('device identity is bound to its owner', () => {
  const { registry } = setup();
  registry.enroll({ owner, deviceId, approved: true });
  assert.equal(registry.check({ owner: otherOwner, deviceId }).reasonCode, 'device_not_registered');
});

test('active device check updates last-seen and never authorizes execution', () => {
  const { registry, advance } = setup();
  registry.enroll({ owner, deviceId, approved: true });
  advance(5000);
  const result = registry.check({ owner, deviceId });
  assert.equal(result.ok, true);
  assert.equal(result.device.lastSeenAt, 1_800_000_005_000);
  assert.equal(result.authenticated, false);
  assert.equal(result.executionAuthorized, false);
});

test('revoked device is denied and cannot be re-enrolled', () => {
  const { registry } = setup();
  registry.enroll({ owner, deviceId, approved: true });
  assert.equal(registry.revoke({ owner, deviceId }).trusted, false);
  assert.equal(registry.check({ owner, deviceId }).reasonCode, 'device_revoked');
  assert.equal(registry.enroll({ owner, deviceId, approved: true }).reasonCode,
    'device_already_registered');
});

test('revocation requires the owning account', () => {
  const { registry } = setup();
  registry.enroll({ owner, deviceId, approved: true });
  assert.equal(registry.revoke({ owner: otherOwner, deviceId }).reasonCode, 'device_not_registered');
});

test('list is owner-scoped and returns copies', () => {
  const { registry } = setup();
  registry.enroll({ owner, deviceId, approved: true });
  const result = registry.list({ owner });
  assert.equal(result.devices.length, 1);
  result.devices[0].deviceId = 'tampered-device';
  assert.equal(registry.check({ owner, deviceId }).ok, true);
  assert.equal(registry.list({ owner: otherOwner }).devices.length, 0);
});

test('invalid device identifiers and capacity policy are rejected', () => {
  const { registry } = setup();
  assert.equal(registry.enroll({ owner, deviceId: 'bad id', approved: true }).reasonCode, 'invalid_device_id');
  assert.throws(() => createDeviceTrustRegistry({
    store: createInMemoryDeviceTrustStore(),
    maxDevicesPerOwner: 501
  }), /maxDevicesPerOwner/);
});

test('missing device and invalid owner fail closed', () => {
  const { registry } = setup();
  assert.equal(registry.check({ owner, deviceId }).reasonCode, 'device_not_registered');
  assert.equal(registry.list({ owner: null }).reasonCode, 'owner_authentication_required');
});
