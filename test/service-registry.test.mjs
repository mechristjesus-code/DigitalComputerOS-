import test from 'node:test';
import assert from 'node:assert/strict';
import { getServiceDefinitions, getServiceSnapshot, validateServiceDefinitions, SERVICE_REGISTRY_SCHEMA_VERSION } from '../lib/service-registry.mjs';

test('service registry exposes a bounded descriptive snapshot', () => {
  const snapshot = getServiceSnapshot(7);
  assert.equal(snapshot.schemaVersion, SERVICE_REGISTRY_SCHEMA_VERSION);
  assert.equal(snapshot.mode, 'simulated');
  assert.deepEqual(snapshot.summary, { serviceCount: 3, onlineCount: 2, simulatedCount: 1, dependencyCount: 1 });
  assert.deepEqual(snapshot.services.map(({ id }) => id), ['web', 'files', 'network']);
  assert.equal(snapshot.services.find(({ id }) => id === 'files').detail, '7 virtual files');
  assert.deepEqual(snapshot.services.find(({ id }) => id === 'web').dependencies, ['files']);
  assert.match(snapshot.services.find(({ id }) => id === 'network').detail, /no virtual NIC/);
});

test('service registry returns detached definitions', () => {
  const first = getServiceDefinitions();
  first[0].dependencies.push('tampered');
  assert.deepEqual(getServiceDefinitions()[0].dependencies, ['files']);
});

test('service registry rejects malformed, duplicate, and unresolved definitions', () => {
  assert.throws(() => validateServiceDefinitions([]), /between 1 and 32/);
  assert.throws(() => validateServiceDefinitions([{ id: 'bad id', name: 'Bad', status: 'online', detail: '', dependencies: [] }]), /ID is invalid/);
  const base = { name: 'Service', status: 'online', detail: '', dependencies: [] };
  assert.throws(() => validateServiceDefinitions([{ id: 'one', ...base }, { id: 'one', ...base }]), /Duplicate service ID/);
  assert.throws(() => validateServiceDefinitions([{ id: 'one', ...base, dependencies: ['missing'] }]), /unknown service/);
  assert.throws(() => validateServiceDefinitions([{ id: 'one', ...base, dependencies: ['one'] }]), /cannot depend on itself/);
});

test('service registry rejects dependency cycles and invalid statuses', () => {
  const a = { id: 'alpha', name: 'Alpha', status: 'online', detail: '', dependencies: ['beta'] };
  const b = { id: 'beta', name: 'Beta', status: 'online', detail: '', dependencies: ['alpha'] };
  assert.throws(() => validateServiceDefinitions([a, b]), /cycle detected/);
  assert.throws(() => validateServiceDefinitions([{ ...a, dependencies: [], status: 'unknown' }]), /invalid status/);
});

test('service snapshot enforces a bounded virtual file count', () => {
  assert.throws(() => getServiceSnapshot(-1), /file count/);
  assert.throws(() => getServiceSnapshot(101), /file count/);
  assert.throws(() => getServiceSnapshot(1.5), /file count/);
});
