import { GatewayHealthMonitor } from './health-monitor.mjs';
import { runBoundedGatewayProbe } from './probe-runner.mjs';

/**
 * Create the authenticated server route handler for read-only Gateway health.
 *
 * The application server's existing /api authentication middleware protects
 * this route. Integration remains disabled unless explicitly enabled in the
 * server environment. No transport is installed here: when enabled, the
 * bounded runner fails closed until a reviewed transport is injected.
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
    runProbe: (options) => probeRunner({
      ...options,
      endpoint: typeof env.DCOS_OPENCLAW_GATEWAY_URL === 'string'
        ? env.DCOS_OPENCLAW_GATEWAY_URL
        : '',
      timeoutMs: Number(env.DCOS_OPENCLAW_HEALTH_TIMEOUT_MS || 3_000)
    })
  });

  return async function openClawHealthRoute() {
    const enabled = env.DCOS_OPENCLAW_ENABLED === 'true';
    return monitor.getHealth({ enabled });
  };
}
