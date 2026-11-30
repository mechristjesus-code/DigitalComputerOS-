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

test('valid loopback WebSocket URL reaches only the injected probe runner', async () => {
  let received;
  const handler = createOpenClawHealthHandler({
    env: {
      DCOS_OPENCLAW_ENABLED: 'true',
      DCOS_OPENCLAW_GATEWAY_URL: 'ws://127.0.0.1:18789/',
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

test('remote WebSocket URL is rejected before probe dispatch', async () => {
  let calls = 0;
  const handler = createOpenClawHealthHandler({
    env: { DCOS_OPENCLAW_ENABLED: 'true', DCOS_OPENCLAW_GATEWAY_URL: 'ws://gateway.example.test:18789' },
    probeRunner: async () => { calls += 1; return { status: 'healthy', authenticated: true }; }
  });
  const result = await handler();
  assert.equal(calls, 0);
  assert.equal(result.status, 'unreachable');
  assert.equal(result.authenticated, false);
  assert.equal(result.reasonCode, 'endpoint_scheme_not_allowed');
});

test('invalid timeout falls back and out-of-range timeout is clamped', async () => {
  let received;
  const handler = createOpenClawHealthHandler({
    env: { DCOS_OPENCLAW_ENABLED: 'true', DCOS_OPENCLAW_GATEWAY_URL: 'wss://gateway.example.test', DCOS_OPENCLAW_HEALTH_TIMEOUT_MS: 'not-a-number' },
    probeRunner: async (options) => {
      received = options;
      return { status: 'unreachable', authenticated: false };
    }
  });
  await handler();
  assert.equal(received.timeoutMs, 3_000);

  const bounded = createOpenClawHealthHandler({
    env: { DCOS_OPENCLAW_ENABLED: 'true', DCOS_OPENCLAW_GATEWAY_URL: 'wss://gateway.example.test', DCOS_OPENCLAW_HEALTH_TIMEOUT_MS: '999999' },
    probeRunner: async (options) => {
      received = options;
      return { status: 'unreachable', authenticated: false };
    }
  });
  await bounded();
  assert.equal(received.timeoutMs, 10_000);
});
