import { GatewayHealthMonitor } from './health-monitor.mjs';
import { validateGatewayEndpoint } from './protocol-contract.mjs';
import { runBoundedGatewayProbe } from './probe-runner.mjs';

function configuredTimeout(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 3_000;
  return Math.max(100, Math.min(10_000, Math.floor(parsed)));
}

/**
 * Create the authenticated server route handler for read-only Gateway health.
 * The existing /api authentication middleware protects this route.
 * No transport is installed here; a reviewed transport must be injected.
 */
export function createOpenClawHealthHandler({
  env = process.env,
  probeRunner = runBoundedGatewayProbe,
  clock = Date.now
} = {}) {
  if (!env || typeof env !== 'object') throw new TypeError('env must be an object');
  if (typeof probeRunner !== 'function') throw new TypeError('probeRunner must be a function');

  const monitor = new GatewayHealthMonitor({
    clock,
    runProbe: async (options) => {
      const endpoint = validateGatewayEndpoint(env.DCOS_OPENCLAW_GATEWAY_URL);
      if (!endpoint.valid) {
        return {
          status: 'unreachable',
          authenticated: false,
          reasonCode: endpoint.reasonCode
        };
      }
      return probeRunner({
        ...options,
        endpoint: endpoint.normalizedEndpoint,
        timeoutMs: configuredTimeout(env.DCOS_OPENCLAW_HEALTH_TIMEOUT_MS)
      });
    }
  });

  return async function openClawHealthRoute() {
    const enabled = env.DCOS_OPENCLAW_ENABLED === 'true';
    return monitor.getHealth({ enabled });
  };
}
