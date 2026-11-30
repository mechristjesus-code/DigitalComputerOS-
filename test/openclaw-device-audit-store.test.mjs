import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeviceAuditStore } from '../integrations/openclaw/device-audit-store.mjs';

let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch {}

test('device audit store appends owner-scoped events and bounds reads', { skip: !DatabaseSync }, () => {
  const db = new DatabaseSync(':memory:');
  const audit = createDeviceAuditStore(db);
  audit.append({ ownerId: 'owner-a', eventType: 'device.enrolled', deviceId: 'phone_node_01', occurredAt: 10 });
  audit.append({ ownerId: 'owner-b', eventType: 'device.revoked', deviceId: 'tablet_node_01', occurredAt: 20 });
  assert.equal(audit.list({ ownerId: 'owner-a' }).length, 1);
  assert.equal(audit.list({ ownerId: 'owner-a' })[0].eventType, 'device.enrolled');
  assert.equal(audit.list({ ownerId: 'owner-b' })[0].eventType, 'device.revoked');
  assert.throws(() => audit.append({ ownerId: 'owner-a', eventType: 'arbitrary', occurredAt: 1 }), /Invalid device audit event/);
  assert.throws(() => audit.list({ ownerId: 'owner-a', limit: 1000 }), /Invalid device audit query/);
  db.close();
});
