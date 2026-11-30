import test from 'node:test';
import assert from 'node:assert/strict';
import { GatewayHealthMonitor } from '../integrations/openclaw/health-monitor.mjs';

const healthy = () => ({
  status: 'healthy',
  authenticated: true,
  checkedAt: '2026-11-30T12:00:00.000Z',
  version: '2026.11',
  latencyMs: 15,
  capabilities: ['read_context', 'shell_exec'],
  reasonCode: 'ok'
});

test('disabled monitor does not invoke the probe and clears cached state', async () => {
  let calls = 0;
  const monitor = new GatewayHealthMonitor({ runProbe: async () => { calls += 1; return healthy(); } });
  await monitor.getHealth({ enabled: true });
  const result = await monitor.getHealth({ enabled: false });
  assert.equal(result.status, 'disabled');
  assert.equal(calls, 1);
  assert.deepEqual(monitor.getCacheState(), { cached: false });
});

test('concurrent requests share one probe execution', async () => {
  let calls = 0;
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const monitor = new GatewayHealthMonitor({
    runProbe: async () => { calls += 1; await gate; return healthy(); }
  });
  const first = monitor.getHealth({ enabled: true });
  const second = monitor.getHealth({ enabled: true });
  await Promise.resolve();
  release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.deepEqual(a, b);
});

test('successful results are cached briefly and expire', async () => {
  let now = 1_000;
  let calls = 0;
  const monitor = new GatewayHealthMonitor({
    ttlMs: 2_000,
    clock: () => now,
    runProbe: async () => { calls += 1; return healthy(); }
  });
  await monitor.getHealth({ enabled: true });
  await monitor.getHealth({ enabled: true });
  assert.equal(calls, 1);
  now = 3_000;
  await monitor.getHealth({ enabled: true });
  assert.equal(calls, 2);
});

test('invalidate forces the next request to probe again', async () => {
  let calls = 0;
  const monitor = new GatewayHealthMonitor({
    runProbe: async () => { calls += 1; return healthy(); }
  });
  await monitor.getHealth({ enabled: true });
  monitor.invalidate();
  await monitor.getHealth({ enabled: true });
  assert.equal(calls, 2);
});

test('probe failures are sanitized and do not leak exception details', async () => {
  const monitor = new GatewayHealthMonitor({
    runProbe: async () => { throw new Error('token=private-secret'); }
  });
  const result = await monitor.getHealth({ enabled: true });
  assert.equal(result.status, 'unreachable');
  assert.equal(JSON.stringify(result).includes('private-secret'), false);
});

test('capabilities are allowlisted and the returned object is defensive', async () => {
  const monitor = new GatewayHealthMonitor({
    runProbe: async () => healthy()
  });
  const result = await monitor.getHealth({ enabled: true });
  result.capabilities.push('filesystem_write');
  const cached = await monitor.getHealth({ enabled: true });
  assert.deepEqual(cached.capabilities, ['read_context']);
});
