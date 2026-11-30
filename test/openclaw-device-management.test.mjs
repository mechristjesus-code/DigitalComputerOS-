import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceTrustRegistry, createInMemoryDeviceTrustStore } from '../integrations/openclaw/device-trust-registry.mjs';
import { createDeviceManagementHandlers } from '../integrations/openclaw/device-management.mjs';

const owner = Object.freeze({ role: 'owner', ownerId: 'local-owner' });
const deviceId = 'phone_node_0001';

function setup(resolveOwner = async () => owner) {
  const registry = createDeviceTrustRegistry({ store: createInMemoryDeviceTrustStore(), now: () => 1000 });
  return createDeviceManagementHandlers({ registry, resolveOwner });
}

test('management handlers require server-resolved owner identity', async () => {
  const handlers = setup(async () => null);
  assert.equal((await handlers.list({})).status, 403);
  assert.equal((await handlers.enroll({}, { deviceId, approved: true })).status, 403);
  assert.equal((await handlers.revoke({}, { deviceId, confirmRevoke: true })).status, 403);
});

test('request-supplied owner identity cannot override resolver identity', async () => {
  let resolved;
  const handlers = setup(async () => owner);
  const result = await handlers.enroll({ body: { ownerId: 'attacker', role: 'owner' } }, { deviceId, approved: true, ownerId: 'attacker' });
  assert.equal(result.status, 201);
  assert.equal(Object.hasOwn(result.body.device, 'ownerId'), false);
  resolved = result.body.device.deviceId;
  assert.equal(resolved, deviceId);
});

test('enrollment requires explicit approval and returns non-authorizing state', async () => {
  const handlers = setup();
  assert.equal((await handlers.enroll({}, { deviceId, approved: false })).status, 400);
  const result = await handlers.enroll({}, { deviceId, approved: true });
  assert.equal(result.status, 201);
  assert.equal(result.body.authenticated, false);
  assert.equal(result.body.executionAuthorized, false);
});

test('list is owner-scoped and revoke requires explicit confirmation', async () => {
  const handlers = setup();
  await handlers.enroll({}, { deviceId, approved: true });
  assert.equal((await handlers.revoke({}, { deviceId, confirmRevoke: false })).status, 400);
  const listed = await handlers.list({});
  assert.equal(listed.status, 200);
  assert.equal(listed.body.devices.length, 1);
  const revoked = await handlers.revoke({}, { deviceId, confirmRevoke: true });
  assert.equal(revoked.status, 200);
  assert.equal(revoked.body.device.revokedAt, 1000);
  assert.equal(revoked.body.executionAuthorized, false);
});

test('invalid identifiers and malformed payloads fail closed', async () => {
  const handlers = setup();
  assert.equal((await handlers.enroll({}, { deviceId: '../bad', approved: true })).status, 400);
  assert.equal((await handlers.revoke({}, null)).status, 400);
});

test('resolver exceptions fail closed', async () => {
  const handlers = setup(async () => { throw new Error('internal'); });
  const result = await handlers.list({});
  assert.equal(result.status, 403);
  assert.equal(result.body.reasonCode, 'owner_authorization_required');
});
