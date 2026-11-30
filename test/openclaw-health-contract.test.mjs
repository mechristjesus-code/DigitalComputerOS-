import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeGatewayHealth } from '../integrations/openclaw/health-contract.mjs';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const freshProbe = (overrides = {}) => ({
  enabled: true,
  endpointConfigured: true,
  status: 'ok',
  authenticated: true,
  checkedAt: new Date(NOW).toISOString(),
  version: '2026.11',
  latencyMs: 24,
  capabilities: ['read_context', 'read_task_status', 'shell_exec'],
  ...overrides
});

test('disabled and unconfigured integrations never report healthy', () => {
  assert.equal(normalizeGatewayHealth({ enabled: false }).status, 'disabled');
  assert.equal(normalizeGatewayHealth({ enabled: true, endpointConfigured: false }).status, 'unconfigured');
});

test('healthy requires a fresh, explicitly authenticated server-side probe', () => {
  const health = normalizeGatewayHealth(freshProbe(), { now: NOW });
  assert.equal(health.status, 'healthy');
  assert.equal(health.authenticated, true);
  assert.deepEqual(health.capabilities, ['read_context', 'read_task_status']);
});

test('missing or rejected authentication fails closed', () => {
  assert.equal(normalizeGatewayHealth(freshProbe({ authenticated: false }), { now: NOW }).status, 'unauthorized');
  assert.equal(normalizeGatewayHealth(freshProbe({ authenticated: undefined }), { now: NOW }).status, 'unauthorized');
  assert.equal(normalizeGatewayHealth(freshProbe({ errorCode: 'UNAUTHORIZED' }), { now: NOW }).reasonCode, 'authentication_required');
});

test('timeouts and network errors are reported without leaking raw errors', () => {
  const health = normalizeGatewayHealth(freshProbe({
    errorCode: 'TIMEOUT',
    error: 'token=private-value at https://private.example'
  }), { now: NOW });
  assert.equal(health.status, 'unreachable');
  assert.equal(JSON.stringify(health).includes('private-value'), false);
  assert.equal(JSON.stringify(health).includes('private.example'), false);
});

test('incompatible Gateway versions are distinguished from network failures', () => {
  assert.equal(normalizeGatewayHealth(freshProbe({ status: 'incompatible' }), { now: NOW }).status, 'incompatible');
});

test('stale, future, and malformed timestamps cannot report healthy', () => {
  assert.equal(normalizeGatewayHealth(freshProbe({ checkedAt: '2026-11-30T11:00:00.000Z' }), { now: NOW }).reasonCode, 'stale_probe');
  assert.equal(normalizeGatewayHealth(freshProbe({ checkedAt: '2026-11-30T12:01:00.000Z' }), { now: NOW }).reasonCode, 'stale_probe');
  assert.equal(normalizeGatewayHealth(freshProbe({ checkedAt: 'not-a-date' }), { now: NOW }).status, 'degraded');
});

test('output is bounded and only exposes allowlisted capabilities', () => {
  const health = normalizeGatewayHealth(freshProbe({
    version: 'x'.repeat(100),
    latencyMs: 999_999,
    capabilities: ['read_context', 'shell_exec', 'filesystem_write', 'read_context']
  }), { now: NOW });
  assert.equal(health.version, null);
  assert.equal(health.latencyMs, 120_000);
  assert.deepEqual(health.capabilities, ['read_context']);
  assert.equal(Object.hasOwn(health, 'error'), false);
});

test('unknown states fail closed and degraded probes remain degraded', () => {
  assert.equal(normalizeGatewayHealth(freshProbe({ status: 'maybe' }), { now: NOW }).status, 'unreachable');
  assert.equal(normalizeGatewayHealth(freshProbe({ status: 'degraded' }), { now: NOW }).status, 'degraded');
});
