import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenClawHealthHandler } from '../integrations/openclaw/server-integration.mjs';

test('server health handler reports disabled by default without probing', async () => {
  let calls = 0;
  const handler = createOpenClawHealthHandler({
    env: {},
    probeRunner: async () => { calls += 1; return { status: 'healthy', authenticated: true }; }
  });
  const result = await handler();
  assert.equal(result.status, 'disabled');
  assert.equal(result.authenticated, false);
  assert.equal(calls, 0);
});

test('explicit enablement still fails closed without a real transport', async () => {
  let received;
  const handler = createOpenClawHealthHandler({
    env: {
      DCOS_OPENCLAW_ENABLED: 'true',
      DCOS_OPENCLAW_GATEWAY_URL: 'ws://127.0.0.1:18789',
      DCOS_OPENCLAW_HEALTH_TIMEOUT_MS: '1500'
    },
    probeRunner: async (options) => {
      received = options;
      return { status: 'unreachable', authenticated: false, reasonCode: 'gateway_unreachable' };
    }
  });
  const result = await handler();
  assert.equal(received.enabled, true);
  assert.equal(received.endpoint, 'ws://127.0.0.1:18789');
  assert.equal(received.timeoutMs, 1500);
  assert.equal(result.status, 'unreachable');
  assert.equal(result.authenticated, false);
});

test('invalid timeout environment value is safely bounded by the probe runner contract', async () => {
  let received;
  const handler = createOpenClawHealthHandler({
    env: { DCOS_OPENCLAW_ENABLED: 'true', DCOS_OPENCLAW_GATEWAY_URL: 'ws://127.0.0.1:18789', DCOS_OPENCLAW_HEALTH_TIMEOUT_MS: 'not-a-number' },
    probeRunner: async (options) => {
      received = options;
      return { status: 'unreachable', authenticated: false };
    }
  });
  await handler();
  assert.equal(Number.isNaN(received.timeoutMs), true);
});
