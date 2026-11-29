import test from 'node:test';
import assert from 'node:assert/strict';
import { getHostDiagnostics, HOST_DIAGNOSTICS_SCHEMA_VERSION } from '../lib/host-diagnostics.mjs';

const fixture = () => ({
  platform: 'linux',
  arch: 'arm64',
  nodeVersion: 'v22.4.1',
  cpus: [{}, {}, {}, {}],
  totalMemoryBytes: 8_000,
  freeMemoryBytes: 3_000,
  uptimeSeconds: 123.9,
});

test('host diagnostics reports bounded real-host fields separately from simulator metrics', () => {
  const result = getHostDiagnostics(fixture());
  assert.equal(result.schemaVersion, HOST_DIAGNOSTICS_SCHEMA_VERSION);
  assert.equal(result.mode, 'host');
  assert.equal(result.runtime.platform, 'linux');
  assert.equal(result.runtime.architecture, 'arm64');
  assert.equal(result.runtime.nodeSupported, true);
  assert.equal(result.cpu.logicalCores, 4);
  assert.deepEqual(result.memory, {
    totalBytes: 8_000,
    freeBytes: 3_000,
    usedBytes: 5_000,
    utilizationPercent: 62.5,
  });
  assert.equal(result.uptimeSeconds, 123);
  assert.match(result.notice, /authenticated endpoint is requested/);
});

test('host diagnostics excludes identifying and sensitive host fields', () => {
  const result = getHostDiagnostics(fixture());
  const serialized = JSON.stringify(result);
  for (const key of ['hostname', 'username', 'homedir', 'cwd', 'env', 'deviceId', 'serial', 'ipAddress', 'processes']) {
    assert.equal(Object.hasOwn(result, key), false, key);
    assert.equal(serialized.includes(key), false, key);
  }
});

test('host diagnostics rejects invalid or unbounded inputs', () => {
  assert.throws(() => getHostDiagnostics({ ...fixture(), cpus: [] }), /invalid/);
  assert.throws(() => getHostDiagnostics({ ...fixture(), cpus: Array(513).fill({}) }), /invalid/);
  assert.throws(() => getHostDiagnostics({ ...fixture(), totalMemoryBytes: 0 }), /invalid/);
  assert.throws(() => getHostDiagnostics({ ...fixture(), freeMemoryBytes: 9_000 }), /invalid/);
  assert.throws(() => getHostDiagnostics({ ...fixture(), uptimeSeconds: -1 }), /invalid/);
  assert.throws(() => getHostDiagnostics({ ...fixture(), platform: 'x'.repeat(33) }), /invalid/);
});

test('host diagnostics handles unsupported Node versions without misreporting support', () => {
  const result = getHostDiagnostics({ ...fixture(), nodeVersion: 'v18.19.0' });
  assert.equal(result.runtime.nodeMajor, 18);
  assert.equal(result.runtime.nodeSupported, false);
});
