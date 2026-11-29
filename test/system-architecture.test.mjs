import test from 'node:test';
import assert from 'node:assert/strict';
import { getSystemArchitecture, ARCHITECTURE_RELEASE, ARCHITECTURE_SCHEMA_VERSION } from '../lib/system-architecture.mjs';

test('v0.8 architecture catalog describes all seven requested layers', () => {
  const catalog = getSystemArchitecture();
  assert.equal(ARCHITECTURE_RELEASE, '0.8.0');
  assert.equal(catalog.release, '0.8.0');
  assert.equal(catalog.schemaVersion, ARCHITECTURE_SCHEMA_VERSION);
  assert.equal(catalog.mode, 'simulated');
  assert.deepEqual(catalog.layers.map((layer) => layer.id), ['computer', 'operating-system', 'virtual-machine', 'server', 'desktop', 'storage', 'ai']);
  assert.equal(catalog.summary.layerCount, 7);
  assert.equal(catalog.summary.componentCount, catalog.layers.reduce((sum, layer) => sum + layer.components.length, 0));
  assert.equal(catalog.summary.availableCount + catalog.summary.plannedCount, catalog.summary.componentCount);
});

test('catalog marks current simulator capabilities and planned work honestly', () => {
  const components = Object.fromEntries(getSystemArchitecture().layers.flatMap((layer) => layer.components.map((component) => [component.id, component])));
  for (const id of ['cpu','memory','processes','scheduler','kernel','permissions','web-server','api','interface','terminal','files','backups','assistant','service-registry','resource-model','host-diagnostics']) assert.equal(components[id].status, 'available', id);
  for (const id of ['users','database','remote-access','snapshots','agents','models']) assert.equal(components[id].status, 'planned', id);
  assert.match(components.cpu.implementation, /not physical device telemetry/);
  assert.match(components.terminal.implementation, /never invokes a host shell/);
  assert.match(components['remote-access'].implementation, /not enabled/);
  assert.match(components['service-registry'].implementation, /not a host daemon manager/);
  assert.match(components['resource-model'].implementation, /not host telemetry/);
});

test('catalog returns detached data so callers cannot mutate its source', () => {
  const first = getSystemArchitecture(); first.layers[0].components[0].name = 'tampered';
  assert.equal(getSystemArchitecture().layers[0].components[0].name, 'CPU model');
});
